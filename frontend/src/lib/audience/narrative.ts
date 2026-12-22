/**
 * Narrative layer: turns model output into audience-appropriate sentences, traffic lights,
 * action lists, chart captions and executive decisions with ₹ impact.
 * Pure functions, no React: easy to test and reuse in the printable brief.
 */
import { inr, inrCompact, inrWords } from "../format";
import type { AnomalyList, Dashboard, Forecast, Goal, HealthFactor, HealthScore, MonthPoint, RiskResult, SimResult } from "../types";
import type { Audience } from "./context";
import type { GlossaryKey } from "./glossary";
import type { Light } from "./copy";

// ------------------------------------------------------------------ helpers
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const curMonth = () => new Date().toISOString().slice(0, 7);
export const completeMonths = (cf: MonthPoint[]) => cf.filter((p) => p.month < curMonth());

/** Future value of a monthly SIP (end of month), optional annual step-up. */
export function fvSip(monthly: number, years: number, annualReturn = 0.11, stepUp = 0): number {
  const r = (1 + annualReturn) ** (1 / 12) - 1;
  let w = 0, c = monthly;
  for (let m = 1; m <= years * 12; m++) {
    w = w * (1 + r) + c;
    if (m % 12 === 0) c *= 1 + stepUp;
  }
  return w;
}
export const fvLump = (amt: number, years: number, r = 0.11) => amt * (1 + r) ** years;

export const factor = (h: HealthScore | null | undefined, key: string): HealthFactor | undefined => h?.factors.find((f) => f.key === key);

// ------------------------------------------------------------------ derived KPIs
export interface Derived {
  savingsRate: number; per100: number; investRate: number; runway: number; dti: number; emi: number; spendVsAvg: number;
  lastFull?: MonthPoint; prevFull?: MonthPoint; yoyFull?: MonthPoint; grossAssets: number; debtRatio: number; surplus: number;
}

export function derive(d: Dashboard, h?: HealthScore | null): Derived {
  const k = d.kpis;
  const comp = completeMonths(d.cash_flow);
  const last6 = comp.slice(-6);
  const emi = mean(last6.map((p) => p.emi));
  const inc = Math.max(k.monthly_income, 1);
  const ef = factor(h, "emergency_fund");
  const dtiF = factor(h, "debt_to_income");
  const grossAssets = k.cash + k.investments + k.other_assets;
  return {
    savingsRate: k.savings_rate,
    per100: Math.max(Math.round(k.savings_rate), 0),
    investRate: (k.monthly_investment / inc) * 100,
    runway: ef ? ef.value : k.cash / Math.max(k.monthly_expenses, 1),
    dti: dtiF ? dtiF.value * 100 : (emi / inc) * 100,
    emi,
    spendVsAvg: k.monthly_expenses ? ((k.last_month_expense - k.monthly_expenses) / k.monthly_expenses) * 100 : 0,
    lastFull: comp[comp.length - 1],
    prevFull: comp[comp.length - 2],
    yoyFull: comp[comp.length - 13],
    grossAssets,
    debtRatio: grossAssets ? (k.debt / grossAssets) * 100 : 0,
    surplus: k.monthly_income - k.monthly_expenses - k.monthly_investment,
  };
}

// ------------------------------------------------------------------ traffic lights
export const lightSavings = (pct: number): Light => (pct >= 20 ? "good" : pct >= 10 ? "watch" : "act");
export const lightRunway = (m: number): Light => (m >= 6 ? "good" : m >= 3 ? "watch" : "act");
export const lightDti = (pct: number): Light => (pct <= 15 ? "good" : pct <= 30 ? "watch" : "act");
export const lightSpend = (pct: number): Light => (pct <= 5 ? "good" : pct <= 15 ? "watch" : "act");
export const lightScore = (s: number): Light => (s >= 75 ? "good" : s >= 55 ? "watch" : "act");
export const lightFactor = (sub: number): Light => (sub >= 0.75 ? "good" : sub >= 0.45 ? "watch" : "act");
export const lightProb = (p: number): Light => (p >= 0.7 ? "good" : p >= 0.4 ? "watch" : "act");

export function savingsSentence(per100: number): string {
  if (per100 <= 0) return "Right now you spend about as much as you earn, or more.";
  return `You save ₹${per100} of every ₹100 you earn.`;
}

export interface Verdict { light: Light; headline: string; sub: string }
export function verdict(d: Dashboard, h?: HealthScore | null): Verdict {
  const x = derive(d, h);
  const lights = [lightSavings(x.savingsRate), lightRunway(x.runway), lightDti(x.dti), lightSpend(x.spendVsAvg)];
  const acts = lights.filter((l) => l === "act").length;
  const score = d.health.score;
  const light: Light = acts >= 2 || score < 50 ? "act" : acts === 1 || score < 70 ? "watch" : "good";
  const headline = light === "good" ? "You're doing well." : light === "watch" ? "You're on the right track." : "Your money needs some attention.";
  const tail = light === "good" ? "Keep it up." : light === "watch" ? "A couple of small changes will make a big difference." : "Don't worry, the steps below will help.";
  return { light, headline, sub: `${savingsSentence(x.per100)} ${tail}` };
}

export interface Tile { key: string; title: string; light: Light; big: string; line: string; term: GlossaryKey }
export function simpleTiles(d: Dashboard, h?: HealthScore | null): Tile[] {
  const x = derive(d, h);
  return [
    { key: "save", title: "Saving", term: "savings_rate", light: lightSavings(x.savingsRate), big: `₹${x.per100} of ₹100`, line: x.savingsRate >= 20 ? "You keep a healthy share of what you earn." : "Try to keep at least ₹20 of every ₹100." },
    { key: "net", title: "Safety net", term: "emergency_fund", light: lightRunway(x.runway), big: `${x.runway.toFixed(1)} months`, line: x.runway >= 6 ? "Your savings could cover essentials for over 6 months." : "Aim for 6 months of essential bills in the bank." },
    { key: "loans", title: "Loans", term: "debt_to_income", light: lightDti(x.dti), big: `₹${Math.round(x.dti)} of ₹100`, line: x.dti <= 15 ? "Loan payments are comfortably small." : "Loan payments take a big bite of your income." },
    { key: "spend", title: "Spending last month", term: "cash_flow", light: lightSpend(x.spendVsAvg), big: x.spendVsAvg >= 0 ? `${Math.round(x.spendVsAvg)}% more` : `${Math.round(-x.spendVsAvg)}% less`, line: `than your usual ${inrWords(d.kpis.monthly_expenses)} a month.` },
  ];
}

// ------------------------------------------------------------------ "What should I do next?"
export interface Action { id: string; title: string; why: string; href: string; light: Light; impact?: number }

export function nextActions(d: Dashboard, h?: HealthScore | null, goals?: Goal[] | null, a: Audience = "simple"): Action[] {
  const x = derive(d, h);
  const k = d.kpis;
  const out: Action[] = [];
  if (d.anomaly_count > 0)
    out.push({ id: "anom", light: "act", href: "/anomalies", title: a === "simple" ? `Check ${d.anomaly_count} unusual payment${d.anomaly_count > 1 ? "s" : ""}` : `Review ${d.anomaly_count} flagged transactions`,
      why: a === "simple" ? "Make sure you recognise them. If one wasn't you, call your bank. It takes a minute." : "Exceptions detected by Isolation Forest / z-score; confirm or dismiss to retrain the baseline." });
  if (x.runway < 6) {
    const ess = factor(h, "emergency_fund");
    const essMonthly = ess && ess.value > 0 ? k.cash / ess.value : k.monthly_expenses;
    const need = Math.max(6 * essMonthly - k.cash, 0);
    out.push({ id: "ef", light: lightRunway(x.runway), href: "/goals", impact: need, title: a === "simple" ? "Grow your safety net" : "Top up the emergency fund to 6 months",
      why: a === "simple" ? `Put aside about ${inrWords(need)} more in savings. Today it would last ${x.runway.toFixed(1)} months if your income stopped.` : `Runway ${x.runway.toFixed(1)} months; shortfall ${inrCompact(need)} vs 6-month benchmark.` });
  }
  if (x.savingsRate < 30) {
    const more = Math.max(0.3 * k.monthly_income - (k.monthly_income - k.monthly_expenses), 0);
    out.push({ id: "save", light: lightSavings(x.savingsRate), href: "/transactions", impact: more, title: a === "simple" ? `Save ${inrWords(more)} more a month` : "Lift savings rate to 30%",
      why: a === "simple" ? `That gets you to ₹30 of every ₹100. Look at eating out and shopping first. Invested for 10 years, that could grow to about ${inrWords(fvSip(more, 10))}.` : `+${inrCompact(more)}/mo closes the gap to the 30% benchmark (${x.savingsRate.toFixed(1)}% today); 10-yr FV ≈ ${inrCompact(fvSip(more, 10))}.` });
  }
  if (x.dti > 15)
    out.push({ id: "debt", light: lightDti(x.dti), href: "/what-if", title: a === "simple" ? "Pay down your loans faster" : "Reduce debt-to-income below 15%",
      why: a === "simple" ? `Loans take ₹${Math.round(x.dti)} of every ₹100 you earn. Use bonuses to pay off the costliest loan first.` : `DTI ${x.dti.toFixed(1)}%; prepay highest-rate facility (credit card > personal > auto > home).` });
  const lagging = (goals ?? []).filter((g) => g.status !== "on_track").sort((p, q) => p.feasibility - q.feasibility)[0];
  if (lagging) {
    const gap = Math.max(lagging.required_monthly - lagging.monthly_contribution, 0);
    out.push({ id: "goal", light: lightProb(lagging.feasibility), href: "/goals", impact: gap, title: a === "simple" ? `Give your "${lagging.name}" goal a push` : `Close funding gap: ${lagging.name}`,
      why: a === "simple" ? `Add ${inrWords(gap)} a month to make it very likely you reach it on time.` : `Success probability ${(lagging.feasibility * 100).toFixed(0)}%; +${inr(gap)}/mo required.` });
  }
  if (x.investRate < 20) {
    const more = Math.max(0.2 * k.monthly_income - k.monthly_investment, 0);
    out.push({ id: "invest", light: "watch", href: "/time-machine", impact: more, title: a === "simple" ? "Invest a little more each month" : "Raise investment ratio to 20%",
      why: a === "simple" ? `Adding ${inrWords(more)} a month to your investments could make a real difference over 10 years.` : `Investment ratio ${x.investRate.toFixed(1)}%; +${inrCompact(more)}/mo to benchmark.` });
  }
  if (out.length < 3)
    out.push({ id: "stepup", light: "good", href: "/what-if?preset=sip", title: a === "simple" ? "Raise your monthly investment a little every year" : "Add a 10% annual SIP step-up",
      why: a === "simple" ? "When your salary goes up, raise your monthly investment by 10%. Small steps, big results later." : `10% step-up on ${inrCompact(k.monthly_investment)}/mo adds ≈ ${inrCompact(fvSip(k.monthly_investment, 10, 0.11, 0.1) - fvSip(k.monthly_investment, 10))} over 10 years.` });
  return out.slice(0, 4);
}

// ------------------------------------------------------------------ chart captions (one sentence takeaway)
export function cashFlowCaption(cf: MonthPoint[], a: Audience): string {
  const comp = completeMonths(cf).slice(-6);
  if (!comp.length) return "Not enough history yet.";
  const inc = mean(comp.map((p) => p.income)), out = mean(comp.map((p) => p.expense));
  const inv = mean(comp.map((p) => p.investment));
  const kept = inc - out;
  const positiveMonths = comp.filter((p) => p.income > p.expense).length;
  if (a === "simple")
    return kept > 0
      ? `In the last ${comp.length} months, more money came in than went out in ${positiveMonths} of them. You kept about ${inrWords(kept)} a month.`
      : `In the last ${comp.length} months, you spent about as much as you earned. Small cuts will help you save.`;
  if (a === "executive") return `Operating surplus ${inrCompact(kept)}/mo over 6 months; ${inrCompact(inv)}/mo deployed into investments.`;
  return `6-mo avg: income ${inrCompact(inc)}, expense ${inrCompact(out)}, investment ${inrCompact(inv)}; net flow positive in ${positiveMonths}/${comp.length} months.`;
}

export function spendingCaption(cats: { category: string; amount: number }[], a: Audience): string {
  if (!cats.length) return "No spending in the last 30 days.";
  const total = cats.reduce((s, c) => s + c.amount, 0);
  const top = cats[0];
  const share = Math.round((top.amount / Math.max(total, 1)) * 100);
  if (a === "simple") return `Your biggest expense was ${/[A-Z]{2}/.test(top.category) ? top.category : top.category.toLowerCase()}: about ₹${share} of every ₹100 you spent.`;
  if (a === "executive") return `${top.category} is ${share}% of 30-day spend (${inrCompact(top.amount)} of ${inrCompact(total)}).`;
  const top3 = cats.slice(0, 3).reduce((s, c) => s + c.amount, 0);
  return `Top category ${top.category} ${share}%; top-3 concentration ${Math.round((top3 / Math.max(total, 1)) * 100)}% of ${inrCompact(total)} (30 days).`;
}

export function netWorthCaption(hist: { month: string; net_worth: number }[], a: Audience): string {
  if (hist.length < 2) return "";
  const first = hist[Math.max(hist.length - 13, 0)].net_worth, last = hist[hist.length - 1].net_worth;
  const ch = last - first;
  const pct = first ? (ch / Math.abs(first)) * 100 : 0;
  if (a === "simple") return ch >= 0 ? `What you own grew by ${inrWords(ch)} in the last year. That's real progress.` : `What you own went down by ${inrWords(-ch)} in the last year.`;
  if (a === "executive") return `Net worth ${ch >= 0 ? "up" : "down"} ${inrCompact(Math.abs(ch))} (${pct >= 0 ? "+" : ""}${pct.toFixed(1)}%) over 12 months.`;
  return `12-mo change ${ch >= 0 ? "+" : "−"}${inrCompact(Math.abs(ch))} (${pct.toFixed(1)}%); ${hist.length}-month series.`;
}

export function forecastCaption(f: Forecast, year: number, a: Audience, real: boolean): string {
  const y = f.years[Math.min(year, f.years.length) - 1];
  const defl = (v: number) => (real ? v / 1.06 ** year : v);
  if (a === "simple") return `If you keep going like this, in ${year} years you'll most likely have around ${inrWords(defl(y.p50))}. In a bad case it could be ${inrWords(defl(y.p10))}, in a good case ${inrWords(defl(y.p90))}.`;
  if (a === "executive") return `Year ${year}: base ${inrCompact(defl(y.p50))}, downside ${inrCompact(defl(y.p10))}, upside ${inrCompact(defl(y.p90))}.`;
  return `Y${year}: P50 ${inrCompact(defl(y.p50))}, 80% interval ${inrCompact(defl(y.p10))}–${inrCompact(defl(y.p90))}, contributions ${inrCompact(defl(y.contributions))} (${f.assumptions.paths} paths).`;
}

export function simCaption(r: SimResult, years: number, a: Audience): string {
  const d = r.delta;
  if (a === "simple") {
    const base = Math.abs(d) < 1000 ? `This doesn't really change your future.` : d >= 0 ? `You'd have about ${inrWords(d)} more in ${years} years.` : `You'd have about ${inrWords(-d)} less in ${years} years.`;
    const run = r.scenario.runway_breach_month ? ` Careful: your savings would run out around month ${r.scenario.runway_breach_month}.` : "";
    return base + run;
  }
  if (a === "executive") return `Δ net worth ${d >= 0 ? "+" : "−"}${inrCompact(Math.abs(d))} (${r.delta_pct >= 0 ? "+" : ""}${r.delta_pct.toFixed(1)}%) at year ${years}.`;
  return `Scenario ${inrCompact(r.scenario.final_net_worth)} vs baseline ${inrCompact(r.baseline.final_net_worth)} at Y${years}: Δ ${d >= 0 ? "+" : "−"}${inrCompact(Math.abs(d))} (${r.delta_pct.toFixed(1)}%).`;
}

export function healthHistoryCaption(h: HealthScore, a: Audience): string {
  if (h.history.length < 2) return "";
  const first = h.history[0].score, last = h.history[h.history.length - 1].score;
  const ch = last - first;
  if (a === "simple") return ch >= 1 ? `Your score went up ${ch.toFixed(0)} points over the last few months. Nice work.` : ch <= -1 ? `Your score dropped ${(-ch).toFixed(0)} points recently. The tips below will help.` : "Your score has stayed about the same recently.";
  return `${h.history.length}-month change ${ch >= 0 ? "+" : ""}${ch.toFixed(1)} pts (${first.toFixed(1)} → ${last.toFixed(1)}).`;
}

// ------------------------------------------------------------------ plain-English factor descriptions
export function simpleFactor(f: HealthFactor): { title: string; line: string } {
  const v = f.value;
  switch (f.key) {
    case "savings_rate": return { title: "Saving habit", line: v > 0 ? `You keep ₹${Math.round(v * 100)} of every ₹100 you earn. Aim for ₹30.` : "You're not keeping much of what you earn yet." };
    case "emergency_fund": return { title: "Safety net", line: `Your savings would cover ${v.toFixed(1)} months of essential bills. Aim for 6.` };
    case "debt_to_income": return { title: "Loans", line: `Loan payments take ₹${Math.round(v * 100)} of every ₹100 you earn. Under ₹15 is comfortable.` };
    case "investment_ratio": return { title: "Investing", line: `You invest ₹${Math.round(v * 100)} of every ₹100 you earn. Aim for ₹20.` };
    case "expense_volatility": return { title: "Steady spending", line: v <= 0.1 ? "Your spending is steady from month to month." : `Your spending jumps around by about ${Math.round(v * 100)}% between months.` };
    case "goal_progress": return { title: "Goals", line: f.display_value === "No goals yet" ? "You haven't set any goals yet." : `You've saved about ${Math.round(v * 100)}% of what your goals need.` };
    default: return { title: f.label, line: f.display_value };
  }
}

export const FACTOR_TERM: Record<string, GlossaryKey> = {
  savings_rate: "savings_rate", emergency_fund: "emergency_fund", debt_to_income: "debt_to_income",
  investment_ratio: "investment_ratio", expense_volatility: "expense_volatility", goal_progress: "goal_progress",
};

// ------------------------------------------------------------------ executive decisions with ₹ impact
export interface Decision { id: string; title: string; rationale: string; impact: number; impactLabel: string; href: string }

export function execDecisions(d: Dashboard, h: HealthScore | null, goals: Goal[] | null, anomalies: AnomalyList | null, risk: RiskResult | null): Decision[] {
  const k = d.kpis;
  const x = derive(d, h);
  const ret = (risk?.expected_return_pct ?? 10.5) / 100;
  const out: Decision[] = [];
  // 1 · deploy idle cash above a 6-month buffer
  const ef = factor(h, "emergency_fund");
  const essMonthly = ef && ef.value > 0 ? k.cash / ef.value : k.monthly_expenses;
  const excess = k.cash - 6 * essMonthly;
  if (excess > 50000) {
    const gain = fvLump(excess, 10, ret) - fvLump(excess, 10, 0.035);
    out.push({ id: "deploy", title: `Deploy ${inrCompact(excess)} of idle cash`, rationale: `Cash exceeds the 6-month buffer. Moving the excess from savings (≈3.5%) to the ${risk?.profile ?? "target"} allocation (≈${(ret * 100).toFixed(1)}%).`, impact: gain, impactLabel: "10-yr value", href: "/risk" });
  } else if (excess < 0) {
    out.push({ id: "buffer", title: `Build liquidity buffer by ${inrCompact(-excess)}`, rationale: `Runway is ${x.runway.toFixed(1)} months vs 6-month policy. Prevents forced asset sales in a shock.`, impact: -excess, impactLabel: "capital protected", href: "/what-if?preset=jobloss" });
  }
  // 2 · contribution step-up
  if (k.monthly_investment > 0) {
    const gain = fvSip(k.monthly_investment, 10, ret, 0.1) - fvSip(k.monthly_investment, 10, ret);
    out.push({ id: "stepup", title: "Index SIPs to income: 10% annual step-up", rationale: `Current deployment ${inrCompact(k.monthly_investment)}/mo (${x.investRate.toFixed(0)}% of income).`, impact: gain, impactLabel: "10-yr value", href: "/what-if?preset=sip" });
  }
  // 3 · debt
  if (k.debt > 0) {
    const interest = k.debt * 0.1 * Math.min(5, Math.max(k.debt / Math.max(x.emi * 12, 1), 1)) * 0.55;
    out.push({ id: "debt", title: `Prepay ${inrCompact(k.debt)} outstanding debt`, rationale: `DTI ${x.dti.toFixed(1)}%. Prepaying from surplus cash retires the highest-cost liability first.`, impact: interest, impactLabel: "interest avoided", href: "/what-if" });
  }
  // 4 · discretionary spend
  const disc = d.spending_by_category.filter((c) => ["Food & Dining", "Shopping", "Entertainment", "Travel", "Personal Care"].includes(c.category)).reduce((s, c) => s + c.amount, 0);
  if (disc > 0) {
    const freed = disc * 0.15;
    out.push({ id: "spend", title: "Trim discretionary spend 15%", rationale: `Dining, shopping, entertainment and travel run ${inrCompact(disc)}/mo. Redirect the saving into SIPs.`, impact: fvSip(freed, 10, ret), impactLabel: "10-yr value", href: "/transactions" });
  }
  // 5 · goals shortfall
  const short = (goals ?? []).reduce((s, g) => s + Math.max(g.required_monthly - g.monthly_contribution, 0), 0);
  if (short > 0) out.push({ id: "goals", title: `Fund objectives: +${inrCompact(short)}/mo`, rationale: `${(goals ?? []).filter((g) => g.status !== "on_track").length} objective(s) below 70% confidence.`, impact: short * 12, impactLabel: "per year", href: "/goals" });
  // 6 · exceptions
  if (anomalies && anomalies.count) out.push({ id: "anom", title: `Sign off ${anomalies.count} exceptions`, rationale: "Unusual transactions flagged for review; potential leakage or fraud.", impact: anomalies.total_flagged_amount, impactLabel: "at stake", href: "/anomalies" });
  return out.sort((p, q) => q.impact - p.impact).slice(0, 3);
}

/** Simple-mode translation of a risk profile. */
export const RISK_PERSONA: Record<string, { name: string; line: string }> = {
  Conservative: { name: "Careful and steady", line: "You prefer safety over big gains. Your money grows slowly but you'll sleep well when markets fall." },
  Moderate: { name: "Balanced", line: "You're okay with some ups and downs for better growth over time, but you don't like big surprises." },
  Aggressive: { name: "Growth-focused", line: "You can handle big ups and downs for the chance of much higher growth over many years." },
};

/** Plain-English names for asset classes in the Simple view. */
export function simpleAsset(asset: string): string {
  if (/equity|stock/i.test(asset)) return /direct/i.test(asset) ? "Company shares (direct)" : "Shares, via mutual funds";
  if (/debt|ppf|epf/i.test(asset)) return "Safer savings schemes (PPF, EPF, debt funds)";
  if (/gold/i.test(asset)) return "Gold";
  if (/reit|international/i.test(asset)) return "Property funds & foreign shares";
  if (/fixed|liquid/i.test(asset)) return "Fixed deposits & cash";
  return asset;
}

/** Simple-mode translation of an anomaly reason (drops σ / model jargon, keeps the ₹ facts). */
export function simpleReason(r: string): string {
  let m = r.match(/^(₹[\d,]+) is ([\d.]+)x your typical (.+?) \((₹[\d,]+)\)/);
  if (m) return `${m[1]} is about ${Math.round(parseFloat(m[2]))} times what you normally spend on ${m[3].toLowerCase()} (usually ${m[4]}).`;
  m = r.match(/^Possible duplicate charge: same amount at (.+?) within a day/);
  if (m) return `You may have been charged twice by ${m[1]} on the same day.`;
  m = r.match(/^First-time or rare merchant '(.+?)'/);
  if (m) return `A big payment to ${m[1]}, a place you rarely or never pay.`;
  m = r.match(/^Large one-off (.+?) payment of (₹[\d,]+)/);
  if (m) return `A one-off ${m[1].toLowerCase()} payment of ${m[2]}, which is unusual for you.`;
  return r.replace(/,?\s*[\d.]+σ above normal/g, "").replace(/isolation forest/gi, "our pattern check");
}
