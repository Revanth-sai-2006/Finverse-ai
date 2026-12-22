#!/usr/bin/env bash
# Retrain all finVerse AI model artifacts.
set -euo pipefail
cd "$(dirname "$0")/../backend"
PY=${PY:-python}
echo "▶ Training XGBoost risk classifier"
$PY -m app.ml.training.train_risk
if $PY -c "import tensorflow" 2>/dev/null; then
  echo "▶ Training LSTM wealth forecaster"
  $PY -m app.ml.training.train_lstm --epochs "${EPOCHS:-15}"
else
  echo "⚠ TensorFlow not installed: skipping LSTM (API will use the statistical forecaster)"
fi
echo "✔ Artifacts in backend/app/ml/artifacts/"
