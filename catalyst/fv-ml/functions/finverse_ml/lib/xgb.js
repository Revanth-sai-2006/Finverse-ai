"use strict";
/**
 * Pure-JS evaluation of the trained XGBoost multi:softprob classifier
 * (model/risk_xgb.json, exported from artifacts/risk_xgb.json).
 * Tree k contributes to class tree_info[k]; a sample goes left when
 * float32(x[f]) < split_condition (XGBoost's rule); a missing value follows default_left.
 * Margin = base_score[class] + sum(leaf values); probabilities = softmax(margin).
 */
class XGBClassifierJS {
  constructor(json) {
    this.numClass = json.num_class;
    this.base = json.base_score;
    this.meta = json.meta;
    this.trees = json.trees.map((t) => ({ c: t.c, l: Int32Array.from(t.l), r: Int32Array.from(t.r), f: Int32Array.from(t.f), t: Float32Array.from(t.t), d: Uint8Array.from(t.d) }));
  }
  margin(x) {
    const xf = x.map((v) => (v == null || Number.isNaN(v) ? NaN : Math.fround(v)));
    const m = this.base.slice();
    for (const T of this.trees) {
      let n = 0;
      while (T.l[n] !== -1) {
        const v = xf[T.f[n]];
        n = Number.isNaN(v) ? (T.d[n] ? T.l[n] : T.r[n]) : v < T.t[n] ? T.l[n] : T.r[n];
      }
      m[T.c] += T.t[n]; // leaf value is stored in split_conditions
    }
    return m;
  }
  predictProba(x) {
    const m = this.margin(x);
    const mx = Math.max(...m);
    const e = m.map((v) => Math.exp(v - mx));
    const s = e.reduce((a, b) => a + b, 0);
    return e.map((v) => v / s);
  }
}

module.exports = { XGBClassifierJS };
