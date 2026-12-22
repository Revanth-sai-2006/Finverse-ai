"use strict";
/**
 * Port of backend/app/ml/forecast.py: LSTM 12-month net-flow forecast (autoregressive,
 * flow/income ratio + month-of-year sin/cos) + long-horizon extrapolation + Monte Carlo
 * (lognormal monthly returns, shrinking flow noise) -> P10/P50/P90, milestones.
 */
const { formatCompactInr } = require("./format");

const WINDOW = 12;
const EXPECTED_RETURN = { Conservative: [8.0, 6.0], Moderate: [10.5, 11.0], Aggressive: [12.5, 16.0] };

const mean = (a) => a.reduce((p, c) => p + c, 0) / a.length;
const std0 = (a) => { const m = mean(a); return Math.sqrt(a.reduce((p, c) => p + (c - m) ** 2, 0) / a.length); };
const clip = (x, lo, hi) => Math.min(Math.max(x, lo), hi);
function median(a) { const s = Float64Array.from(a).sort(), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; }
function pctSorted(s, q) { const pos = (q / 100) * (s.length - 1), lo = Math.floor(pos), hi = Math.ceil(pos); return s[lo] + (s[hi] - s[lo]) * (pos - lo); }
const monthFeat = (m) => { const ang = (2 * Math.PI * (m - 1)) / 12; return [Math.sin(ang), Math.cos(ang)]; };

// seeded RNG: xoshiro128** + Box-Muller normals
function makeRng(seed) {
  let s = [seed >>> 0, 0x9e3779b9, 0x243f6a88, 0xb7e15162].map((v, i) => (v ^ Math.imul(seed + i, 0x85ebca6b)) >>> 0);
  const rotl = (x, k) => (x << k) | (x >>> (32 - k));
  const next = () => {
    const r = Math.imul(rotl(Math.imul(s[1], 5), 7), 9) >>> 0, t = s[1] << 9;
    s[2] ^= s[0]; s[3] ^= s[1]; s[1] ^= s[2]; s[0] ^= s[3]; s[2] ^= t; s[3] = rotl(s[3], 11);
    return r / 4294967296;
  };
  for (let i = 0; i < 16; i++) next();
  let spare = null;
  return {
    normal(mu, sd) {
      if (spare !== null) { const v = spare; spare = null; return mu + sd * v; }
      let u = 0; while (u === 0) u = next();
      const v = next(), r = Math.sqrt(-2 * Math.log(u));
      spare = r * Math.sin(2 * Math.PI * v);
      return mu + sd * r * Math.cos(2 * Math.PI * v);
    },
  };
}

function statisticalFlow(ratios, months, horizon) {
  const base = ratios.length ? mean(ratios.slice(-6)) : 0.2;
  const overall = ratios.length ? mean(ratios) : base;
  const seasonal = {};
  for (let m = 1; m <= 12; m++) { const v = ratios.filter((_, i) => months[i] === m); seasonal[m] = v.length ? mean(v) - overall : 0; }
  let trend = 0;
  if (ratios.length >= 6) { // np.polyfit deg 1 slope
    const xs = ratios.map((_, i) => i), mx = mean(xs), my = mean(ratios);
    trend = xs.reduce((p, x, i) => p + (x - mx) * (ratios[i] - my), 0) / xs.reduce((p, x) => p + (x - mx) ** 2, 0);
  }
  const last = months.length ? months[months.length - 1] : 1;
  return Array.from({ length: horizon }, (_, k) => { const h = k + 1, m = ((last + h - 1) % 12) + 1; return base + seasonal[m] * 0.8 + trend * h * 0.9 ** h; });
}

/** -> { ratios: number[horizon], method: "lstm" | "statistical", history: {...} } */
function forecastFlowRatios(series, lstm, horizon = 12) {
  if (!series.length) return { ratios: new Array(horizon).fill(0.2), method: "statistical" };
  const income = series.map((p) => Math.max(Number(p.income) || 0, 1));
  const big = income.filter((x) => x > 1);
  const scale = big.length ? median(big) : 1;
  const ratios = series.map((p) => clip((Number(p.net_flow) || 0) / scale, -2, 2));
  const months = series.map((p) => parseInt(String(p.month).slice(-2), 10));
  if (lstm && ratios.length >= WINDOW) {
    const hr = ratios.slice(-WINDOW), hm = months.slice(-WINDOW), preds = [];
    for (let k = 0; k < horizon; k++) {
      const seq = hr.slice(-WINDOW).map((r, i) => [r, ...monthFeat(hm.slice(-WINDOW)[i])]);
      const y = clip(lstm.predict(seq), -1.5, 1.5);
      preds.push(y); hr.push(y); hm.push((hm[hm.length - 1] % 12) + 1);
    }
    return { ratios: preds, method: "lstm" };
  }
  return { ratios: statisticalFlow(ratios, months, horizon), method: "statistical" };
}

function monthsTo(dateStr, today) {
  const d = new Date(String(dateStr).slice(0, 10) + "T00:00:00Z");
  return Math.max((d.getUTCFullYear() - today.getUTCFullYear()) * 12 + d.getUTCMonth() - today.getUTCMonth(), 1);
}

/** s: snapshot { monthly_income, monthly_expenses, monthly_investment, salary_growth_pct, risk_profile, age,
 *  liquid_savings, investments_value, other_assets, debt, series: [{month, income, expense, investment, net_flow}] } */
function forecastWealth(s, lstm, { years = 30, paths = 500, goals = [], seed = 42 } = {}) {
  years = clip(Math.round(years) || 30, 1, 50);
  paths = clip(Math.round(paths) || 500, 50, 2000);
  const months = years * 12;
  const rng = makeRng(seed);
  const series = Array.isArray(s.series) ? s.series : s.monthly_series || [];
  const { ratios: near, method } = forecastFlowRatios(series, lstm, 12);
  const income0 = Math.max(Number(s.monthly_income) || 0, 1);
  const inv = Number(s.monthly_investment) || 0;
  const baseFlow = near.map((r) => r * income0 + inv);
  const growth = (Number(s.salary_growth_pct) || 8) / 100, infl = 0.06;
  const exp0 = Number(s.monthly_expenses) || 0;
  const idx = [1];
  for (let y = 1; y <= years; y++) { const g = y <= 10 ? growth : Math.max(0.05, growth - (growth - 0.05) * Math.min((y - 10) / 10, 1)); idx.push(idx[y - 1] * (1 + g)); }
  const bfMean = mean(baseFlow);
  const flows = Float64Array.from({ length: months }, (_, m) => { const y = Math.floor(m / 12); return m < 12 ? baseFlow[m] : income0 * idx[y] - exp0 * (1 + infl) ** y + (baseFlow[m % 12] - bfMean); });

  const hist = series.length ? series.map((p) => (Number(p.net_flow) || 0) + (Number(p.investment) || 0)) : [0];
  const noiseSd = hist.length > 2 ? std0(hist.slice(-12)) : 0.1 * income0;
  const profile = EXPECTED_RETURN[s.risk_profile] ? s.risk_profile : "Moderate";
  const [mu, sigma] = EXPECTED_RETURN[profile].map((x) => x / 100);
  const mMu = Math.log(1 + mu) / 12 - (0.5 * sigma ** 2) / 12, mSd = sigma / Math.sqrt(12);
  const start = (Number(s.liquid_savings) || 0) + (Number(s.investments_value) || 0) + (Number(s.other_assets) || 0) - (Number(s.debt) || 0);

  // wealth[m][p]
  const wealth = Array.from({ length: months }, () => new Float64Array(paths));
  for (let p = 0; p < paths; p++) {
    let w = start;
    for (let m = 0; m < months; m++) {
      w = w * Math.exp(rng.normal(mMu, mSd)) + flows[m] + rng.normal(0, noiseSd * 0.6) * Math.exp(-m / 240);
      wealth[m][p] = w;
    }
  }
  const det = new Float64Array(months);
  let dw = start;
  for (let m = 0; m < months; m++) { dw = dw * (1 + mu) ** (1 / 12) + flows[m]; det[m] = dw; }

  const medianPath = new Float64Array(months);
  const sortedAt = (m) => Float64Array.from(wealth[m]).sort();
  for (let m = 0; m < months; m++) medianPath[m] = pctSorted(sortedAt(m), 50);
  const yearly = [];
  let cum = start;
  for (let y = 1; y <= years; y++) {
    const col = sortedAt(y * 12 - 1);
    for (let m = (y - 1) * 12; m < y * 12; m++) cum += flows[m];
    const p50 = pctSorted(col, 50);
    yearly.push({ year: y, age: (Number(s.age) || 28) + y, p10: Math.round(pctSorted(col, 10)), p50: Math.round(p50), p90: Math.round(pctSorted(col, 90)), expected: Math.round(det[y * 12 - 1]), p50_real: Math.round(p50 / (1 + infl) ** y), contributions: Math.round(cum) });
  }
  const age = Number(s.age) || 28;
  const milestones = [];
  for (const [label, amt] of [["₹10 Lakh", 1e6], ["₹25 Lakh", 2.5e6], ["₹50 Lakh", 5e6], ["₹1 Crore", 1e7], ["₹2 Crore", 2e7], ["₹5 Crore", 5e7], ["₹10 Crore", 1e8]]) {
    if (start >= amt) continue;
    const hit = medianPath.findIndex((v) => v >= amt);
    if (hit >= 0) milestones.push({ label: `${label} net worth`, amount: amt, month: hit + 1, year: Math.round(((hit + 1) / 12) * 10) / 10, age: age + Math.floor((hit + 1) / 12), type: "wealth" });
  }
  const fire = exp0 * 12 * 25 * 1.06 ** 15;
  const fh = medianPath.findIndex((v) => v >= fire);
  if (fh >= 0) milestones.push({ label: "Financial independence (25x expenses)", amount: Math.round(fire), month: fh + 1, year: Math.round(((fh + 1) / 12) * 10) / 10, age: age + Math.floor((fh + 1) / 12), type: "fire" });
  const today = new Date();
  for (const g of goals || []) {
    if (!g || !g.target_date) continue;
    const mt = monthsTo(g.target_date, today);
    if (mt <= months) milestones.push({ label: String(g.name || "Goal"), amount: Number(g.target_amount) || 0, month: mt, year: Math.round((mt / 12) * 10) / 10, age: age + Math.floor(mt / 12), type: "goal" });
  }
  milestones.sort((a, b) => a.month - b.month);
  const fin = yearly[yearly.length - 1];
  return {
    method,
    model: method === "lstm" ? "LSTM (TensorFlow) + Monte Carlo" : "Seasonal trend + Monte Carlo",
    years: yearly,
    milestones,
    near_term_flows: baseFlow.map(Math.round),
    near_term_ratios: near.map((r) => Math.round(r * 1e6) / 1e6),
    start_net_worth: Math.round(start),
    assumptions: { risk_profile: profile, expected_return_pct: Math.round(mu * 1e4) / 100, volatility_pct: Math.round(sigma * 1e4) / 100, salary_growth_pct: Number(s.salary_growth_pct) || 8, inflation_pct: 6.0, paths },
    summary: `In ${years} years your median projected net worth is ${formatCompactInr(fin.p50)} (80% range ${formatCompactInr(fin.p10)} – ${formatCompactInr(fin.p90)}).`,
  };
}

module.exports = { forecastWealth, forecastFlowRatios, makeRng, EXPECTED_RETURN };
