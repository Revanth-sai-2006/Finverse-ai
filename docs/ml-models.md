# ML models: design notes

All model code is in `backend/app/ml/`. Feature engineering (`features.py`) turns
raw transactions + the onboarding profile into a `FinancialSnapshot`:

* monthly aggregates (income, expense, investment, EMI, net flow) for every month, zero-filled
* averages over the **last 6 complete months** (the current partial month is excluded)
* essential spend (rent, groceries, utilities, mobile/internet, EMI, insurance, health, education, transport, fuel)
* expense volatility = coefficient of variation of the last 12 monthly expense totals
* category averages, goal progress, net worth = cash + investments + other assets − debt

---

## 1. Explainable Financial Health Score (`health_score.py`)

| Factor | Weight | Sub-score sᵢ ∈ [0,1] |
|---|---|---|
| Savings rate (income − spending) / income | 0.25 | rate / 30% |
| Emergency fund = liquid savings / essential spend | 0.20 | months / 6 |
| Debt-to-income = EMI / income | 0.20 | 1 if ≤ 15%, linear to 0 at 50% |
| Investment ratio = monthly investing / income | 0.15 | ratio / 20% |
| Expense volatility (CV) | 0.10 | 1 if ≤ 10%, linear to 0 at 50% |
| Goal progress (mean funded %) | 0.10 | progress (0.5 if no goals) |

**Score = 50 + Σ wᵢ · 100 · (sᵢ − 0.5)**, clipped to [0, 100].

Because the model is additive with a fixed reference point (an "average household" with
every sᵢ = 0.5 scores exactly 50), each term is the factor's exact contribution, the
same decomposition SHAP produces for a linear model with that baseline. The UI draws
these as diverging bars, and `tips` target the three weakest factors with rupee-specific
actions. Grades: A ≥ 80, B ≥ 65, C ≥ 50, D ≥ 35, else E. A score history is computed
by re-running the model on data truncated at each of the last six month-ends.

## 2. Spending anomaly detection (`anomaly.py`)

Expense rows only. Three detectors:

1. **Robust z-score** on log(amount), computed per category and per merchant (merchants
   with ≥ 4 transactions), scaled by 1.4826 × MAD. The minimum of the two is used, so a
   ₹3,000 dinner at a restaurant you visit monthly isn't flagged against ₹400 delivery
   orders. Flag at z ≥ 3 (excluding scheduled categories: rent, EMI, SIP, insurance, PPF).
2. **IsolationForest** (scikit-learn, 200 trees, contamination 3%) on standardised
   features: log amount, z-score, merchant rarity (1 / count), day of month, weekday,
   payment-method code. Used for "rare merchant with large amount" and "unusual
   combination" reasons.
3. **Rules**: duplicate charge (same merchant + exact amount within 1 day; round-number
   P2P UPI splits excluded) and large one-off payments in sparse categories.

Score = 0.55·min(z/6, 1) + 0.35·IF-score + 0.3·duplicate + 0.25·rare-large (clipped; flagged
items ≥ 0.6). Severity: high ≥ 0.8, medium ≥ 0.65, else low. On the 24-month demo
dataset (≈ 1,390 transactions) the detector flags exactly the six injected anomalies
(₹84,999 Croma purchase, ₹45,000 unknown UPI collect, duplicate Swiggy charge, ₹9,800
fine-dining bill, ₹3,450 surge Uber, ₹12,999 unknown OTT renewal), i.e. 100% recall and 0
false positives on that set. The test suite asserts recall on the key outliers and a
≤ 2% flag rate.

## 3. Risk assessment: XGBoost (`risk_model.py`, `training/train_risk.py`)

* **Features (11):** age, annual income (₹ lakh), dependents, emergency-fund months,
  debt-to-income, and six questionnaire answers on a 1–4 scale (horizon, reaction to a
  20% fall, market knowledge, income stability, equity experience, growth vs safety).
* **Data:** 8,000 synthetic investors. Labels come from a latent tolerance score (a
  weighted combination reflecting standard suitability guidance: younger, longer
  horizon, loss-tolerant, experienced and financially buffered means higher capacity) plus
  Gaussian noise, cut at the 33rd/70th percentiles into Conservative / Moderate / Aggressive.
* **Model:** `XGBClassifier(n_estimators=250, max_depth=4, learning_rate=0.08, subsample=0.9, colsample_bytree=0.9, objective="multi:softprob")`.
* **Hold-out (20%) results:** accuracy **0.807**, macro-F1 **0.811**. The noise in the labels caps attainable accuracy.
* **Output:** class probabilities, a continuous 0–100 risk score (probability-weighted 15/50/85),
  local drivers (global gain importance × the user's standardised deviation from the
  population, signed toward higher capacity), and an Indian allocation template
  (equity MFs, debt/PPF/EPF, gold/SGB, FDs/liquid, REITs/international) with an age glide
  path (−0.3% equity per year above 40).
* **Fallbacks:** if the artifact is missing it is trained in-process (~2 s); if XGBoost is
  not installed the latent score itself is used via a softmax.

## 4. Financial Time Machine: LSTM + Monte Carlo (`forecast.py`, `training/train_lstm.py`)

**Near-term cash flow (LSTM).** Input: the last 12 months of
`net_flow / median_income` plus `sin/cos(month)`; output: next month's ratio; iterated
12 steps ahead.

* Architecture: `LSTM(48, return_sequences) → LSTM(24) → Dense(16, relu) → Dense(1)`, Huber loss, Adam 2e-3, early stopping.
* Training data: 1,500 synthetic Indian households × 48 months (≈ 54k windows) with
  annual bonus (March), festive dips (Oct–Nov), travel months (May/Dec), drift, random
  shocks with decay and noise.
* Validation MAE **0.070** vs **0.160** for a last-value baseline (−56%).
* Inference uses the user's own normalised history, so the forecast reproduces their
  seasonality (e.g. a March bonus spike).

**Long horizon.** After year 1, monthly flow = income × career-growth index − expenses ×
(1.06)^year + learned seasonal offset. Salary growth is applied in full for 10 years, then
tapers linearly to 5% by year 20.

**Uncertainty.** 500 Monte Carlo paths with lognormal monthly returns from the user's risk
profile (Conservative 8%/6% vol, Moderate 10.5%/11%, Aggressive 12.5%/16%) and
flow noise (σ = 0.6 × the std of the last 12 months, decaying over 20 years). Reported per year:
P10, P50, P90, the expected (mean-return) path, cumulative contributions, and P50 in
today's rupees. Milestones are the first month the **median** path crosses ₹10 L … ₹10 Cr,
FIRE (25 × annual expenses inflated 15 years), and goal dates.

**Fallback.** Without TensorFlow or the artifact, the 12-month flows come from a seasonal
mean + damped linear trend model; Monte Carlo is unchanged. The browser demo uses this path.

## 5. What-If simulation engine (`whatif.py`)

Deterministic, month by month, for up to 40 years:

* income = (base × (1 + one-time hike)) × (1 + growth)^year, set to 0 during job-loss months
* living costs = (spending − EMI) × (1 + lifestyle change) × (1 + inflation)^year, cut 15% while unemployed
* existing loan amortised at 9.5% with the user's EMI; optional new EMI for N months; optional one-time expense
* SIP = (base + change) × (1 + step-up)^year, paused while unemployed if cash < 3 months of outflows
* liquidity waterfall: cash → sell investments → overdraft at 14%; investments grow at the
  market return, cash at 3.5%, gold/property at 5%

The baseline uses identical mechanics with every lever neutral, so the delta is
attributable to the scenario alone. Output: quarterly baseline/scenario series, final net
worth, total invested, interest paid, month savings run out, SIP-pause months, emergency
runway and plain-language insights.

## 6. Goal feasibility (`goals.py`)

2,000 Monte Carlo paths of `w ← w·R + contribution` with a horizon-dependent mix (≤ 3 y:
7.2%/4% vol, ≤ 7 y: 10%/10%, else 12%/15%). Feasibility = P(final ≥ target); required SIP
is the annuity payment that closes the gap at the expected return. Status: on track ≥ 70%,
at risk ≥ 40%, else off track.

## 7. AI assistant (`assistant.py`)

1. **Facts:** sentences generated from the user's snapshot, health score, anomalies,
   goals, risk profile and forecast.
2. **Retrieval:** TF-IDF-style scoring over facts + a curated Indian personal-finance
   knowledge base (80C/80D/NPS, emergency funds, SIP, index funds, insurance, debt order,
   50/30/20, SGBs, CIBIL, UPI safety, FIRE).
3. **Intent engine:** ordered regex intents (tax, anomaly, health, forecast, afford,
   emergency, goals, debt, insurance, investment, savings, spending, greeting). Each intent
   composes a markdown answer with the user's real numbers; e.g. *afford* parses
   "₹12 lakh", computes a 5-year 9% EMI on 80% financing and checks free cash above a
   6-month emergency fund, EMI-to-income ≤ 35% and the monthly surplus.
4. **Optional LLM:** with `OPENAI_API_KEY` (Chat Completions) or `GEMINI_API_KEY`
   (generateContent), the facts, retrieved passages and the rule draft are sent with a
   grounding system prompt; any failure falls back to the rule answer.

## Limitations

* Risk and LSTM models are trained on **synthetic** data. They demonstrate the pipeline;
  real-world accuracy requires real labelled data.
* The net-worth history on the dashboard is reconstructed backwards from current balances
  and monthly flows (approximate market growth), since balances are not tracked monthly.
* Money is stored as floating point (adequate for analytics; use `Numeric` for a ledger product).
