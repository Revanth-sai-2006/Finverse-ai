"""Demo user provisioning (24 months of realistic Indian financial data)."""
from __future__ import annotations

from datetime import date

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import hash_password
from app.models import Goal, Profile, RiskAssessment, User
from app.services import analytics
from app.services.seed import DEMO_PERSONA, generate_transactions

DEMO_RISK_ANSWERS = {"horizon": 3, "loss_reaction": 2, "knowledge": 2, "income_stability": 3, "experience": 1, "goal_priority": 1}


def _goals(today: date) -> list[dict]:
    y = today.year
    return [
        {"name": "Emergency Fund", "category": "Emergency", "target_amount": 600000, "current_amount": 520000, "monthly_contribution": 18000, "target_date": date(y + 1, 3, 31), "priority": "high"},
        {"name": "Home Down Payment", "category": "Home", "target_amount": 2500000, "current_amount": 620000, "monthly_contribution": 25000, "target_date": date(y + 4, 12, 31), "priority": "high"},
        {"name": "Europe Trip", "category": "Travel", "target_amount": 350000, "current_amount": 90000, "monthly_contribution": 12000, "target_date": date(y + 1, 9, 30), "priority": "medium"},
        {"name": "Retirement Corpus", "category": "Retirement", "target_amount": 50000000, "current_amount": 1400000, "monthly_contribution": 22000, "target_date": date(y + 30, 6, 30), "priority": "medium"},
    ]


def seed_demo_user(db: Session, reset: bool = False) -> User:
    user = db.scalar(select(User).where(User.email == settings.DEMO_EMAIL))
    if user and not reset:
        return user
    if not user:
        user = User(email=settings.DEMO_EMAIL, full_name=DEMO_PERSONA["full_name"], hashed_password=hash_password(settings.DEMO_PASSWORD), is_demo=True)
        db.add(user)
        db.commit()
        db.refresh(user)

    txs = generate_transactions(DEMO_PERSONA, months=24, seed=2027, inject_anomalies=True)
    analytics.replace_transactions(db, user.id, txs)
    salaries = [t["amount"] for t in txs if t["category"] == "Salary"]

    prof = db.scalar(select(Profile).where(Profile.user_id == user.id)) or Profile(user_id=user.id)
    for k in ("age", "city", "occupation", "dependents", "monthly_rent", "monthly_emi", "cash_savings", "investments_value", "other_assets", "debt_outstanding", "salary_growth_pct"):
        setattr(prof, k, DEMO_PERSONA[k])
    prof.monthly_income = round(salaries[-1], 0) if salaries else DEMO_PERSONA["monthly_income"]
    prof.monthly_expenses = 42000
    prof.monthly_sip = round(sum(t["amount"] for t in txs[-60:] if t["category"] == "SIP") / 2, -2) or DEMO_PERSONA["monthly_sip"]
    prof.risk_appetite = "moderate"
    prof.risk_answers = DEMO_RISK_ANSWERS
    prof.preferences = {"currency": "INR", "notifications": True}
    prof.onboarded = True
    db.add(prof)

    db.execute(delete(Goal).where(Goal.user_id == user.id))
    db.execute(delete(RiskAssessment).where(RiskAssessment.user_id == user.id))
    for g in _goals(date.today()):
        db.add(Goal(user_id=user.id, **g))
    db.commit()

    analytics.run_anomaly_scan(db, user.id)
    try:
        analytics.assess_risk_for(db, user, DEMO_RISK_ANSWERS, save=True)
    except Exception:  # pragma: no cover - xgboost missing
        pass
    analytics.invalidate(user.id)
    return user
