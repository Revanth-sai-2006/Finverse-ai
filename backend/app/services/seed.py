"""Realistic synthetic Indian transaction generator (used for the demo user and
for new users who opt into sample data during onboarding)."""
from __future__ import annotations

import random
from calendar import monthrange
from datetime import date, timedelta
from typing import Any

DEMO_PERSONA: dict[str, Any] = {
    "full_name": "Aarav Sharma",
    "age": 27,
    "city": "Bengaluru",
    "occupation": "Software Engineer",
    "dependents": 0,
    "monthly_income": 135000,  # take-home in first year
    "annual_hike_pct": 10,
    "bonus": 240000,  # paid every March
    "monthly_rent": 30000,
    "monthly_emi": 14500,  # car loan
    "monthly_sip": 18000,
    "discretionary_scale": 1.0,
    "cash_savings": 650000,
    "investments_value": 1400000,
    "other_assets": 300000,
    "debt_outstanding": 340000,
    "salary_growth_pct": 9.0,
}


def _add_months(d: date, n: int) -> date:
    y, m = divmod(d.month - 1 + n, 12)
    return date(d.year + y, m + 1, 1)


def _day(rng: random.Random, y: int, m: int, lo: int = 1, hi: int | None = None, end: date | None = None) -> date | None:
    last = monthrange(y, m)[1]
    hi = min(hi or last, last)
    d = date(y, m, rng.randint(lo, max(lo, hi)))
    if end and d > end:
        return None
    return d


def generate_transactions(
    persona: dict[str, Any] | None = None,
    months: int = 24,
    seed: int = 2027,
    inject_anomalies: bool = True,
    end: date | None = None,
) -> list[dict[str, Any]]:
    p = {**DEMO_PERSONA, **(persona or {})}
    rng = random.Random(seed)
    end = end or date.today()
    start = _add_months(date(end.year, end.month, 1), -(months - 1))
    s = float(p.get("discretionary_scale", 1.0))
    tx: list[dict[str, Any]] = []

    def add(d: date | None, amount: float, typ: str, cat: str, merchant: str, pm: str = "UPI", desc: str | None = None):
        if d is None or d > end or amount <= 0:
            return
        tx.append({"date": d, "amount": round(float(amount), 2), "type": typ, "category": cat, "merchant": merchant, "payment_method": pm, "description": desc})

    income = float(p["monthly_income"])
    sip = float(p["monthly_sip"])
    for i in range(months):
        first = _add_months(start, i)
        y, m = first.year, first.month
        if i > 0 and m == 4:  # appraisal cycle
            income *= 1 + p["annual_hike_pct"] / 100
            sip *= 1.10  # SIP step-up
        # ---------------- income
        add(_day(rng, y, m, 1, 1, end), income * rng.uniform(0.995, 1.005), "income", "Salary", "Employer Payroll", "NEFT/IMPS", "Monthly salary credit")
        if m == 3 and p.get("bonus"):
            add(_day(rng, y, m, 25, 28, end), p["bonus"] * rng.uniform(0.9, 1.1), "income", "Bonus", "Employer Payroll", "NEFT/IMPS", "Annual performance bonus")
        if m in (3, 6, 9, 12):
            add(_day(rng, y, m, 28, 31, end), 900 + rng.random() * 900, "income", "Interest", "SBI Savings Interest", "Net Banking")
        if rng.random() < 0.18:
            add(_day(rng, y, m, 5, 25, end), rng.choice([12000, 18000, 25000]) * s, "income", "Freelance", rng.choice(["Upwork", "Toptal Client", "Local Startup"]), "NEFT/IMPS")
        if rng.random() < 0.25:
            add(_day(rng, y, m, 3, 27, end), rng.uniform(300, 2500), "income", "Refund", rng.choice(["Amazon Refund", "Flipkart Refund", "Myntra Refund"]), "UPI")

        # ---------------- fixed outflows
        if p["monthly_rent"]:
            add(_day(rng, y, m, 1, 5, end), p["monthly_rent"], "expense", "Rent", "Landlord - NoBroker Rent", "NEFT/IMPS", "House rent")
        if p["monthly_emi"]:
            add(_day(rng, y, m, 5, 5, end), p["monthly_emi"], "expense", "EMI", "HDFC Bank Car Loan", "Auto-debit", "Car loan EMI")
        if sip:
            add(_day(rng, y, m, 7, 7, end), round(sip * 0.4, -2), "investment", "SIP", "Axis Bluechip Fund SIP", "Auto-debit")
            add(_day(rng, y, m, 10, 10, end), round(sip * 0.45, -2), "investment", "SIP", "Parag Parikh Flexi Cap SIP", "Auto-debit")
            add(_day(rng, y, m, 12, 12, end), round(sip * 0.15, -2), "investment", "SIP", "Mirae Asset ELSS Tax Saver", "Auto-debit")
        if m in (1, 4, 7, 10):
            add(_day(rng, y, m, 15, 20, end), 12500 * s, "investment", "PPF/EPF", "SBI PPF Account", "Net Banking")
        if rng.random() < 0.35:
            add(_day(rng, y, m, 2, 27, end), rng.choice([5000, 8000, 10000, 15000]) * s, "investment", "Stocks", "Zerodha Kite", "Net Banking")
        if m in (10, 11) and rng.random() < 0.6:
            add(_day(rng, y, m, 1, 28, end), 15000 * s, "investment", "Gold", "Sovereign Gold Bond", "Net Banking", "Dhanteras / SGB")

        # utilities & subscriptions
        summer = 1.6 if m in (3, 4, 5) else 1.0
        add(_day(rng, y, m, 8, 14, end), rng.uniform(900, 1500) * summer, "expense", "Utilities", "BESCOM Electricity", "UPI")
        add(_day(rng, y, m, 8, 14, end), rng.uniform(300, 520), "expense", "Utilities", "BWSSB Water", "UPI")
        add(_day(rng, y, m, 2, 6, end), 749, "expense", "Mobile & Internet", "Jio Postpaid", "Auto-debit")
        add(_day(rng, y, m, 3, 8, end), 1050, "expense", "Mobile & Internet", "ACT Fibernet", "Auto-debit")
        add(_day(rng, y, m, 14, 16, end), 649, "expense", "Entertainment", "Netflix", "Credit Card")
        add(_day(rng, y, m, 20, 21, end), 119, "expense", "Entertainment", "Spotify", "Credit Card")
        add(_day(rng, y, m, 1, 3, end), 1999 * min(s, 1.5), "expense", "Health", "Cult.fit Membership", "Credit Card")
        add(_day(rng, y, m, 10, 12, end), 8000 * s, "expense", "UPI Transfer", "Mom - UPI", "UPI", "Monthly support to parents")
        if m == 6:
            add(_day(rng, y, m, 10, 20, end), 18500, "expense", "Insurance", "HDFC ERGO Health Insurance", "Net Banking", "Annual health premium")
        if m == 1:
            add(_day(rng, y, m, 10, 20, end), 14800, "expense", "Insurance", "ICICI Pru iProtect Term Plan", "Net Banking", "Annual term premium")

        # ---------------- variable spend
        for _ in range(rng.randint(5, 8)):
            add(_day(rng, y, m, end=end), rng.uniform(400, 2400) * s, "expense", "Groceries", rng.choice(["BigBasket", "Zepto", "Blinkit", "DMart", "Swiggy Instamart", "More Supermarket"]), rng.choice(["UPI", "UPI", "Debit Card"]))
        for _ in range(rng.randint(8, 13)):
            add(_day(rng, y, m, end=end), rng.uniform(180, 700) * s, "expense", "Food & Dining", rng.choice(["Swiggy", "Zomato", "Swiggy", "Zomato", "Chai Point", "Starbucks", "Third Wave Coffee"]), "UPI")
        for _ in range(rng.randint(1, 2)):
            add(_day(rng, y, m, end=end), rng.uniform(1200, 3200) * s, "expense", "Food & Dining", rng.choice(["Truffles", "Toit Brewpub", "Meghana Foods", "Social", "Barbeque Nation"]), rng.choice(["UPI", "Credit Card"]))
        for _ in range(rng.randint(10, 18)):
            add(_day(rng, y, m, end=end), rng.uniform(70, 420), "expense", "Transport", rng.choice(["Uber", "Ola", "Rapido", "Namma Metro", "Uber"]), "UPI")
        for _ in range(rng.randint(2, 3)):
            add(_day(rng, y, m, end=end), rng.uniform(1500, 2600), "expense", "Fuel", rng.choice(["Indian Oil", "HP Petrol Pump", "Bharat Petroleum"]), rng.choice(["UPI", "Credit Card"]))
        festive = 1.8 if m in (10, 11) else 1.0
        for _ in range(rng.randint(1, 4)):
            add(_day(rng, y, m, end=end), rng.uniform(400, 3200) * s * festive, "expense", "Shopping", rng.choice(["Amazon", "Flipkart", "Myntra", "Ajio", "Nykaa", "Decathlon"]), rng.choice(["Credit Card", "UPI"]))
        for _ in range(rng.randint(0, 2)):
            add(_day(rng, y, m, end=end), rng.uniform(350, 1300) * s, "expense", "Entertainment", rng.choice(["BookMyShow", "PVR INOX", "Steam"]), "UPI")
        if rng.random() < 0.7:
            add(_day(rng, y, m, end=end), rng.uniform(250, 1600), "expense", "Health", rng.choice(["Apollo Pharmacy", "PharmEasy", "1mg"]), "UPI")
        if rng.random() < 0.6:
            add(_day(rng, y, m, end=end), rng.uniform(350, 1600) * s, "expense", "Personal Care", rng.choice(["Urban Company", "Naturals Salon", "Nykaa"]), "UPI")
        for _ in range(rng.randint(1, 4)):
            add(_day(rng, y, m, end=end), rng.choice([200, 500, 750, 1000, 1500, 2000]), "expense", "UPI Transfer", rng.choice(["Rohan - UPI", "Priya - UPI", "Karthik - UPI", "Sneha - UPI"]), "UPI", "Split bill")
        if m in (5, 12) or rng.random() < 0.12:
            add(_day(rng, y, m, end=end), rng.uniform(4500, 16000) * s, "expense", "Travel", rng.choice(["MakeMyTrip", "IndiGo", "IRCTC", "Goibibo", "OYO"]), rng.choice(["Credit Card", "UPI"]))
        if m in (8, 10, 11):
            add(_day(rng, y, m, end=end), rng.uniform(1500, 7000) * s, "expense", "Gifts & Festivals", rng.choice(["Diwali Shopping", "Rakhi Gifts", "Tanishq", "FNP Gifts"]), "UPI")
        if rng.random() < 0.15:
            add(_day(rng, y, m, end=end), rng.choice([499, 3299, 8999]), "expense", "Education", rng.choice(["Udemy", "Coursera", "Scaler"]), "Credit Card")

    if inject_anomalies and months >= 6:
        last = date(end.year, end.month, 1)
        a3 = _add_months(last, -3)
        a2 = _add_months(last, -2)
        a1 = _add_months(last, -1)
        add(date(a3.year, a3.month, 17), 84999, "expense", "Shopping", "Croma Electronics", "Credit Card", "MacBook purchase")
        add(date(a2.year, a2.month, 9), 1486, "expense", "Food & Dining", "Swiggy", "UPI", "Order #48213")
        add(date(a2.year, a2.month, 9), 1486, "expense", "Food & Dining", "Swiggy", "UPI", "Order #48213 (repeat)")
        add(date(a1.year, a1.month, 22), 45000, "expense", "UPI Transfer", "QuickCash Loans", "UPI", "Unknown collect request")
        add(date(a2.year, a2.month, 27), 9800, "expense", "Food & Dining", "The Leela Palace", "Credit Card", "Dinner")
        add(date(a1.year, a1.month, 3), 3450, "expense", "Transport", "Uber", "UPI", "Airport ride (surge)")
        d = min(end, date(end.year, end.month, min(end.day, 4)))
        add(d, 12999, "expense", "Entertainment", "Unknown OTT Bundle", "Credit Card", "Auto-renew")

    tx.sort(key=lambda t: t["date"])
    return tx


def persona_from_profile(profile: dict[str, Any]) -> dict[str, Any]:
    """Scale the demo persona to a user's declared numbers."""
    inc = float(profile.get("monthly_income") or 60000)
    other = float(profile.get("monthly_expenses") or inc * 0.35)
    return {
        "monthly_income": inc,
        "bonus": inc * 1.2 if profile.get("occupation", "Salaried") == "Salaried" else 0,
        "monthly_rent": float(profile.get("monthly_rent") or 0),
        "monthly_emi": float(profile.get("monthly_emi") or 0),
        "monthly_sip": float(profile.get("monthly_sip") or 0),
        "discretionary_scale": max(0.25, min(other / 42000, 3.0)),
        "annual_hike_pct": float(profile.get("salary_growth_pct") or 8),
    }
