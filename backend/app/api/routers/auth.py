from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.core.security import create_access_token, hash_password, verify_password
from app.models import Profile, User
from app.schemas import LoginRequest, RegisterRequest, TokenResponse, UserOut
from app.services.demo import seed_demo_user

router = APIRouter(prefix="/auth", tags=["auth"])


def _user_out(db: Session, user: User) -> UserOut:
    prof = db.scalar(select(Profile).where(Profile.user_id == user.id))
    out = UserOut.model_validate(user)
    out.onboarded = bool(prof and prof.onboarded)
    return out


def _token(db: Session, user: User) -> TokenResponse:
    return TokenResponse(access_token=create_access_token(user.id), user=_user_out(db, user))


@router.post("/register", response_model=TokenResponse, status_code=201)
def register(body: RegisterRequest, db: Session = Depends(get_db)):
    if db.scalar(select(User).where(User.email == body.email.lower())):
        raise HTTPException(status.HTTP_409_CONFLICT, "An account with this email already exists")
    user = User(email=body.email.lower(), full_name=body.full_name.strip(), hashed_password=hash_password(body.password))
    db.add(user)
    db.commit()
    db.refresh(user)
    db.add(Profile(user_id=user.id, risk_answers={}, preferences={}))
    db.commit()
    return _token(db, user)


@router.post("/login", response_model=TokenResponse)
def login(body: LoginRequest, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == body.email.lower()))
    if not user or not verify_password(body.password, user.hashed_password):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid email or password")
    return _token(db, user)


@router.post("/token", include_in_schema=True, summary="OAuth2 password flow (Swagger 'Authorize' button)")
def token(form: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == form.username.lower()))
    if not user or not verify_password(form.password, user.hashed_password):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid email or password")
    return {"access_token": create_access_token(user.id), "token_type": "bearer"}


@router.post("/demo", response_model=TokenResponse, summary="Log in as the seeded demo user")
def demo_login(db: Session = Depends(get_db)):
    user = seed_demo_user(db)
    return _token(db, user)


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _user_out(db, user)
