"""AI financial assistant.

1. Builds a retrieval corpus = "facts" generated from the user's own data
   (snapshot, health score, anomalies, goals, risk) + a curated Indian
   personal-finance knowledge base.
2. A rule-based intent engine (keyword/regex scoring) picks the intent and
   composes a grounded answer with real numbers.
3. If OPENAI_API_KEY or GEMINI_API_KEY is set, the top retrieved facts are sent
   as context to the LLM, which rewrites a richer answer (rules remain fallback).
"""
from __future__ import annotations

import logging
import math
import re
from collections import Counter
from typing import Any

from app.core.config import settings
from app.core.formatting import format_compact_inr as fc
from app.core.formatting import format_inr as fi
from app.ml.features import FinancialSnapshot

log = logging.getLogger("finverse.assistant")

KNOWLEDGE_BASE = [
    ("tax_80c", "Section 80C allows deductions up to ₹1.5 lakh per year (old regime) via ELSS mutual funds, PPF, EPF, life insurance premiums, home-loan principal, tuition fees and 5-year tax-saver FDs. ELSS has the shortest lock-in (3 years)."),
    ("tax_80d", "Section 80D allows deductions for health-insurance premiums: up to ₹25,000 for self/family and an extra ₹25,000 (₹50,000 if senior citizens) for parents."),
    ("tax_nps", "Section 80CCD(1B) gives an additional ₹50,000 deduction for NPS contributions over and above 80C."),
    ("new_regime", "The new tax regime has lower slab rates and a higher standard deduction but disallows most deductions like 80C/80D/HRA. Compare both regimes every year."),
    ("emergency", "An emergency fund should cover 6 months of essential expenses (rent, EMIs, groceries, utilities, insurance). Keep it in a savings account, sweep-in FD or liquid mutual fund."),
    ("sip", "A SIP (Systematic Investment Plan) invests a fixed amount monthly in a mutual fund, averaging purchase cost (rupee-cost averaging). A yearly 10% step-up dramatically increases the final corpus."),
    ("index", "Low-cost Nifty 50 / Sensex index funds have beaten most active large-cap funds over 10 years after fees. Direct plans save 0.5-1.5% annually vs regular plans."),
    ("insurance", "Buy a term life cover of 10-15x annual income if anyone depends on you, and a family-floater health cover of at least ₹10 lakh in metros. Avoid mixing insurance with investment (ULIPs/endowment)."),
    ("debt", "Repay high-interest debt first: credit cards (36-42% p.a.) and personal loans (12-18%) before investing aggressively. Home-loan interest (8-9%) can coexist with equity SIPs."),
    ("rule_50_30_20", "The 50/30/20 rule: 50% of take-home on needs, 30% on wants, 20% on savings and investments. Aim for 30%+ savings if you have long-term goals."),
    ("gold", "Sovereign Gold Bonds pay 2.5% annual interest on top of gold price returns and are tax-free on maturity. Keep gold to 5-10% of the portfolio."),
    ("credit_score", "A CIBIL score above 750 gets the best loan rates. Pay card bills in full, keep credit utilisation under 30% and avoid many loan enquiries."),
    ("upi_safety", "Never share UPI PIN or OTP. Collect requests asking you to enter a PIN mean money leaves your account. Report fraud at 1930 or cybercrime.gov.in."),
    ("fire", "Financial independence (FIRE) typically needs a corpus of ~25-33x annual expenses, assuming a 3-4% safe withdrawal rate adjusted for Indian inflation."),
]

# Order matters: on a tie the more specific intent (earlier) wins.
INTENTS: dict[str, list[str]] = {
    "greeting": [r"\b(hi|hello|hey|namaste)\b"],
    "tax": [r"\btax", r"80c", r"80d", r"regime", r"itr", r"elss", r"nps"],
    "anomaly": [r"anomal", r"unusual", r"suspicious", r"fraud", r"strange", r"weird"],
    "health": [r"health score", r"financial health", r"\bscore\b", r"how am i doing", r"doing financially"],
    "forecast": [r"forecast", r"future", r"crore", r"crorepati", r"net worth in", r"years from now", r"time machine", r"wealth"],
    "afford": [r"afford", r"can i buy", r"should i buy", r"purchase", r"\bbuy\b", r"car\b", r"iphone", r"house", r"\bloan\b"],
    "emergency": [r"emergency", r"rainy day", r"job loss", r"layoff"],
    "goals": [r"\bgoal", r"target", r"retire", r"wedding", r"education"],
    "debt": [r"\bemi\b", r"debt", r"prepay", r"credit card"],
    "insurance": [r"insurance", r"term plan", r"health cover"],
    "investment": [r"invest", r"\bsip\b", r"mutual fund", r"stock", r"portfolio", r"allocation", r"equity", r"index"],
    "savings": [r"sav(e|ing)", r"cut", r"reduce", r"frugal"],
    "spending": [r"spend", r"spent", r"expense", r"where.*money", r"categor", r"budget", r"overspend"],
}

SUGGESTIONS = [
    "Where am I overspending this month?",
    "How can I improve my financial health score?",
    "Can I afford a ₹12 lakh car?",
    "When will I become a crorepati?",
    "How much should I invest in SIPs?",
    "How can I save tax under 80C?",
    "Any unusual transactions recently?",
    "Is my emergency fund enough?",
]


def _tokens(text: str) -> list[str]:
    return re.findall(r"[a-z0-9₹]+", text.lower())


def _tfidf_rank(query: str, docs: list[tuple[str, str]], k: int = 4) -> list[tuple[str, str]]:
    qt = _tokens(query)
    if not qt:
        return docs[:k]
    df = Counter()
    toks = [set(_tokens(d)) for _, d in docs]
    for t in toks:
        df.update(t)
    n = len(docs)
    scores = []
    for (key, doc), ts in zip(docs, toks):
        s = sum(math.log((n + 1) / (df[t] + 1)) + 1 for t in qt if t in ts)
        scores.append((s, key, doc))
    scores.sort(key=lambda x: x[0], reverse=True)
    return [(k_, d) for s, k_, d in scores[:k] if s > 0]


def classify_intent(message: str) -> str:
    msg = message.lower()
    scores = {intent: sum(1 for p in pats if re.search(p, msg)) for intent, pats in INTENTS.items()}
    if scores["greeting"] and any(v for k, v in scores.items() if k != "greeting"):
        scores["greeting"] = 0  # "hi, where did my money go?" is a spending question
    best = max(scores, key=scores.get)
    return best if scores[best] > 0 else "general"


def _parse_amount(msg: str) -> float | None:
    m = re.search(r"(?:₹|rs\.?|inr)?\s*([\d,.]+)\s*(lakh|lakhs|lac|l|crore|cr|k|thousand)?\b", msg.lower())
    if not m:
        return None
    try:
        val = float(m.group(1).replace(",", ""))
    except ValueError:
        return None
    unit = (m.group(2) or "").lower()
    mult = {"lakh": 1e5, "lakhs": 1e5, "lac": 1e5, "l": 1e5, "crore": 1e7, "cr": 1e7, "k": 1e3, "thousand": 1e3}.get(unit, 1)
    v = val * mult
    return v if v >= 500 else None


def build_facts(ctx: dict[str, Any]) -> list[tuple[str, str]]:
    s: FinancialSnapshot = ctx["snapshot"]
    facts = [
        ("income", f"Average monthly take-home income is {fi(s.monthly_income)}."),
        ("expenses", f"Average monthly spending (excluding investments) is {fi(s.monthly_expenses)}, of which essentials are {fi(s.monthly_essentials)}."),
        ("investing", f"User invests {fi(s.monthly_investment)} per month via SIPs/stocks and holds {fc(s.investments_value)} in investments."),
        ("networth", f"Net worth is {fc(s.net_worth)}: cash {fc(s.liquid_savings)}, investments {fc(s.investments_value)}, other assets {fc(s.other_assets)}, debt {fc(s.debt)}."),
        ("savings_rate", f"Savings rate is {s.savings_rate * 100:.1f}% and monthly surplus after SIP is {fi(s.monthly_surplus)}."),
        ("emi", f"Monthly EMI outflow is {fi(s.monthly_emi)} ({s.monthly_emi / max(s.monthly_income, 1) * 100:.1f}% of income)."),
    ]
    if s.categories:
        top = list(s.categories.items())[:5]
        facts.append(("categories", "Top spending categories per month: " + ", ".join(f"{k} {fi(v)}" for k, v in top) + "."))
    if ctx.get("health"):
        h = ctx["health"]
        facts.append(("health", f"Financial health score is {h['score']:.0f}/100 ({h['label']}). {h['summary']}"))
    if ctx.get("anomalies"):
        facts.append(("anomalies", f"{len(ctx['anomalies'])} flagged transactions, e.g. " + "; ".join(f"{a['merchant']} {fi(a['amount'])} on {a['date']}" for a in ctx["anomalies"][:3])))
    for g in ctx.get("goals", []):
        facts.append((f"goal_{g['name']}", f"Goal '{g['name']}': target {fc(g['target_amount'])} by {g['target_date']}, {g.get('progress', 0) * 100:.0f}% done, success probability {g.get('feasibility', 0) * 100:.0f}%."))
    if ctx.get("risk"):
        facts.append(("risk", f"Risk profile is {ctx['risk']['profile']} (expected return {ctx['risk']['expected_return_pct']}%)."))
    return facts


def _answer_rules(intent: str, msg: str, ctx: dict[str, Any]) -> tuple[str, dict]:
    s: FinancialSnapshot = ctx["snapshot"]
    h = ctx.get("health") or {}
    data: dict[str, Any] = {}
    inc = max(s.monthly_income, 1)

    if intent == "greeting":
        return (f"Namaste! 👋 I'm your finVerse AI assistant. Your health score is **{h.get('score', 0):.0f}/100** and you're saving **{s.savings_rate * 100:.0f}%** of your income. Ask me about spending, goals, taxes, or what-if scenarios.", data)

    if intent == "spending":
        cats = list(s.categories.items())
        if not cats:
            return ("I don't see enough transactions yet. Import a bank statement CSV and I'll break your spending down.", data)
        lines = [f"- **{k}**: {fi(v)}/month ({v / inc * 100:.0f}% of income)" for k, v in cats[:5]]
        disc = {k: v for k, v in cats if k in ("Food & Dining", "Shopping", "Entertainment", "Travel", "Personal Care")}
        tip = ""
        if disc:
            k, v = max(disc.items(), key=lambda x: x[1])
            tip = f"\n\n💡 **{k}** is your biggest discretionary bucket. Cutting it by 20% frees **{fi(v * 0.2)}/month**, or about **{fc(v * 0.2 * 12)}/year**, which invested in a SIP at 12% for 10 years grows to **{fc(v * 0.2 * 230)}**."
        data["categories"] = dict(cats[:6])
        return ("Here's where your money goes on average (last 6 months):\n\n" + "\n".join(lines) + f"\n\nTotal spending: **{fi(s.monthly_expenses)}/month** vs income **{fi(s.monthly_income)}**." + tip, data)

    if intent == "savings":
        target = 0.30 * inc
        current = s.monthly_income - s.monthly_expenses
        gap = max(target - current, 0)
        msg_ = f"You're saving **{fi(current)}/month ({s.savings_rate * 100:.0f}%)**. "
        msg_ += f"To reach a 30% savings rate you need **{fi(gap)}** more each month. " if gap > 0 else "That's above the 30% benchmark. Excellent! "
        msg_ += "\n\nQuick wins:\n- Move subscriptions to annual plans and cancel unused OTT apps\n- Set a weekly UPI limit for food delivery\n- Auto-debit SIPs on salary day (pay yourself first)\n- Use the 48-hour rule for purchases above ₹5,000"
        return (msg_, data)

    if intent == "afford":
        amt = _parse_amount(msg)
        if not amt:
            return ("Tell me the price, e.g. *“Can I afford a ₹12 lakh car?”*, and I'll check it against your cash, surplus and emergency fund.", data)
        surplus = s.monthly_income - s.monthly_expenses - s.monthly_investment
        ef_need = 6 * s.monthly_essentials
        free_cash = max(s.liquid_savings - ef_need, 0)
        emi = amt * 0.8 * (0.09 / 12) / (1 - (1 + 0.09 / 12) ** -60)
        new_dti = (s.monthly_emi + emi) / inc
        data.update({"amount": amt, "emi": round(emi), "new_dti": round(new_dti, 3), "free_cash": round(free_cash)})
        if amt <= free_cash:
            verdict = f"✅ **Yes.** You can pay {fc(amt)} from savings and still keep a 6-month emergency fund ({fc(ef_need)})."
        elif new_dti <= 0.35 and emi <= surplus:
            verdict = f"🟡 **Yes, with a loan.** With 20% down ({fc(amt * 0.2)}) and a 5-year loan at 9%, the EMI is about **{fi(emi)}/month**, taking EMIs to **{new_dti * 100:.0f}%** of income (keep it under 35%)."
        else:
            months = math.ceil(max(amt * 0.2 - free_cash, 0) / max(surplus, 1)) if surplus > 0 else None
            verdict = f"🔴 **Not yet.** The EMI (~{fi(emi)}) would push EMIs to **{new_dti * 100:.0f}%** of income or exceed your surplus of {fi(surplus)}." + (f" Save for about **{months} months** for a bigger down payment." if months else "")
        return (verdict + "\n\nTry the **What-If Simulator** with this EMI to see the 10-year impact on your net worth.", data)

    if intent == "investment":
        risk = ctx.get("risk") or {}
        ideal = 0.2 * inc
        txt = f"You invest **{fi(s.monthly_investment)}/month** ({s.monthly_investment / inc * 100:.0f}% of income). "
        txt += f"A good target is at least **{fi(ideal)}** (20%). " if s.monthly_investment < ideal else "That beats the 20% benchmark. "
        if risk:
            alloc = ", ".join(f"{a['asset']} {a['pct']}%" for a in risk["allocation"][:4])
            txt += f"\n\nFor your **{risk['profile']}** profile, a suggested mix: {alloc}."
        sip = max(s.monthly_investment, ideal)
        fv = sip * (((1 + 0.12 / 12) ** 180 - 1) / (0.12 / 12))
        txt += f"\n\n📈 {fi(sip)}/month at 12% for 15 years ≈ **{fc(fv)}**. With a 10% annual step-up it is roughly **{fc(fv * 1.75)}**."
        return (txt, data)

    if intent == "emergency":
        months = s.liquid_savings / max(s.monthly_essentials, 1)
        need = max(6 * s.monthly_essentials - s.liquid_savings, 0)
        txt = f"Your liquid savings of **{fc(s.liquid_savings)}** cover **{months:.1f} months** of essential expenses ({fi(s.monthly_essentials)}/month). "
        txt += f"Add **{fc(need)}** to reach the 6-month benchmark. A liquid fund or sweep-in FD is ideal." if need > 0 else "You're above the 6-month benchmark. Consider moving the excess into investments."
        return (txt, data)

    if intent == "tax":
        inv80c = min(s.monthly_investment * 12 * 0.4, 150000)
        return (
            "Tax-saving moves for salaried Indians (old regime):\n\n"
            "- **80C (₹1.5L)**: ELSS SIP (3-yr lock-in), PPF, EPF/VPF, term insurance, home-loan principal\n"
            "- **80CCD(1B) (₹50K extra)**: NPS Tier-1\n- **80D (₹25K–₹75K)**: health insurance for self & parents\n- **HRA / 24(b)**: rent receipts and home-loan interest up to ₹2L\n\n"
            f"If about {fc(inv80c)} of your yearly SIPs were ELSS, you'd already cover much of 80C. At the 30% slab, maxing 80C + NPS saves up to **₹62,400** in tax. Compare against the new regime before filing.",
            data,
        )

    if intent == "health":
        if not h:
            return ("I need a bit more data to compute your score.", data)
        fac = sorted(h["factors"], key=lambda f: f["contribution"])
        lines = [f"- {f['label']}: {f['display_value']} ({f['contribution']:+.1f} pts)" for f in fac]
        tips = "\n".join(f"- {t['text']}" for t in h.get("tips", [])[:2])
        return (f"Your Financial Health Score is **{h['score']:.0f}/100 · {h['label']}**.\n\nFactor contributions vs a 50-point baseline:\n" + "\n".join(lines) + (f"\n\nTo improve:\n{tips}" if tips else ""), data)

    if intent == "goals":
        goals = ctx.get("goals") or []
        if not goals:
            return ("You haven't set any goals yet. Add one (home down payment, car, wedding, retirement) on the **Goals** page and I'll compute its success probability.", data)
        lines = [f"- **{g['name']}**: {g['progress'] * 100:.0f}% funded, {g['feasibility'] * 100:.0f}% probability, needs ~{fi(g['required_monthly'])}/month" for g in goals]
        return ("Your goals at a glance:\n\n" + "\n".join(lines), data)

    if intent == "anomaly":
        an = ctx.get("anomalies") or []
        if not an:
            return ("No unusual transactions right now. Your spending patterns look consistent. ✅", data)
        lines = [f"- **{a['merchant']}** · {fi(a['amount'])} on {a['date']}: {a['anomaly_reason']}" for a in an[:4]]
        return (f"I flagged **{len(an)}** unusual transactions. The most notable:\n\n" + "\n".join(lines) + "\n\nReview them on the **Anomalies** page and mark legitimate ones as normal.", data)

    if intent == "forecast":
        fc_ = ctx.get("forecast")
        if fc_:
            crore = next((m for m in fc_["milestones"] if m["amount"] == 1e7 and m["type"] == "wealth"), None)
            y10 = fc_["years"][min(9, len(fc_["years"]) - 1)]
            txt = f"{fc_['summary']}\n\nIn 10 years: median **{fc(y10['p50'])}** (range {fc(y10['p10'])} – {fc(y10['p90'])})."
            if crore:
                txt += f"\n\n🎯 At your current pace you cross **₹1 crore in about {crore['year']:.0f} years** (age {crore['age']})."
            txt += "\n\nOpen the **Financial Time Machine** to scrub through the years."
            return (txt, data)
        return ("Open the Financial Time Machine to see your projected wealth.", data)

    if intent == "debt":
        dti = s.monthly_emi / inc
        return (f"Your EMIs total **{fi(s.monthly_emi)}/month ({dti * 100:.0f}% of income)** with outstanding debt of **{fc(s.debt)}**. "
                + ("That's healthy (under 15%)." if dti < 0.15 else "Aim to bring it under 15-20%. Prepay the highest-rate loan with bonuses, and never revolve credit-card dues (36%+ interest)."), data)

    if intent == "insurance":
        cover = s.monthly_income * 12 * 12
        return (f"Rule of thumb: term cover of about **{fc(cover)}** (12x annual income) if anyone depends on you, plus a **₹10–15 lakh** family-floater health policy with a super top-up. Keep insurance and investments separate.", data)

    return (f"Here's a snapshot: income **{fi(s.monthly_income)}**, spending **{fi(s.monthly_expenses)}**, investing **{fi(s.monthly_investment)}** per month, net worth **{fc(s.net_worth)}**. Ask me about spending, savings, goals, tax, investments, or try *“Can I afford a ₹10 lakh car?”*", data)


# ------------------------------------------------------------------ audience modes
MODES = ("simple", "analyst", "executive")

MODE_STYLE = {
    "simple": "Write for a layperson: plain English, no jargon (say 'monthly investment' not 'SIP', 'loan payment' not 'EMI'), "
              "express ratios as 'X of every ₹100', start with a clear yes/no or one-sentence verdict, and end with one simple next step.",
    "analyst": "Write for a business analyst: precise, include the relevant metrics, ratios, benchmarks and assumptions used; use bullets.",
    "executive": "Write for an executive: start with '**Bottom line:**' in one sentence, then at most three bullets with ₹ impact (lakh/crore), then the decision.",
}

# jargon → plain words for the Simple view (applied to rule answers)
_PLAIN = [
    (r"\bSIPs?\b", "monthly investment"), (r"\bEMIs?\b", "loan payment"), (r"\bP10\b", "bad case"), (r"\bP90\b", "good case"),
    (r"\bP50\b", "most likely"), (r"\bmedian\b", "most likely"), (r"debt-to-income", "share of income going to loans"),
    (r"\bliquid fund\b", "easy-access savings fund"), (r"\bcorpus\b", "savings pot"), (r"\bnet worth\b", "what you own minus what you owe"),
]


def _metrics(ctx: dict[str, Any]) -> dict[str, float]:
    s: FinancialSnapshot = ctx["snapshot"]
    inc = max(s.monthly_income, 1)
    return {
        "savings_rate": s.savings_rate * 100,
        "per100": max(round(s.savings_rate * 100), 0),
        "dti": s.monthly_emi / inc * 100,
        "runway": s.liquid_savings / max(s.monthly_essentials, 1),
        "net_worth": s.net_worth,
    }


def adapt_to_mode(text: str, intent: str, mode: str, ctx: dict[str, Any]) -> str:
    """Rewrite a rule-engine answer for the active audience (simple / analyst / executive)."""
    mode = mode if mode in MODES else "analyst"
    m = _metrics(ctx)
    h = ctx.get("health") or {}
    if mode == "simple":
        out = re.sub(r"\n\n📚 \*Good to know:\*.*$", "", text, flags=re.S)
        for pat, rep in _PLAIN:
            out = re.sub(pat, rep, out, flags=re.I)
        lead = (f"**In short:** you keep ₹{m['per100']:.0f} of every ₹100 you earn"
                + (f", and your money health is {h['score']:.0f} out of 100." if h else "."))
        return f"{lead}\n\n{out}" if intent in ("general", "greeting", "health", "savings") else out
    if mode == "executive":
        first = re.split(r"(?<=[.!?])\s|\n", re.sub(r"[*_]", "", text).strip(), maxsplit=1)[0]
        return (f"**Bottom line:** {first}\n\n"
                f"- Net worth {fc(m['net_worth'])} · savings rate {m['savings_rate']:.0f}%\n"
                f"- Liquidity {m['runway']:.1f} months · leverage {m['dti']:.0f}% DTI\n\n"
                f"**Detail:** {text}")
    return (f"{text}\n\n*Inputs used (6-mo trailing):* savings rate {m['savings_rate']:.1f}% · DTI {m['dti']:.1f}% · "
            f"runway {m['runway']:.2f} mo · net worth {fc(m['net_worth'])}. *Intent:* `{intent}`.")


def _call_llm(question: str, facts: list[tuple[str, str]], draft: str, history: list[dict], mode: str = "analyst") -> tuple[str | None, str]:
    if not (settings.OPENAI_API_KEY or settings.GEMINI_API_KEY):
        return None, "rules"
    import httpx

    context = "\n".join(f"- {d}" for _, d in facts)
    system = (
        "You are finVerse AI, a friendly, precise personal-finance assistant for Indian users. "
        "Use ₹ with Indian lakh/crore formatting. Ground every number in the provided user facts; never invent figures. "
        "Be concise (under 180 words), use markdown bullets, and end with one actionable next step. Not SEBI-registered advice. "
        + MODE_STYLE.get(mode, MODE_STYLE["analyst"])
    )
    user = f"User facts:\n{context}\n\nDraft answer from rules engine:\n{draft}\n\nQuestion: {question}"
    try:
        if settings.OPENAI_API_KEY:
            msgs = [{"role": "system", "content": system}] + [m for m in history[-6:] if m.get("role") in ("user", "assistant")] + [{"role": "user", "content": user}]
            r = httpx.post(
                "https://api.openai.com/v1/chat/completions",
                headers={"Authorization": f"Bearer {settings.OPENAI_API_KEY}"},
                json={"model": settings.OPENAI_MODEL, "messages": msgs, "temperature": 0.3},
                timeout=20,
            )
            r.raise_for_status()
            return r.json()["choices"][0]["message"]["content"], "openai"
        r = httpx.post(
            f"https://generativelanguage.googleapis.com/v1beta/models/{settings.GEMINI_MODEL}:generateContent",
            params={"key": settings.GEMINI_API_KEY},
            json={"systemInstruction": {"parts": [{"text": system}]}, "contents": [{"role": "user", "parts": [{"text": user}]}]},
            timeout=20,
        )
        r.raise_for_status()
        return r.json()["candidates"][0]["content"]["parts"][0]["text"], "gemini"
    except Exception as exc:
        log.warning("LLM call failed, using rules: %s", exc)
        return None, "rules"


def answer(message: str, ctx: dict[str, Any], history: list[dict] | None = None, mode: str = "analyst") -> dict[str, Any]:
    intent = classify_intent(message)
    facts = build_facts(ctx)
    corpus = facts + KNOWLEDGE_BASE
    retrieved = _tfidf_rank(message, corpus, k=4)
    text, data = _answer_rules(intent, message, ctx)
    kb_hits = [d for k, d in retrieved if k in dict(KNOWLEDGE_BASE)]
    if intent in ("general", "tax", "investment", "insurance") and kb_hits and kb_hits[0] not in text:
        text += f"\n\n📚 *Good to know:* {kb_hits[0]}"
    mode = mode if mode in MODES else "analyst"
    llm_text, engine = _call_llm(message, facts + retrieved, text, history or [], mode)
    if not llm_text:
        text = adapt_to_mode(text, intent, mode, ctx)
    others = [q for q in SUGGESTIONS if classify_intent(q) != intent]
    return {
        "answer": llm_text or text,
        "intent": intent,
        "sources": [k for k, _ in retrieved],
        "suggestions": others[:3],
        "engine": engine,
        "mode": mode,
        "data": data,
    }
