const { LSTMModel } = require("../functions/finverse_ml/lib/lstm");
const { XGBClassifierJS } = require("../functions/finverse_ml/lib/xgb");
const { forecastFlowRatios, forecastWealth } = require("../functions/finverse_ml/lib/forecast");
const { assessRisk } = require("../functions/finverse_ml/lib/risk");
const REF = require("./python_reference.json"), sets = require("./demo_sets.json");
const lstm = new LSTMModel(require("../functions/finverse_ml/model/lstm.json")), xgb = new XGBClassifierJS(require("../functions/finverse_ml/model/risk_xgb.json"));
const rep = {};
for (const name of Object.keys(REF)) {
  const s = sets[name].snapshot, r = REF[name];
  const f = forecastFlowRatios(s.series, lstm, 12);
  const fd = Math.max(...f.ratios.map((v, i) => Math.abs(v - r.ratios[i])));
  let pd = 0, same = 0;
  r.answers.forEach((a, i) => { const j = assessRisk(a, s, xgb); if (j.profile === r.risk[i].profile) same++; for (const k of Object.keys(j.probabilities)) pd = Math.max(pd, Math.abs(j.probabilities[k] - r.risk[i].probabilities[k])); });
  const t0 = Date.now(); const fw = forecastWealth(s, lstm, { years: 30, paths: 500 }); const ms = Date.now() - t0;
  rep[name] = { lstm_12_step_autoregressive_max_abs_diff: fd, method: f.method, risk_cases: r.answers.length, risk_profile_agreement: same, risk_proba_max_abs_diff: pd, forecast_ms_500_paths_30y: ms, p50_30y: fw.years[29].p50, summary: fw.summary };
}
console.log(JSON.stringify(rep, null, 1));
require("fs").writeFileSync(__dirname + "/report_forecast_risk.json", JSON.stringify(rep, null, 1));
