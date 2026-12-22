from datetime import date as Date
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

__all__ = ["TransactionCreate", "TransactionUpdate", "TransactionOut", "TransactionPage", "UploadResult"]

TxType = Literal["income", "expense", "investment"]


class TransactionCreate(BaseModel):
    date: Date
    amount: float = Field(gt=0)
    type: TxType = "expense"
    category: str = "Others"
    merchant: str = ""
    payment_method: str = "UPI"
    description: Optional[str] = None


class TransactionUpdate(BaseModel):
    date: Optional[Date] = None
    amount: Optional[float] = Field(None, gt=0)
    type: Optional[TxType] = None
    category: Optional[str] = None
    merchant: Optional[str] = None
    payment_method: Optional[str] = None
    description: Optional[str] = None


class TransactionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    date: Date
    amount: float
    type: str
    category: str
    merchant: str
    payment_method: str
    description: Optional[str] = None
    is_anomaly: bool = False
    anomaly_score: float = 0.0
    anomaly_reason: Optional[str] = None


class TransactionPage(BaseModel):
    items: list[TransactionOut]
    total: int
    page: int
    page_size: int


class UploadResult(BaseModel):
    imported: int
    skipped: int
    errors: list[str] = []
    anomalies_found: int = 0
