/**
 * Landing-page sample data + the small, transparent maths behind the interactive previews.
 * Everything here is illustrative ("Sample data") and runs client-side; nothing is fetched.
 */

// ------------------------------------------------------------------ helpers
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const label = (y: number, m: number) => `${MONTHS[m]} '${String(y).slice(2)}`;
const clip = (x: number) => Math.max(0, Math.min(1, x));

/** Monthly rate equivalent to an annual compound rate. */
export const monthlyRate = (annualPct: number) => Math.pow(1 + annualPct / 100, 1 / 12) - 1;

// ------------------------------------------------------------------ sample household (one consistent story)
export const SAMPLE = {
  income: 178000, // monthly take-home
  spend: 136400, // monthly spending (incl. EMI)
  emi: 16200,
  invest: 31300, // monthly SIP / PPF
  essentials: 62000,
  liquid: 260000,
  volatility: 0.13,
  goalProgress: 0.38,
  netWorth: 5240000,
};
export const SAVINGS = SAMPLE.income - SAMPLE.spend; // 41,600
export const SAVINGS_RATE = SAVINGS / SAMPLE.income; // 23.4%

// ------------------------------------------------------------------ hero: net worth history + forecast with P10–P90 band
export type NWPoint = { m: string; actual?: number; p50?: number; band?: [number, number] };
export const HERO_RETURN = 9; // % a year, stated on the panel
export const HERO_SERIES: NWPoint[] = (() => {
  const out: NWPoint[] = [];
  // 24 months of history, Oct '24 → Sep '26, ending at the current net worth (deterministic wobble)
  const start = 3860000;
  for (let k = 0; k < 24; k++) {
    const t = k / 23;
    const trend = start + (SAMPLE.netWorth - start) * Math.pow(t, 1.08);
    const wobble = k === 23 || k === 0 ? 0 : Math.sin(k * 1.7) * 52000 + Math.cos(k * 0.9) * 30000;
    const y = 2024 + Math.floor((9 + k) / 12);
    out.push({ m: label(y, (9 + k) % 12), actual: Math.round(trend + wobble) });
  }
  // 36 months of forecast from the last actual point
  const i = monthlyRate(HERO_RETURN);
  const last = out[out.length - 1];
  last.p50 = last.actual;
  last.band = [last.actual!, last.actual!];
  for (let t = 1; t <= 36; t++) {
    const g = Math.pow(1 + i, t);
    const p50 = SAMPLE.netWorth * g + SAVINGS * ((g - 1) / i);
    const lo = p50 * (1 - 0.03 * Math.sqrt(t));
    const hi = p50 * (1 + 0.034 * Math.sqrt(t));
    const k = 23 + t;
    const y = 2024 + Math.floor((9 + k) / 12);
    out.push({ m: label(y, (9 + k) % 12), p50: Math.round(p50), band: [Math.round(lo), Math.round(hi)] });
  }
  return out;
})();
export const HERO_END = HERO_SERIES[HERO_SERIES.length - 1];
/** Axis domain + evenly spaced ticks in round ₹5 L multiples, so ticks read cleanly. */
export function niceAxis(points: NWPoint[], count = 4): { domain: [number, number]; ticks: number[] } {
  const vals = points.flatMap((d) => [d.actual, d.p50, ...(d.band ?? [])]).filter((v): v is number => typeof v === "number");
  const min = Math.min(...vals), max = Math.max(...vals);
  const step = Math.ceil((max - min) / count / 500000) * 500000;
  const lo = Math.floor(min / (step / 2)) * (step / 2);
  const n = Math.ceil((max - lo) / step);
  const ticks = Array.from({ length: n + 1 }, (_, k) => lo + k * step);
  return { domain: [lo, ticks[ticks.length - 1]], ticks };
}

export const FLOW = [
  { m: "Apr", inc: 1.7, exp: 1.31 },
  { m: "May", inc: 1.7, exp: 1.27 },
  { m: "Jun", inc: 1.7, exp: 1.42 },
  { m: "Jul", inc: 1.78, exp: 1.33 },
  { m: "Aug", inc: 1.78, exp: 1.29 },
  { m: "Sep", inc: 1.78, exp: 1.36 },
];

// ------------------------------------------------------------------ health index (same factors + weights as the finVerse model)
export type Indicator = {
  key: string; label: string; weight: number; value: string; target: string; inputs: string; why: string; sub: number;
};
export const INDICATORS: Indicator[] = (() => {
  const s = SAMPLE;
  const sr = SAVINGS_RATE;
  const ef = s.liquid / s.essentials;
  const dti = s.emi / s.income;
  const ir = s.invest / s.income;
  const vol = s.volatility;
  const gp = s.goalProgress;
  return [
    { key: "sr", label: "Savings rate", weight: 0.25, value: `${(sr * 100).toFixed(1)}%`, target: "≥ 30% of income", sub: clip(sr / 0.3),
      inputs: "Take-home income − all spending, over the last 3 months", why: "The single biggest lever on every forecast: it funds goals, buffers and investments." },
    { key: "ef", label: "Emergency fund", weight: 0.2, value: `${ef.toFixed(1)} months`, target: "≥ 6 months of essentials", sub: clip(ef / 6),
      inputs: "Liquid savings ÷ monthly essentials (rent, groceries, utilities, EMIs, insurance)", why: "How long you could cover the basics after a job loss without selling investments." },
    { key: "dti", label: "Debt-to-income", weight: 0.2, value: `${(dti * 100).toFixed(1)}%`, target: "EMIs ≤ 15% of income", sub: dti > 0.15 ? clip(1 - (dti - 0.15) / 0.35) : 1,
      inputs: "Monthly loan EMIs ÷ monthly take-home income", why: "High fixed repayments leave little room when income dips or costs rise." },
    { key: "ir", label: "Investment ratio", weight: 0.15, value: `${(ir * 100).toFixed(1)}%`, target: "≥ 20% of income invested", sub: clip(ir / 0.2),
      inputs: "Monthly SIPs, stocks and PPF ÷ monthly income", why: "Savings that sit idle lose to inflation; invested savings compound." },
    { key: "vol", label: "Spending volatility", weight: 0.1, value: `${(vol * 100).toFixed(1)}%`, target: "Month-to-month variation ≤ 10%", sub: clip(1 - Math.max(vol - 0.1, 0) / 0.4),
      inputs: "Standard deviation ÷ mean of monthly spending, last 12 months", why: "Predictable spending makes budgets and forecasts far more reliable." },
    { key: "gp", label: "Goal progress", weight: 0.1, value: `${(gp * 100).toFixed(0)}%`, target: "On track for each goal", sub: clip(gp),
      inputs: "Average of saved ÷ target across your active goals", why: "Shows whether today’s habits actually add up to the things you’re planning for." },
  ];
})();
export const HEALTH_INDEX = Math.round(INDICATORS.reduce((a, x) => a + x.weight * 100 * x.sub, 0));

// ------------------------------------------------------------------ forecast section: compound growth with monthly contributions
export type ScenarioInput = { start: number; monthly: number; ret: number; years: number; careerBreak: boolean; home: boolean };
export type ScenarioPoint = { year: number; label: string; value: number; contributed: number };
export const BREAK_START_YEAR = 3; // contributions pause for 12 months from the start of year 3
export const HOME_YEAR = 5; // ₹15 L down payment withdrawn at the end of year 5
export const HOME_COST = 1500000;

export function project(p: ScenarioInput): { points: ScenarioPoint[]; final: number; contributed: number; growth: number; shortfall: number } {
  const i = monthlyRate(p.ret);
  let v = p.start;
  let c = p.start;
  let shortfall = 0;
  const points: ScenarioPoint[] = [{ year: 0, label: "Now", value: v, contributed: c }];
  for (let m = 1; m <= p.years * 12; m++) {
    v *= 1 + i;
    const paused = p.careerBreak && m > (BREAK_START_YEAR - 1) * 12 && m <= BREAK_START_YEAR * 12;
    if (!paused) { v += p.monthly; c += p.monthly; }
    if (p.home && m === HOME_YEAR * 12) {
      // withdraw what is available; anything missing is reported as a shortfall rather than a negative balance
      const w = Math.min(HOME_COST, Math.max(v, 0));
      shortfall = HOME_COST - w;
      v -= w; c -= w;
    }
    if (m % 12 === 0) points.push({ year: m / 12, label: `Y${m / 12}`, value: Math.round(v), contributed: Math.round(c) });
  }
  return { points, final: v, contributed: c, growth: v - c, shortfall };
}
