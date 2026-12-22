const { detectAnomalies } = require("../functions/finverse_ml/lib/anomaly");
const sets = require("./demo_sets.json"); const out = {};
for (const [k, d] of Object.entries(sets)) { const r = detectAnomalies(d.transactions, { debug: true }); out[k] = { feats: r.debug.feats, ids: r.debug.ids, js_ss: r.debug.ss }; }
require("fs").writeFileSync(__dirname + "/js_feats.json", JSON.stringify(out));
