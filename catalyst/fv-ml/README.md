# finverse_ml: the trained finVerse AI models in plain JS (Zoho Catalyst)

Status (2026-10-26 10:26 IST onward):
- Function source and deploy zip are ready and were tested locally (Node 22; the code also runs on Node 18).
- NOT yet created in Catalyst. Two browser attempts (session `zoho-catalyst`) failed because the browser had no network: every host, google.com included, returned ERR_TIMED_OUT. The sandbox itself can reach Zoho.
- The frontend wiring is LIVE on https://revanth-sai-2006.github.io/finverse-ai/. Until the function exists in Production it falls back silently to the in-browser engine (checked on the live site). Once it is deployed under the expected URL, the site starts using it with no rebuild.

## Layout
- `functions/finverse_ml/`: Catalyst Advanced I/O function (node18, main index.js, no dependencies)
  - `index.js`: CORS (same allow-list as finverse_accounts) and routing
  - `lib/lstm.js`: Keras LSTM(48)→LSTM(24)→Dense(16, relu)→Dense(1) forward pass (gate order i,f,c,o)
  - `lib/xgb.js`: XGBoost multi:softprob tree evaluation (float32 `<` splits, per-class base_score, softmax)
  - `lib/iforest.js`: IsolationForest port of sklearn (fit and score_samples, offset_ percentile, predict)
  - `lib/forecast.js`: port of forecast.py (autoregressive LSTM, extrapolation, Monte Carlo, milestones)
  - `lib/risk.js`: port of risk_model.assess_risk; `lib/anomaly.js`: port of anomaly.detect_anomalies; `lib/format.js`: INR formatting
  - `model/lstm.json` (375 KB), `model/risk_xgb.json` (467 KB): exported weights and trees
- `finverse_ml.zip`: upload this in Catalyst (files at zip root, the same layout as finverse_analyst.zip)
- `export/`: exporters, Python reference runs and verification scripts and reports
- `smoke_ml.py`: chromium smoke test (`PYTHONPATH=.pw147 ../fv-venv/bin/python smoke_ml.py <site-url> <shot-dir>`)
- `local_server.js`: local HTTP wrapper on :8790 for testing
- `frontend-backup/`: the frontend files as they were before the ML wiring

## Endpoints
Expected base URLs: Dev https://finverse-60091755909.development.catalystserverless.in/server/finverse_ml/
and Prod https://finverse-60091755909.catalystserverless.in/server/finverse_ml/
- `GET  health` returns `{ok, service:"finverse_ml", models{...}}`
- `POST forecast {snapshot, years?, goals?, paths?}` returns a Forecast with `method:"lstm"` and `model:"LSTM (TensorFlow) + Monte Carlo"`
- `POST risk {answers, snapshot}` returns a RiskResult with `method:"XGBoost"` and `model:"XGBoost classifier"`
- `POST anomalies {transactions}` returns `{results[{id,is_anomaly,anomaly_score,anomaly_reason,z_score,...}], model:"Isolation Forest (200 trees) + robust z-score"}`
The body is JSON sent as text/plain, so the browser makes a simple CORS request with no preflight. `{action:...}` in the body also works.

## Verification (JS vs Python)
- LSTM: 200 random windows, max |JS − Keras| = 2.1e-7. The 12-step autoregressive forecast on the demo and user series differs by at most 1.7e-7, and near-term flows are identical to the rupee.
- XGBoost: 2,300 rows, max |JS − predict_proba| = 2.7e-7, with 2300/2300 argmax agreement. assess_risk agrees on 10/10 cases (identical probabilities to 4 dp).
- IsolationForest scoring: sklearn's fitted trees evaluated in JS give max |Δ score_samples| = 1.1e-16.
- IsolationForest fitting uses its own seeded RNG, not numpy's MT19937. Compared with sklearn on the same features, the score Pearson correlation is 0.991 and Spearman is 0.985–0.987. Outlier overlap is 33/38 on demo and 19/19 on user.
- Full anomaly pipeline: 8/8 and 10/10 flags are identical to Python's detect_anomalies. z-scores match to rounding, and the composite score differs by 0.008–0.009 on average. On one same-day duplicate pair, the copy that gets the "duplicate" reason depends on pandas' unstable sort.
- Monte Carlo uses a different RNG from numpy, so paths are not bit-identical. With 2,000 paths and seeds 1–3, the JS and Python P50s agree within about 1.5% at years 5/10/20/30. The deterministic "expected" path is identical.
- Latency on local Node: forecast (500 paths × 30 y) about 50–110 ms, risk about 5 ms, anomalies (1,255 expenses) about 130 ms.

## To finish
1. Catalyst console → project finverse → Development → Serverless → Functions → Create Function. Upload `finverse_ml.zip` as name finverse_ml, Advanced I/O, Node.js 18, main index.js, no env vars. Check `…development…/server/finverse_ml/health`.
2. Deploy to Production with Environments → Deployments → Create Deployment (Dev→Prod). Keep Serverless, and UNCHECK Settings to preserve the Production env vars. The previous deployment notes say Serverless ships all functions together; finverse_analyst and finverse_accounts are carried along unchanged. Afterwards, verify that GEMINI_API_KEY is still set and that both existing functions answer.
3. Run `smoke_ml.py` against the live site. It should show "LSTM (TensorFlow) + Monte Carlo", "XGBoost classifier · acc 81%" and "Isolation Forest (200 trees) + robust z-score" in Analyst view.
