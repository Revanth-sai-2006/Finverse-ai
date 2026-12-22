"""Train the LSTM monthly net-flow forecaster (TensorFlow / Keras).

Data: synthetic Indian household cash-flow series (net flow / income ratios) with
annual bonus (March), appraisal hikes (April), festive spend (Oct-Nov), travel
season (May/Dec), random shocks and drift. Each sample = 12-month window of
[ratio, sin(month), cos(month)] → next month ratio.

Usage (from /backend):
    python -m app.ml.training.train_lstm --epochs 12
Writes app/ml/artifacts/lstm_forecast.keras + lstm_forecast_meta.json
"""
from __future__ import annotations

import argparse
import json
import os
import time

import numpy as np

os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "2")

from app.ml.forecast import LSTM_META, LSTM_PATH, WINDOW, _month_features  # noqa: E402


def synth_series(n_users: int = 1500, months: int = 48, seed: int = 11) -> tuple[np.ndarray, np.ndarray]:
    rng = np.random.default_rng(seed)
    all_r, all_m = [], []
    for _ in range(n_users):
        base = rng.uniform(-0.05, 0.45)
        drift = rng.normal(0.0015, 0.002)
        bonus = rng.uniform(0, 1.2) if rng.random() < 0.6 else 0
        festive = rng.uniform(0.05, 0.35)
        travel = rng.uniform(0, 0.2)
        start_m = rng.integers(1, 13)
        r, ms = [], []
        shock = 0.0
        for t in range(months):
            m = (start_m + t - 1) % 12 + 1
            v = base + drift * t
            if m == 3:
                v += bonus
            if m in (10, 11):
                v -= festive
            if m in (5, 12):
                v -= travel
            if rng.random() < 0.03:
                shock = -rng.uniform(0.2, 0.8)
            v += shock
            shock *= 0.5
            v += rng.normal(0, 0.05)
            r.append(v)
            ms.append(m)
        all_r.append(r)
        all_m.append(ms)
    return np.clip(np.array(all_r), -2, 2), np.array(all_m)


def make_windows(R: np.ndarray, M: np.ndarray):
    X, y = [], []
    for r, m in zip(R, M):
        mf = _month_features(m)
        for t in range(WINDOW, len(r)):
            X.append(np.column_stack([r[t - WINDOW:t], mf[t - WINDOW:t]]))
            y.append(r[t])
    return np.array(X, dtype="float32"), np.array(y, dtype="float32")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--epochs", type=int, default=12)
    ap.add_argument("--users", type=int, default=1500)
    args = ap.parse_args()

    import tensorflow as tf

    tf.random.set_seed(11)
    R, M = synth_series(args.users)
    X, y = make_windows(R, M)
    idx = np.random.default_rng(0).permutation(len(X))
    X, y = X[idx], y[idx]
    split = int(0.85 * len(X))
    Xtr, ytr, Xva, yva = X[:split], y[:split], X[split:], y[split:]

    model = tf.keras.Sequential(
        [
            tf.keras.layers.Input(shape=(WINDOW, 3)),
            tf.keras.layers.LSTM(48, return_sequences=True),
            tf.keras.layers.LSTM(24),
            tf.keras.layers.Dense(16, activation="relu"),
            tf.keras.layers.Dense(1),
        ]
    )
    model.compile(optimizer=tf.keras.optimizers.Adam(2e-3), loss="huber", metrics=["mae"])
    t0 = time.time()
    hist = model.fit(Xtr, ytr, validation_data=(Xva, yva), epochs=args.epochs, batch_size=256, verbose=2,
                     callbacks=[tf.keras.callbacks.EarlyStopping(patience=3, restore_best_weights=True)])
    val_mae = float(min(hist.history["val_mae"]))
    naive_mae = float(np.mean(np.abs(Xva[:, -1, 0] - yva)))  # last-value baseline

    LSTM_PATH.parent.mkdir(parents=True, exist_ok=True)
    model.save(str(LSTM_PATH))
    meta = {
        "window": WINDOW,
        "features": ["flow_to_income_ratio", "sin_month", "cos_month"],
        "architecture": "LSTM(48) → LSTM(24) → Dense(16) → Dense(1)",
        "samples": int(len(X)),
        "epochs_run": len(hist.history["loss"]),
        "val_mae": round(val_mae, 4),
        "naive_last_value_mae": round(naive_mae, 4),
        "train_seconds": round(time.time() - t0, 1),
        "tensorflow": tf.__version__,
    }
    LSTM_META.write_text(json.dumps(meta, indent=2))
    print(json.dumps(meta, indent=2))


if __name__ == "__main__":
    main()
