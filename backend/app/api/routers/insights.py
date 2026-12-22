"""Analytics endpoints: dashboard, health score, forecast (time machine), what-if,
risk assessment and anomalies."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models import Transaction, User
from app.schemas import ForecastRequest, RiskRequest, SimulationRequest
from app.services import analytics

router = APIRouter(tags=["insights"])


@router.get("/dashboard", summary="Dashboard summary (KPIs, cash flow, categories, insights)")
def dashboard(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return analytics.dashboard_for(db, user)


@router.get("/health-score", summary="Explainable Financial Health Score")
def health_score(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return analytics.health_for(db, user)


@router.get("/forecast", summary="Financial Time Machine (GET)")
def forecast_get(years: int = 30, method: str = "auto", user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    req = ForecastRequest(years=years, method=method)
    return analytics.forecast_for(db, user, req.years, req.method)


@router.post("/forecast", summary="Financial Time Machine")
def forecast(body: ForecastRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return analytics.forecast_for(db, user, body.years, body.method)


@router.post("/simulate", summary="What-If simulation: baseline vs scenario")
def simulate(body: SimulationRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return analytics.simulate_for(db, user, body.model_dump())


@router.get("/risk", summary="Latest risk assessment")
def get_risk(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    res = analytics.latest_risk(db, user)
    if not res:
        prof = analytics.get_or_create_profile(db, user)
        res = analytics.assess_risk_for(db, user, prof.risk_answers or {}, save=False)
    return res


@router.post("/risk/assess", summary="Run the XGBoost risk classifier on questionnaire answers")
def assess(body: RiskRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return analytics.assess_risk_for(db, user, body.model_dump(), save=True)


@router.get("/anomalies", summary="Flagged transactions with reasons")
def anomalies(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    items = analytics.list_anomalies(db, user.id)
    return {"items": items, "count": len(items), "total_flagged_amount": round(sum(i["amount"] for i in items), 2)}


@router.post("/anomalies/scan", summary="Re-run anomaly detection")
def scan(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return {"flagged": analytics.run_anomaly_scan(db, user.id)}


@router.post("/anomalies/{tx_id}/dismiss", summary="Mark a flagged transaction as normal")
def dismiss(tx_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    tx = db.get(Transaction, tx_id)
    if not tx or tx.user_id != user.id:
        raise HTTPException(404, "Transaction not found")
    tx.anomaly_dismissed = True
    tx.is_anomaly = False
    db.commit()
    analytics.invalidate(user.id)
    return {"ok": True}
