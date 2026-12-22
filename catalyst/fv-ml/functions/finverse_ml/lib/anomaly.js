"use strict";
/**
 * Port of backend/app/ml/anomaly.py detect_anomalies(): robust (median/MAD) z-scores per
 * category and merchant, a 200-tree Isolation Forest over standardised features
 * [log_amt, z_score, merchant_rarity, dom, weekday, pm_code], a duplicate-charge rule,
 * and the same reason / score composition.
 */
const { IsolationForestJS } = require("./iforest");
const { formatInr } = require("./format");

const Z_THRESHOLD = 3.0, MIN_CATEGORY_SAMPLES = 5;
const LOW_SIGNAL = new Set(["Rent", "EMI", "SIP", "Insurance", "PPF/EPF"]);

function median(a) {
  const s = Float64Array.from(a).sort(), n = s.length;
  if (!n) return NaN;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
}
const mean = (a) => a.reduce((p, c) => p + c, 0) / a.length;
const std0 = (a) => { const m = mean(a); return Math.sqrt(a.reduce((p, c) => p + (c - m) ** 2, 0) / a.length); };

function robustZ(vals) {
  const med = median(vals);
  const mad = median(vals.map((v) => Math.abs(v - med)));
  const scale = mad > 0 ? 1.4826 * mad : std0(vals);
  if (!scale || Number.isNaN(scale)) return vals.map(() => 0);
  return vals.map((v) => (v - med) / scale);
}
function groupIdx(rows, key) {
  const g = new Map();
  rows.forEach((r, i) => { const k = key(r); if (!g.has(k)) g.set(k, []); g.get(k).push(i); });
  return g;
}
// "YYYY-MM-DD..." -> UTC midnight ms
const dayMs = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));

function detectAnomalies(txs, { contamination = 0.03, seed = 42, debug = false } = {}) {
  const exp = txs
    .map((t, i) => ({ ...t, _i: i, amount: Number(t.amount) || 0, category: t.category || "Others", merchant: t.merchant || "", payment_method: t.payment_method || "UPI", date: String(t.date).slice(0, 10) }))
    .filter((t) => (t.type || "expense") === "expense")
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a._i - b._i));
  const n = exp.length;
  if (!n) return { results: [], iforest: false };
  exp.forEach((r) => { r.log_amt = Math.log1p(r.amount); r.z = 0; r.mkey = r.merchant.toLowerCase(); r.ts = dayMs(r.date); });

  // 1) category z-scores
  const byCat = groupIdx(exp, (r) => r.category);
  byCat.forEach((idx) => {
    const med = median(idx.map((i) => exp[i].amount));
    idx.forEach((i) => { exp[i].cat_median = med; exp[i].cat_count = idx.length; exp[i].baseline = med; exp[i].baseline_label = exp[i].category + " spend"; });
    if (idx.length >= MIN_CATEGORY_SAMPLES) robustZ(idx.map((i) => exp[i].log_amt)).forEach((z, k) => (exp[idx[k]].z = z));
  });
  // merchant-level baseline
  const byMerch = groupIdx(exp, (r) => r.mkey);
  byMerch.forEach((idx) => {
    if (idx.length < 4) return;
    const mz = robustZ(idx.map((i) => exp[i].log_amt));
    const med = median(idx.map((i) => exp[i].amount));
    const label = "spend at " + exp[idx[0]].merchant;
    idx.forEach((i, k) => { exp[i].z = Math.min(exp[i].z, mz[k]); exp[i].baseline = med; exp[i].baseline_label = label; });
  });
  exp.forEach((r) => {
    r.rarity = 1 / Math.max(byMerch.get(r.mkey).length, 1);
    const d = new Date(r.ts);
    r.dom = d.getUTCDate();
    r.weekday = (d.getUTCDay() + 6) % 7; // Monday = 0, as pandas
  });
  const pms = [...new Set(exp.map((r) => r.payment_method))].sort(); // pandas category codes are sorted
  exp.forEach((r) => (r.pm_code = pms.indexOf(r.payment_method)));

  // 2) Isolation Forest
  let isoScore = new Array(n).fill(0), isoFlag = new Array(n).fill(false), used = false, dbg = null;
  if (n >= 30) {
    const raw = exp.map((r) => [r.log_amt, r.z, r.rarity, r.dom, r.weekday, r.pm_code]);
    const cols = raw[0].length;
    const mu = Array.from({ length: cols }, (_, j) => mean(raw.map((x) => x[j])));
    const sd = Array.from({ length: cols }, (_, j) => std0(raw.map((x) => x[j])));
    const feats = raw.map((x) => x.map((v, j) => (v - mu[j]) / (sd[j] + 1e-9)));
    const model = new IsolationForestJS({ nEstimators: 200, contamination, seed }).fit(feats);
    const ss = model.scoreSamples(feats);
    const a = ss.map((s) => -s);
    const mn = Math.min(...a), mx = Math.max(...a);
    isoScore = a.map((v) => (v - mn) / (mx - mn + 1e-9));
    isoFlag = ss.map((s) => s - model.offset < 0);
    used = true;
    if (debug) dbg = { feats, ids: exp.map((r) => r.id), ss };
  }

  // 3) duplicate charges: same merchant + amount within 1 day (excluding round UPI transfers, < ₹200)
  const dup = new Array(n).fill(false);
  const dupGroups = new Map();
  exp.forEach((r, i) => {
    const p2pRound = r.category === "UPI Transfer" && r.amount % 100 === 0;
    if (p2pRound || r.amount < 200) return;
    const k = r.mkey + "|" + (Math.round(r.amount * 100) / 100);
    if (!dupGroups.has(k)) dupGroups.set(k, []);
    dupGroups.get(k).push(i);
  });
  dupGroups.forEach((idx) => {
    if (idx.length < 2) return;
    const s = [...idx].sort((p, q) => exp[p].ts - exp[q].ts || p - q);
    for (let k = 1; k < s.length; k++) if ((exp[s[k]].ts - exp[s[k - 1]].ts) / 864e5 <= 1) dup[s[k]] = true;
  });

  const results = exp.map((r, i) => {
    const why = [];
    const z = r.z, low = LOW_SIGNAL.has(r.category), iso = isoFlag[i];
    if (z >= Z_THRESHOLD && !low && r.cat_count >= MIN_CATEGORY_SAMPLES) {
      const ratio = r.amount / Math.max(r.baseline, 1);
      why.push(`${formatInr(r.amount)} is ${ratio.toFixed(1)}x your typical ${r.baseline_label} (${formatInr(r.baseline)}), ${z.toFixed(1)}σ above normal`);
    }
    if (dup[i]) why.push(`Possible duplicate charge: same amount at ${r.merchant} within a day`);
    const rareLarge = Boolean(iso && r.rarity >= 0.5 && r.amount >= 3 * Math.max(r.cat_median, 1) && !low);
    if (rareLarge) why.push(`First-time or rare merchant '${r.merchant}' with an unusually large amount`);
    if (iso && z >= 2.5 && !rareLarge && r.rarity >= 0.25 && !low && !why.length) why.push("Unusual combination of amount, merchant and timing (Isolation Forest outlier)");
    if (r.cat_count < MIN_CATEGORY_SAMPLES && r.amount >= 25000 && !low && !why.length) why.push(`Large one-off ${r.category} payment of ${formatInr(r.amount)}`);
    const zPart = Math.min(Math.max(z, 0) / 6, 1);
    let score = Math.min(Math.max(0.55 * zPart + 0.35 * isoScore[i] + (dup[i] ? 0.3 : 0) + (rareLarge ? 0.25 : 0), 0), 1);
    const flagged = why.length > 0;
    if (flagged) score = Math.max(score, 0.6);
    return { id: r.id, is_anomaly: flagged, anomaly_score: Math.round(score * 1000) / 1000, anomaly_reason: flagged ? why.join(" · ") : null, z_score: Math.round(z * 1e4) / 1e4, iso_score: Math.round(isoScore[i] * 1e4) / 1e4, iso_outlier: iso };
  });
  return debug ? { results, iforest: used, debug: dbg } : { results, iforest: used };
}

module.exports = { detectAnomalies, robustZ, median };
