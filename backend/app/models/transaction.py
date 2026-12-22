from datetime import date, datetime
from typing import Optional

from sqlalchemy import Boolean, Date, DateTime, Float, ForeignKey, Index, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

TRANSACTION_TYPES = ("income", "expense", "investment")

CATEGORIES = [
    "Salary", "Bonus", "Freelance", "Interest", "Refund",
    "Rent", "Groceries", "Food & Dining", "Transport", "Fuel", "Utilities", "Mobile & Internet",
    "Shopping", "Entertainment", "Health", "Insurance", "Education", "Travel", "EMI",
    "SIP", "Stocks", "PPF/EPF", "Gold", "UPI Transfer", "Personal Care", "Gifts & Festivals", "Others",
]
PAYMENT_METHODS = ["UPI", "Debit Card", "Credit Card", "Net Banking", "Auto-debit", "Cash", "NEFT/IMPS"]


class Transaction(Base):
    __tablename__ = "transactions"
    __table_args__ = (Index("ix_transactions_user_date", "user_id", "date"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    date: Mapped[date] = mapped_column(Date, nullable=False)
    amount: Mapped[float] = mapped_column(Float, nullable=False)  # always positive
    type: Mapped[str] = mapped_column(String(20), nullable=False, default="expense")
    category: Mapped[str] = mapped_column(String(40), nullable=False, default="Others")
    merchant: Mapped[str] = mapped_column(String(120), nullable=False, default="")
    payment_method: Mapped[str] = mapped_column(String(30), nullable=False, default="UPI")
    description: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)

    is_anomaly: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    anomaly_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    anomaly_reason: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    anomaly_dismissed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    user = relationship("User", back_populates="transactions")
