"""Flexible bank-statement CSV parser.

Accepts our template (date,amount,type,category,merchant,payment_method,description)
and common Indian bank export shapes (Debit/Credit or Withdrawal/Deposit columns,
Narration/Description, dd/mm/yyyy dates). Categories are inferred from merchant
keywords when absent.
"""
from __future__ import annotations

import csv
import io
import re
from datetime import date, datetime
from typing import Any

ALIASES = {
    "date": ["date", "txn date", "transaction date", "value date", "posting date"],
    "amount": ["amount", "amt", "transaction amount", "inr"],
    "debit": ["debit", "withdrawal", "withdrawal amt", "withdrawal amount", "dr"],
    "credit": ["credit", "deposit", "deposit amt", "deposit amount", "cr"],
    "type": ["type", "txn type", "dr/cr"],
    "category": ["category"],
    "merchant": ["merchant", "payee", "narration", "description", "particulars", "remarks", "details"],
    "payment_method": ["payment_method", "payment method", "mode", "channel"],
    "description": ["description", "notes", "note", "memo"],
}

KEYWORDS = [
    (r"salary|payroll", "Salary", "income"),
    (r"swiggy|zomato|restaurant|cafe|starbucks|domino|kfc|mcdonald", "Food & Dining", "expense"),
    (r"bigbasket|blinkit|zepto|dmart|grocery|instamart|reliance fresh|more ", "Groceries", "expense"),
    (r"uber|ola|rapido|metro|irctc local|auto", "Transport", "expense"),
    (r"petrol|fuel|indian oil|hpcl|bpcl|shell", "Fuel", "expense"),
    (r"rent|nobroker|landlord", "Rent", "expense"),
    (r"emi|loan", "EMI", "expense"),
    (r"sip|mutual fund|groww|kuvera|coin|amc", "SIP", "investment"),
    (r"zerodha|upstox|angel|stock", "Stocks", "investment"),
    (r"ppf|epf|nps", "PPF/EPF", "investment"),
    (r"electricity|bescom|tneb|msedcl|water|gas|bwssb", "Utilities", "expense"),
    (r"jio|airtel|vodafone|vi |act fibernet|broadband|recharge", "Mobile & Internet", "expense"),
    (r"amazon|flipkart|myntra|ajio|nykaa|meesho|croma", "Shopping", "expense"),
    (r"netflix|spotify|hotstar|prime video|bookmyshow|pvr", "Entertainment", "expense"),
    (r"apollo|pharmeasy|1mg|hospital|clinic|cult", "Health", "expense"),
    (r"insurance|lic|ergo|policy", "Insurance", "expense"),
    (r"makemytrip|goibibo|indigo|air india|irctc|oyo|hotel", "Travel", "expense"),
    (r"interest", "Interest", "income"),
    (r"refund|cashback", "Refund", "income"),
    (r"upi|imps|neft", "UPI Transfer", "expense"),
]


def _find(headers: list[str], key: str) -> str | None:
    norm = {h.strip().lower(): h for h in headers}
    for a in ALIASES[key]:
        if a in norm:
            return norm[a]
    return None


def _parse_date(s: str) -> date:
    s = s.strip()
    for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%d-%m-%Y", "%d/%m/%y", "%d-%b-%Y", "%d %b %Y", "%m/%d/%Y", "%d.%m.%Y"):
        try:
            return datetime.strptime(s, fmt).date()
        except ValueError:
            continue
    raise ValueError(f"Unrecognised date '{s}'")


def _num(s: Any) -> float:
    if s is None:
        return 0.0
    s = re.sub(r"[₹,\s]|INR|Rs\.?", "", str(s))
    if s in ("", "-"):
        return 0.0
    return float(s)


def infer_category(text: str) -> tuple[str, str]:
    t = (text or "").lower()
    for pat, cat, typ in KEYWORDS:
        if re.search(pat, t):
            return cat, typ
    return "Others", "expense"


def parse_csv(content: bytes | str) -> tuple[list[dict[str, Any]], list[str]]:
    text = content.decode("utf-8-sig", errors="ignore") if isinstance(content, bytes) else content
    reader = csv.DictReader(io.StringIO(text))
    headers = reader.fieldnames or []
    col = {k: _find(headers, k) for k in ALIASES}
    if not col["date"] or not (col["amount"] or col["debit"] or col["credit"]):
        return [], ["CSV must contain a date column and an amount (or debit/credit) column"]

    rows, errors = [], []
    for i, row in enumerate(reader, start=2):
        try:
            d = _parse_date(row[col["date"]])
            merchant = (row.get(col["merchant"]) or "").strip()[:120] if col["merchant"] else ""
            if col["amount"]:
                amt = _num(row.get(col["amount"]))
                typ = (row.get(col["type"]) or "").strip().lower() if col["type"] else ""
                if typ in ("cr", "credit"):
                    typ = "income"
                elif typ in ("dr", "debit"):
                    typ = "expense"
                if typ not in ("income", "expense", "investment"):
                    typ = ""  # inferred below from sign + merchant keywords
            else:
                dr, cr = _num(row.get(col["debit"])), _num(row.get(col["credit"]))
                amt, typ = (cr, "income") if cr > 0 else (-dr, "expense")
            if amt == 0:
                continue
            cat = (row.get(col["category"]) or "").strip() if col["category"] else ""
            inf_cat, inf_type = infer_category(merchant)
            if not typ:
                typ = "expense" if amt < 0 else inf_type
            rows.append(
                {
                    "date": d,
                    "amount": abs(amt),
                    "type": typ,
                    "category": cat or inf_cat,
                    "merchant": merchant or cat or "Unknown",
                    "payment_method": ((row.get(col["payment_method"]) or "").strip() if col["payment_method"] else "") or ("UPI" if "upi" in merchant.lower() else "Net Banking"),
                    "description": (row.get(col["description"]) or "").strip()[:255] if col["description"] and col["description"] != col["merchant"] else None,
                }
            )
        except Exception as exc:
            errors.append(f"Row {i}: {exc}")
    return rows, errors[:50]
