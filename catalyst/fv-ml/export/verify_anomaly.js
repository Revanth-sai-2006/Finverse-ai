const { scoreSamples, IsolationForestJS } = require("../functions/finverse_ml/lib/iforest");
const { detectAnomalies } = require("../functions/finverse_ml/lib/anomaly");
const S = require("./sk_forest.json"), REF = require("./python_reference.json"), sets = require("./demo_sets.json");
const corr = (a, b) => { const n=a.length, ma=a.reduce((p,c)=>p+c,0)/n, mb=b.reduce((p,c)=>p+c,0)/n; let x=0,y=0,z=0; for(let i=0;i<n;i++){x+=(a[i]-ma)*(b[i]-mb);y+=(a[i]-ma)**2;z+=(b[i]-mb)**2;} return x/Math.sqrt(y*z); };
const rank = (a) => { const o=a.map((v,i)=>[v,i]).sort((p,q)=>p[0]-q[0]); const r=new Array(a.length); o.forEach(([,i],k)=>r[i]=k); return r; };
const report = {};
for (const name of Object.keys(S)) {
  const s = S[name];
  const trees = s.trees.map((t) => ({ left: t.left, right: t.right, n: t.n, threshold: t.threshold, feature: t.feature.map((f) => (f < 0 ? f : t.feats[f])) }));
  const js = scoreSamples(trees, s.max_samples, s.X);
  const exact = Math.max(...js.map((v, i) => Math.abs(v - s.sk_ss[i])));
  // JS fit on the same features vs sklearn fit
  const m = new IsolationForestJS({ nEstimators: 200, contamination: 0.03, seed: 42 }).fit(s.X);
  const jss = m.scoreSamples(s.X), jp = m.predict(s.X);
  const skOut = new Set(s.sk_pred.map((p, i) => (p === -1 ? i : -1)).filter((i) => i >= 0));
  const jsOut = new Set(jp.map((p, i) => (p === -1 ? i : -1)).filter((i) => i >= 0));
  const inter = [...jsOut].filter((i) => skOut.has(i)).length;
  // full pipeline vs Python detect_anomalies
  const res = detectAnomalies(sets[name].transactions).results;
  const py = new Map(REF[name].anomalies.map((r) => [r.id, r]));
  const jf = new Set(res.filter((r) => r.is_anomaly).map((r) => r.id)), pf = new Set(REF[name].anomalies.filter((r) => r.is_anomaly).map((r) => r.id));
  const zdiff = Math.max(...res.map((r) => Math.abs(r.z_score - py.get(r.id).z)));
  const sdiff = res.map((r) => Math.abs(r.anomaly_score - py.get(r.id).score));
  const reasonsSame = res.filter((r) => r.is_anomaly && pf.has(r.id)).every((r) => r.anomaly_reason === py.get(r.id).reason);
  report[name] = {
    n_expenses: s.X.length,
    iforest_score_exact_max_abs_diff: exact,
    jsfit_vs_skfit_score_pearson: +corr(jss, s.sk_ss).toFixed(4), jsfit_vs_skfit_score_spearman: +corr(rank(jss), rank(s.sk_ss)).toFixed(4),
    outliers_sklearn: skOut.size, outliers_js: jsOut.size, outlier_overlap: inter,
    pipeline_flagged_python: pf.size, pipeline_flagged_js: jf.size, pipeline_flag_overlap: [...jf].filter((i) => pf.has(i)).length,
    flags_only_js: [...jf].filter((i) => !pf.has(i)), flags_only_python: [...pf].filter((i) => !jf.has(i)),
    z_score_max_abs_diff: zdiff, reasons_identical_on_shared_flags: reasonsSame,
    composite_score_mean_abs_diff: +(sdiff.reduce((a, b) => a + b, 0) / sdiff.length).toFixed(4), composite_score_max_abs_diff: Math.max(...sdiff),
  };
}
console.log(JSON.stringify(report, null, 1));
require("fs").writeFileSync(__dirname + "/report_anomaly.json", JSON.stringify(report, null, 1));
