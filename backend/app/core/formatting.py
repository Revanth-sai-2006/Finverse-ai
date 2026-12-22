"""Indian currency formatting helpers (₹, lakh / crore)."""


def format_inr(amount: float, decimals: int = 0) -> str:
    """Format a number using the Indian digit grouping: ₹12,34,567."""
    neg = amount < 0
    amount = abs(float(amount))
    whole = int(round(amount)) if decimals == 0 else int(amount)
    s = str(whole)
    if len(s) > 3:
        head, tail = s[:-3], s[-3:]
        groups = []
        while len(head) > 2:
            groups.insert(0, head[-2:])
            head = head[:-2]
        if head:
            groups.insert(0, head)
        s = ",".join(groups + [tail])
    if decimals:
        frac = f"{amount - whole:.{decimals}f}"[1:]
        s += frac
    return f"{'-' if neg else ''}₹{s}"


def format_compact_inr(amount: float) -> str:
    """₹1.25 Cr / ₹4.3 L / ₹12.5K style."""
    neg = amount < 0
    a = abs(float(amount))
    if a >= 1e7:
        out = f"₹{a / 1e7:.2f} Cr"
    elif a >= 1e5:
        out = f"₹{a / 1e5:.2f} L"
    elif a >= 1e3:
        out = f"₹{a / 1e3:.1f}K"
    else:
        out = f"₹{a:.0f}"
    return ("-" if neg else "") + out
