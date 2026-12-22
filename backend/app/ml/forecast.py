"""Financial Time Machine: long-horizon wealth forecasting.

Pipeline
1. Near-term cash-flow model: a TensorFlow/Keras LSTM (trained by
   ``app/ml/training/train_lstm.py``) predicts the next 12 months of the user's
   net cash flow, normalised by income, from the last 12 months plus month-of-year
   seasonality features. If TensorFlow or the artifact is unavailable we fall back
   to a statistical model (seasonal mean + damped trend).
2. Long-horizon extrapolation: income grows with salary growth, expenses with
   inflation.
3. Monte Carlo (lognormal monthly market returns, flow noise) produces
   P10 / P50 / P90 confidence bands and milestone timing.
"""
from __future__ import annotations

import json
import logging
import threading
from pathlib import Path
from typing import Any

import numpy as np

from app.core.config import settings
from app.core.formatting import format_compact_inr
from app.ml.features import FinancialSnapshot
from app.ml.risk_model import EXPECTED_RETURN

log = logging.getLogger("finverse.forecast")

ARTIFACT_DIR = Path(__file__).parent / "artifacts"
LSTM_PATH = ARTIFACT_DIR / "lstm_forecast.keras"
LSTM_META = ARTIFACT_DIR / "lstm_forecast_meta.json"
WINDOW = 12

_lock = threading.Lock()
_lstm = None  # None = not tried, False = unavailable


def _load_lstm(block: bool = True):
    """Load the Keras model once. With block=False, returns False immediately while
    another thread (the startup warm-up) is still importing TensorFlow, so requests
    fall back to the statistical model instead of waiting."""
    global _lstm
    if _lstm is not None:
        return _lstm
    if not _lock.acquire(blocking=block):
        return False
    try:
        return _load_lstm_locked()
    finally:
        _lock.release()


def lstm_ready() -> bool:
    return bool(_lstm)


def _load_lstm_locked():
    global _lstm
    if _lstm is not None:
        return _lstm
    if not settings.FORECAST_USE_LSTM or not LSTM_PATH.exists():
        _lstm = False
        return _lstm
    try:
        import os

        os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "3")
        import tensorflow as tf  # heavy, lazy

        _lstm = tf.keras.models.load_model(str(LSTM_PATH), compile=False)
        log.info("LSTM forecast model loaded")
    except Exception as exc:
        log.warning("LSTM unavailable (%s); using statistical forecaster", exc)
        _lstm = False
    return _lstm


def lstm_available() -> bool:
    return bool(_load_lstm())


def _month_features(month_numbers: np.ndarray) -> np.ndarray:
    ang = 2 * np.pi * (month_numbers - 1) / 12.0
    return np.column_stack([np.sin(ang), np.cos(ang)])


def _statistical_flow(ratios: np.ndarray, months: np.ndarray, horizon: int) -> np.ndarray:
    """Seasonal-mean + damped-trend forecast of flow/income ratios."""
    base = float(np.mean(ratios[-6:])) if len(ratios) else 0.2
    seasonal = {}
    overall = float(np.mean(ratios)) if len(ratios) else base
    for m in range(1, 13):
        vals = ratios[months == m]
        seasonal[m] = float(np.mean(vals) - overall) if len(vals) else 0.0
    trend = 0.0
    if len(ratios) >= 6:
        trend = float(np.polyfit(np.arange(len(ratios)), ratios, 1)[0])
    last_m = int(months[-1]) if len(months) else 1
    out = []
    for h in range(1, horizon + 1):
        m = (last_m + h - 1) % 12 + 1
        out.append(base + seasonal[m] * 0.8 + trend * h * (0.9**h))
    return np.array(out)


def forecast_flow_ratios(series: list[dict[str, Any]], horizon: int = 12, method: str = "auto") -> tuple[np.ndarray, str]:
    if not series:
        return np.full(horizon, 0.2), "statistical"
    income = np.array([max(p["income"], 1.0) for p in series])
    scale = float(np.median(income[income > 1])) if np.any(income > 1) else 1.0
    ratios = np.clip(np.array([p["net_flow"] for p in series]) / scale, -2, 2)
    months = np.array([int(str(p["month"])[-2:]) for p in series])

    model = _load_lstm(block=(method == "lstm")) if method in ("auto", "lstm") else False
    if model and len(ratios) >= WINDOW:
        try:
            hist_r = list(ratios[-WINDOW:])
            hist_m = list(months[-WINDOW:])
            preds = []
            for _ in range(horizon):
                feats = np.column_stack([np.array(hist_r[-WINDOW:]), _month_features(np.array(hist_m[-WINDOW:]))])
                y = float(model(feats[None, :, :].astype("float32"), training=False).numpy()[0, 0])
                y = float(np.clip(y, -1.5, 1.5))
                preds.append(y)
                hist_r.append(y)
                hist_m.append(hist_m[-1] % 12 + 1)
            return np.array(preds), "lstm"
        except Exception as exc:  # pragma: no cover
            log.warning("LSTM inference failed: %s", exc)
    return _statistical_flow(ratios, months, horizon), "statistical"


def forecast_wealth(
    s: FinancialSnapshot,
    years: int = 30,
    method: str = "auto",
    n_paths: int | None = None,
    goals: list[dict[str, Any]] | None = None,
    seed: int = 42,
) -> dict[str, Any]:
    n_paths = n_paths or settings.MONTE_CARLO_PATHS
    months = years * 12
    rng = np.random.default_rng(seed)

    near_ratios, used = forecast_flow_ratios(s.monthly_series, 12, method)
    income0 = max(s.monthly_income, 1.0)
    # LSTM predicts total net flow (after SIP); add back SIP since it's invested, not lost
    base_flow = near_ratios * income0 + s.monthly_investment

    growth, infl = s.salary_growth_pct / 100.0, 0.06
    exp0 = s.monthly_expenses
    # career growth tapers: full salary growth for 10 years, then glides to 5% by year 20
    income_index = np.ones(years + 1)
    for y in range(1, years + 1):
        g_y = growth if y <= 10 else max(0.05, growth - (growth - 0.05) * min((y - 10) / 10, 1))
        income_index[y] = income_index[y - 1] * (1 + g_y)
    flows = np.empty(months)
    for m in range(months):
        y = m // 12
        if m < 12:
            flows[m] = base_flow[m]
        else:
            seasonal_adj = base_flow[m % 12] - base_flow.mean()
            flows[m] = income0 * income_index[y] - exp0 * (1 + infl) ** y + seasonal_adj

    hist_flows = np.array([p["net_flow"] + p["investment"] for p in s.monthly_series]) if s.monthly_series else np.array([0.0])
    flow_noise_sd = float(np.std(hist_flows[-12:])) if len(hist_flows) > 2 else 0.1 * income0

    profile = s.risk_profile if s.risk_profile in EXPECTED_RETURN else "Moderate"
    mu, sigma = (x / 100 for x in EXPECTED_RETURN[profile])
    m_mu = np.log(1 + mu) / 12 - 0.5 * (sigma**2) / 12
    m_sd = sigma / np.sqrt(12)

    start = s.net_worth
    returns = np.exp(rng.normal(m_mu, m_sd, (n_paths, months)))
    noise = rng.normal(0, flow_noise_sd * 0.6, (n_paths, months)) * np.exp(-np.arange(months) / 240)  # shrinking idiosyncratic noise
    wealth = np.empty((n_paths, months))
    w = np.full(n_paths, start, dtype=float)
    for m in range(months):
        w = w * returns[:, m] + flows[m] + noise[:, m]
        wealth[:, m] = w

    # deterministic median-return path for reference
    det = np.empty(months)
    dw = start
    for m in range(months):
        dw = dw * (1 + mu) ** (1 / 12) + flows[m]
        det[m] = dw

    yearly = []
    for y in range(1, years + 1):
        col = wealth[:, y * 12 - 1]
        p10, p50, p90 = np.percentile(col, [10, 50, 90])
        yearly.append(
            {
                "year": y,
                "age": s.age + y,
                "p10": round(float(p10), 0),
                "p50": round(float(p50), 0),
                "p90": round(float(p90), 0),
                "expected": round(float(det[y * 12 - 1]), 0),
                "p50_real": round(float(p50 / (1 + infl) ** y), 0),  # in today's rupees
                "contributions": round(float(start + flows[: y * 12].sum()), 0),
            }
        )

    median_path = np.percentile(wealth, 50, axis=0)
    milestones = []
    for label, amt in [("₹10 Lakh", 1e6), ("₹25 Lakh", 2.5e6), ("₹50 Lakh", 5e6), ("₹1 Crore", 1e7), ("₹2 Crore", 2e7), ("₹5 Crore", 5e7), ("₹10 Crore", 1e8)]:
        if start >= amt:
            continue
        hit = np.argmax(median_path >= amt) if np.any(median_path >= amt) else None
        if hit is not None:
            milestones.append({"label": f"{label} net worth", "amount": amt, "month": int(hit + 1), "year": round((hit + 1) / 12, 1), "age": s.age + int((hit + 1) // 12), "type": "wealth"})
    fire_corpus = s.monthly_expenses * 12 * 25 * (1.06 ** 15)  # rough FIRE corpus at ~15y inflation
    if np.any(median_path >= fire_corpus):
        hit = int(np.argmax(median_path >= fire_corpus))
        milestones.append({"label": "Financial independence (25x expenses)", "amount": round(fire_corpus, 0), "month": hit + 1, "year": round((hit + 1) / 12, 1), "age": s.age + (hit + 1) // 12, "type": "fire"})
    for g in goals or []:
        from datetime import date

        td = g["target_date"] if not isinstance(g["target_date"], str) else date.fromisoformat(g["target_date"])
        months_to = max((td.year - date.today().year) * 12 + td.month - date.today().month, 1)
        if months_to <= months:
            milestones.append({"label": g["name"], "amount": float(g["target_amount"]), "month": months_to, "year": round(months_to / 12, 1), "age": s.age + months_to // 12, "type": "goal"})
    milestones.sort(key=lambda x: x["month"])

    final = yearly[-1]
    return {
        "method": used,
        "model": "LSTM (TensorFlow) + Monte Carlo" if used == "lstm" else "Seasonal trend + Monte Carlo",
        "years": yearly,
        "milestones": milestones,
        "near_term_flows": [round(float(x), 0) for x in base_flow],
        "start_net_worth": round(float(start), 0),
        "assumptions": {
            "risk_profile": profile,
            "expected_return_pct": round(mu * 100, 2),
            "volatility_pct": round(sigma * 100, 2),
            "salary_growth_pct": s.salary_growth_pct,
            "inflation_pct": 6.0,
            "paths": n_paths,
        },
        "summary": (
            f"In {years} years your median projected net worth is {format_compact_inr(final['p50'])} "
            f"(80% range {format_compact_inr(final['p10'])} – {format_compact_inr(final['p90'])})."
        ),
    }


def lstm_meta() -> dict[str, Any]:
    return json.loads(LSTM_META.read_text()) if LSTM_META.exists() else {}
