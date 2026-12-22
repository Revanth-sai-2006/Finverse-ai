from datetime import date, timedelta

import numpy as np
import pandas as pd
import pytest

from app.core.formatting import format_compact_inr, format_inr
from app.ml.anomaly import detect_anomalies
from app.ml.features import FinancialSnapshot, build_snapshot, monthly_aggregates
from app.ml.forecast import forecast_wealth
from app.ml.goals import goal_feasibility, required_monthly
from app.ml.health_score import BASE_VALUE, compute_health_score
from app.ml.risk_model import assess_risk
from app.ml.whatif import SimParams, run_simulation, simulate_scenario
from app.services.csv_import import parse_csv

PROFILE = {"cash_savings": 650000, "investments_value": 1400000, "other_assets": 300000, "debt_outstanding": 340000, "age": 27}


def test_inr_formatting():
    assert format_inr(1234567) == "₹12,34,567"
    assert format_inr(999) == "₹999"
    assert format_inr(-150000) == "-₹1,50,000"
    assert format_compact_inr(12500000) == "₹1.25 Cr"
    assert format_compact_inr(450000) == "₹4.50 L"


def test_monthly_aggregates(demo_df):
    agg = monthly_aggregates(demo_df)
    assert 23 <= len(agg) <= 25
    assert (agg["income"] > 0).all()
    np.testing.assert_allclose(agg["net_flow"], agg["income"] - agg["expense"] - agg["investment"])


def test_health_score_is_exactly_decomposable(demo_df):
    snap = build_snapshot(PROFILE, demo_df, [])
    res = compute_health_score(snap)
    assert 0 <= res["score"] <= 100
    assert len(res["factors"]) == 6
    assert sum(f["weight"] for f in res["factors"]) == pytest.approx(1.0)
    assert BASE_VALUE + sum(f["contribution"] for f in res["factors"]) == pytest.approx(res["score"], abs=0.1)


def test_health_score_rewards_better_finances():
    weak = FinancialSnapshot(monthly_income=50000, monthly_expenses=49000, monthly_essentials=35000, monthly_emi=20000, liquid_savings=10000, expense_volatility=0.5)
    strong = FinancialSnapshot(monthly_income=150000, monthly_expenses=70000, monthly_essentials=45000, monthly_emi=5000, monthly_investment=35000, liquid_savings=400000, expense_volatility=0.05)
    assert compute_health_score(strong)["score"] > compute_health_score(weak)["score"] + 30


def test_anomaly_detection_finds_injected_outliers(demo_df):
    res = detect_anomalies(demo_df)
    flagged = demo_df.set_index("id").loc[res[res["is_anomaly"]]["id"]]
    merchants = set(flagged["merchant"])
    for m in ("Croma Electronics", "QuickCash Loans", "The Leela Palace"):
        assert m in merchants
    # precision: should not flag more than ~2% of expense rows
    assert res["is_anomaly"].sum() <= 0.02 * len(res)
    assert res[res["is_anomaly"]]["anomaly_reason"].str.len().min() > 10


def test_whatif_job_loss_and_sip():
    s = FinancialSnapshot(monthly_income=120000, monthly_expenses=70000, monthly_emi=10000, monthly_investment=20000, liquid_savings=300000, investments_value=500000, debt=300000)
    base = run_simulation(s, SimParams(years=10))
    loss = run_simulation(s, SimParams(years=10, job_loss_months=6))
    more_sip = run_simulation(s, SimParams(years=10, sip_change=10000))
    assert loss["final_net_worth"] < base["final_net_worth"]
    assert more_sip["final_investments"] > base["final_investments"]
    assert len(base["monthly"]) == 120
    res = simulate_scenario(s, SimParams(years=5, new_emi=15000, new_emi_months=36))
    assert res["delta"] < 0 and res["insights"]


def test_whatif_deterministic():
    s = FinancialSnapshot(monthly_income=100000, monthly_expenses=60000, liquid_savings=100000)
    a = run_simulation(s, SimParams(years=3))
    b = run_simulation(s, SimParams(years=3))
    assert a["final_net_worth"] == b["final_net_worth"]


def test_risk_classifier():
    s = FinancialSnapshot(monthly_income=150000, monthly_essentials=50000, liquid_savings=500000, age=26)
    bold = assess_risk({"horizon": 4, "loss_reaction": 4, "knowledge": 4, "income_stability": 4, "experience": 4, "goal_priority": 4}, s)
    timid = assess_risk({"horizon": 1, "loss_reaction": 1, "knowledge": 1, "income_stability": 1, "experience": 1, "goal_priority": 1}, FinancialSnapshot(monthly_income=40000, monthly_essentials=35000, liquid_savings=20000, age=58, dependents=3, monthly_emi=15000))
    assert bold["profile"] == "Aggressive"
    assert timid["profile"] == "Conservative"
    assert sum(a["pct"] for a in bold["allocation"]) == 100
    assert sum(bold["probabilities"].values()) == pytest.approx(1.0, abs=1e-3)


def test_forecast_statistical_bands(demo_df):
    snap = build_snapshot(PROFILE, demo_df, [])
    res = forecast_wealth(snap, years=20, method="statistical", n_paths=200)
    assert res["method"] == "statistical"
    assert len(res["years"]) == 20
    for y in res["years"]:
        assert y["p10"] <= y["p50"] <= y["p90"]
    assert res["years"][-1]["p50"] > res["start_net_worth"]


def test_forecast_lstm_if_available(demo_df):
    from app.core.config import settings
    from app.ml import forecast

    if not forecast.LSTM_PATH.exists():
        pytest.skip("LSTM artifact not trained")
    try:
        import tensorflow  # noqa: F401
    except ImportError:
        pytest.skip("TensorFlow not installed")
    settings.FORECAST_USE_LSTM = True
    forecast._lstm = None
    snap = build_snapshot(PROFILE, demo_df, [])
    res = forecast_wealth(snap, years=5, method="lstm", n_paths=100)
    assert res["method"] == "lstm"
    assert len(res["near_term_flows"]) == 12


def test_goal_feasibility():
    soon = date.today() + timedelta(days=365 * 2)
    easy = goal_feasibility({"target_amount": 100000, "current_amount": 50000, "monthly_contribution": 5000, "target_date": soon})
    hard = goal_feasibility({"target_amount": 5000000, "current_amount": 0, "monthly_contribution": 2000, "target_date": soon})
    assert easy["feasibility"] > 0.9 and easy["status"] == "on_track"
    assert hard["feasibility"] < 0.05 and hard["status"] == "off_track"
    assert required_monthly(120000, 0, 12, 0.0) == pytest.approx(10000)


def test_csv_parser_bank_format():
    csv_text = "Txn Date,Narration,Withdrawal Amt,Deposit Amt\n05/09/2026,UPI-SWIGGY-ORDER,450.00,\n01/09/2026,SALARY ACME,,150000\n"
    rows, errors = parse_csv(csv_text)
    assert not errors and len(rows) == 2
    assert rows[0]["category"] == "Food & Dining" and rows[0]["type"] == "expense"
    assert rows[1]["type"] == "income" and rows[1]["amount"] == 150000
