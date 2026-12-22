/** Live analyst: a Zoho Catalyst function that calls Gemini with Google Search grounding (key stays server-side). */
import { inr } from "./format";
import type { AssistantCtx } from "./demo/assistant";
import { netWorth, savingsRate } from "./demo/engine";
import type { ChatResponse } from "./types";

export const ANALYST_URL = process.env.NEXT_PUBLIC_ANALYST_URL || "";

export function snapshotContext(c: AssistantCtx): string {
  const { s, health: h } = c;
  const lines = [
    `Monthly income ${inr(s.monthly_income)}; expenses ${inr(s.monthly_expenses)} (essentials ${inr(s.monthly_essentials)}); EMIs ${inr(s.monthly_emi)}; investing ${inr(s.monthly_investment)}/month; savings rate ${(savingsRate(s) * 100).toFixed(0)}%.`,
    `Net worth ${inr(netWorth(s))}: liquid savings ${inr(s.liquid_savings)}, investments ${inr(s.investments_value)}, other assets ${inr(s.other_assets)}, debt ${inr(s.debt)}.`,
    `Emergency fund covers ${(s.liquid_savings / Math.max(s.monthly_expenses, 1)).toFixed(1)} months of expenses.`,
    `Age ${s.age}; dependents ${s.dependents}; expected salary growth ${s.salary_growth_pct}%/yr; risk profile ${c.risk?.profile ?? s.risk_profile}.`,
    `Top spending: ${s.categories.slice(0, 6).map(([k, v]) => `${k} ${inr(v)}`).join(", ")}.`,
    `Financial health score ${h.score.toFixed(0)}/100 (${h.label}).`,
    c.goals.length ? `Goals: ${c.goals.map((g) => `${g.name} ${inr(g.current_amount)}/${inr(g.target_amount)} by ${g.target_date} (${g.status.replace("_", " ")}, needs ${inr(g.required_monthly)}/mo)`).join("; ")}.` : "No goals set.",
    `Unusual transactions flagged: ${c.anomalies.count}.`,
  ];
  if (c.risk?.allocation?.length) lines.push(`Suggested allocation: ${c.risk.allocation.map((a) => `${a.asset} ${a.pct}%`).join(", ")}.`);
  return lines.join("\n");
}

export async function askLive(message: string, history: { role: string; content: string }[], mode: string, context: string): Promise<ChatResponse> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 32000);
  try {
    const r = await fetch(ANALYST_URL, {
      method: "POST", headers: { "Content-Type": "text/plain;charset=UTF-8" }, signal: ctl.signal, // simple request: no CORS preflight
      body: JSON.stringify({ message, history: history.slice(-12), mode, context }),
    });
    const j = await r.json();
    if (!r.ok || !j.answer) throw new Error(j.error || `HTTP ${r.status}`);
    return { answer: j.answer, intent: j.searched ? "live" : "analysis", sources: [], links: j.links || [], suggestions: j.suggestions || [], engine: j.engine || "live analyst" };
  } finally { clearTimeout(t); }
}
