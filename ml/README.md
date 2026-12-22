# finVerse AI · ML workspace

The production model code lives in `backend/app/ml/` so the API and the training
scripts share exactly the same feature engineering. This folder holds the
research notebook and convenience entry points.

| Model | Code | Training | Artifact |
|---|---|---|---|
| Financial Health Score (explainable, additive) | `backend/app/ml/health_score.py` | none (expert-weighted) | none |
| Anomaly detection (IsolationForest + robust z-score + rules) | `backend/app/ml/anomaly.py` | unsupervised, fit per user at scan time | none |
| Risk profiling (XGBoost, 3 classes) | `backend/app/ml/risk_model.py` | `python -m app.ml.training.train_risk` | `backend/app/ml/artifacts/risk_xgb.json` (+ `_meta.json`) |
| Wealth forecasting (TensorFlow LSTM + Monte Carlo) | `backend/app/ml/forecast.py` | `python -m app.ml.training.train_lstm --epochs 15` | `backend/app/ml/artifacts/lstm_forecast.keras` (+ `_meta.json`) |
| Goal feasibility (Monte Carlo) | `backend/app/ml/goals.py` | none | none |
| What-If engine (deterministic simulation) | `backend/app/ml/whatif.py` | none | none |
| Assistant (TF-IDF retrieval + intent rules, optional LLM) | `backend/app/ml/assistant.py` | none | none |

## Retrain everything

```bash
cd backend
python -m app.ml.training.train_risk          # ~3 s, needs xgboost
python -m app.ml.training.train_lstm --epochs 15   # ~40 s on CPU, needs tensorflow
```

or `make train` from the repo root, or `bash ml/train_all.sh`.

## Results at build time (synthetic hold-out sets)

* **XGBoost risk classifier**: accuracy **0.807**, macro-F1 **0.811** on 1,600 held-out synthetic profiles (8,000 total).
* **LSTM forecaster**: validation MAE **0.070** (flow-to-income ratio) vs **0.160** for a naive last-value baseline, a **56% error reduction** (≈ 54k windows from 1,500 synthetic households).

Both datasets are synthetic (documented in the training scripts) because real
Indian household transaction data is not publicly available. Swap in real data by
replacing `synthetic_dataset()` / `synth_series()`.

## Notebook

`notebooks/01_model_exploration.ipynb` walks through the demo dataset, the
health-score decomposition, anomaly flags, risk model metrics and a forecast. Run
it from the `backend/` directory's virtualenv (`pip install jupyter`), using the
repo's `backend` folder on `PYTHONPATH` (the first cell sets this up).
