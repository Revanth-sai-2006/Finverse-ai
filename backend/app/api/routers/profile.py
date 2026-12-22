from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models import Goal, User
from app.schemas import OnboardingRequest, ProfileOut, ProfileUpdate
from app.services import analytics
from app.services.demo import seed_demo_user
from app.services.seed import generate_transactions, persona_from_profile

router = APIRouter(prefix="/profile", tags=["profile"])


@router.get("", response_model=ProfileOut)
def get_profile(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return analytics.get_or_create_profile(db, user)


@router.put("", response_model=ProfileOut)
def update_profile(body: ProfileUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    prof = analytics.get_or_create_profile(db, user)
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(prof, k, v)
    db.commit()
    db.refresh(prof)
    analytics.invalidate(user.id)
    return prof


@router.post("/onboarding", response_model=ProfileOut, summary="Complete the onboarding wizard")
def onboarding(body: OnboardingRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    prof = analytics.get_or_create_profile(db, user)
    data = body.model_dump(exclude={"goals", "risk_answers", "generate_sample_transactions"})
    for k, v in data.items():
        setattr(prof, k, v)
    prof.onboarded = True
    db.commit()

    for g in body.goals:
        db.add(Goal(user_id=user.id, **g.model_dump()))
    db.commit()

    if body.generate_sample_transactions and not analytics.user_transactions(db, user.id):
        txs = generate_transactions(persona_from_profile(data), months=12, seed=user.id * 97 + 11, inject_anomalies=True)
        analytics.replace_transactions(db, user.id, txs)
        analytics.run_anomaly_scan(db, user.id)

    analytics.assess_risk_for(db, user, body.risk_answers.model_dump(), save=True)
    analytics.invalidate(user.id)
    db.refresh(prof)
    return prof


@router.post("/reset-demo", summary="Regenerate demo data (demo user only)")
def reset_demo(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not user.is_demo:
        return {"ok": False, "detail": "Only the demo account can be reset"}
    seed_demo_user(db, reset=True)
    return {"ok": True}
