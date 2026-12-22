/**
 * Live ML: a Zoho Catalyst function (finverse_ml) serving the real trained models
 * (Keras LSTM forecast, XGBoost risk classifier, Isolation Forest anomalies) in plain JS.
 * Every call has a ~4 s budget; on any error or timeout callers fall back silently to the
 * in-browser engine. After a failure the endpoint is skipped for a minute.
 */
import type { Forecast, GoalInput, RiskAnswers, RiskResult, Transaction } from "./types";
import type { Snapshot } from "./demo/engine";

export const ML_URL = (process.env.NEXT_PUBLIC_ML_URL || "").replace(/\/?$/, "/");
const ENABLED = !!process.env.NEXT_PUBLIC_ML_URL;
const TIMEOUT_MS = 4000;
let downUntil = 0;

async function call<T>(path: string, body: unknown): Promise<T> {
  if (!ENABLED || typeof window === "undefined") throw new Error("ML endpoint not configured");
  if (Date.now() < downUntil) throw new Error("ML endpoint recently unavailable");
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(ML_URL + path, {
      method: "POST", headers: { "Content-Type": "text/plain;charset=UTF-8" }, signal: ctl.signal, // simple request: no CORS preflight
      body: JSON.stringify(body),
    });
    const j = await r.json();
    if (!r.ok || j.error) throw new Error(j.error || `HTTP ${r.status}`);
    return j as T;
  } catch (e) {
    downUntil = Date.now() + 60_000;
    throw e;
  } finally { clearTimeout(t); }
}

const slimSnapshot = (s: Snapshot) => ({
  monthly_income: s.monthly_income, monthly_expenses: s.monthly_expenses, monthly_essentials: s.monthly_essentials, monthly_emi: s.monthly_emi,
  monthly_investment: s.monthly_investment, liquid_savings: s.liquid_savings, investments_value: s.investments_value, other_assets: s.other_assets,
  debt: s.debt, age: s.age, dependents: s.dependents, salary_growth_pct: s.salary_growth_pct, risk_profile: s.risk_profile,
  series: s.series.map((p) => ({ month: p.month, income: p.income, expense: p.expense, investment: p.investment, net_flow: p.net_flow })),
});

export async function mlForecast(s: Snapshot, years: number, goals: GoalInput[]): Promise<Forecast> {
  const f = await call<Forecast & { years: unknown[] }>("forecast", { snapshot: slimSnapshot(s), years, goals: goals.map((g) => ({ name: g.name, target_amount: g.target_amount, target_date: g.target_date })) });
  if (!Array.isArray(f.years) || f.years.length !== years || !f.model) throw new Error("Malformed forecast");
  return f;
}

export async function mlRisk(a: RiskAnswers, s: Snapshot): Promise<RiskResult> {
  const r = await call<RiskResult & { model?: string }>("risk", { answers: a, snapshot: slimSnapshot(s) });
  if (!r.profile || !r.probabilities || !Array.isArray(r.allocation)) throw new Error("Malformed risk result");
  return { ...r, method: r.model || r.method, answers: a };
}

export interface MlAnomalyRow { id: number; is_anomaly: boolean; anomaly_score: number; anomaly_reason: string | null }
export async function mlAnomalies(txs: Transaction[]): Promise<{ results: MlAnomalyRow[]; model: string }> {
  const r = await call<{ results: MlAnomalyRow[]; model: string }>("anomalies", {
    transactions: txs.map((t) => ({ id: t.id, date: t.date, amount: t.amount, type: t.type, category: t.category, merchant: t.merchant, payment_method: t.payment_method })),
  });
  if (!Array.isArray(r.results) || !r.model) throw new Error("Malformed anomaly result");
  return r;
}

/** Merge server flags into transactions (dismissed ones stay unflagged, non-expenses are cleared). */
export function applyAnomalies(txs: Transaction[], rows: MlAnomalyRow[]): Transaction[] {
  const by = new Map(rows.map((r) => [r.id, r]));
  return txs.map((t) => {
    if (t.type !== "expense") return { ...t, is_anomaly: false, anomaly_score: 0, anomaly_reason: null };
    const r = by.get(t.id);
    if (!r) return t;
    return { ...t, is_anomaly: r.is_anomaly && !t.anomaly_dismissed, anomaly_score: r.anomaly_score, anomaly_reason: r.anomaly_reason };
  });
}
