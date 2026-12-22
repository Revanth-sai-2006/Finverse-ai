import csv
import io
from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import StreamingResponse
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models import Transaction, User
from app.models.transaction import CATEGORIES, PAYMENT_METHODS
from app.schemas import TransactionCreate, TransactionOut, TransactionPage, TransactionUpdate, UploadResult
from app.services import analytics
from app.services.csv_import import parse_csv

router = APIRouter(prefix="/transactions", tags=["transactions"])

SORTS = {"date": Transaction.date, "amount": Transaction.amount, "category": Transaction.category, "merchant": Transaction.merchant}


@router.get("", response_model=TransactionPage)
def list_transactions(
    q: Optional[str] = None,
    category: Optional[str] = None,
    type: Optional[str] = Query(None, pattern="^(income|expense|investment)$"),
    start: Optional[date] = None,
    end: Optional[date] = None,
    anomalies_only: bool = False,
    sort: str = "date",
    order: str = Query("desc", pattern="^(asc|desc)$"),
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=500),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(Transaction).where(Transaction.user_id == user.id)
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(or_(func.lower(Transaction.merchant).like(like), func.lower(Transaction.description).like(like), func.lower(Transaction.category).like(like)))
    if category:
        stmt = stmt.where(Transaction.category == category)
    if type:
        stmt = stmt.where(Transaction.type == type)
    if start:
        stmt = stmt.where(Transaction.date >= start)
    if end:
        stmt = stmt.where(Transaction.date <= end)
    if anomalies_only:
        stmt = stmt.where(Transaction.is_anomaly.is_(True))
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    col = SORTS.get(sort, Transaction.date)
    stmt = stmt.order_by(col.desc() if order == "desc" else col.asc(), Transaction.id.desc())
    items = db.scalars(stmt.offset((page - 1) * page_size).limit(page_size)).all()
    return TransactionPage(items=items, total=total, page=page, page_size=page_size)


@router.get("/meta", summary="Categories and payment methods")
def meta():
    return {"categories": CATEGORIES, "payment_methods": PAYMENT_METHODS, "types": ["income", "expense", "investment"]}


@router.post("", response_model=TransactionOut, status_code=201)
def create_transaction(body: TransactionCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    tx = Transaction(user_id=user.id, **body.model_dump())
    db.add(tx)
    db.commit()
    analytics.run_anomaly_scan(db, user.id)
    db.refresh(tx)
    return tx


def _own(db: Session, user: User, tx_id: int) -> Transaction:
    tx = db.get(Transaction, tx_id)
    if not tx or tx.user_id != user.id:
        raise HTTPException(404, "Transaction not found")
    return tx


@router.put("/{tx_id}", response_model=TransactionOut)
def update_transaction(tx_id: int, body: TransactionUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    tx = _own(db, user, tx_id)
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(tx, k, v)
    db.commit()
    analytics.run_anomaly_scan(db, user.id)
    db.refresh(tx)
    return tx


@router.delete("/{tx_id}", status_code=204)
def delete_transaction(tx_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    tx = _own(db, user, tx_id)
    db.delete(tx)
    db.commit()
    analytics.invalidate(user.id)


@router.post("/upload", response_model=UploadResult, summary="Import a bank statement CSV")
async def upload_csv(file: UploadFile = File(...), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    content = await file.read()
    if len(content) > 5 * 1024 * 1024:
        raise HTTPException(413, "File too large (max 5 MB)")
    rows, errors = parse_csv(content)
    if not rows and errors:
        raise HTTPException(400, errors[0])
    db.bulk_insert_mappings(Transaction, [{**r, "user_id": user.id} for r in rows])
    db.commit()
    found = analytics.run_anomaly_scan(db, user.id)
    return UploadResult(imported=len(rows), skipped=len(errors), errors=errors, anomalies_found=found)


@router.get("/export", summary="Export all transactions as CSV")
def export_csv(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["date", "amount", "type", "category", "merchant", "payment_method", "description"])
    for t in analytics.user_transactions(db, user.id):
        w.writerow([t.date.isoformat(), t.amount, t.type, t.category, t.merchant, t.payment_method, t.description or ""])
    buf.seek(0)
    return StreamingResponse(iter([buf.getvalue()]), media_type="text/csv", headers={"Content-Disposition": "attachment; filename=finverse-transactions.csv"})
