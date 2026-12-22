from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field

__all__ = ["RegisterRequest", "LoginRequest", "UserOut", "TokenResponse"]


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    email: str
    full_name: str
    is_demo: bool
    created_at: datetime | None = None
    onboarded: bool = False


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut
