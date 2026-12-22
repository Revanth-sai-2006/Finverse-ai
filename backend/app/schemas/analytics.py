from typing import Literal, Optional

from pydantic import BaseModel, Field

from app.schemas.profile import RiskAnswers

__all__ = ["SimulationRequest", "ForecastRequest", "RiskRequest", "ChatRequest", "ChatResponse"]


class SimulationRequest(BaseModel):
    years: int = Field(10, ge=1, le=40)
    salary_hike_pct: float = Field(0, ge=-50, le=200, description="One-time immediate salary change %")
    salary_growth_pct: Optional[float] = Field(None, ge=-20, le=50, description="Annual increment %")
    new_emi: float = Field(0, ge=0, description="Additional monthly EMI (₹)")
    new_emi_months: int = Field(60, ge=0, le=360)
    sip_change: float = Field(0, ge=-1_000_000, le=1_000_000, description="Change in monthly SIP (₹)")
    sip_step_up_pct: float = Field(0, ge=0, le=50, description="Annual SIP step-up %")
    job_loss_months: int = Field(0, ge=0, le=36)
    job_loss_start_month: int = Field(6, ge=1, le=480)
    inflation_pct: float = Field(6.0, ge=0, le=20)
    market_return_pct: float = Field(11.0, ge=-10, le=30)
    expense_change_pct: float = Field(0, ge=-80, le=200)
    one_time_expense: float = Field(0, ge=0)
    one_time_expense_month: int = Field(1, ge=1, le=480)


class ForecastRequest(BaseModel):
    years: int = Field(30, ge=1, le=40)
    method: str = Field("auto", pattern="^(auto|lstm|statistical)$")


class RiskRequest(RiskAnswers):
    pass


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    history: list[dict] = []
    mode: Literal["simple", "analyst", "executive"] = "analyst"


class ChatResponse(BaseModel):
    answer: str
    intent: str
    sources: list[str] = []
    suggestions: list[str] = []
    engine: str = "rules"
    mode: str = "analyst"
    data: dict = {}
