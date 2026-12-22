"""Train the XGBoost risk-profile classifier on a synthetic population.

Usage (from /backend):
    python -m app.ml.training.train_risk
Writes app/ml/artifacts/risk_xgb.json and risk_xgb_meta.json
"""
import json

from app.ml.risk_model import MODEL_PATH, train_model


def main() -> None:
    res = train_model(n=8000, seed=7, save=True)
    print(json.dumps(res["meta"], indent=2))
    print(f"Saved model → {MODEL_PATH}")


if __name__ == "__main__":
    main()
