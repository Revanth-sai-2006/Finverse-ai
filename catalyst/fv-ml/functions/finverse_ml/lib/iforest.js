"use strict";
/**
 * Isolation Forest, a JS port of sklearn.ensemble.IsolationForest (fit + score).
 * Matches sklearn's algorithm and scoring logic:
 *  - max_samples = min(256, n), drawn without replacement per tree (bootstrap=False)
 *  - each tree is an extra-tree with max_features=1: pick a random non-constant feature,
 *    threshold ~ U[min, max) of that feature in the node, x <= threshold goes left
 *  - max_depth = ceil(log2(max_samples)); leaves at depth limit or with < 2 samples
 *  - path length h(x) = depth(leaf) + c(n_leaf); c(n) = 2(ln(n-1)+gamma) - 2(n-1)/n, c(2)=1, c(<=1)=0
 *  - score_samples = -2^(-mean h / c(max_samples))
 *  - offset_ = percentile(score_samples(X_train), 100*contamination); predict -1 if score < offset_
 * Tree scoring (`scoreSamples`) can also evaluate trees exported from a fitted sklearn model
 * (children_left/right, feature, threshold, n_node_samples), which is how exact agreement
 * of the scoring logic is verified. Fitting uses its own seeded RNG, so individual trees
 * differ from sklearn's MT19937 draws; the algorithm is the same.
 */
const EULER = 0.5772156649015329;
function avgPathLength(n) {
  if (n <= 1) return 0;
  if (n === 2) return 1;
  return 2 * (Math.log(n - 1) + EULER) - (2 * (n - 1)) / n;
}

// numpy.percentile, linear interpolation
function percentile(arr, q) {
  const s = Float64Array.from(arr).sort();
  if (!s.length) return NaN;
  const pos = (q / 100) * (s.length - 1), lo = Math.floor(pos), hi = Math.ceil(pos);
  return s[lo] + (s[hi] - s[lo]) * (pos - lo);
}

// mulberry32 seeded uniform
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildTree(X, idx, maxDepth, rand) {
  const T = { left: [], right: [], feature: [], threshold: [], n: [] };
  const nf = X[0].length;
  const add = () => { T.left.push(-1); T.right.push(-1); T.feature.push(-2); T.threshold.push(-2); T.n.push(0); return T.left.length - 1; };
  const stack = [[add(), idx, 0]];
  while (stack.length) {
    const [node, ids, depth] = stack.pop();
    T.n[node] = ids.length;
    if (ids.length < 2 || depth >= maxDepth) continue;
    // draw features in random order until a non-constant one is found (sklearn RandomSplitter, max_features=1)
    const order = Array.from({ length: nf }, (_, i) => i);
    let f = -1, lo = 0, hi = 0;
    for (let k = nf - 1; k >= 0; k--) {
      const j = Math.floor(rand() * (k + 1));
      const cand = order[j]; order[j] = order[k]; order[k] = cand;
      let mn = Infinity, mx = -Infinity;
      for (const i of ids) { const v = X[i][cand]; if (v < mn) mn = v; if (v > mx) mx = v; }
      if (mx > mn + 1e-7) { f = cand; lo = mn; hi = mx; break; } // FEATURE_THRESHOLD as in sklearn
    }
    if (f < 0) continue; // all constant: leaf
    let thr = lo + rand() * (hi - lo);
    if (thr === hi) thr = lo;
    const L = [], R = [];
    for (const i of ids) (X[i][f] <= thr ? L : R).push(i);
    if (!L.length || !R.length) continue;
    T.feature[node] = f; T.threshold[node] = thr;
    const l = add(), r = add();
    T.left[node] = l; T.right[node] = r;
    stack.push([r, R, depth + 1], [l, L, depth + 1]);
  }
  return T;
}

function treeDepth(T, x) {
  let n = 0, d = 0;
  while (T.left[n] !== -1) { n = x[T.feature[n]] <= T.threshold[n] ? T.left[n] : T.right[n]; d++; }
  return d + avgPathLength(T.n[n]);
}

/** sklearn-equivalent score_samples for a forest of trees (opposite of the anomaly score, in [-1, 0]). */
function scoreSamples(trees, maxSamples, X) {
  X = X.map((r) => r.map(Math.fround)); // sklearn casts inputs to float32
  const denom = trees.length * avgPathLength(maxSamples);
  return X.map((x) => {
    let s = 0;
    for (const T of trees) s += treeDepth(T, x);
    return -Math.pow(2, -s / denom);
  });
}

class IsolationForestJS {
  constructor({ nEstimators = 200, contamination = 0.03, seed = 42 } = {}) {
    Object.assign(this, { nEstimators, contamination, seed });
  }
  fit(X) {
    X = X.map((r) => r.map(Math.fround));
    const n = X.length, rand = rng(this.seed);
    this.maxSamples = Math.min(256, n);
    const maxDepth = Math.ceil(Math.log2(Math.max(this.maxSamples, 2)));
    this.trees = [];
    for (let t = 0; t < this.nEstimators; t++) {
      // sample without replacement (partial Fisher-Yates)
      const pool = Array.from({ length: n }, (_, i) => i);
      for (let k = 0; k < this.maxSamples; k++) { const j = k + Math.floor(rand() * (n - k)); const v = pool[k]; pool[k] = pool[j]; pool[j] = v; }
      this.trees.push(buildTree(X, pool.slice(0, this.maxSamples), maxDepth, rand));
    }
    this.offset = percentile(this.scoreSamples(X), 100 * this.contamination);
    return this;
  }
  scoreSamples(X) { return scoreSamples(this.trees, this.maxSamples, X); }
  predict(X) { return this.scoreSamples(X).map((s) => (s - this.offset < 0 ? -1 : 1)); }
}

module.exports = { IsolationForestJS, scoreSamples, avgPathLength, percentile };
