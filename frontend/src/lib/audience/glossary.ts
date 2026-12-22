/**
 * Central glossary. Every metric on every page can be explained three ways:
 *  - simple:    plain words + an everyday analogy (layman)
 *  - analyst:   precise definition, formula and benchmark
 *  - executive: one line on why it matters for decisions
 */
export interface GlossaryEntry {
  label: string;
  simpleLabel?: string;
  simple: string;
  analogy: string;
  analyst: string;
  formula?: string;
  executive: string;
}

export const GLOSSARY = {
  net_worth: {
    label: "Net worth", simpleLabel: "Everything you own, minus what you owe",
    simple: "Add up your bank money, investments and gold, then subtract your loans. What's left is your net worth.",
    analogy: "If you sold everything today and paid off every loan, this is the money you'd have in your hand.",
    analyst: "Total assets (cash, investments, other assets) minus total liabilities (outstanding loans).",
    formula: "Net worth = Cash + Investments + Other assets − Debt",
    executive: "The single scoreboard for wealth. Track direction and pace, not daily noise.",
  },
  savings_rate: {
    label: "Savings rate", simpleLabel: "How much you keep",
    simple: "Out of every ₹100 you earn, this is how much is left after all your spending. Money you invest counts as kept.",
    analogy: "Like filling a bucket with a small hole. The savings rate is how much water stays in.",
    analyst: "(Income − Expenses) ÷ Income over the trailing 6 complete months. Investments are treated as savings.",
    formula: "Savings rate = (Income − Expenses) / Income",
    executive: "The engine of wealth creation. Every 5 points ≈ 5% more capital deployed each month.",
  },
  emergency_fund: {
    label: "Emergency fund", simpleLabel: "Your safety net",
    simple: "How many months you could pay your essential bills (rent, food, EMIs) from your bank savings if your income stopped.",
    analogy: "A spare tyre. You hope you never need it, but you don't drive without one. Six months is a good spare.",
    analyst: "Liquid savings ÷ average monthly essential expenses. Benchmark ≥ 6 months.",
    formula: "Runway (months) = Liquid savings / Essential monthly spend",
    executive: "Liquidity buffer before forced selling of assets. Below 6 months, shocks hit the portfolio.",
  },
  debt_to_income: {
    label: "Debt-to-income", simpleLabel: "How much goes to loans",
    simple: "Out of every ₹100 you earn, this is how much goes to loan payments (EMIs) each month.",
    analogy: "If your salary is a pizza, this is how many slices the bank eats before you do.",
    analyst: "Monthly EMI outflow ÷ monthly income. Healthy ≤ 15%; lenders cap around 40–50%.",
    formula: "DTI = Monthly EMIs / Monthly income",
    executive: "Leverage on income. High DTI reduces flexibility and borrowing headroom.",
  },
  investment_ratio: {
    label: "Investment ratio", simpleLabel: "How much you invest",
    simple: "Out of every ₹100 you earn, how much you put into investments like mutual funds every month.",
    analogy: "Planting seeds. The more you plant each month, the bigger the harvest later.",
    analyst: "Monthly investment outflow (SIP, stocks, PPF/EPF, gold) ÷ income. Benchmark ≥ 20%.",
    formula: "Investment ratio = Monthly investments / Monthly income",
    executive: "Rate of capital deployment into compounding assets.",
  },
  expense_volatility: {
    label: "Expense stability", simpleLabel: "How steady your spending is",
    simple: "Whether you spend about the same every month, or have big ups and downs.",
    analogy: "A calm river is easier to cross than one that floods every few weeks.",
    analyst: "Coefficient of variation (σ/μ) of monthly expenses over the last 12 complete months. Target ≤ 10%.",
    formula: "CV = std(monthly expenses) / mean(monthly expenses)",
    executive: "Predictability of burn. Low volatility makes planning and forecasts reliable.",
  },
  goal_progress: {
    label: "Goal progress", simpleLabel: "How close you are to your goals",
    simple: "On average, how much of the money you need for your goals you've already saved.",
    analogy: "Like a progress bar on a download.",
    analyst: "Mean of min(current ÷ target, 1) across active goals.",
    executive: "Funding status of stated objectives.",
  },
  health_score: {
    label: "Financial health score", simpleLabel: "Your money health",
    simple: "One number from 0 to 100 that sums up how healthy your money is. Above 80 is great, below 50 needs attention.",
    analogy: "Like a fitness score for your money: it checks your saving, safety net, loans and spending habits.",
    analyst: "Additive model: 50 + Σ wᵢ·100·(sᵢ − 0.5) over six normalised factors. Each factor's contribution is exact (SHAP-equivalent).",
    formula: "Score = 50 + Σ weightᵢ × 100 × (sub-scoreᵢ − 0.5)",
    executive: "Composite resilience indicator. Use the top two levers to move it.",
  },
  sip: {
    label: "SIP", simpleLabel: "Monthly investment",
    simple: "A fixed amount that's automatically invested every month, usually in mutual funds.",
    analogy: "Like a gym membership for your money: small, regular and automatic beats big and occasional.",
    analyst: "Systematic Investment Plan: recurring fixed contribution; rupee-cost averaging across market levels.",
    executive: "Automated monthly capital deployment.",
  },
  emi: {
    label: "EMI", simpleLabel: "Loan payment",
    simple: "The fixed amount you pay the bank every month to repay a loan.",
    analogy: "Paying for a phone in instalments, plus a little extra (interest) for the convenience.",
    analyst: "Equated Monthly Instalment: principal + interest amortised over the tenure. EMI = P·r(1+r)ⁿ/((1+r)ⁿ−1).",
    executive: "Fixed debt service obligation.",
  },
  cash_flow: {
    label: "Cash flow", simpleLabel: "Money in vs money out",
    simple: "Money that came in (salary) compared with money that went out (spending and investing) each month.",
    analogy: "Water flowing into and out of a tank. More in than out means the tank fills up.",
    analyst: "Monthly income, expense and investment flows. Net cash flow = income − expense − investment.",
    executive: "Operating surplus available for deployment or debt reduction.",
  },
  likely_range: {
    label: "P10–P90 band", simpleLabel: "Likely range",
    simple: "The future isn't certain, so we show a range. Most of the time, you'll end up somewhere inside it.",
    analogy: "Like a weather forecast: '25 to 30 degrees' is more honest than '27 degrees'.",
    analyst: "10th–90th percentile of simulated outcomes (80% interval) from Monte Carlo paths with lognormal returns.",
    executive: "Downside (P10) and upside (P90) cases. Plan on the median, stress-test on P10.",
  },
  median: {
    label: "Median (P50)", simpleLabel: "Most likely amount",
    simple: "The middle outcome: half the possible futures end up higher, half lower.",
    analogy: "If 100 versions of you lived the next 10 years, this is what the one in the middle would have.",
    analyst: "50th percentile of the simulated net-worth distribution at each horizon.",
    executive: "Base case.",
  },
  monte_carlo: {
    label: "Monte Carlo simulation", simpleLabel: "Trying many possible futures",
    simple: "We play out hundreds of possible futures with good and bad market years to see what usually happens.",
    analogy: "Like rolling dice hundreds of times to learn which totals come up most often.",
    analyst: "Repeated random sampling of monthly returns (lognormal, profile-specific μ/σ) to build an outcome distribution.",
    executive: "Probabilistic forecasting instead of a single-point estimate.",
  },
  real_rupees: {
    label: "Today's rupees", simpleLabel: "In today's prices",
    simple: "Prices go up over time, so ₹1 crore in 20 years buys less than today. This shows future money in today's buying power.",
    analogy: "A samosa cost ₹5 years ago and ₹20 now. Same samosa, different price.",
    analyst: "Nominal values deflated at 6% p.a. CPI: real = nominal / 1.06ᵗ.",
    executive: "Purchasing-power view of future wealth.",
  },
  inflation: {
    label: "Inflation", simpleLabel: "Rising prices",
    simple: "Things get more expensive every year. Inflation is how fast that happens.",
    analogy: "Your money is slowly melting, like ice cream. Investing is the freezer.",
    analyst: "Annual change in the consumer price index; modelled at 6% p.a. by default for India.",
    executive: "Silent erosion of purchasing power; real returns = nominal − inflation.",
  },
  success_probability: {
    label: "Success probability", simpleLabel: "Chance you'll make it",
    simple: "Out of many possible futures, how often you reach the goal on time with what you're saving now.",
    analogy: "Like a cricket win predictor. 80% means you'd win 8 out of 10 times.",
    analyst: "Share of 2,000 Monte Carlo paths where projected corpus ≥ target at the target date.",
    executive: "Funding confidence per objective.",
  },
  required_monthly: {
    label: "Required monthly", simpleLabel: "Monthly amount to be safe",
    simple: "How much to put aside every month to be fairly sure you hit this goal on time.",
    analogy: "The speed you need to drive to reach the station before the train leaves.",
    analyst: "Contribution solving FV(annuity) = target − FV(current) at the horizon-based expected return.",
    executive: "Monthly funding requirement.",
  },
  risk_profile: {
    label: "Risk profile", simpleLabel: "Your investing style",
    simple: "How much up-and-down in your investments you can live with, based on your answers and your money situation.",
    analogy: "Some people like roller-coasters, some prefer the merry-go-round. Both get you somewhere.",
    analyst: "XGBoost multi-class prediction (Conservative / Moderate / Aggressive) from 11 features: questionnaire + capacity.",
    executive: "Mandate for asset allocation and acceptable drawdown.",
  },
  asset_allocation: {
    label: "Asset allocation", simpleLabel: "How your money is split",
    simple: "How your investments are divided between things like shares, safer fixed-income options and gold.",
    analogy: "Not keeping all your eggs in one basket.",
    analyst: "Target weights across equity, debt, gold and cash with an age-based glide path.",
    executive: "Strategic portfolio mix; the biggest driver of long-run return and risk.",
  },
  volatility: {
    label: "Volatility", simpleLabel: "How bumpy it gets",
    simple: "How much your investments can swing up and down in a year.",
    analogy: "The bumpiness of the road. Bumpy roads can still be the fastest route.",
    analyst: "Annualised standard deviation of returns.",
    executive: "Expected annual swing; ~2× volatility is a reasonable bad-year drawdown.",
  },
  expected_return: {
    label: "Expected return", simpleLabel: "Average yearly growth",
    simple: "On average, how much your investments might grow each year. Some years more, some less.",
    analogy: "A mango tree's average harvest. Some seasons are better than others.",
    analyst: "Arithmetic mean annual return assumed for the profile's allocation.",
    executive: "Hurdle rate for capital deployment.",
  },
  anomaly: {
    label: "Anomaly", simpleLabel: "Unusual payment",
    simple: "A payment that doesn't look like your normal spending: much bigger than usual, a shop you've never used, or charged twice.",
    analogy: "Like your bank calling to ask, 'Was that really you?'",
    analyst: "Flagged by robust z-score (median/MAD) per merchant & category, a 200-tree Isolation Forest and duplicate / rare-merchant rules.",
    executive: "Exceptions requiring review; potential leakage or fraud.",
  },
  anomaly_score: {
    label: "Anomaly score", simpleLabel: "How unusual",
    simple: "How strange this payment looks compared with your normal habits.",
    analogy: "A smoke detector's sensitivity: the higher, the more likely there's a real fire.",
    analyst: "0–1 composite of z-score magnitude, isolation depth and rule hits. High ≥ 0.80, medium ≥ 0.6.",
    executive: "Exception severity.",
  },
  runway: {
    label: "Runway", simpleLabel: "How long your savings last",
    simple: "If your income stopped, how many months your savings would keep you going.",
    analogy: "How far you can drive on the fuel left in the tank.",
    analyst: "Months until liquid savings are exhausted under the scenario's cash-flow path.",
    executive: "Liquidity runway under stress.",
  },
  step_up: {
    label: "SIP step-up", simpleLabel: "Raise your monthly investment each year",
    simple: "Increasing your monthly investment a little every year, usually when you get a raise.",
    analogy: "Adding one more brick to the wall every year.",
    analyst: "Annual % increase applied to the recurring contribution.",
    executive: "Contribution growth lever, typically indexed to salary growth.",
  },
  liquidity: {
    label: "Liquidity", simpleLabel: "Money you can use right away",
    simple: "Money you can get to quickly, like your bank balance, without selling investments.",
    analogy: "Cash in your wallet vs. a house you'd have to sell.",
    analyst: "Liquid savings and months of expense cover.",
    executive: "Immediate deployable capital and months of burn covered.",
  },
  stress_test: {
    label: "Stress test", simpleLabel: "What if things go wrong?",
    simple: "We try out bad situations, like losing your job or a market crash, to see how your money would hold up.",
    analogy: "A fire drill for your finances.",
    analyst: "Deterministic month-by-month simulation of adverse scenarios vs baseline; Δ net worth and runway breach.",
    executive: "Resilience of the balance sheet under adverse scenarios.",
  },
} satisfies Record<string, GlossaryEntry>;

export type GlossaryKey = keyof typeof GLOSSARY;
export const glossary = (k: GlossaryKey): GlossaryEntry => GLOSSARY[k];
