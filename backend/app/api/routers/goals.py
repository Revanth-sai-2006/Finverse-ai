from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.ml.goals import goal_feasibility
from app.models import Goal, User
from app.schemas import GoalCreate, GoalOut, GoalUpdate
from app.services import analytics

router = APIRouter(prefix="/goals", tags=["goals"])


def _out(g: Goal) -> GoalOut:
    base = {c: getattr(g, c) for c in ("id", "name", "category", "target_amount", "current_amount", "monthly_contribution", "target_date", "priority")}
    f = goal_feasibility(base)
    return GoalOut(**base, **{k: v for k, v in f.items() if k in GoalOut.model_fields})


@router.get("", response_model=list[GoalOut])
def list_goals(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return [GoalOut(**{k: v for k, v in g.items() if k in GoalOut.model_fields}) for g in analytics.goals_with_analytics(db, user.id)]


@router.post("", response_model=GoalOut, status_code=201)
def create_goal(body: GoalCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    g = Goal(user_id=user.id, **body.model_dump())
    db.add(g)
    db.commit()
    db.refresh(g)
    analytics.invalidate(user.id)
    return _out(g)


def _own(db: Session, user: User, goal_id: int) -> Goal:
    g = db.get(Goal, goal_id)
    if not g or g.user_id != user.id:
        raise HTTPException(404, "Goal not found")
    return g


@router.put("/{goal_id}", response_model=GoalOut)
def update_goal(goal_id: int, body: GoalUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    g = _own(db, user, goal_id)
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(g, k, v)
    db.commit()
    db.refresh(g)
    analytics.invalidate(user.id)
    return _out(g)


@router.delete("/{goal_id}", status_code=204)
def delete_goal(goal_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    g = _own(db, user, goal_id)
    db.delete(g)
    db.commit()
    analytics.invalidate(user.id)
