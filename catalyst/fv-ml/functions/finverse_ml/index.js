"use strict";
/**
 * finVerse ML: Catalyst Advanced I/O function serving the real trained models, no heavy deps.
 *   GET  /health                 -> { ok, models }
 *   POST /forecast  {snapshot, years?, goals?, paths?}   -> Forecast  (LSTM + Monte Carlo)
 *   POST /risk      {answers, snapshot}                  -> RiskResult (XGBoost)
 *   POST /anomalies {transactions}                       -> { results, model } (Isolation Forest + robust z)
 * The action can also be given in the body as { action: "forecast" | "risk" | "anomalies" | "health" }.
 * Bodies are JSON sent as text/plain (simple CORS request, no preflight); OPTIONS is answered too.
 */
const { LSTMModel } = require("./lib/lstm");
const { XGBClassifierJS } = require("./lib/xgb");
const { forecastWealth } = require("./lib/forecast");
const { assessRisk } = require("./lib/risk");
const { detectAnomalies } = require("./lib/anomaly");

const ALLOWED = (process.env.ALLOWED_ORIGINS || "https://revanth-sai-2006.github.io,http://localhost:3000,http://localhost:8765").split(",");
const MAX_BODY = 2_000_000, MAX_TX = 8000;
const VERSION = "1.0.0";

let lstm = null, xgb = null;
const lstmModel = () => (lstm ||= new LSTMModel(require("./model/lstm.json")));
const xgbModel = () => (xgb ||= new XGBClassifierJS(require("./model/risk_xgb.json")));

const MODELS = {
  forecast: "LSTM (TensorFlow) + Monte Carlo",
  risk: "XGBoost classifier",
  anomalies: "Isolation Forest (200 trees) + robust z-score",
};

function cors(req, res) {
  const o = req.headers.origin || "";
  res.setHeader("Access-Control-Allow-Origin", ALLOWED.includes(o) ? o : ALLOWED[0]);
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Max-Age", "86400");
}
function send(res, code, obj) { res.statusCode = code; res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(obj)); }
function body(req) {
  return new Promise((ok, bad) => {
    let d = "";
    req.on("data", (c) => { d += c; if (d.length > MAX_BODY) { bad(new Error("too large")); req.destroy(); } });
    req.on("end", () => { try { ok(d ? JSON.parse(d) : {}); } catch (e) { bad(e); } });
    req.on("error", bad);
  });
}
function health() {
  const t0 = Date.now();
  const L = lstmModel(), X = xgbModel();
  return {
    ok: true, service: "finverse_ml", version: VERSION, runtime: process.version, load_ms: Date.now() - t0,
    models: {
      forecast: { model: MODELS.forecast, architecture: L.meta.architecture, window: L.window, val_mae: L.meta.val_mae, trained_with: "tensorflow " + L.meta.tensorflow },
      risk: { model: MODELS.risk, trees: X.trees.length, accuracy: X.meta.accuracy, f1_macro: X.meta.f1_macro },
      anomalies: { model: MODELS.anomalies, n_estimators: 200, contamination: 0.03, fit: "per request" },
    },
  };
}

module.exports = async (req, res) => {
  cors(req, res);
  if (req.method === "OPTIONS") { res.statusCode = 204; return res.end(); }
  const path = String(req.url || "").split("?")[0].replace(/\/+$/, "");
  const seg = path.split("/").pop();
  try {
    if (req.method === "GET") return send(res, 200, health());
    if (req.method !== "POST") return send(res, 405, { error: "GET or POST only" });
    let b;
    try { b = await body(req); } catch { return send(res, 400, { error: "Bad request body" }); }
    const action = String(b.action || (MODELS[seg] || seg === "health" ? seg : "")).toLowerCase();
    const t0 = Date.now();
    if (action === "health") return send(res, 200, health());
    if (action === "forecast") {
      if (!b.snapshot || typeof b.snapshot !== "object") return send(res, 400, { error: "snapshot required" });
      const out = forecastWealth(b.snapshot, lstmModel(), { years: b.years, paths: b.paths, goals: Array.isArray(b.goals) ? b.goals : [] });
      return send(res, 200, { ...out, served_by: "finverse_ml", ms: Date.now() - t0 });
    }
    if (action === "risk") {
      const out = assessRisk(b.answers || {}, b.snapshot || {}, xgbModel());
      return send(res, 200, { ...out, served_by: "finverse_ml", ms: Date.now() - t0 });
    }
    if (action === "anomalies") {
      if (!Array.isArray(b.transactions)) return send(res, 400, { error: "transactions[] required" });
      if (b.transactions.length > MAX_TX) return send(res, 413, { error: `At most ${MAX_TX} transactions` });
      const { results, iforest } = detectAnomalies(b.transactions);
      return send(res, 200, { results, count: results.filter((r) => r.is_anomaly).length, model: iforest ? MODELS.anomalies : "Robust z-score + rules (Isolation Forest needs 30+ expenses)", method: iforest ? "isolation_forest" : "robust_z", served_by: "finverse_ml", ms: Date.now() - t0 });
    }
    return send(res, 400, { error: "Unknown action. Use /forecast, /risk, /anomalies or /health" });
  } catch (e) {
    console.error("finverse_ml error", e && (e.stack || e.message || e));
    return send(res, 500, { error: "Model error" });
  }
};
