const inr0 = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const num0 = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

/** ₹12,34,567 (Indian digit grouping) */
export function inr(n: number | null | undefined): string {
  if (n == null || Number.isNaN(n)) return "₹0";
  return inr0.format(Math.round(n));
}

/** ₹1.25 Cr · ₹4.30 L · ₹12.5K */
export function inrCompact(n: number | null | undefined, digits = 2): string {
  if (n == null || Number.isNaN(n)) return "₹0";
  const neg = n < 0;
  const a = Math.abs(n);
  let s: string;
  if (a >= 1e7) s = `₹${(a / 1e7).toFixed(digits)} Cr`;
  else if (a >= 1e5) s = `₹${(a / 1e5).toFixed(digits)} L`;
  else if (a >= 1e3) s = `₹${(a / 1e3).toFixed(1)}K`;
  else s = `₹${a.toFixed(0)}`;
  return (neg ? "-" : "") + s;
}

/** axis ticks: 1.2Cr / 45L / 12K */
export function inrAxis(n: number): string {
  const a = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (a >= 1e7) return `${sign}${+(a / 1e7).toFixed(1)}Cr`;
  if (a >= 1e5) return `${sign}${+(a / 1e5).toFixed(1)}L`;
  if (a >= 1e3) return `${sign}${+(a / 1e3).toFixed(0)}K`;
  return `${sign}${a.toFixed(0)}`;
}

export const numIN = (n: number) => num0.format(n);
export const pct = (n: number, d = 1) => `${n.toFixed(d)}%`;

export function monthLabel(m: string): string {
  // "2026-04" → "Apr 26"
  const [y, mo] = m.split("-").map(Number);
  return new Date(y, (mo || 1) - 1, 1).toLocaleDateString("en-IN", { month: "short", year: "2-digit" });
}

export function dateLabel(d: string): string {
  return new Date(d + "T00:00:00").toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export function isoDate(d: Date): string {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
}

/** parse "12 lakh", "1.5cr", "45k", "₹2,50,000" */
export function parseAmount(s: string): number | null {
  const m = s.toLowerCase().replace(/,/g, "").match(/(?:₹|rs\.?|inr)?\s*([\d.]+)\s*(lakhs?|lac|l|crores?|cr|k|thousand)?\b/);
  if (!m) return null;
  const v = parseFloat(m[1]);
  if (Number.isNaN(v)) return null;
  const u = m[2] || "";
  const mult = u.startsWith("l") ? 1e5 : u.startsWith("c") ? 1e7 : u === "k" || u === "thousand" ? 1e3 : 1;
  const out = v * mult;
  return out >= 500 ? out : null;
}

export function cn(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(" ");
}

/** Spoken-style rupees for the Simple view: ₹45,000 · ₹4.3 lakh · ₹1.25 crore */
export function inrWords(n: number | null | undefined): string {
  if (n == null || Number.isNaN(n)) return "₹0";
  const neg = n < 0;
  const a = Math.abs(n);
  let s: string;
  if (a >= 1e7) s = `₹${+(a / 1e7).toFixed(2)} crore`;
  else if (a >= 1e5) s = `₹${+(a / 1e5).toFixed(1)} lakh`;
  else s = inr0.format(Math.round(a));
  return (neg ? "-" : "") + s;
}

/** Signed compact rupees: +₹4.30 L / −₹1.20 Cr */
export function inrSigned(n: number, compact = true): string {
  const s = compact ? inrCompact(Math.abs(n)) : inr(Math.abs(n));
  return `${n >= 0 ? "+" : "−"}${s}`;
}

export function signedPct(n: number, d = 1): string {
  return `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(d)}%`;
}

/** Download rows as a CSV file (client side). */
export function downloadCsv(filename: string, rows: (string | number | null | undefined)[][]): void {
  const esc = (v: string | number | null | undefined) => {
    const s = v == null ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = rows.map((r) => r.map(esc).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
