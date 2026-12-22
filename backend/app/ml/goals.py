"""Goal feasibility via Monte Carlo simulation of monthly contributions."""
from __future__ import annotations

from datetime import date
from typing import Any

import numpy as np


def _horizon_params(months: int) -> tuple[float, float]:
    """Asset mix by horizon → (expected annual return, volatility)."""
    if months <= 36:
        return 0.072, 0.04  # debt / liquid funds
    if months <= 84:
        return 0.10, 0.10  # hybrid
    return 0.12, 0.15  # equity


def months_between(start: date, end: date) -> int:
    return max((end.year - start.year) * 12 + (end.month - start.month), 0)


def required_monthly(target: float, current: float, months: int, annual_return: float) -> float:
    if months <= 0:
        return max(target - current, 0.0)
    r = (1 + annual_return) ** (1 / 12) - 1
    fv_current = current * (1 + r) ** months
    gap = target - fv_current
    if gap <= 0:
        return 0.0
    return gap * r / ((1 + r) ** months - 1) if r > 0 else gap / months


def goal_feasibility(goal: dict[str, Any], today: date | None = None, n_paths: int = 2000, seed: int = 3) -> dict[str, Any]:
    today = today or date.today()
    td = goal["target_date"]
    if isinstance(td, str):
        td = date.fromisoformat(td)
    months = months_between(today, td)
    target, current = float(goal["target_amount"]), float(goal.get("current_amount") or 0)
    contrib = float(goal.get("monthly_contribution") or 0)
    mu, sigma = _horizon_params(months)
    req = required_monthly(target, current, months, mu)

    if months == 0:
        prob = 1.0 if current >= target else 0.0
        projected = current
    else:
        rng = np.random.default_rng(seed + int(target) % 997)
        m_mu = np.log(1 + mu) / 12 - 0.5 * sigma**2 / 12
        rets = np.exp(rng.normal(m_mu, sigma / np.sqrt(12), (n_paths, months)))
        w = np.full(n_paths, current)
        for m in range(months):
            w = w * rets[:, m] + contrib
        prob = float(np.mean(w >= target))
        projected = float(np.median(w))

    status = "on_track" if prob >= 0.7 else ("at_risk" if prob >= 0.4 else "off_track")
    return {
        "progress": round(min(current / target, 1.0), 4) if target else 0.0,
        "months_left": months,
        "required_monthly": round(req, 0),
        "feasibility": round(prob, 4),
        "status": status,
        "projected_amount": round(projected, 0),
        "assumed_return_pct": round(mu * 100, 1),
    }
