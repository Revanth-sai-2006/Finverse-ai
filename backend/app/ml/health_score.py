"""Explainable Financial Health Score (0-100).

The score is an additive model, so it is exactly decomposable (like SHAP values for a
linear model):

    score = BASE_VALUE + sum_i contribution_i
    contribution_i = weight_i * 100 * (s_i - 0.5)

where s_i in [0, 1] is the normalised sub-score of factor i and 0.5 is the
"average household" reference point, so BASE_VALUE = 50.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Callable

import numpy as np

from app.core.formatting import format_compact_inr
from app.ml.features import FinancialSnapshot

BASE_VALUE = 50.0


@dataclass(frozen=True)
class Factor:
    key: str
    label: str
    weight: float
    target: str
    description: str


FACTORS: list[Factor] = [
    Factor("savings_rate", "Savings rate", 0.25, "≥ 30% of income", "Share of take-home pay left after all spending (investments count as savings)."),
    Factor("emergency_fund", "Emergency fund", 0.20, "≥ 6 months of essentials", "Months your liquid savings can cover essential expenses."),
    Factor("debt_to_income", "Debt-to-income", 0.20, "EMIs ≤ 15% of income", "Share of monthly income going to loan EMIs."),
    Factor("investment_ratio", "Investment ratio", 0.15, "≥ 20% of income invested", "Monthly SIP / stocks / PPF as a share of income."),
    Factor("expense_volatility", "Expense stability", 0.10, "Monthly variation ≤ 10%", "How predictable your monthly spending is (lower volatility is better)."),
    Factor("goal_progress", "Goal progress", 0.10, "On track for goals", "Average progress across your active financial goals."),
]


def _clip(x: float) -> float:
    return float(np.clip(x, 0.0, 1.0))


def factor_values(s: FinancialSnapshot) -> dict[str, tuple[float, float, str]]:
    """Return {key: (raw_value, sub_score_0_1, display_value)}."""
    income = max(s.monthly_income, 1.0)
    savings_rate = s.savings_rate
    ef_months = s.liquid_savings / max(s.monthly_essentials, 1.0) if s.monthly_essentials > 0 else (12.0 if s.liquid_savings > 0 else 0.0)
    dti = s.monthly_emi / income
    inv_ratio = s.monthly_investment / income
    vol = s.expense_volatility
    gp = s.goal_progress if s.goals_count else 0.5  # neutral when no goals

    return {
        "savings_rate": (savings_rate, _clip(savings_rate / 0.30), f"{savings_rate * 100:.1f}%"),
        "emergency_fund": (ef_months, _clip(ef_months / 6.0), f"{ef_months:.1f} months"),
        "debt_to_income": (dti, _clip(1.0 - max(dti - 0.15, 0) / 0.35) if dti > 0.15 else 1.0, f"{dti * 100:.1f}%"),
        "investment_ratio": (inv_ratio, _clip(inv_ratio / 0.20), f"{inv_ratio * 100:.1f}%"),
        "expense_volatility": (vol, _clip(1.0 - max(vol - 0.10, 0) / 0.40), f"{vol * 100:.1f}%"),
        "goal_progress": (gp, _clip(gp), f"{gp * 100:.0f}%" if s.goals_count else "No goals yet"),
    }


def grade_for(score: float) -> tuple[str, str]:
    if score >= 80:
        return "Excellent", "A"
    if score >= 65:
        return "Good", "B"
    if score >= 50:
        return "Fair", "C"
    if score >= 35:
        return "Needs attention", "D"
    return "Critical", "E"


_TIPS: dict[str, Callable[[FinancialSnapshot, float], str]] = {
    "savings_rate": lambda s, v: f"Your savings rate is {v * 100:.0f}%. Trimming discretionary spend (dining, shopping) by {format_compact_inr(s.monthly_income * 0.05)} a month lifts it 5 points.",
    "emergency_fund": lambda s, v: f"You have {v:.1f} months of essentials saved. Park {format_compact_inr(max(6 * s.monthly_essentials - s.liquid_savings, 0))} more in a liquid fund or sweep FD to reach 6 months.",
    "debt_to_income": lambda s, v: f"EMIs take {v * 100:.0f}% of income. Prepay the highest-interest loan first (credit card > personal > car > home) to bring this under 15%.",
    "investment_ratio": lambda s, v: f"You invest {v * 100:.0f}% of income. Raising your SIP by {format_compact_inr(max(0.2 * s.monthly_income - s.monthly_investment, 0))} gets you to the 20% benchmark; a 10% yearly step-up compounds powerfully.",
    "expense_volatility": lambda s, v: f"Spending swings {v * 100:.0f}% month to month. A fixed monthly budget plus a festival/travel sinking fund smooths this out.",
    "goal_progress": lambda s, v: "Set up dedicated SIPs per goal so progress is automatic. Goals with a monthly auto-debit are about 2x more likely to be met.",
}


def compute_health_score(s: FinancialSnapshot) -> dict:
    values = factor_values(s)
    factors = []
    total = BASE_VALUE
    for f in FACTORS:
        raw, sub, disp = values[f.key]
        contribution = f.weight * 100 * (sub - 0.5)
        points = f.weight * 100 * sub
        total += contribution
        factors.append(
            {
                "key": f.key,
                "label": f.label,
                "weight": f.weight,
                "value": round(float(raw), 4),
                "display_value": disp,
                "target": f.target,
                "score": round(sub, 4),
                "points": round(points, 2),
                "max_points": round(f.weight * 100, 2),
                "contribution": round(contribution, 2),
                "impact": "positive" if contribution >= 0 else "negative",
                "description": f.description,
            }
        )
    score = float(np.clip(total, 0, 100))
    label, grade = grade_for(score)
    weakest = sorted(factors, key=lambda x: x["score"])[:3]
    tips = [
        {"factor": w["label"], "text": _TIPS[w["key"]](s, values[w["key"]][0]), "potential_gain": round(w["max_points"] - w["points"], 1)}
        for w in weakest
        if w["score"] < 0.95
    ]
    return {
        "score": round(score, 1),
        "grade": grade,
        "label": label,
        "base_value": BASE_VALUE,
        "factors": factors,
        "tips": tips,
        "summary": _summary(score, factors),
    }


def _summary(score: float, factors: list[dict]) -> str:
    best = max(factors, key=lambda x: x["contribution"])
    worst = min(factors, key=lambda x: x["contribution"])
    return (
        f"Your financial health is {grade_for(score)[0].lower()} at {score:.0f}/100. "
        f"{best['label']} adds the most ({best['contribution']:+.1f} pts) while "
        f"{worst['label'].lower()} holds you back ({worst['contribution']:+.1f} pts)."
    )
