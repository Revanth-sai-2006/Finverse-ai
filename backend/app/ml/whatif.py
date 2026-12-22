"""Deterministic What-If simulation engine.

Month-by-month cash-flow model with salary growth, inflation, market returns,
existing + new EMIs, SIP (with optional annual step-up), job-loss shock and
one-time expenses. Baseline and scenario use identical mechanics so the
difference is attributable only to the changed levers.
"""
from __future__ import annotations

from dataclasses import dataclass, replace
from typing import Any

from app.ml.features import FinancialSnapshot

CASH_RETURN_PCT = 3.5  # savings account / sweep FD
LOAN_RATE_PCT = 9.5  # assumed blended rate on existing debt
OVERDRAFT_RATE_PCT = 14.0  # cost of borrowing when cash + investments run out


@dataclass
class SimParams:
    years: int = 10
    salary_hike_pct: float = 0.0
    salary_growth_pct: float = 8.0
    new_emi: float = 0.0
    new_emi_months: int = 60
    sip_change: float = 0.0
    sip_step_up_pct: float = 0.0
    job_loss_months: int = 0
    job_loss_start_month: int = 6
    inflation_pct: float = 6.0
    market_return_pct: float = 11.0
    expense_change_pct: float = 0.0
    one_time_expense: float = 0.0
    one_time_expense_month: int = 1


def _monthly(rate_pct: float) -> float:
    return (1 + rate_pct / 100.0) ** (1 / 12) - 1


def run_simulation(s: FinancialSnapshot, p: SimParams) -> dict[str, Any]:
    months = p.years * 12
    income0 = s.monthly_income * (1 + p.salary_hike_pct / 100.0)
    living0 = max(s.monthly_expenses - s.monthly_emi, 0) * (1 + p.expense_change_pct / 100.0)
    sip0 = max(s.monthly_investment + p.sip_change, 0)

    cash = s.liquid_savings
    inv = s.investments_value
    other = s.other_assets
    debt = s.debt
    existing_emi = s.monthly_emi
    overdraft = 0.0

    r_inv, r_cash, r_loan, r_od = _monthly(p.market_return_pct), _monthly(CASH_RETURN_PCT), LOAN_RATE_PCT / 1200, OVERDRAFT_RATE_PCT / 1200
    total_invested = 0.0
    total_interest_paid = 0.0
    runway_breach_month = None
    series = []
    sip_paused_months = 0

    for m in range(1, months + 1):
        year_idx = (m - 1) // 12
        unemployed = p.job_loss_months > 0 and p.job_loss_start_month <= m < p.job_loss_start_month + p.job_loss_months
        income = 0.0 if unemployed else income0 * (1 + p.salary_growth_pct / 100.0) ** year_idx
        living = living0 * (1 + p.inflation_pct / 100.0) ** year_idx
        if unemployed:
            living *= 0.85  # households trim discretionary spend during a job loss

        # existing loan amortisation
        emi_paid = 0.0
        if debt > 0 and existing_emi > 0:
            interest = debt * r_loan
            emi_paid = min(existing_emi, debt + interest)
            debt = max(debt + interest - emi_paid, 0.0)
            total_interest_paid += interest
        elif existing_emi > 0 and s.debt <= 0:
            emi_paid = existing_emi  # EMI declared without principal info: pay as flat outflow
        new_emi = p.new_emi if (p.new_emi > 0 and m <= p.new_emi_months) else 0.0

        sip = sip0 * (1 + p.sip_step_up_pct / 100.0) ** year_idx
        one_time = p.one_time_expense if (p.one_time_expense > 0 and m == p.one_time_expense_month) else 0.0

        outflow_ex_sip = living + emi_paid + new_emi + one_time
        if unemployed and cash < outflow_ex_sip * 3:
            sip_paused_months += 1
            sip = 0.0

        surplus = income - outflow_ex_sip - sip
        cash += surplus
        inv += sip
        total_invested += sip

        # liquidity waterfall: cash -> investments -> overdraft
        if cash < 0:
            draw = min(-cash, inv)
            inv -= draw
            cash += draw
            if cash < 0:
                overdraft += -cash
                cash = 0.0
                if runway_breach_month is None:
                    runway_breach_month = m
        if overdraft > 0 and cash > 0:
            pay = min(cash, overdraft)
            overdraft -= pay
            cash -= pay

        # growth
        cash *= 1 + r_cash
        inv *= 1 + r_inv
        overdraft *= 1 + r_od
        other *= 1 + 0.05 / 12  # gold / property appreciation ~5% p.a.

        net_worth = cash + inv + other - debt - overdraft
        series.append(
            {
                "month": m,
                "year": round(m / 12, 2),
                "income": round(income, 2),
                "expenses": round(outflow_ex_sip, 2),
                "sip": round(sip, 2),
                "cash": round(cash, 2),
                "investments": round(inv, 2),
                "debt": round(debt + overdraft, 2),
                "net_worth": round(net_worth, 2),
            }
        )

    yearly = [pt for pt in series if pt["month"] % 12 == 0]
    final = series[-1]
    return {
        "monthly": series,
        "yearly": yearly,
        "final_net_worth": final["net_worth"],
        "final_investments": final["investments"],
        "total_invested": round(total_invested, 2),
        "interest_paid": round(total_interest_paid, 2),
        "runway_breach_month": runway_breach_month,
        "sip_paused_months": sip_paused_months,
        "emergency_runway_months": round(s.liquid_savings / max(living0 + existing_emi + p.new_emi, 1), 1),
    }


def simulate_scenario(s: FinancialSnapshot, scenario: SimParams) -> dict[str, Any]:
    baseline_params = SimParams(
        years=scenario.years,
        salary_growth_pct=scenario.salary_growth_pct,
        inflation_pct=scenario.inflation_pct,
        market_return_pct=scenario.market_return_pct,
    )
    base = run_simulation(s, baseline_params)
    scen = run_simulation(s, scenario)
    delta = scen["final_net_worth"] - base["final_net_worth"]
    pct = delta / abs(base["final_net_worth"]) * 100 if base["final_net_worth"] else 0.0

    series = [
        {"month": b["month"], "year": b["year"], "baseline": b["net_worth"], "scenario": sc["net_worth"]}
        for b, sc in zip(base["monthly"], scen["monthly"])
        if b["month"] % 3 == 0 or b["month"] == 1
    ]
    insights = _insights(s, scenario, base, scen, delta)
    return {
        "params": scenario.__dict__,
        "baseline": {k: v for k, v in base.items() if k != "monthly"},
        "scenario": {k: v for k, v in scen.items() if k != "monthly"},
        "series": series,
        "delta": round(delta, 2),
        "delta_pct": round(pct, 2),
        "insights": insights,
    }


def _insights(s, p: SimParams, base, scen, delta) -> list[str]:
    from app.core.formatting import format_compact_inr as f

    out = []
    direction = "more" if delta >= 0 else "less"
    out.append(f"In {p.years} years this scenario leaves you with {f(abs(delta))} {direction} net worth than your current path ({f(scen['final_net_worth'])} vs {f(base['final_net_worth'])}).")
    if p.job_loss_months:
        if scen["runway_breach_month"]:
            out.append(f"A {p.job_loss_months}-month job loss exhausts your savings and investments by month {scen['runway_breach_month']}. Build a bigger emergency fund.")
        else:
            out.append(f"Your buffers absorb a {p.job_loss_months}-month job loss without borrowing" + (f", though SIPs pause for {scen['sip_paused_months']} months." if scen["sip_paused_months"] else "."))
    if p.new_emi:
        out.append(f"The new EMI of {f(p.new_emi)}/month for {p.new_emi_months} months costs {f(p.new_emi * min(p.new_emi_months, p.years * 12))} in cash outflow over the period.")
    if p.sip_change > 0:
        out.append(f"Raising SIP by {f(p.sip_change)}/month adds about {f(scen['total_invested'] - base['total_invested'])} in contributions, compounding at {p.market_return_pct:.1f}%.")
    if p.salary_hike_pct:
        out.append(f"A {p.salary_hike_pct:.0f}% salary change shifts your monthly income to {f(s.monthly_income * (1 + p.salary_hike_pct / 100))}. Route at least half of a raise into SIPs to avoid lifestyle creep.")
    if p.inflation_pct >= 7:
        out.append(f"At {p.inflation_pct:.1f}% inflation, today's expenses double in about {72 / p.inflation_pct:.0f} years. Keep equity exposure to beat it.")
    return out


def params_from_request(req: dict[str, Any], s: FinancialSnapshot) -> SimParams:
    p = SimParams(**{k: v for k, v in req.items() if k in SimParams.__dataclass_fields__ and v is not None})
    if req.get("salary_growth_pct") is None:
        p = replace(p, salary_growth_pct=s.salary_growth_pct)
    return p
