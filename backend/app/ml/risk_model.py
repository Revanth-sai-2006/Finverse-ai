"""Risk profiling with an XGBoost classifier.

Model: XGBClassifier trained on a synthetic population (see
``app/ml/training/train_risk.py``) → {Conservative, Moderate, Aggressive}.
If the artifact is missing (or xgboost isn't installed) we train in-process
(takes ~1s) and, failing that, use a transparent rule-based score.
"""
from __future__ import annotations

import json
import logging
import threading
from pathlib import Path
from typing import Any

import numpy as np

log = logging.getLogger("finverse.risk")

ARTIFACT_DIR = Path(__file__).parent / "artifacts"
MODEL_PATH = ARTIFACT_DIR / "risk_xgb.json"
META_PATH = ARTIFACT_DIR / "risk_xgb_meta.json"

LABELS = ["Conservative", "Moderate", "Aggressive"]
FEATURES = [
    "age", "annual_income_lakh", "dependents", "emergency_months", "debt_to_income",
    "horizon", "loss_reaction", "knowledge", "income_stability", "experience", "goal_priority",
]
FEATURE_LABELS = {
    "age": "Age", "annual_income_lakh": "Annual income", "dependents": "Dependents",
    "emergency_months": "Emergency fund", "debt_to_income": "Debt-to-income", "horizon": "Investment horizon",
    "loss_reaction": "Reaction to losses", "knowledge": "Market knowledge", "income_stability": "Income stability",
    "experience": "Investing experience", "goal_priority": "Growth vs safety",
}

ALLOCATIONS: dict[str, list[dict[str, Any]]] = {
    "Conservative": [
        {"asset": "Debt funds / PPF / EPF", "pct": 45, "instruments": ["PPF", "EPF/VPF", "Short-duration debt funds", "RBI Floating Rate Bonds"]},
        {"asset": "Equity mutual funds", "pct": 25, "instruments": ["Nifty 50 index fund", "Large-cap fund"]},
        {"asset": "Fixed deposits / Liquid", "pct": 15, "instruments": ["Bank FD", "Liquid fund"]},
        {"asset": "Gold (SGB / Gold ETF)", "pct": 10, "instruments": ["Sovereign Gold Bonds", "Gold ETF"]},
        {"asset": "REITs / International", "pct": 5, "instruments": ["Embassy REIT", "Nasdaq 100 FoF"]},
    ],
    "Moderate": [
        {"asset": "Equity mutual funds", "pct": 50, "instruments": ["Nifty 50 index fund", "Flexi-cap fund", "Mid-cap fund"]},
        {"asset": "Debt funds / PPF / EPF", "pct": 25, "instruments": ["PPF", "EPF/VPF", "Corporate bond fund"]},
        {"asset": "Gold (SGB / Gold ETF)", "pct": 10, "instruments": ["Sovereign Gold Bonds"]},
        {"asset": "REITs / International", "pct": 10, "instruments": ["S&P 500 FoF", "REITs"]},
        {"asset": "Fixed deposits / Liquid", "pct": 5, "instruments": ["Liquid fund"]},
    ],
    "Aggressive": [
        {"asset": "Equity mutual funds", "pct": 55, "instruments": ["Flexi-cap fund", "Mid-cap fund", "Small-cap fund"]},
        {"asset": "Direct stocks", "pct": 15, "instruments": ["Diversified large & mid-cap stocks"]},
        {"asset": "REITs / International", "pct": 12, "instruments": ["Nasdaq 100 FoF", "S&P 500 FoF"]},
        {"asset": "Debt funds / PPF / EPF", "pct": 10, "instruments": ["PPF", "Gilt fund"]},
        {"asset": "Gold (SGB / Gold ETF)", "pct": 8, "instruments": ["Sovereign Gold Bonds"]},
    ],
}
EXPECTED_RETURN = {"Conservative": (8.0, 6.0), "Moderate": (10.5, 11.0), "Aggressive": (12.5, 16.0)}

_lock = threading.Lock()
_model = None
_meta: dict[str, Any] = {}


# ----------------------------------------------------------------------------- data
def latent_risk_score(X: np.ndarray) -> np.ndarray:
    """Ground-truth-like latent tolerance used to label synthetic data (and as rule fallback)."""
    age, inc, dep, ef, dti, hor, loss, know, stab, exp, goal = X.T
    return (
        -0.045 * (age - 35)
        + 0.12 * np.log1p(inc)
        - 0.18 * dep
        + 0.06 * np.minimum(ef, 12)
        - 1.6 * dti
        + 0.55 * hor
        + 0.65 * loss
        + 0.35 * know
        + 0.30 * stab
        + 0.35 * exp
        + 0.50 * goal
    )


def synthetic_dataset(n: int = 6000, seed: int = 7) -> tuple[np.ndarray, np.ndarray]:
    rng = np.random.default_rng(seed)
    age = rng.integers(21, 66, n)
    inc = np.clip(rng.lognormal(np.log(10), 0.6, n), 2, 150)  # lakh / year
    dep = rng.integers(0, 5, n)
    ef = np.clip(rng.gamma(2.0, 2.0, n), 0, 24)
    dti = np.clip(rng.beta(2, 6, n), 0, 0.8)
    q = rng.integers(1, 5, (n, 6))
    X = np.column_stack([age, inc, dep, ef, dti, q]).astype(float)
    z = latent_risk_score(X) + rng.normal(0, 0.45, n)
    lo, hi = np.quantile(z, [0.33, 0.70])
    y = np.where(z < lo, 0, np.where(z < hi, 1, 2))
    return X, y


# ----------------------------------------------------------------------------- model
def train_model(n: int = 6000, seed: int = 7, save: bool = True) -> dict[str, Any]:
    from sklearn.metrics import accuracy_score, f1_score
    from sklearn.model_selection import train_test_split
    from xgboost import XGBClassifier

    X, y = synthetic_dataset(n, seed)
    Xtr, Xte, ytr, yte = train_test_split(X, y, test_size=0.2, random_state=seed, stratify=y)
    model = XGBClassifier(
        n_estimators=250, max_depth=4, learning_rate=0.08, subsample=0.9, colsample_bytree=0.9,
        objective="multi:softprob", num_class=3, eval_metric="mlogloss", random_state=seed, n_jobs=2,
    )
    model.fit(Xtr, ytr)
    pred = model.predict(Xte)
    lo, hi = np.quantile(latent_risk_score(X), [0.33, 0.70])
    meta = {
        "features": FEATURES,
        "labels": LABELS,
        "accuracy": round(float(accuracy_score(yte, pred)), 4),
        "f1_macro": round(float(f1_score(yte, pred, average="macro")), 4),
        "n_samples": n,
        "thresholds": [float(lo), float(hi)],
        "feature_importance": {f: round(float(v), 4) for f, v in zip(FEATURES, model.feature_importances_)},
    }
    if save:
        ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
        model.save_model(str(MODEL_PATH))
        META_PATH.write_text(json.dumps(meta, indent=2))
    return {"model": model, "meta": meta}


def _load():
    global _model, _meta
    with _lock:
        if _model is not None:
            return _model
        try:
            from xgboost import XGBClassifier

            if MODEL_PATH.exists():
                m = XGBClassifier()
                m.load_model(str(MODEL_PATH))
                _model = m
                _meta = json.loads(META_PATH.read_text()) if META_PATH.exists() else {}
            else:
                log.info("Risk model artifact missing, training in-process")
                res = train_model(save=True)
                _model, _meta = res["model"], res["meta"]
        except Exception as exc:  # xgboost missing or broken artifact
            log.warning("XGBoost unavailable (%s); using rule-based risk scoring", exc)
            _model = False
        return _model


def build_features(answers: dict[str, Any], snapshot: Any) -> np.ndarray:
    income = getattr(snapshot, "monthly_income", 0) or 0
    essentials = getattr(snapshot, "monthly_essentials", 0) or 0
    ef = (getattr(snapshot, "liquid_savings", 0) or 0) / essentials if essentials > 0 else 3.0
    dti = (getattr(snapshot, "monthly_emi", 0) or 0) / income if income > 0 else 0.0
    return np.array(
        [[
            getattr(snapshot, "age", 30), income * 12 / 1e5, getattr(snapshot, "dependents", 0), min(ef, 24), min(dti, 0.8),
            answers.get("horizon", 2), answers.get("loss_reaction", 2), answers.get("knowledge", 2),
            answers.get("income_stability", 3), answers.get("experience", 2), answers.get("goal_priority", 2),
        ]],
        dtype=float,
    )


def assess_risk(answers: dict[str, Any], snapshot: Any) -> dict[str, Any]:
    X = build_features(answers, snapshot)
    model = _load()
    if model:
        proba = model.predict_proba(X)[0]
        method = "xgboost"
        importance = _meta.get("feature_importance") or {f: float(v) for f, v in zip(FEATURES, model.feature_importances_)}
    else:
        z = latent_risk_score(X)[0]
        Xs, _ = synthetic_dataset(2000)
        lo, hi = np.quantile(latent_risk_score(Xs), [0.33, 0.70])
        logits = 2.5 * np.array([lo - z, -abs(z - (lo + hi) / 2) + (hi - lo) / 2, z - hi])
        proba = np.exp(logits) / np.exp(logits).sum()
        method = "rules"
        importance = {f: 1 / len(FEATURES) for f in FEATURES}

    idx = int(np.argmax(proba))
    label = LABELS[idx]
    # continuous 0-100 risk score: expectation over classes
    risk_score = float(np.dot(proba, [15, 50, 85]))

    # local explanation: importance * standardised deviation from population mean
    pop_mean = np.array([43, 12, 2, 4, 0.25, 2.5, 2.5, 2.5, 2.5, 2.5, 2.5])
    pop_std = np.array([13, 9, 1.4, 3.5, 0.15, 1.1, 1.1, 1.1, 1.1, 1.1, 1.1])
    direction = np.array([-1, 1, -1, 1, -1, 1, 1, 1, 1, 1, 1])
    dev = (X[0] - pop_mean) / pop_std * direction
    drivers = sorted(
        [
            {"feature": f, "label": FEATURE_LABELS[f], "importance": round(float(importance.get(f, 0)), 4),
             "effect": round(float(importance.get(f, 0) * dev[i]), 4), "value": round(float(X[0][i]), 2)}
            for i, f in enumerate(FEATURES)
        ],
        key=lambda d: abs(d["effect"]),
        reverse=True,
    )

    allocation = _personalise_allocation(label, int(X[0][0]))
    exp_ret, vol = EXPECTED_RETURN[label]
    return {
        "profile": label,
        "risk_score": round(risk_score, 1),
        "confidence": round(float(proba[idx]), 4),
        "probabilities": {l: round(float(p), 4) for l, p in zip(LABELS, proba)},
        "allocation": allocation,
        "expected_return_pct": exp_ret,
        "expected_volatility_pct": vol,
        "drivers": drivers,
        "method": method,
        "model_accuracy": _meta.get("accuracy"),
        "rationale": _rationale(label, drivers[:3]),
    }


def _personalise_allocation(label: str, age: int) -> list[dict[str, Any]]:
    base = [dict(a) for a in ALLOCATIONS[label]]
    # glide path: shave equity by 0.3% per year above 40 into debt
    shift = int(max(age - 40, 0) * 0.3)
    if shift:
        for a in base:
            if a["asset"].startswith("Equity"):
                a["pct"] -= shift
            if a["asset"].startswith("Debt"):
                a["pct"] += shift
    return base


def _rationale(label: str, top: list[dict[str, Any]]) -> list[str]:
    lines = {
        "Conservative": "Capital protection first: keep most money in PPF/EPF, debt funds and FDs, with a small equity sleeve for inflation-beating growth.",
        "Moderate": "A balanced core of index and flexi-cap funds with debt and gold as shock absorbers. Rebalance yearly.",
        "Aggressive": "Long horizon and high loss tolerance: equity-heavy, including mid and small caps. Expect 25-35% drawdowns along the way.",
    }
    out = [lines[label]]
    for d in top:
        out.append(f"{d['label']} {'raises' if d['effect'] > 0 else 'lowers'} your risk capacity (value: {d['value']}).")
    return out
