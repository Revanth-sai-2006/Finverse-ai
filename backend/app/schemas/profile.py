from datetime import date
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

__all__ = ["ProfileOut", "ProfileUpdate", "OnboardingGoal", "OnboardingRequest", "RiskAnswers"]


class RiskAnswers(BaseModel):
    """Six-question risk questionnaire, each answer on a 1..4 scale."""

    horizon: int = Field(2, ge=1, le=4, description="1: <1y, 2: 1-3y, 3: 3-7y, 4: >7y")
    loss_reaction: int = Field(2, ge=1, le=4, description="Reaction to 20% portfolio fall: 1 sell all .. 4 buy more")
    knowledge: int = Field(2, ge=1, le=4)
    income_stability: int = Field(3, ge=1, le=4)
    experience: int = Field(2, ge=1, le=4, description="Years investing in equity")
    goal_priority: int = Field(2, ge=1, le=4, description="1 capital safety .. 4 maximum growth")


class ProfileBase(BaseModel):
    age: int = Field(28, ge=18, le=80)
    city: str = "Bengaluru"
    occupation: str = "Salaried"
    dependents: int = Field(0, ge=0, le=10)
    monthly_income: float = Field(0, ge=0)
    monthly_expenses: float = Field(0, ge=0)
    monthly_rent: float = Field(0, ge=0)
    monthly_emi: float = Field(0, ge=0)
    monthly_sip: float = Field(0, ge=0)
    cash_savings: float = Field(0, ge=0)
    investments_value: float = Field(0, ge=0)
    other_assets: float = Field(0, ge=0)
    debt_outstanding: float = Field(0, ge=0)
    risk_appetite: Literal["low", "medium", "high", "moderate"] = "moderate"
    salary_growth_pct: float = Field(8.0, ge=-20, le=50)


class ProfileOut(ProfileBase):
    model_config = ConfigDict(from_attributes=True)
    onboarded: bool = False
    risk_answers: dict = {}
    preferences: dict = {}


class ProfileUpdate(BaseModel):
    age: Optional[int] = None
    city: Optional[str] = None
    occupation: Optional[str] = None
    dependents: Optional[int] = None
    monthly_income: Optional[float] = None
    monthly_expenses: Optional[float] = None
    monthly_rent: Optional[float] = None
    monthly_emi: Optional[float] = None
    monthly_sip: Optional[float] = None
    cash_savings: Optional[float] = None
    investments_value: Optional[float] = None
    other_assets: Optional[float] = None
    debt_outstanding: Optional[float] = None
    risk_appetite: Optional[str] = None
    salary_growth_pct: Optional[float] = None
    preferences: Optional[dict] = None


class OnboardingGoal(BaseModel):
    name: str
    category: str = "Other"
    target_amount: float = Field(gt=0)
    target_date: date
    current_amount: float = 0
    monthly_contribution: float = 0


class OnboardingRequest(ProfileBase):
    goals: list[OnboardingGoal] = []
    risk_answers: RiskAnswers = RiskAnswers()
    generate_sample_transactions: bool = True
