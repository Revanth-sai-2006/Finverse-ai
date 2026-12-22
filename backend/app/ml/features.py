"""Feature engineering shared by all ML modules.

Everything here is pure (no DB access) so models can be unit-tested with plain data.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass, field
from datetime import date
from typing import Any, Iterable

import numpy as np
import pandas as pd

ESSENTIAL_CATEGORIES = {
    "Rent", "Groceries", "Utilities", "Mobile & Internet", "EMI", "Insurance",
    "Health", "Education", "Transport", "Fuel",
}


@dataclass
class FinancialSnapshot:
    monthly_income: float = 0.0
    monthly_expenses: float = 0.0  # all non-investment outflows (incl. rent + EMI)
    monthly_essentials: float = 0.0
    monthly_emi: float = 0.0
    monthly_investment: float = 0.0  # SIP / stocks / PPF
    liquid_savings: float = 0.0
    investments_value: float = 0.0
    other_assets: float = 0.0
    debt: float = 0.0
    expense_volatility: float = 0.0  # coefficient of variation of monthly expenses
    goal_progress: float = 0.0  # 0..1 average progress
    goals_count: int = 0
    age: int = 28
    dependents: int = 0
    salary_growth_pct: float = 8.0
    risk_profile: str = "Moderate"
    months_of_data: int = 0
    categories: dict[str, float] = field(default_factory=dict)  # avg monthly spend by category
    monthly_series: list[dict[str, Any]] = field(default_factory=list)

    @property
    def net_worth(self) -> float:
        return self.liquid_savings + self.investments_value + self.other_assets - self.debt

    @property
    def monthly_surplus(self) -> float:
        return self.monthly_income - self.monthly_expenses - self.monthly_investment

    @property
    def savings_rate(self) -> float:
        if self.monthly_income <= 0:
            return 0.0
        return (self.monthly_income - self.monthly_expenses) / self.monthly_income

    def to_dict(self) -> dict[str, Any]:
        d = asdict(self)
        d["net_worth"] = self.net_worth
        d["monthly_surplus"] = self.monthly_surplus
        d["savings_rate"] = self.savings_rate
        return d


def transactions_to_df(rows: Iterable[Any]) -> pd.DataFrame:
    """Accept ORM objects or dicts and return a normalised DataFrame."""
    records = []
    for r in rows:
        get = (lambda k, r=r: r.get(k)) if isinstance(r, dict) else (lambda k, r=r: getattr(r, k, None))
        records.append(
            {
                "id": get("id"),
                "date": pd.to_datetime(get("date")),
                "amount": float(get("amount") or 0),
                "type": get("type") or "expense",
                "category": get("category") or "Others",
                "merchant": get("merchant") or "",
                "payment_method": get("payment_method") or "UPI",
            }
        )
    df = pd.DataFrame(records, columns=["id", "date", "amount", "type", "category", "merchant", "payment_method"])
    if not df.empty:
        df["month"] = df["date"].dt.to_period("M")
    else:
        df["month"] = pd.Series(dtype="period[M]")
    return df


def monthly_aggregates(df: pd.DataFrame) -> pd.DataFrame:
    """Per-month income / expense / investment / EMI / net flow."""
    cols = ["month", "income", "expense", "investment", "emi", "net_flow"]
    if df.empty:
        return pd.DataFrame(columns=cols)
    piv = df.pivot_table(index="month", columns="type", values="amount", aggfunc="sum", fill_value=0.0)
    for c in ("income", "expense", "investment"):
        if c not in piv:
            piv[c] = 0.0
    emi = df[df["category"] == "EMI"].groupby("month")["amount"].sum()
    piv["emi"] = emi.reindex(piv.index).fillna(0.0)
    # fill missing months
    full = pd.period_range(piv.index.min(), piv.index.max(), freq="M")
    piv = piv.reindex(full, fill_value=0.0)
    piv["net_flow"] = piv["income"] - piv["expense"] - piv["investment"]
    piv = piv.reset_index().rename(columns={"index": "month"})
    return piv[cols]


def _complete_months(agg: pd.DataFrame, today: date | None = None) -> pd.DataFrame:
    """Drop the current (partial) month so averages aren't skewed."""
    if agg.empty:
        return agg
    today = today or date.today()
    current = pd.Period(today, freq="M")
    out = agg[agg["month"] < current]
    return out if not out.empty else agg


def build_snapshot(
    profile: dict[str, Any] | None,
    df: pd.DataFrame,
    goals: list[dict[str, Any]] | None = None,
    lookback_months: int = 6,
    today: date | None = None,
) -> FinancialSnapshot:
    profile = profile or {}
    goals = goals or []
    agg = monthly_aggregates(df)
    complete = _complete_months(agg, today)
    recent = complete.tail(lookback_months)

    snap = FinancialSnapshot(
        liquid_savings=float(profile.get("cash_savings") or 0),
        investments_value=float(profile.get("investments_value") or 0),
        other_assets=float(profile.get("other_assets") or 0),
        debt=float(profile.get("debt_outstanding") or 0),
        age=int(profile.get("age") or 28),
        dependents=int(profile.get("dependents") or 0),
        salary_growth_pct=float(profile.get("salary_growth_pct") or 8.0),
        risk_profile=str(profile.get("risk_profile") or "Moderate"),
        months_of_data=int(len(complete)),
    )

    if not recent.empty:
        snap.monthly_income = float(recent["income"].mean())
        snap.monthly_expenses = float(recent["expense"].mean())
        snap.monthly_investment = float(recent["investment"].mean())
        snap.monthly_emi = float(recent["emi"].mean())
        exp_series = complete.tail(12)["expense"]
        mean = exp_series.mean()
        snap.expense_volatility = float(exp_series.std(ddof=0) / mean) if mean > 0 and len(exp_series) > 1 else 0.0
        months = set(recent["month"])
        rdf = df[df["month"].isin(months)]
        exp = rdf[rdf["type"] == "expense"]
        n = max(len(months), 1)
        snap.categories = {k: round(float(v) / n, 2) for k, v in exp.groupby("category")["amount"].sum().sort_values(ascending=False).items()}
        snap.monthly_essentials = float(exp[exp["category"].isin(ESSENTIAL_CATEGORIES)]["amount"].sum() / n)
        snap.monthly_series = [
            {
                "month": str(r.month),
                "income": round(float(r.income), 2),
                "expense": round(float(r.expense), 2),
                "investment": round(float(r.investment), 2),
                "emi": round(float(r.emi), 2),
                "net_flow": round(float(r.net_flow), 2),
            }
            for r in agg.itertuples()
        ]
    else:
        # Fall back to declared profile values (fresh users)
        snap.monthly_income = float(profile.get("monthly_income") or 0)
        snap.monthly_emi = float(profile.get("monthly_emi") or 0)
        snap.monthly_investment = float(profile.get("monthly_sip") or 0)
        snap.monthly_expenses = float(profile.get("monthly_expenses") or 0) + float(profile.get("monthly_rent") or 0) + snap.monthly_emi
        snap.monthly_essentials = float(profile.get("monthly_rent") or 0) + snap.monthly_emi + 0.5 * float(profile.get("monthly_expenses") or 0)

    if goals:
        progresses = [min(float(g["current_amount"]) / float(g["target_amount"]), 1.0) for g in goals if float(g["target_amount"]) > 0]
        snap.goal_progress = float(np.mean(progresses)) if progresses else 0.0
        snap.goals_count = len(goals)
    return snap
