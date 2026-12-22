"""Spending anomaly detection.

Two complementary detectors:
1. Per-category z-score (robust: median / MAD scaled), which is interpretable.
2. Scikit-learn IsolationForest over multivariate features (amount, category
   deviation, merchant rarity, day-of-month, weekday, payment method), which
   catches unusual combinations a single statistic misses.
Plus a duplicate-charge rule. Each flag carries human-readable reasons.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

from app.core.formatting import format_inr

Z_THRESHOLD = 3.0
MIN_CATEGORY_SAMPLES = 5
# Fixed / scheduled categories where amount spikes are rarely "suspicious"
LOW_SIGNAL_CATEGORIES = {"Rent", "EMI", "SIP", "Insurance", "PPF/EPF"}


def _robust_z(values: pd.Series) -> pd.Series:
    med = values.median()
    mad = (values - med).abs().median()
    scale = 1.4826 * mad if mad > 0 else values.std(ddof=0)
    if not scale or np.isnan(scale) or scale == 0:
        return pd.Series(np.zeros(len(values)), index=values.index)
    return (values - med) / scale


def detect_anomalies(df: pd.DataFrame, contamination: float = 0.03, random_state: int = 42) -> pd.DataFrame:
    """Return a DataFrame indexed like ``df`` (expense rows only) with columns
    is_anomaly, anomaly_score (0..1), anomaly_reason, z_score."""
    out_cols = ["id", "is_anomaly", "anomaly_score", "anomaly_reason", "z_score"]
    exp = df[df["type"] == "expense"].copy()
    if exp.empty:
        return pd.DataFrame(columns=out_cols)

    exp = exp.sort_values("date")
    exp["log_amt"] = np.log1p(exp["amount"])

    # 1) category z-scores
    exp["z_score"] = 0.0
    exp["cat_median"] = exp.groupby("category")["amount"].transform("median")
    exp["cat_count"] = exp.groupby("category")["amount"].transform("count")
    for cat, idx in exp.groupby("category").groups.items():
        if len(idx) >= MIN_CATEGORY_SAMPLES:
            exp.loc[idx, "z_score"] = _robust_z(exp.loc[idx, "log_amt"]).values
    # merchant-level baseline: a ₹3,000 dinner at a restaurant you visit monthly is
    # normal even if it is 5x the average food-delivery order
    exp["mkey"] = exp["merchant"].str.lower()
    exp["baseline"] = exp["cat_median"]
    exp["baseline_label"] = exp["category"] + " spend"
    for mk, idx in exp.groupby("mkey").groups.items():
        if len(idx) >= 4:
            mz = _robust_z(exp.loc[idx, "log_amt"]).values
            exp.loc[idx, "z_score"] = np.minimum(exp.loc[idx, "z_score"].values, mz)
            exp.loc[idx, "baseline"] = exp.loc[idx, "amount"].median()
            exp.loc[idx, "baseline_label"] = "spend at " + exp.loc[idx, "merchant"].iloc[0]

    # merchant rarity
    merchant_counts = exp["merchant"].str.lower().map(exp["merchant"].str.lower().value_counts())
    exp["merchant_rarity"] = 1.0 / merchant_counts.clip(lower=1)
    exp["dom"] = exp["date"].dt.day
    exp["weekday"] = exp["date"].dt.weekday
    exp["pm_code"] = exp["payment_method"].astype("category").cat.codes

    # 2) Isolation Forest
    iso_score = np.zeros(len(exp))
    iso_flag = np.zeros(len(exp), dtype=bool)
    if len(exp) >= 30:
        from sklearn.ensemble import IsolationForest  # lazy import

        feats = exp[["log_amt", "z_score", "merchant_rarity", "dom", "weekday", "pm_code"]].to_numpy(dtype=float)
        feats = (feats - feats.mean(axis=0)) / (feats.std(axis=0) + 1e-9)
        model = IsolationForest(n_estimators=200, contamination=contamination, random_state=random_state)
        model.fit(feats)
        raw = -model.score_samples(feats)  # higher = more anomalous
        iso_score = (raw - raw.min()) / (raw.max() - raw.min() + 1e-9)
        iso_flag = model.predict(feats) == -1

    exp["iso_score"] = iso_score
    exp["iso_flag"] = iso_flag

    # 3) duplicate charges: same merchant + amount within 2 days
    exp["dup"] = False
    key = exp["merchant"].str.lower() + "|" + exp["amount"].round(2).astype(str)
    p2p_round = (exp["category"] == "UPI Transfer") & (exp["amount"] % 100 == 0)  # bill splits repeat naturally
    for _, grp in exp[~p2p_round & (exp["amount"] >= 200)].groupby(key):
        if len(grp) > 1:
            d = grp["date"].sort_values()
            gaps = d.diff().dt.days
            dup_idx = gaps[(gaps <= 1)].index
            exp.loc[dup_idx, "dup"] = True

    reasons, flags, scores = [], [], []
    for r in exp.itertuples():
        why: list[str] = []
        z = float(r.z_score)
        low_signal = r.category in LOW_SIGNAL_CATEGORIES
        if z >= Z_THRESHOLD and not low_signal and r.cat_count >= MIN_CATEGORY_SAMPLES:
            ratio = r.amount / max(r.baseline, 1)
            why.append(
                f"{format_inr(r.amount)} is {ratio:.1f}x your typical {r.baseline_label} "
                f"({format_inr(r.baseline)}), {z:.1f}σ above normal"
            )
        if r.dup:
            why.append(f"Possible duplicate charge: same amount at {r.merchant} within a day")
        rare_large = bool(r.iso_flag and r.merchant_rarity >= 0.5 and r.amount >= 3 * max(r.cat_median, 1) and not low_signal)
        if rare_large:
            why.append(f"First-time or rare merchant '{r.merchant}' with an unusually large amount")
        if r.iso_flag and z >= 2.5 and not rare_large and r.merchant_rarity >= 0.25 and not low_signal and not why:
            why.append("Unusual combination of amount, merchant and timing (Isolation Forest outlier)")
        if r.cat_count < MIN_CATEGORY_SAMPLES and r.amount >= 25000 and not low_signal and not why:
            why.append(f"Large one-off {r.category} payment of {format_inr(r.amount)}")

        z_part = min(max(z, 0) / 6.0, 1.0)
        score = float(np.clip(0.55 * z_part + 0.35 * r.iso_score + (0.3 if r.dup else 0.0) + (0.25 if rare_large else 0.0), 0, 1))
        flagged = bool(why)
        if flagged:
            score = max(score, 0.6)
        reasons.append(" · ".join(why) if why else None)
        flags.append(flagged)
        scores.append(round(score, 3))

    exp["is_anomaly"] = flags
    exp["anomaly_score"] = scores
    exp["anomaly_reason"] = reasons
    return exp[out_cols]
