/**
 * In-browser analytics engine used in Demo mode (backend unreachable / static deploy).
 * Mirrors the Python services: features → health score, anomaly detection (robust z-score
 * + duplicate + rare-merchant rules), XGBoost-equivalent latent risk scorer, goal Monte Carlo,
 * deterministic What-If simulation and Monte Carlo wealth forecasting.
 */
import { inr, inrCompact } from "../format";
import type {
  AnomalyList, Dashboard, Forecast, ForecastYear, Goal, GoalInput, HealthFactor, HealthScore, Insight,
  Milestone, MonthPoint, Profile, RiskAnswers, RiskResult, SimParams, SimResult, SimSummary, Transaction,
} from "../types";
import { Rng, clip, mean, median, percentile, std } from "./random";

const ESSENTIALS = new Set(["Rent", "Groceries", "Utilities", "Mobile & Internet", "EMI", "Insurance", "Health", "Education", "Transport", "Fuel"]);

export interface Snapshot {
  monthly_income: number; monthly_expenses: number; monthly_essentials: number; monthly_emi: number; monthly_investment: number;
  liquid_savings: number; investments_value: number; other_assets: number; debt: number; expense_volatility: number;
  goal_progress: number; goals_count: number; age: number; dependents: number; salary_growth_pct: number; risk_profile: string;
  categories: [string, number][]; series: MonthPoint[];
}
export const netWorth = (s: Snapshot) => s.liquid_savings + s.investments_value + s.other_assets - s.debt;
export const savingsRate = (s: Snapshot) => (s.monthly_income > 0 ? (s.monthly_income - s.monthly_expenses) / s.monthly_income : 0);

const monthKey = (d: string) => d.slice(0, 7);
const currentMonth = () => new Date().toISOString().slice(0, 7);

export function monthlySeries(txs: Transaction[]): MonthPoint[] {
  const map = new Map<string, MonthPoint>();
  for (const t of txs) {
    const k = monthKey(t.date);
    const p = map.get(k) ?? { month: k, income: 0, expense: 0, investment: 0, emi: 0, net_flow: 0 };
    p[t.type] += t.amount;
    if (t.category === "EMI") p.emi += t.amount;
    map.set(k, p);
  }
  const out = [...map.values()].sort((a, b) => a.month.localeCompare(b.month));
  out.forEach((p) => (p.net_flow = p.income - p.expense - p.investment));
  return out;
}

export function buildSnapshot(profile: Profile, txs: Transaction[], goals: GoalInput[], riskProfile = "Moderate", lookback = 6): Snapshot {
  const series = monthlySeries(txs);
  const complete = series.filter((p) => p.month < currentMonth());
  const recent = (complete.length ? complete : series).slice(-lookback);
  const s: Snapshot = {
    monthly_income: 0, monthly_expenses: 0, monthly_essentials: 0, monthly_emi: 0, monthly_investment: 0,
    liquid_savings: profile.cash_savings, investments_value: profile.investments_value, other_assets: profile.other_assets,
    debt: profile.debt_outstanding, expense_volatility: 0, goal_progress: 0, goals_count: goals.length, age: profile.age,
    dependents: profile.dependents, salary_growth_pct: profile.salary_growth_pct || 8, risk_profile: riskProfile, categories: [], series,
  };
  if (recent.length) {
    s.monthly_income = mean(recent.map((p) => p.income));
    s.monthly_expenses = mean(recent.map((p) => p.expense));
    s.monthly_investment = mean(recent.map((p) => p.investment));
    s.monthly_emi = mean(recent.map((p) => p.emi));
    const ex = complete.slice(-12).map((p) => p.expense);
    s.expense_volatility = mean(ex) > 0 ? std(ex) / mean(ex) : 0;
    const months = new Set(recent.map((p) => p.month));
    const cats = new Map<string, number>();
    let ess = 0;
    for (const t of txs) {
      if (t.type !== "expense" || !months.has(monthKey(t.date))) continue;
      cats.set(t.category, (cats.get(t.category) ?? 0) + t.amount);
      if (ESSENTIALS.has(t.category)) ess += t.amount;
    }
    s.categories = [...cats.entries()].map(([k, v]) => [k, v / months.size] as [string, number]).sort((a, b) => b[1] - a[1]);
    s.monthly_essentials = ess / months.size;
  } else {
    s.monthly_income = profile.monthly_income;
    s.monthly_emi = profile.monthly_emi;
    s.monthly_investment = profile.monthly_sip;
    s.monthly_expenses = profile.monthly_expenses + profile.monthly_rent + profile.monthly_emi;
    s.monthly_essentials = profile.monthly_rent + profile.monthly_emi + 0.5 * profile.monthly_expenses;
  }
  if (goals.length) s.goal_progress = mean(goals.map((g) => Math.min(g.current_amount / g.target_amount, 1)));
  return s;
}

// ------------------------------------------------------------------ health score
const FACTORS = [
  { key: "savings_rate", label: "Savings rate", weight: 0.25, target: "≥ 30% of income", description: "Share of take-home pay left after all spending (investments count as savings)." },
  { key: "emergency_fund", label: "Emergency fund", weight: 0.2, target: "≥ 6 months of essentials", description: "Months your liquid savings can cover essential expenses." },
  { key: "debt_to_income", label: "Debt-to-income", weight: 0.2, target: "EMIs ≤ 15% of income", description: "Share of monthly income going to loan EMIs." },
  { key: "investment_ratio", label: "Investment ratio", weight: 0.15, target: "≥ 20% of income invested", description: "Monthly SIP / stocks / PPF as a share of income." },
  { key: "expense_volatility", label: "Expense stability", weight: 0.1, target: "Monthly variation ≤ 10%", description: "How predictable your monthly spending is (lower volatility is better)." },
  { key: "goal_progress", label: "Goal progress", weight: 0.1, target: "On track for goals", description: "Average progress across your active financial goals." },
] as const;

export function grade(score: number): [string, string] {
  if (score >= 80) return ["Excellent", "A"];
  if (score >= 65) return ["Good", "B"];
  if (score >= 50) return ["Fair", "C"];
  if (score >= 35) return ["Needs attention", "D"];
  return ["Critical", "E"];
}

export function healthScore(s: Snapshot): Omit<HealthScore, "history"> {
  const inc = Math.max(s.monthly_income, 1);
  const sr = savingsRate(s);
  const ef = s.monthly_essentials > 0 ? s.liquid_savings / s.monthly_essentials : s.liquid_savings > 0 ? 12 : 0;
  const dti = s.monthly_emi / inc;
  const ir = s.monthly_investment / inc;
  const vol = s.expense_volatility;
  const gp = s.goals_count ? s.goal_progress : 0.5;
  const vals: Record<string, [number, number, string]> = {
    savings_rate: [sr, clip(sr / 0.3), `${(sr * 100).toFixed(1)}%`],
    emergency_fund: [ef, clip(ef / 6), `${ef.toFixed(1)} months`],
    debt_to_income: [dti, dti > 0.15 ? clip(1 - (dti - 0.15) / 0.35) : 1, `${(dti * 100).toFixed(1)}%`],
    investment_ratio: [ir, clip(ir / 0.2), `${(ir * 100).toFixed(1)}%`],
    expense_volatility: [vol, clip(1 - Math.max(vol - 0.1, 0) / 0.4), `${(vol * 100).toFixed(1)}%`],
    goal_progress: [gp, clip(gp), s.goals_count ? `${(gp * 100).toFixed(0)}%` : "No goals yet"],
  };
  let total = 50;
  const factors: HealthFactor[] = FACTORS.map((f) => {
    const [raw, sub, disp] = vals[f.key];
    const contribution = f.weight * 100 * (sub - 0.5);
    total += contribution;
    return { ...f, value: raw, display_value: disp, score: sub, points: f.weight * 100 * sub, max_points: f.weight * 100, contribution, impact: contribution >= 0 ? "positive" : "negative" };
  });
  const score = clip(total, 0, 100);
  const [label, g] = grade(score);
  const tipFor: Record<string, string> = {
    savings_rate: `Your savings rate is ${(sr * 100).toFixed(0)}%. Trimming discretionary spend (dining, shopping) by ${inrCompact(s.monthly_income * 0.05)} a month lifts it 5 points.`,
    emergency_fund: `You have ${ef.toFixed(1)} months of essentials saved. Park ${inrCompact(Math.max(6 * s.monthly_essentials - s.liquid_savings, 0))} more in a liquid fund or sweep FD to reach 6 months.`,
    debt_to_income: `EMIs take ${(dti * 100).toFixed(0)}% of income. Prepay the highest-interest loan first (credit card > personal > car > home) to bring this under 15%.`,
    investment_ratio: `You invest ${(ir * 100).toFixed(0)}% of income. Raising your SIP by ${inrCompact(Math.max(0.2 * s.monthly_income - s.monthly_investment, 0))} gets you to the 20% benchmark; a 10% yearly step-up compounds powerfully.`,
    expense_volatility: `Spending swings ${(vol * 100).toFixed(0)}% month to month. A fixed monthly budget plus a festival/travel sinking fund smooths this out.`,
    goal_progress: "Set up dedicated SIPs per goal so progress is automatic. Goals with a monthly auto-debit are about 2x more likely to be met.",
  };
  const tips = [...factors].sort((a, b) => a.score - b.score).slice(0, 3).filter((f) => f.score < 0.95)
    .map((f) => ({ factor: f.label, text: tipFor[f.key], potential_gain: +(f.max_points - f.points).toFixed(1) }));
  const best = factors.reduce((a, b) => (b.contribution > a.contribution ? b : a));
  const worst = factors.reduce((a, b) => (b.contribution < a.contribution ? b : a));
  return {
    score: +score.toFixed(1), grade: g, label, base_value: 50, factors, tips,
    summary: `Your financial health is ${label.toLowerCase()} at ${score.toFixed(0)}/100. ${best.label} adds the most (${best.contribution >= 0 ? "+" : ""}${best.contribution.toFixed(1)} pts) while ${worst.label.toLowerCase()} holds you back (${worst.contribution.toFixed(1)} pts).`,
  };
}

export function healthWithHistory(profile: Profile, txs: Transaction[], goals: GoalInput[], risk: string): HealthScore {
  const s = buildSnapshot(profile, txs, goals, risk);
  const res = healthScore(s);
  const months = [...new Set(txs.map((t) => monthKey(t.date)))].sort().slice(-7, -1);
  const history = months.map((m) => {
    const sub = txs.filter((t) => monthKey(t.date) <= m);
    const ss = buildSnapshot(profile, sub, goals, risk);
    // treat month m as complete
    const series = ss.series.filter((p) => p.month <= m).slice(-6);
    if (series.length) {
      ss.monthly_income = mean(series.map((p) => p.income));
      ss.monthly_expenses = mean(series.map((p) => p.expense));
      ss.monthly_investment = mean(series.map((p) => p.investment));
      ss.monthly_emi = mean(series.map((p) => p.emi));
    }
    return { month: m, score: healthScore(ss).score };
  });
  return { ...res, history };
}

// ------------------------------------------------------------------ anomalies
function robustZ(vals: number[]): number[] {
  const med = median(vals);
  const mad = median(vals.map((v) => Math.abs(v - med)));
  const scale = mad > 0 ? 1.4826 * mad : std(vals);
  return vals.map((v) => (scale ? (v - med) / scale : 0));
}
const LOW_SIGNAL = new Set(["Rent", "EMI", "SIP", "Insurance", "PPF/EPF"]);

export function detectAnomalies(txs: Transaction[]): Transaction[] {
  const exp = txs.filter((t) => t.type === "expense");
  const z = new Map<number, number>();
  const baseline = new Map<number, [number, string]>();
  const group = (key: (t: Transaction) => string) => {
    const g = new Map<string, Transaction[]>();
    exp.forEach((t) => g.set(key(t), [...(g.get(key(t)) ?? []), t]));
    return g;
  };
  const byCat = group((t) => t.category);
  const catMed = new Map<string, number>();
  byCat.forEach((list, cat) => {
    catMed.set(cat, median(list.map((t) => t.amount)));
    if (list.length >= 5) robustZ(list.map((t) => Math.log1p(t.amount))).forEach((v, i) => z.set(list[i].id, v));
    list.forEach((t) => baseline.set(t.id, [catMed.get(cat)!, `${cat} spend`]));
  });
  const byMerchant = group((t) => t.merchant.toLowerCase());
  byMerchant.forEach((list) => {
    if (list.length < 4) return;
    const mz = robustZ(list.map((t) => Math.log1p(t.amount)));
    const med = median(list.map((t) => t.amount));
    list.forEach((t, i) => {
      z.set(t.id, Math.min(z.get(t.id) ?? 0, mz[i]));
      baseline.set(t.id, [med, `spend at ${t.merchant}`]);
    });
  });
  const dup = new Set<number>();
  const byKey = group((t) => `${t.merchant.toLowerCase()}|${t.amount.toFixed(2)}`);
  byKey.forEach((list) => {
    const l = list.filter((t) => t.amount >= 200 && !(t.category === "UPI Transfer" && t.amount % 100 === 0)).sort((a, b) => a.date.localeCompare(b.date));
    for (let i = 1; i < l.length; i++) {
      const gap = (new Date(l[i].date).getTime() - new Date(l[i - 1].date).getTime()) / 864e5;
      if (gap <= 1) dup.add(l[i].id);
    }
  });
  return txs.map((t) => {
    if (t.type !== "expense") return { ...t, is_anomaly: false, anomaly_score: 0, anomaly_reason: null };
    const why: string[] = [];
    const zz = z.get(t.id) ?? 0;
    const low = LOW_SIGNAL.has(t.category);
    const [base, label] = baseline.get(t.id)!;
    const catCount = byCat.get(t.category)!.length;
    const merchCount = byMerchant.get(t.merchant.toLowerCase())!.length;
    if (zz >= 3 && !low && catCount >= 5) why.push(`${inr(t.amount)} is ${(t.amount / Math.max(base, 1)).toFixed(1)}x your typical ${label} (${inr(base)}), ${zz.toFixed(1)}σ above normal`);
    if (dup.has(t.id)) why.push(`Possible duplicate charge: same amount at ${t.merchant} within a day`);
    const rareLarge = merchCount <= 2 && t.amount >= 3 * Math.max(catMed.get(t.category)!, 1) && t.amount >= 5000 && !low;
    if (rareLarge) why.push(`First-time or rare merchant '${t.merchant}' with an unusually large amount`);
    if (catCount < 5 && t.amount >= 25000 && !low && !why.length) why.push(`Large one-off ${t.category} payment of ${inr(t.amount)}`);
    let score = clip(0.55 * Math.min(Math.max(zz, 0) / 6, 1) + (dup.has(t.id) ? 0.3 : 0) + (rareLarge ? 0.35 : 0) + 0.1);
    const flagged = why.length > 0 && !t.anomaly_dismissed;
    if (flagged) score = Math.max(score, 0.6);
    return { ...t, is_anomaly: flagged, anomaly_score: +score.toFixed(3), anomaly_reason: why.length ? why.join(" · ") : null };
  });
}

export function anomalyList(txs: Transaction[]): AnomalyList {
  const items = txs.filter((t) => t.is_anomaly).sort((a, b) => (b.anomaly_score ?? 0) - (a.anomaly_score ?? 0)).map((t) => ({
    id: t.id, date: t.date, amount: t.amount, category: t.category, merchant: t.merchant, payment_method: t.payment_method,
    description: t.description, anomaly_score: t.anomaly_score ?? 0, anomaly_reason: t.anomaly_reason ?? "",
    severity: ((t.anomaly_score ?? 0) >= 0.8 ? "high" : (t.anomaly_score ?? 0) >= 0.65 ? "medium" : "low") as "high" | "medium" | "low",
  }));
  return { items, count: items.length, total_flagged_amount: items.reduce((s, i) => s + i.amount, 0) };
}

// ------------------------------------------------------------------ goals
const monthsBetween = (a: Date, b: Date) => Math.max((b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth()), 0);

export function goalAnalytics(g: GoalInput & { id: number }): Goal {
  const months = monthsBetween(new Date(), new Date(g.target_date + "T00:00:00"));
  const [mu, sigma] = months <= 36 ? [0.072, 0.04] : months <= 84 ? [0.1, 0.1] : [0.12, 0.15];
  const r = (1 + mu) ** (1 / 12) - 1;
  const gap = g.target_amount - g.current_amount * (1 + r) ** months;
  const required = months <= 0 ? Math.max(g.target_amount - g.current_amount, 0) : gap <= 0 ? 0 : (gap * r) / ((1 + r) ** months - 1);
  let prob = g.current_amount >= g.target_amount ? 1 : 0;
  let projected = g.current_amount;
  if (months > 0) {
    const rng = new Rng(3 + (Math.round(g.target_amount) % 997));
    const n = 600;
    const mmu = Math.log(1 + mu) / 12 - (0.5 * sigma ** 2) / 12;
    const msd = sigma / Math.sqrt(12);
    const finals: number[] = [];
    for (let p = 0; p < n; p++) {
      let w = g.current_amount;
      for (let m = 0; m < months; m++) w = w * Math.exp(rng.normal(mmu, msd)) + g.monthly_contribution;
      finals.push(w);
    }
    prob = finals.filter((w) => w >= g.target_amount).length / n;
    projected = median(finals);
  }
  return {
    ...g, progress: Math.min(g.current_amount / g.target_amount, 1), months_left: months, required_monthly: Math.round(required),
    feasibility: prob, status: prob >= 0.7 ? "on_track" : prob >= 0.4 ? "at_risk" : "off_track", projected_amount: Math.round(projected),
  };
}

// ------------------------------------------------------------------ risk (latent scorer mirroring the XGBoost training labels)
const ALLOC: Record<RiskResult["profile"], RiskResult["allocation"]> = {
  Conservative: [
    { asset: "Debt funds / PPF / EPF", pct: 45, instruments: ["PPF", "EPF/VPF", "Short-duration debt funds", "RBI Floating Rate Bonds"] },
    { asset: "Equity mutual funds", pct: 25, instruments: ["Nifty 50 index fund", "Large-cap fund"] },
    { asset: "Fixed deposits / Liquid", pct: 15, instruments: ["Bank FD", "Liquid fund"] },
    { asset: "Gold (SGB / Gold ETF)", pct: 10, instruments: ["Sovereign Gold Bonds", "Gold ETF"] },
    { asset: "REITs / International", pct: 5, instruments: ["Embassy REIT", "Nasdaq 100 FoF"] },
  ],
  Moderate: [
    { asset: "Equity mutual funds", pct: 50, instruments: ["Nifty 50 index fund", "Flexi-cap fund", "Mid-cap fund"] },
    { asset: "Debt funds / PPF / EPF", pct: 25, instruments: ["PPF", "EPF/VPF", "Corporate bond fund"] },
    { asset: "Gold (SGB / Gold ETF)", pct: 10, instruments: ["Sovereign Gold Bonds"] },
    { asset: "REITs / International", pct: 10, instruments: ["S&P 500 FoF", "REITs"] },
    { asset: "Fixed deposits / Liquid", pct: 5, instruments: ["Liquid fund"] },
  ],
  Aggressive: [
    { asset: "Equity mutual funds", pct: 55, instruments: ["Flexi-cap fund", "Mid-cap fund", "Small-cap fund"] },
    { asset: "Direct stocks", pct: 15, instruments: ["Diversified large & mid-cap stocks"] },
    { asset: "REITs / International", pct: 12, instruments: ["Nasdaq 100 FoF", "S&P 500 FoF"] },
    { asset: "Debt funds / PPF / EPF", pct: 10, instruments: ["PPF", "Gilt fund"] },
    { asset: "Gold (SGB / Gold ETF)", pct: 8, instruments: ["Sovereign Gold Bonds"] },
  ],
};
export const EXPECTED: Record<string, [number, number]> = { Conservative: [8, 6], Moderate: [10.5, 11], Aggressive: [12.5, 16] };
const FEATS = ["age", "annual_income_lakh", "dependents", "emergency_months", "debt_to_income", "horizon", "loss_reaction", "knowledge", "income_stability", "experience", "goal_priority"];
const FLABEL: Record<string, string> = { age: "Age", annual_income_lakh: "Annual income", dependents: "Dependents", emergency_months: "Emergency fund", debt_to_income: "Debt-to-income", horizon: "Investment horizon", loss_reaction: "Reaction to losses", knowledge: "Market knowledge", income_stability: "Income stability", experience: "Investing experience", goal_priority: "Growth vs safety" };
const IMPORTANCE = [0.1013, 0.0229, 0.0609, 0.0318, 0.0385, 0.1403, 0.1704, 0.0978, 0.0868, 0.1126, 0.1366];

export function assessRisk(a: RiskAnswers, s: Snapshot): RiskResult {
  const ef = s.monthly_essentials > 0 ? Math.min(s.liquid_savings / s.monthly_essentials, 24) : 3;
  const dti = s.monthly_income > 0 ? Math.min(s.monthly_emi / s.monthly_income, 0.8) : 0;
  const x = [s.age, (s.monthly_income * 12) / 1e5, s.dependents, ef, dti, a.horizon, a.loss_reaction, a.knowledge, a.income_stability, a.experience, a.goal_priority];
  const z = -0.045 * (x[0] - 35) + 0.12 * Math.log1p(x[1]) - 0.18 * x[2] + 0.06 * Math.min(x[3], 12) - 1.6 * x[4] + 0.55 * x[5] + 0.65 * x[6] + 0.35 * x[7] + 0.3 * x[8] + 0.35 * x[9] + 0.5 * x[10];
  const lo = 5.5, hi = 6.94; // quantile thresholds from the training population
  const logits = [lo - z, -Math.abs(z - (lo + hi) / 2) + (hi - lo) / 2, z - hi].map((v) => 2.5 * v);
  const mx = Math.max(...logits);
  const ex = logits.map((v) => Math.exp(v - mx));
  const sum = ex.reduce((p, c) => p + c, 0);
  const proba = ex.map((v) => v / sum);
  const labels = ["Conservative", "Moderate", "Aggressive"] as const;
  const idx = proba.indexOf(Math.max(...proba));
  const profile = labels[idx];
  const popMean = [43, 12, 2, 4, 0.25, 2.5, 2.5, 2.5, 2.5, 2.5, 2.5];
  const popStd = [13, 9, 1.4, 3.5, 0.15, 1.1, 1.1, 1.1, 1.1, 1.1, 1.1];
  const dir = [-1, 1, -1, 1, -1, 1, 1, 1, 1, 1, 1];
  const drivers = FEATS.map((f, i) => ({ feature: f, label: FLABEL[f], importance: IMPORTANCE[i], effect: +(IMPORTANCE[i] * ((x[i] - popMean[i]) / popStd[i]) * dir[i]).toFixed(4), value: +x[i].toFixed(2) }))
    .sort((p, q) => Math.abs(q.effect) - Math.abs(p.effect));
  const shift = Math.floor(Math.max(s.age - 40, 0) * 0.3);
  const allocation = ALLOC[profile].map((al) => ({ ...al, pct: al.pct + (al.asset.startsWith("Equity") ? -shift : al.asset.startsWith("Debt") ? shift : 0) }));
  const lines: Record<string, string> = {
    Conservative: "Capital protection first: keep most money in PPF/EPF, debt funds and FDs, with a small equity sleeve for inflation-beating growth.",
    Moderate: "A balanced core of index and flexi-cap funds with debt and gold as shock absorbers. Rebalance yearly.",
    Aggressive: "Long horizon and high loss tolerance: equity-heavy, including mid and small caps. Expect 25-35% drawdowns along the way.",
  };
  return {
    profile, risk_score: +(proba[0] * 15 + proba[1] * 50 + proba[2] * 85).toFixed(1), confidence: proba[idx],
    probabilities: Object.fromEntries(labels.map((l, i) => [l, +proba[i].toFixed(4)])),
    allocation, expected_return_pct: EXPECTED[profile][0], expected_volatility_pct: EXPECTED[profile][1], drivers,
    method: "browser (demo)", model_accuracy: 0.807,
    rationale: [lines[profile], ...drivers.slice(0, 3).map((d) => `${d.label} ${d.effect > 0 ? "raises" : "lowers"} your risk capacity (value: ${d.value}).`)],
    answers: a,
  };
}

// ------------------------------------------------------------------ what-if
const mrate = (pct: number) => (1 + pct / 100) ** (1 / 12) - 1;

export function runSimulation(s: Snapshot, p: SimParams): SimSummary & { monthly: SimSummary["yearly"] } {
  const months = p.years * 12;
  const g = p.salary_growth_pct ?? s.salary_growth_pct;
  const income0 = s.monthly_income * (1 + p.salary_hike_pct / 100);
  const living0 = Math.max(s.monthly_expenses - s.monthly_emi, 0) * (1 + p.expense_change_pct / 100);
  const sip0 = Math.max(s.monthly_investment + p.sip_change, 0);
  let cash = s.liquid_savings, inv = s.investments_value, other = s.other_assets, debt = s.debt, od = 0;
  const rInv = mrate(p.market_return_pct), rCash = mrate(3.5), rLoan = 9.5 / 1200, rOd = 14 / 1200;
  let invested = 0, interest = 0, paused = 0;
  let breach: number | null = null;
  const monthly: SimSummary["yearly"] = [];
  for (let m = 1; m <= months; m++) {
    const y = Math.floor((m - 1) / 12);
    const unemployed = p.job_loss_months > 0 && m >= p.job_loss_start_month && m < p.job_loss_start_month + p.job_loss_months;
    const income = unemployed ? 0 : income0 * (1 + g / 100) ** y;
    let living = living0 * (1 + p.inflation_pct / 100) ** y;
    if (unemployed) living *= 0.85;
    let emiPaid = 0;
    if (debt > 0 && s.monthly_emi > 0) {
      const it = debt * rLoan;
      emiPaid = Math.min(s.monthly_emi, debt + it);
      debt = Math.max(debt + it - emiPaid, 0);
      interest += it;
    } else if (s.monthly_emi > 0 && s.debt <= 0) emiPaid = s.monthly_emi;
    const newEmi = p.new_emi > 0 && m <= p.new_emi_months ? p.new_emi : 0;
    let sip = sip0 * (1 + p.sip_step_up_pct / 100) ** y;
    const oneTime = p.one_time_expense > 0 && m === p.one_time_expense_month ? p.one_time_expense : 0;
    const out = living + emiPaid + newEmi + oneTime;
    if (unemployed && cash < out * 3) { paused++; sip = 0; }
    cash += income - out - sip;
    inv += sip;
    invested += sip;
    if (cash < 0) {
      const draw = Math.min(-cash, inv);
      inv -= draw; cash += draw;
      if (cash < 0) { od += -cash; cash = 0; if (breach === null) breach = m; }
    }
    if (od > 0 && cash > 0) { const pay = Math.min(cash, od); od -= pay; cash -= pay; }
    cash *= 1 + rCash; inv *= 1 + rInv; od *= 1 + rOd; other *= 1 + 0.05 / 12;
    monthly.push({ month: m, year: +(m / 12).toFixed(2), income, expenses: out, sip, cash, investments: inv, debt: debt + od, net_worth: cash + inv + other - debt - od });
  }
  const last = monthly[monthly.length - 1];
  return {
    monthly, yearly: monthly.filter((x) => x.month % 12 === 0), final_net_worth: last.net_worth, final_investments: last.investments,
    total_invested: invested, interest_paid: interest, runway_breach_month: breach, sip_paused_months: paused,
    emergency_runway_months: +(s.liquid_savings / Math.max(living0 + s.monthly_emi + p.new_emi, 1)).toFixed(1),
  };
}

export function simulate(s: Snapshot, p: SimParams): SimResult {
  const g = p.salary_growth_pct ?? s.salary_growth_pct;
  const baseP: SimParams = { ...p, salary_hike_pct: 0, salary_growth_pct: g, new_emi: 0, sip_change: 0, sip_step_up_pct: 0, job_loss_months: 0, expense_change_pct: 0, one_time_expense: 0 };
  const base = runSimulation(s, baseP);
  const sc = runSimulation(s, { ...p, salary_growth_pct: g });
  const delta = sc.final_net_worth - base.final_net_worth;
  const series = base.monthly.map((b, i) => ({ month: b.month, year: b.year, baseline: Math.round(b.net_worth), scenario: Math.round(sc.monthly[i].net_worth) })).filter((x) => x.month % 3 === 0 || x.month === 1);
  const ins: string[] = [`In ${p.years} years this scenario leaves you with ${inrCompact(Math.abs(delta))} ${delta >= 0 ? "more" : "less"} net worth than your current path (${inrCompact(sc.final_net_worth)} vs ${inrCompact(base.final_net_worth)}).`];
  if (p.job_loss_months) ins.push(sc.runway_breach_month ? `A ${p.job_loss_months}-month job loss exhausts your savings and investments by month ${sc.runway_breach_month}. Build a bigger emergency fund.` : `Your buffers absorb a ${p.job_loss_months}-month job loss without borrowing${sc.sip_paused_months ? `, though SIPs pause for ${sc.sip_paused_months} months.` : "."}`);
  if (p.new_emi) ins.push(`The new EMI of ${inrCompact(p.new_emi)}/month for ${p.new_emi_months} months costs ${inrCompact(p.new_emi * Math.min(p.new_emi_months, p.years * 12))} in cash outflow over the period.`);
  if (p.sip_change > 0) ins.push(`Raising SIP by ${inrCompact(p.sip_change)}/month adds about ${inrCompact(sc.total_invested - base.total_invested)} in contributions, compounding at ${p.market_return_pct.toFixed(1)}%.`);
  if (p.salary_hike_pct) ins.push(`A ${p.salary_hike_pct.toFixed(0)}% salary change shifts your monthly income to ${inrCompact(s.monthly_income * (1 + p.salary_hike_pct / 100))}. Route at least half of a raise into SIPs to avoid lifestyle creep.`);
  if (p.inflation_pct >= 7) ins.push(`At ${p.inflation_pct.toFixed(1)}% inflation, today's expenses double in about ${(72 / p.inflation_pct).toFixed(0)} years. Keep equity exposure to beat it.`);
  const strip = ({ monthly: _m, ...rest }: ReturnType<typeof runSimulation>) => rest;
  return { params: p, baseline: strip(base), scenario: strip(sc), series, delta, delta_pct: base.final_net_worth ? (delta / Math.abs(base.final_net_worth)) * 100 : 0, insights: ins };
}

// ------------------------------------------------------------------ forecast (statistical + Monte Carlo)
export function forecast(s: Snapshot, years = 30, goals: GoalInput[] = [], paths = 300): Forecast {
  const months = years * 12;
  const rng = new Rng(42);
  const series = s.series;
  const income = series.map((p) => Math.max(p.income, 1));
  const scale = median(income.filter((x) => x > 1)) || 1;
  const ratios = series.map((p) => clip(p.net_flow / scale, -2, 2));
  const mnum = series.map((p) => +p.month.slice(5, 7));
  const base = ratios.length ? mean(ratios.slice(-6)) : 0.2;
  const overall = ratios.length ? mean(ratios) : base;
  const seasonal: number[] = Array.from({ length: 13 }, (_, m) => { const v = ratios.filter((_, i) => mnum[i] === m); return v.length ? mean(v) - overall : 0; });
  const lastM = mnum.length ? mnum[mnum.length - 1] : 1;
  const near = Array.from({ length: 12 }, (_, h) => base + seasonal[((lastM + h) % 12) + 1] * 0.8);
  const inc0 = Math.max(s.monthly_income, 1);
  const baseFlow = near.map((r) => r * inc0 + s.monthly_investment);
  const g = s.salary_growth_pct / 100, infl = 0.06;
  const idx = [1];
  for (let y = 1; y <= years; y++) { const gy = y <= 10 ? g : Math.max(0.05, g - (g - 0.05) * Math.min((y - 10) / 10, 1)); idx.push(idx[y - 1] * (1 + gy)); }
  const bfMean = mean(baseFlow);
  const flows = Array.from({ length: months }, (_, m) => { const y = Math.floor(m / 12); return m < 12 ? baseFlow[m] : inc0 * idx[y] - s.monthly_expenses * (1 + infl) ** y + (baseFlow[m % 12] - bfMean); });
  const histFlows = series.slice(-12).map((p) => p.net_flow + p.investment);
  const noiseSd = histFlows.length > 2 ? std(histFlows) : 0.1 * inc0;
  const profile = EXPECTED[s.risk_profile] ? s.risk_profile : "Moderate";
  const [mu, sigma] = EXPECTED[profile].map((x) => x / 100);
  const mmu = Math.log(1 + mu) / 12 - (0.5 * sigma ** 2) / 12, msd = sigma / Math.sqrt(12);
  const start = netWorth(s);
  const atYear: number[][] = Array.from({ length: years }, () => []);
  const medianTrack: number[][] = Array.from({ length: months }, () => []);
  for (let p = 0; p < paths; p++) {
    let w = start;
    for (let m = 0; m < months; m++) {
      w = w * Math.exp(rng.normal(mmu, msd)) + flows[m] + rng.normal(0, noiseSd * 0.6) * Math.exp(-m / 240);
      if ((m + 1) % 12 === 0) atYear[(m + 1) / 12 - 1].push(w);
      if (m % 3 === 0 || m === months - 1) medianTrack[m].push(w);
    }
  }
  let det = start;
  const detArr: number[] = [];
  for (let m = 0; m < months; m++) { det = det * (1 + mu) ** (1 / 12) + flows[m]; detArr.push(det); }
  let cum = start;
  const yrs: ForecastYear[] = atYear.map((arr, i) => {
    const sorted = [...arr].sort((a, b) => a - b);
    for (let m = i * 12; m < (i + 1) * 12; m++) cum += flows[m];
    const p50 = percentile(sorted, 0.5);
    return { year: i + 1, age: s.age + i + 1, p10: Math.round(percentile(sorted, 0.1)), p50: Math.round(p50), p90: Math.round(percentile(sorted, 0.9)), expected: Math.round(detArr[(i + 1) * 12 - 1]), contributions: Math.round(cum), p50_real: Math.round(p50 / (1 + infl) ** (i + 1)) };
  });
  const med: [number, number][] = medianTrack.map((a, m) => [m, a.length ? median(a) : NaN] as [number, number]).filter(([, v]) => !Number.isNaN(v));
  const milestones: Milestone[] = [];
  for (const [label, amt] of [["₹10 Lakh", 1e6], ["₹25 Lakh", 2.5e6], ["₹50 Lakh", 5e6], ["₹1 Crore", 1e7], ["₹2 Crore", 2e7], ["₹5 Crore", 5e7], ["₹10 Crore", 1e8]] as const) {
    if (start >= amt) continue;
    const hit = med.find(([, v]) => v >= amt);
    if (hit) milestones.push({ label: `${label} net worth`, amount: amt, month: hit[0] + 1, year: +((hit[0] + 1) / 12).toFixed(1), age: s.age + Math.floor((hit[0] + 1) / 12), type: "wealth" });
  }
  const fire = s.monthly_expenses * 12 * 25 * 1.06 ** 15;
  const fh = med.find(([, v]) => v >= fire);
  if (fh) milestones.push({ label: "Financial independence (25x expenses)", amount: Math.round(fire), month: fh[0] + 1, year: +((fh[0] + 1) / 12).toFixed(1), age: s.age + Math.floor((fh[0] + 1) / 12), type: "fire" });
  for (const gl of goals) {
    const mt = Math.max(monthsBetween(new Date(), new Date(gl.target_date + "T00:00:00")), 1);
    if (mt <= months) milestones.push({ label: gl.name, amount: gl.target_amount, month: mt, year: +(mt / 12).toFixed(1), age: s.age + Math.floor(mt / 12), type: "goal" });
  }
  milestones.sort((a, b) => a.month - b.month);
  const fin = yrs[yrs.length - 1];
  return {
    method: "statistical", model: "Seasonal trend + Monte Carlo (in-browser)", years: yrs, milestones, near_term_flows: baseFlow.map(Math.round), start_net_worth: Math.round(start),
    assumptions: { risk_profile: profile, expected_return_pct: mu * 100, volatility_pct: sigma * 100, salary_growth_pct: s.salary_growth_pct, inflation_pct: 6, paths },
    summary: `In ${years} years your median projected net worth is ${inrCompact(fin.p50)} (80% range ${inrCompact(fin.p10)} – ${inrCompact(fin.p90)}).`,
  };
}

// ------------------------------------------------------------------ dashboard
export function dashboard(name: string, isDemo: boolean, profile: Profile, txs: Transaction[], goals: (GoalInput & { id: number })[], risk: string): Dashboard {
  const s = buildSnapshot(profile, txs, goals, risk);
  const h = healthScore(s);
  const series = s.series.slice(-24);
  const nw = netWorth(s);
  let running = nw;
  const hist: { month: string; net_worth: number }[] = [];
  for (let i = series.length - 1; i >= 0; i--) {
    hist.unshift({ month: series[i].month, net_worth: Math.round(running) });
    running = running - (series[i].net_flow + series[i].investment) - s.investments_value * 0.008 * (running / Math.max(nw, 1));
  }
  const ref = hist.length >= 13 ? hist[hist.length - 13].net_worth : hist[0]?.net_worth ?? 0;
  const cutoff = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
  const cat = new Map<string, number>();
  txs.filter((t) => t.type === "expense" && t.date >= cutoff).forEach((t) => cat.set(t.category, (cat.get(t.category) ?? 0) + t.amount));
  const anomalies = anomalyList(txs);
  const lastFull = series.length >= 2 ? series[series.length - 2] : series[series.length - 1] ?? { income: 0, expense: 0 };
  const insights: Insight[] = [];
  // month-over-average category movement
  const months = series.map((p) => p.month);
  if (months.length >= 3) {
    const lastM = months[months.length - 2];
    const prev = months.slice(-8, -2);
    const sumBy = (ms: string[]) => { const mp = new Map<string, number>(); txs.filter((t) => t.type === "expense" && ms.includes(monthKey(t.date))).forEach((t) => mp.set(t.category, (mp.get(t.category) ?? 0) + t.amount)); return mp; };
    const last = sumBy([lastM]);
    const avg = sumBy(prev);
    const diffs = [...last.entries()].filter(([k]) => (avg.get(k) ?? 0) / prev.length > 1500).map(([k, v]) => [k, v, (avg.get(k) ?? 0) / prev.length] as const).map(([k, v, a]) => ({ k, v, a, d: (v - a) / a }));
    if (diffs.length) {
      const up = diffs.reduce((p, c) => (c.d > p.d ? c : p));
      const down = diffs.reduce((p, c) => (c.d < p.d ? c : p));
      if (up.d > 0.15) insights.push({ type: "warning", title: `${up.k} up ${(up.d * 100).toFixed(0)}%`, text: `Last month you spent ${inr(up.v)} on ${up.k} vs your 6-month average of ${inr(up.a)}.` });
      if (down.d < -0.15) insights.push({ type: "success", title: `${down.k} down ${Math.abs(down.d * 100).toFixed(0)}%`, text: `Nice! ${down.k} spending fell to ${inr(down.v)} from an average of ${inr(down.a)}.` });
    }
  }
  const sr = savingsRate(s);
  insights.push({ type: sr >= 0.3 ? "success" : "info", title: `Savings rate ${(sr * 100).toFixed(0)}%`, text: sr >= 0.3 ? "You're beating the 30% benchmark. Consider a 10% annual SIP step-up." : `Saving ${inr(0.3 * s.monthly_income - (s.monthly_income - s.monthly_expenses))} more per month gets you to 30%.` });
  if (anomalies.count) insights.push({ type: "danger", title: `${anomalies.count} unusual transactions`, text: `Largest: ${anomalies.items[0].merchant} ${inr(anomalies.items[0].amount)}. Review them in Anomalies.` });
  const ef = s.liquid_savings / Math.max(s.monthly_essentials, 1);
  if (ef < 6) insights.push({ type: "warning", title: `Emergency fund: ${ef.toFixed(1)} months`, text: `Add ${inrCompact(6 * s.monthly_essentials - s.liquid_savings)} to reach 6 months of essentials.` });
  if (goals.length) { const ga = goalAnalytics(goals[0]); insights.push({ type: "info", title: `${ga.name}: ${(ga.feasibility * 100).toFixed(0)}% likely`, text: `Needs about ${inr(ga.required_monthly)}/month to hit ${inrCompact(ga.target_amount)} on time.` }); }
  return {
    user: { name, is_demo: isDemo },
    kpis: {
      net_worth: Math.round(nw), net_worth_change_pct: ref ? ((nw - ref) / Math.abs(ref)) * 100 : 0, monthly_income: Math.round(s.monthly_income),
      monthly_expenses: Math.round(s.monthly_expenses), monthly_investment: Math.round(s.monthly_investment), savings_rate: sr * 100,
      last_month_income: Math.round(lastFull.income), last_month_expense: Math.round(lastFull.expense), cash: s.liquid_savings,
      investments: s.investments_value, other_assets: s.other_assets, debt: s.debt,
    },
    cash_flow: series, net_worth_history: hist,
    spending_by_category: [...cat.entries()].sort((a, b) => b[1] - a[1]).map(([category, amount]) => ({ category, amount: Math.round(amount) })),
    recent_transactions: [...txs].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id).slice(0, 8),
    health: { score: h.score, grade: h.grade, label: h.label }, anomaly_count: anomalies.count, insights: insights.slice(0, 5),
  };
}
