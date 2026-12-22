from datetime import date
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field

__all__ = ["GoalCreate", "GoalUpdate", "GoalOut"]


class GoalCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    category: str = "Other"
    target_amount: float = Field(gt=0)
    current_amount: float = Field(0, ge=0)
    monthly_contribution: float = Field(0, ge=0)
    target_date: date
    priority: str = "medium"


class GoalUpdate(BaseModel):
    name: Optional[str] = None
    category: Optional[str] = None
    target_amount: Optional[float] = Field(None, gt=0)
    current_amount: Optional[float] = Field(None, ge=0)
    monthly_contribution: Optional[float] = Field(None, ge=0)
    target_date: Optional[date] = None
    priority: Optional[str] = None


class GoalOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    category: str
    target_amount: float
    current_amount: float
    monthly_contribution: float
    target_date: date
    priority: str
    # analytics
    progress: float = 0.0
    months_left: int = 0
    required_monthly: float = 0.0
    feasibility: float = 0.0
    status: str = "on_track"
    projected_amount: float = 0.0
