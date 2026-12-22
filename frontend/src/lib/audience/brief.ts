/** Gathers everything the Executive view and the printable brief need, in parallel. */
import { api } from "../api";
import { PRESETS, SIM_DEFAULTS, STRESS_IDS, presetParams, vsDefaultBaseline } from "../scenarios";
import type { AnomalyList, Dashboard, Forecast, Goal, HealthScore, RiskResult, SimResult } from "../types";
import { Decision, derive, Derived, execDecisions } from "./narrative";

export interface StressRow { id: string; label: string; result: SimResult }
export interface ExecBrief {
  d: Dashboard; health: HealthScore; forecast: Forecast; risk: RiskResult; goals: Goal[]; anomalies: AnomalyList;
  stress: StressRow[]; decisions: Decision[]; x: Derived; asOf: Date;
}

export async function loadExecBrief(): Promise<ExecBrief> {
  const [d, health, forecast, risk, goals, anomalies, ...sims] = await Promise.all([
    api.dashboard(), api.health(), api.forecast(30), api.risk(), api.goals(), api.anomalies(),
    api.simulate(SIM_DEFAULTS), ...STRESS_IDS.map((id) => api.simulate(presetParams(id))),
  ]);
  const base = sims[0] as SimResult;
  const stress = STRESS_IDS.map((id, i) => ({ id, label: PRESETS.find((p) => p.id === id)!.exec, result: vsDefaultBaseline(sims[i + 1] as SimResult, base) }));
  return {
    d: d as Dashboard, health: health as HealthScore, forecast: forecast as Forecast, risk: risk as RiskResult, goals: goals as Goal[], anomalies: anomalies as AnomalyList,
    stress, decisions: execDecisions(d as Dashboard, health as HealthScore, goals as Goal[], anomalies as AnomalyList, risk as RiskResult), x: derive(d as Dashboard, health as HealthScore), asOf: new Date(),
  };
}

/** Allocation of the balance sheet for the Executive view. */
export function balanceSheet(d: Dashboard) {
  const k = d.kpis;
  return [
    { key: "investments", label: "Investments", value: k.investments },
    { key: "cash", label: "Cash & bank", value: k.cash },
    { key: "other", label: "Gold & other assets", value: k.other_assets },
  ].filter((r) => r.value > 0);
}

/** Estimated bad-year drawdown on the investment book: μ − 2σ. */
export function badYear(risk: RiskResult, investments: number) {
  const pct = Math.min(risk.expected_return_pct - 2 * risk.expected_volatility_pct, 0);
  return { pct, amount: (investments * pct) / 100 };
}
