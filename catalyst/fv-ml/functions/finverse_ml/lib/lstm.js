"use strict";
/**
 * Plain-JS forward pass of the trained Keras model
 *   Input(12, 3) -> LSTM(48, return_sequences) -> LSTM(24) -> Dense(16, relu) -> Dense(1)
 * Weights come from model/lstm.json (exported from artifacts/lstm_forecast.keras).
 * Keras LSTM gate order in the fused kernel is [i, f, c, o]; activation tanh,
 * recurrent_activation sigmoid (standard logistic in Keras 3).
 */
const sigmoid = (x) => 1 / (1 + Math.exp(-x));
const ACT = { tanh: Math.tanh, sigmoid, relu: (x) => (x > 0 ? x : 0), linear: (x) => x };

function prepLayer(l) {
  if (l.type === "LSTM") {
    const nIn = l.kernel.length, u = l.units;
    // transpose for row-major dot products: Wt[g][k], Ut[g][k]
    const Wt = Array.from({ length: 4 * u }, (_, g) => Float64Array.from({ length: nIn }, (_, k) => l.kernel[k][g]));
    const Ut = Array.from({ length: 4 * u }, (_, g) => Float64Array.from({ length: u }, (_, k) => l.recurrent_kernel[k][g]));
    return { ...l, nIn, Wt, Ut, b: Float64Array.from(l.bias), act: ACT[l.activation], ract: ACT[l.recurrent_activation] };
  }
  if (l.type === "Dense") {
    const nIn = l.kernel.length;
    const Wt = Array.from({ length: l.units }, (_, g) => Float64Array.from({ length: nIn }, (_, k) => l.kernel[k][g]));
    return { ...l, nIn, Wt, b: Float64Array.from(l.bias), act: ACT[l.activation] };
  }
  return l; // InputLayer etc.
}

function lstmLayer(L, seq) {
  const u = L.units;
  let h = new Float64Array(u), c = new Float64Array(u);
  const out = [];
  const z = new Float64Array(4 * u);
  for (const x of seq) {
    for (let g = 0; g < 4 * u; g++) {
      let s = L.b[g];
      const w = L.Wt[g], r = L.Ut[g];
      for (let k = 0; k < L.nIn; k++) s += x[k] * w[k];
      for (let k = 0; k < u; k++) s += h[k] * r[k];
      z[g] = s;
    }
    const h2 = new Float64Array(u), c2 = new Float64Array(u);
    for (let j = 0; j < u; j++) {
      const i = L.ract(z[j]), f = L.ract(z[u + j]), cc = L.act(z[2 * u + j]), o = L.ract(z[3 * u + j]);
      c2[j] = f * c[j] + i * cc;
      h2[j] = o * L.act(c2[j]);
    }
    h = h2; c = c2;
    out.push(h);
  }
  return L.return_sequences ? out : h;
}

function denseLayer(L, x) {
  const y = new Float64Array(L.units);
  for (let g = 0; g < L.units; g++) {
    let s = L.b[g];
    const w = L.Wt[g];
    for (let k = 0; k < L.nIn; k++) s += x[k] * w[k];
    y[g] = L.act(s);
  }
  return y;
}

class LSTMModel {
  constructor(json) {
    this.window = json.window;
    this.meta = json.meta;
    this.layers = json.layers.map(prepLayer).filter((l) => l.type === "LSTM" || l.type === "Dense");
  }
  /** seq: array of `window` rows of [ratio, sin_month, cos_month] -> scalar */
  predict(seq) {
    let x = seq;
    for (const L of this.layers) x = L.type === "LSTM" ? lstmLayer(L, x) : denseLayer(L, x);
    return x[0];
  }
}

module.exports = { LSTMModel };
