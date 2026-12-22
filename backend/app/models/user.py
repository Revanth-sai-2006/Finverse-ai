from datetime import datetime
from typing import Optional

from sqlalchemy import JSON, Boolean, DateTime, Float, ForeignKey, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    hashed_password: Mapped[str] = mapped_column(String(255), nullable=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    profile: Mapped[Optional["Profile"]] = relationship(back_populates="user", uselist=False, cascade="all, delete-orphan")
    transactions = relationship("Transaction", back_populates="user", cascade="all, delete-orphan")
    goals = relationship("Goal", back_populates="user", cascade="all, delete-orphan")


class Profile(Base):
    """Financial profile captured by the onboarding wizard."""

    __tablename__ = "profiles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True, index=True)
    age: Mapped[int] = mapped_column(Integer, default=28)
    city: Mapped[str] = mapped_column(String(80), default="Bengaluru")
    occupation: Mapped[str] = mapped_column(String(80), default="Salaried")
    dependents: Mapped[int] = mapped_column(Integer, default=0)

    monthly_income: Mapped[float] = mapped_column(Float, default=0.0)  # take-home
    monthly_expenses: Mapped[float] = mapped_column(Float, default=0.0)
    monthly_rent: Mapped[float] = mapped_column(Float, default=0.0)
    monthly_emi: Mapped[float] = mapped_column(Float, default=0.0)
    monthly_sip: Mapped[float] = mapped_column(Float, default=0.0)

    cash_savings: Mapped[float] = mapped_column(Float, default=0.0)  # bank + liquid funds
    investments_value: Mapped[float] = mapped_column(Float, default=0.0)  # MF, stocks, EPF, PPF
    other_assets: Mapped[float] = mapped_column(Float, default=0.0)  # gold, property equity
    debt_outstanding: Mapped[float] = mapped_column(Float, default=0.0)

    risk_appetite: Mapped[str] = mapped_column(String(20), default="moderate")
    risk_answers: Mapped[dict] = mapped_column(JSON, default=dict)
    salary_growth_pct: Mapped[float] = mapped_column(Float, default=8.0)
    onboarded: Mapped[bool] = mapped_column(Boolean, default=False)
    currency: Mapped[str] = mapped_column(String(8), default="INR")
    preferences: Mapped[dict] = mapped_column(JSON, default=dict)

    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    user: Mapped[User] = relationship(back_populates="profile")
