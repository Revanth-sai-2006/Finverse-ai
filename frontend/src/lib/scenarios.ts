import { Briefcase, Car, Flame, Rocket, TrendingDown, TrendingUp, type LucideIcon } from "lucide-react";
import type { SimParams, SimResult } from "./types";

export const SIM_DEFAULTS: SimParams = {
  years: 10, salary_hike_pct: 0, salary_growth_pct: null, new_emi: 0, new_emi_months: 60, sip_change: 0, sip_step_up_pct: 0, job_loss_months: 0,
  job_loss_start_month: 6, inflation_pct: 6, market_return_pct: 11, expense_change_pct: 0, one_time_expense: 0, one_time_expense_month: 1,
};

export interface Preset { id: string; label: string; simple: string; exec: string; icon: LucideIcon; kind: "shock" | "opportunity"; p: Partial<SimParams> }

export const PRESETS: Preset[] = [
  { id: "jobloss", label: "6-month job loss", simple: "What if I lose my job for 6 months?", exec: "Income shock · 6 months", icon: Briefcase, kind: "shock", p: { job_loss_months: 6, job_loss_start_month: 6 } },
  { id: "bear", label: "Lost decade (6% returns)", simple: "What if the stock market does badly for years?", exec: "Market: 6% p.a. for 10 years", icon: TrendingDown, kind: "shock", p: { market_return_pct: 6 } },
  { id: "inflation", label: "High inflation (8%)", simple: "What if prices rise faster than usual?", exec: "Inflation at 8% p.a.", icon: Flame, kind: "shock", p: { inflation_pct: 8 } },
  { id: "car", label: "Buy a ₹12L car", simple: "What if I buy a ₹12 lakh car on loan?", exec: "₹12L car · 5-yr loan", icon: Car, kind: "shock", p: { new_emi: 19900, new_emi_months: 60, one_time_expense: 240000, one_time_expense_month: 3 } },
  { id: "promo", label: "Promotion (+30%)", simple: "What if I get a 30% raise and invest some of it?", exec: "+30% income, +₹15K SIP", icon: Rocket, kind: "opportunity", p: { salary_hike_pct: 30, sip_change: 15000 } },
  { id: "sip", label: "SIP boost + 10% step-up", simple: "What if I invest ₹10,000 more each month?", exec: "+₹10K SIP, 10% annual step-up", icon: TrendingUp, kind: "opportunity", p: { sip_change: 10000, sip_step_up_pct: 10 } },
];

export const STRESS_IDS = ["jobloss", "bear", "inflation"] as const;
export const presetParams = (id: string): SimParams => ({ ...SIM_DEFAULTS, ...(PRESETS.find((p) => p.id === id)?.p ?? {}) });

/** Baseline parameters for a scenario: same horizon and salary assumptions, default economy, no shocks. */
export const baselineFor = (p: SimParams): SimParams => ({ ...SIM_DEFAULTS, years: p.years, salary_growth_pct: p.salary_growth_pct ?? null });

/**
 * The simulation engine's own baseline inherits the scenario's economy (inflation / market return), so a pure
 * macro scenario would be compared with itself. Re-anchor every scenario on a common default-economy baseline.
 */
export function vsDefaultBaseline(res: SimResult, base: SimResult): SimResult {
  const b = base.baseline;
  const delta = res.scenario.final_net_worth - b.final_net_worth;
  const series = res.series.map((s, i) => ({ ...s, baseline: base.series[i]?.baseline ?? s.baseline }));
  const fmt = (n: number) => (Math.abs(n) >= 1e7 ? `₹${(n / 1e7).toFixed(2)} Cr` : `₹${(n / 1e5).toFixed(2)} L`);
  const first = `In ${res.params.years} years this scenario leaves you with ${fmt(Math.abs(delta))} ${delta >= 0 ? "more" : "less"} net worth than your current path (${fmt(res.scenario.final_net_worth)} vs ${fmt(b.final_net_worth)}).`;
  return { ...res, baseline: b, series, delta, delta_pct: b.final_net_worth ? (delta / Math.abs(b.final_net_worth)) * 100 : 0, insights: [first, ...res.insights.slice(1)] };
}
