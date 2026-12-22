"""Service layer: glue between DB rows, ML modules and API responses."""
from __future__ import annotations

from datetime import date, timedelta
from typing import Any

import pandas as pd
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.cache import cache, cached
from app.core.formatting import format_compact_inr as fc
from app.core.formatting import format_inr as fi
from app.ml import anomaly as anomaly_ml
from app.ml import assistant as assistant_ml
from app.ml import forecast as forecast_ml
from app.ml import goals as goals_ml
from app.ml import health_score as health_ml
from app.ml import risk_model
from app.ml import whatif as whatif_ml
from app.ml.features import FinancialSnapshot, build_snapshot, transactions_to_df
from app.models import Goal, Profile, RiskAssessment, Transaction, User

PROFILE_FIELDS = [
    "age", "city", "occupation", "dependents", "monthly_income", "monthly_expenses", "monthly_rent", "monthly_emi",
    "monthly_sip", "cash_savings", "investments_value", "other_assets", "debt_outstanding", "risk_appetite",
    "salary_growth_pct", "onboarded", "risk_answers", "preferences",
]


# ------------------------------------------------------------------ loaders
def get_or_create_profile(db: Session, user: User) -> Profile:
    prof = db.scalar(select(Profile).where(Profile.user_id == user.id))
    if not prof:
        prof = Profile(user_id=user.id, risk_answers={}, preferences={})
        db.add(prof)
        db.commit()
        db.refresh(prof)
    return prof


def profile_dict(db: Session, user: User) -> dict[str, Any]:
    prof = get_or_create_profile(db, user)
    d = {f: getattr(prof, f) for f in PROFILE_FIELDS}
    latest = db.scalar(select(RiskAssessment).where(RiskAssessment.user_id == user.id).order_by(RiskAssessment.id.desc()))
    d["risk_profile"] = latest.profile if latest else {"low": "Conservative", "high": "Aggressive"}.get(prof.risk_appetite, "Moderate")
    return d


def user_transactions(db: Session, user_id: int) -> list[Transaction]:
    return list(db.scalars(select(Transaction).where(Transaction.user_id == user_id).order_by(Transaction.date)))


def user_df(db: Session, user_id: int) -> pd.DataFrame:
    return transactions_to_df(user_transactions(db, user_id))


def goal_dicts(db: Session, user_id: int) -> list[dict[str, Any]]:
    goals = db.scalars(select(Goal).where(Goal.user_id == user_id).order_by(Goal.target_date))
    return [
        {c: getattr(g, c) for c in ("id", "name", "category", "target_amount", "current_amount", "monthly_contribution", "target_date", "priority")}
        for g in goals
    ]


def snapshot_for(db: Session, user: User, df: pd.DataFrame | None = None) -> FinancialSnapshot:
    df = user_df(db, user.id) if df is None else df
    return build_snapshot(profile_dict(db, user), df, goal_dicts(db, user.id))


def invalidate(user_id: int) -> None:
    cache.invalidate_user(user_id)


# ------------------------------------------------------------------ anomalies
def run_anomaly_scan(db: Session, user_id: int) -> int:
    txs = user_transactions(db, user_id)
    df = transactions_to_df(txs)
    res = anomaly_ml.detect_anomalies(df)
    by_id = {t.id: t for t in txs}
    for t in txs:
        t.is_anomaly, t.anomaly_score, t.anomaly_reason = False, 0.0, None
    count = 0
    for r in res.itertuples():
        t = by_id.get(int(r.id))
        if not t:
            continue
        t.anomaly_score = float(r.anomaly_score)
        if r.is_anomaly and not t.anomaly_dismissed:
            t.is_anomaly = True
            t.anomaly_reason = r.anomaly_reason
            count += 1
    db.commit()
    invalidate(user_id)
    return count


def list_anomalies(db: Session, user_id: int) -> list[dict[str, Any]]:
    rows = db.scalars(
        select(Transaction).where(Transaction.user_id == user_id, Transaction.is_anomaly.is_(True)).order_by(Transaction.anomaly_score.desc())
    )
    return [
        {"id": t.id, "date": t.date.isoformat(), "amount": t.amount, "category": t.category, "merchant": t.merchant,
         "payment_method": t.payment_method, "description": t.description, "anomaly_score": t.anomaly_score,
         "anomaly_reason": t.anomaly_reason, "severity": "high" if t.anomaly_score >= 0.8 else ("medium" if t.anomaly_score >= 0.65 else "low")}
        for t in rows
    ]


# ------------------------------------------------------------------ health
def health_for(db: Session, user: User) -> dict[str, Any]:
    def build():
        df = user_df(db, user.id)
        snap = snapshot_for(db, user, df)
        result = health_ml.compute_health_score(snap)
        # history: score as of the end of each of the last 6 months
        history = []
        if not df.empty:
            prof = profile_dict(db, user)
            goals = goal_dicts(db, user.id)
            months = sorted(df["month"].unique())[-7:-1]
            for mth in months:
                sub = df[df["month"] <= mth]
                s2 = build_snapshot(prof, sub, goals, today=(mth + 1).start_time.date())
                history.append({"month": str(mth), "score": health_ml.compute_health_score(s2)["score"]})
        result["history"] = history
        result["snapshot"] = {k: v for k, v in snap.to_dict().items() if k not in ("monthly_series", "categories")}
        return result

    return cached(user.id, "health", build)


# ------------------------------------------------------------------ dashboard
def dashboard_for(db: Session, user: User) -> dict[str, Any]:
    def build():
        df = user_df(db, user.id)
        snap = snapshot_for(db, user, df)
        health = health_for(db, user)
        today = date.today()

        series = snap.monthly_series[-24:]
        nw_now = snap.net_worth
        nw_hist = []
        running = nw_now
        for p in reversed(series):
            nw_hist.append({"month": p["month"], "net_worth": round(running, 0)})
            # undo that month's saving (cash + invested) and ~0.8%/month market growth on investments
            running = running - (p["net_flow"] + p["investment"]) - snap.investments_value * 0.008 * (running / max(nw_now, 1))
        nw_hist.reverse()
        ref = nw_hist[-13]["net_worth"] if len(nw_hist) >= 13 else (nw_hist[0]["net_worth"] if nw_hist else 0)
        nw_change = (nw_now - ref) / abs(ref) * 100 if ref else 0.0

        cutoff = pd.Timestamp(today - timedelta(days=30))
        last30 = df[(df["date"] >= cutoff) & (df["type"] == "expense")] if not df.empty else df
        by_cat = last30.groupby("category")["amount"].sum().sort_values(ascending=False) if not last30.empty else pd.Series(dtype=float)
        spending = [{"category": k, "amount": round(float(v), 0)} for k, v in by_cat.items()]

        recent = df.sort_values("date", ascending=False).head(8) if not df.empty else df
        recent_ids = [int(i) for i in recent["id"].tolist()] if not df.empty else []
        txmap = {t.id: t for t in db.scalars(select(Transaction).where(Transaction.id.in_(recent_ids)))} if recent_ids else {}
        recent_tx = [
            {"id": t.id, "date": t.date.isoformat(), "amount": t.amount, "type": t.type, "category": t.category, "merchant": t.merchant, "payment_method": t.payment_method, "is_anomaly": t.is_anomaly}
            for t in (txmap[i] for i in recent_ids if i in txmap)
        ]

        last_full = series[-2] if len(series) >= 2 else (series[-1] if series else {"income": 0, "expense": 0, "investment": 0})
        anomalies = list_anomalies(db, user.id)
        insights = _insights(snap, health, anomalies, df, goal_dicts(db, user.id))
        return {
            "user": {"name": user.full_name, "is_demo": user.is_demo},
            "kpis": {
                "net_worth": round(nw_now, 0),
                "net_worth_change_pct": round(nw_change, 2),
                "monthly_income": round(snap.monthly_income, 0),
                "monthly_expenses": round(snap.monthly_expenses, 0),
                "monthly_investment": round(snap.monthly_investment, 0),
                "savings_rate": round(snap.savings_rate * 100, 2),
                "last_month_income": round(last_full["income"], 0),
                "last_month_expense": round(last_full["expense"], 0),
                "cash": round(snap.liquid_savings, 0),
                "investments": round(snap.investments_value, 0),
                "other_assets": round(snap.other_assets, 0),
                "debt": round(snap.debt, 0),
            },
            "cash_flow": series,
            "net_worth_history": nw_hist,
            "spending_by_category": spending,
            "recent_transactions": recent_tx,
            "health": {"score": health["score"], "grade": health["grade"], "label": health["label"]},
            "anomaly_count": len(anomalies),
            "insights": insights,
        }

    return cached(user.id, "dashboard", build)


def _insights(snap: FinancialSnapshot, health: dict, anomalies: list, df: pd.DataFrame, goals: list) -> list[dict[str, str]]:
    out = []
    if not df.empty:
        exp = df[df["type"] == "expense"]
        cur_month = exp["month"].max()
        last = exp[exp["month"] == cur_month - 1].groupby("category")["amount"].sum()
        avg = exp[(exp["month"] < cur_month - 1) & (exp["month"] >= cur_month - 7)].groupby("category")["amount"].sum() / 6
        diff = ((last - avg) / avg.replace(0, pd.NA)).dropna()
        diff = diff[avg.reindex(diff.index) > 1500]
        if not diff.empty:
            cat = diff.idxmax()
            if diff[cat] > 0.15:
                out.append({"type": "warning", "title": f"{cat} up {diff[cat] * 100:.0f}%", "text": f"Last month you spent {fi(last[cat])} on {cat} vs your 6-month average of {fi(avg[cat])}."})
            cat2 = diff.idxmin()
            if diff[cat2] < -0.15:
                out.append({"type": "success", "title": f"{cat2} down {abs(diff[cat2]) * 100:.0f}%", "text": f"Nice! {cat2} spending fell to {fi(last[cat2])} from an average of {fi(avg[cat2])}."})
    sr = snap.savings_rate
    out.append({"type": "success" if sr >= 0.3 else "info", "title": f"Savings rate {sr * 100:.0f}%", "text": "You're beating the 30% benchmark. Consider a 10% annual SIP step-up." if sr >= 0.3 else f"Saving {fi(0.3 * snap.monthly_income - (snap.monthly_income - snap.monthly_expenses))} more per month gets you to 30%."})
    if anomalies:
        out.append({"type": "danger", "title": f"{len(anomalies)} unusual transactions", "text": f"Largest: {anomalies[0]['merchant']} {fi(anomalies[0]['amount'])}. Review them in Anomalies."})
    ef = snap.liquid_savings / max(snap.monthly_essentials, 1)
    if ef < 6:
        out.append({"type": "warning", "title": f"Emergency fund: {ef:.1f} months", "text": f"Add {fc(6 * snap.monthly_essentials - snap.liquid_savings)} to reach 6 months of essentials."})
    if goals:
        g = goals[0]
        f = goals_ml.goal_feasibility(g)
        out.append({"type": "info", "title": f"{g['name']}: {f['feasibility'] * 100:.0f}% likely", "text": f"Needs about {fi(f['required_monthly'])}/month to hit {fc(g['target_amount'])} on time."})
    return out[:5]


# ------------------------------------------------------------------ forecast / simulate / risk / goals
def forecast_for(db: Session, user: User, years: int = 30, method: str = "auto") -> dict[str, Any]:
    def build():
        snap = snapshot_for(db, user)
        res = forecast_ml.forecast_wealth(snap, years=years, method=method, goals=goal_dicts(db, user.id))
        res["model_meta"] = forecast_ml.lstm_meta() if res["method"] == "lstm" else {}
        return res

    key = f"user:{user.id}:forecast:{years}:{method}"
    hit = cache.get_json(key)
    if hit is not None:
        return hit
    res = build()
    # while the LSTM is still warming up we serve the statistical model; cache that briefly
    warming = res["method"] != "lstm" and method == "auto" and forecast_ml.LSTM_PATH.exists() and not forecast_ml.lstm_ready()
    cache.set_json(key, res, 20 if warming else 900)
    return res


def simulate_for(db: Session, user: User, req: dict[str, Any]) -> dict[str, Any]:
    snap = snapshot_for(db, user)
    params = whatif_ml.params_from_request(req, snap)
    return whatif_ml.simulate_scenario(snap, params)


def assess_risk_for(db: Session, user: User, answers: dict[str, Any], save: bool = True) -> dict[str, Any]:
    snap = snapshot_for(db, user)
    res = risk_model.assess_risk(answers, snap)
    if save:
        db.add(RiskAssessment(user_id=user.id, profile=res["profile"], confidence=res["confidence"], answers=answers, result=res))
        prof = get_or_create_profile(db, user)
        prof.risk_answers = answers
        prof.risk_appetite = {"Conservative": "low", "Moderate": "moderate", "Aggressive": "high"}[res["profile"]]
        db.commit()
        invalidate(user.id)
    return res


def latest_risk(db: Session, user: User) -> dict[str, Any] | None:
    ra = db.scalar(select(RiskAssessment).where(RiskAssessment.user_id == user.id).order_by(RiskAssessment.id.desc()))
    if ra:
        return {**ra.result, "answers": ra.answers, "assessed_at": ra.created_at.isoformat() if ra.created_at else None}
    return None


def goals_with_analytics(db: Session, user_id: int) -> list[dict[str, Any]]:
    out = []
    for g in goal_dicts(db, user_id):
        out.append({**g, **goals_ml.goal_feasibility(g)})
    return out


def assistant_context(db: Session, user: User) -> dict[str, Any]:
    snap = snapshot_for(db, user)
    return {
        "snapshot": snap,
        "health": health_for(db, user),
        "anomalies": list_anomalies(db, user.id),
        "goals": goals_with_analytics(db, user.id),
        "risk": latest_risk(db, user),
        "forecast": forecast_for(db, user, 30, "auto"),
    }


def chat(db: Session, user: User, message: str, history: list[dict], mode: str = "analyst") -> dict[str, Any]:
    return assistant_ml.answer(message, assistant_context(db, user), history, mode)


# ------------------------------------------------------------------ seeding
def replace_transactions(db: Session, user_id: int, txs: list[dict[str, Any]]) -> None:
    db.execute(delete(Transaction).where(Transaction.user_id == user_id))
    db.bulk_insert_mappings(Transaction, [{**t, "user_id": user_id} for t in txs])
    db.commit()
