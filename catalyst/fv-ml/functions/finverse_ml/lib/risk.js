"use strict";
/** Port of backend/app/ml/risk_model.py assess_risk() using the exported XGBoost trees. */
const LABELS = ["Conservative", "Moderate", "Aggressive"];
const FEATURES = ["age", "annual_income_lakh", "dependents", "emergency_months", "debt_to_income", "horizon", "loss_reaction", "knowledge", "income_stability", "experience", "goal_priority"];
const FEATURE_LABELS = { age: "Age", annual_income_lakh: "Annual income", dependents: "Dependents", emergency_months: "Emergency fund", debt_to_income: "Debt-to-income", horizon: "Investment horizon", loss_reaction: "Reaction to losses", knowledge: "Market knowledge", income_stability: "Income stability", experience: "Investing experience", goal_priority: "Growth vs safety" };
const ALLOCATIONS = {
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
const EXPECTED_RETURN = { Conservative: [8.0, 6.0], Moderate: [10.5, 11.0], Aggressive: [12.5, 16.0] };
const RATIONALE = {
  Conservative: "Capital protection first: keep most money in PPF/EPF, debt funds and FDs, with a small equity sleeve for inflation-beating growth.",
  Moderate: "A balanced core of index and flexi-cap funds with debt and gold as shock absorbers. Rebalance yearly.",
  Aggressive: "Long horizon and high loss tolerance: equity-heavy, including mid and small caps. Expect 25-35% drawdowns along the way.",
};
const num = (v, d) => (v === undefined || v === null || v === "" || Number.isNaN(Number(v)) ? d : Number(v));

function buildFeatures(a, s) {
  const income = num(s.monthly_income, 0) || 0;
  const ess = num(s.monthly_essentials, 0) || 0;
  const ef = ess > 0 ? (num(s.liquid_savings, 0) || 0) / ess : 3.0;
  const dti = income > 0 ? (num(s.monthly_emi, 0) || 0) / income : 0.0;
  return [num(s.age, 30), (income * 12) / 1e5, num(s.dependents, 0), Math.min(ef, 24), Math.min(dti, 0.8),
    num(a.horizon, 2), num(a.loss_reaction, 2), num(a.knowledge, 2), num(a.income_stability, 3), num(a.experience, 2), num(a.goal_priority, 2)];
}

function assessRisk(answers, snapshot, xgb) {
  const x = buildFeatures(answers || {}, snapshot || {});
  const proba = xgb.predictProba(x);
  const meta = xgb.meta || {};
  const imp = meta.feature_importance || {};
  const idx = proba.indexOf(Math.max(...proba));
  const label = LABELS[idx];
  const riskScore = proba[0] * 15 + proba[1] * 50 + proba[2] * 85;
  const popMean = [43, 12, 2, 4, 0.25, 2.5, 2.5, 2.5, 2.5, 2.5, 2.5];
  const popStd = [13, 9, 1.4, 3.5, 0.15, 1.1, 1.1, 1.1, 1.1, 1.1, 1.1];
  const dir = [-1, 1, -1, 1, -1, 1, 1, 1, 1, 1, 1];
  const r4 = (v) => Math.round(v * 1e4) / 1e4;
  const drivers = FEATURES.map((f, i) => ({ feature: f, label: FEATURE_LABELS[f], importance: r4(imp[f] || 0), effect: r4((imp[f] || 0) * ((x[i] - popMean[i]) / popStd[i]) * dir[i]), value: Math.round(x[i] * 100) / 100 }))
    .sort((p, q) => Math.abs(q.effect) - Math.abs(p.effect));
  const shift = Math.trunc(Math.max(Math.trunc(x[0]) - 40, 0) * 0.3);
  const allocation = ALLOCATIONS[label].map((a) => ({ ...a, instruments: [...a.instruments], pct: a.pct + (shift && a.asset.startsWith("Equity") ? -shift : 0) + (shift && a.asset.startsWith("Debt") ? shift : 0) }));
  const [er, vol] = EXPECTED_RETURN[label];
  return {
    profile: label,
    risk_score: Math.round(riskScore * 10) / 10,
    confidence: r4(proba[idx]),
    probabilities: Object.fromEntries(LABELS.map((l, i) => [l, r4(proba[i])])),
    allocation,
    expected_return_pct: er,
    expected_volatility_pct: vol,
    drivers,
    method: "XGBoost",
    model: "XGBoost classifier", trees: xgb.trees.length,
    model_accuracy: meta.accuracy ?? null,
    rationale: [RATIONALE[label], ...drivers.slice(0, 3).map((d) => `${d.label} ${d.effect > 0 ? "raises" : "lowers"} your risk capacity (value: ${d.value}).`)],
    features: Object.fromEntries(FEATURES.map((f, i) => [f, x[i]])),
  };
}

module.exports = { assessRisk, buildFeatures };
