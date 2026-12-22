"""Seed / reset the demo user with 24 months of realistic Indian financial data.

Usage (from /backend):
    python -m scripts.seed            # create if missing
    python -m scripts.seed --reset    # regenerate
    python -m scripts.seed --csv out.csv   # also export the generated transactions
"""
import argparse
import csv

from app.core.config import settings
from app.core.database import SessionLocal, init_db
from app.services import analytics
from app.services.demo import seed_demo_user


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--reset", action="store_true")
    ap.add_argument("--csv", help="Export demo transactions to this CSV path")
    args = ap.parse_args()
    init_db()
    with SessionLocal() as db:
        user = seed_demo_user(db, reset=args.reset)
        txs = analytics.user_transactions(db, user.id)
        flagged = sum(t.is_anomaly for t in txs)
        print(f"Demo user: {settings.DEMO_EMAIL} / {settings.DEMO_PASSWORD}")
        print(f"Transactions: {len(txs)}  ({txs[0].date} → {txs[-1].date}),  anomalies flagged: {flagged}")
        if args.csv:
            with open(args.csv, "w", newline="") as f:
                w = csv.writer(f)
                w.writerow(["date", "amount", "type", "category", "merchant", "payment_method", "description"])
                for t in txs:
                    w.writerow([t.date, t.amount, t.type, t.category, t.merchant, t.payment_method, t.description or ""])
            print(f"Exported → {args.csv}")


if __name__ == "__main__":
    main()
