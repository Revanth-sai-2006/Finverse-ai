import json

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.ml.assistant import SUGGESTIONS
from app.models import ChatMessage, User
from app.schemas import ChatRequest, ChatResponse
from app.services import analytics

router = APIRouter(prefix="/assistant", tags=["assistant"])


def _persist(db: Session, user: User, message: str, res: dict) -> None:
    db.add(ChatMessage(user_id=user.id, role="user", content=message, intent=res["intent"]))
    db.add(ChatMessage(user_id=user.id, role="assistant", content=res["answer"], intent=res["intent"]))
    db.commit()


@router.post("/chat", response_model=ChatResponse, summary="Ask the AI financial assistant")
def chat(body: ChatRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    res = analytics.chat(db, user, body.message, body.history, body.mode)
    _persist(db, user, body.message, res)
    return res


@router.post("/stream", summary="Same as /chat but streamed word-by-word (Server-Sent Events)")
def stream(body: ChatRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    res = analytics.chat(db, user, body.message, body.history, body.mode)
    _persist(db, user, body.message, res)

    def gen():
        words = res["answer"].split(" ")
        for i, w in enumerate(words):
            yield f"data: {json.dumps({'delta': w + (' ' if i < len(words) - 1 else '')})}\n\n"
        meta = {k: v for k, v in res.items() if k != "answer"}
        yield f"data: {json.dumps({'done': True, **meta})}\n\n"

    return StreamingResponse(gen(), media_type="text/event-stream")


@router.get("/suggestions")
def suggestions():
    return {"suggestions": SUGGESTIONS}


@router.get("/history")
def history(limit: int = 50, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(ChatMessage).where(ChatMessage.user_id == user.id).order_by(ChatMessage.id.desc()).limit(limit)).all()
    return [{"role": r.role, "content": r.content, "intent": r.intent, "created_at": r.created_at} for r in reversed(rows)]
