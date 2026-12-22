/**
 * Audience-specific copy. Pages never hard-code headers or navigation labels; they read them
 * from here so the same screen speaks plain English (Simple), precise analytics (Analyst)
 * or board-room brevity (Executive).
 */
import type { Audience } from "./context";

export interface HeaderCopy { eyebrow: string; title: string; subtitle: string }
export type PageKey =
  | "dashboard" | "transactions" | "health" | "timeMachine" | "whatIf" | "goals" | "risk" | "anomalies" | "assistant" | "settings";

export const PAGE: Record<PageKey, Record<Audience, HeaderCopy>> = {
  dashboard: {
    simple: { eyebrow: "Home", title: "Your money at a glance", subtitle: "A quick, honest check-up of how you're doing, and what to do next." },
    analyst: { eyebrow: "Overview · Analytics", title: "Financial dashboard", subtitle: "KPIs, cash-flow decomposition, period comparisons and model output across all accounts." },
    executive: { eyebrow: "Executive brief", title: "Wealth brief", subtitle: "Position, trajectory, exposure and the decisions that matter, on one page." },
  },
  transactions: {
    simple: { eyebrow: "Money in & out", title: "Your payments", subtitle: "Every rupee that came in or went out. Anything unusual is marked for you." },
    analyst: { eyebrow: "Ledger", title: "Transactions", subtitle: "Full ledger with search, multi-filter, sortable columns, anomaly scores and CSV import / export." },
    executive: { eyebrow: "Ledger", title: "Ledger summary", subtitle: "Largest flows and exceptions. Full ledger below." },
  },
  health: {
    simple: { eyebrow: "Money health", title: "How healthy is your money?", subtitle: "We check six simple habits and give you one score out of 100." },
    analyst: { eyebrow: "Explainable AI · Additive model", title: "Financial Health Score", subtitle: "Six normalised factors with exact SHAP-equivalent contributions relative to a 50-point baseline." },
    executive: { eyebrow: "Resilience", title: "Financial health", subtitle: "Composite resilience score and the two levers that move it most." },
  },
  timeMachine: {
    simple: { eyebrow: "Future you", title: "How much could you have later?", subtitle: "Slide through the years to see where your money could be, if you keep doing what you're doing." },
    analyst: { eyebrow: "Wealth forecasting · LSTM + Monte Carlo", title: "Financial Time Machine", subtitle: "Median projection with P10–P90 band, milestones, real vs nominal toggle and 12-month LSTM cash-flow forecast." },
    executive: { eyebrow: "Trajectory", title: "Wealth trajectory", subtitle: "Base, downside and upside case for net worth at 5, 10, 20 and 30 years." },
  },
  whatIf: {
    simple: { eyebrow: "What if…", title: "Try out a life change", subtitle: "Pick a situation or move a slider. We'll tell you in plain words what it does to your future." },
    analyst: { eyebrow: "Scenario planning", title: "What-If Simulator", subtitle: "Deterministic month-by-month simulation: income shocks, EMIs, SIP step-ups, inflation and market returns vs baseline." },
    executive: { eyebrow: "Stress tests", title: "Scenario stress tests", subtitle: "How the balance sheet holds up under adverse and opportunistic scenarios, side by side." },
  },
  goals: {
    simple: { eyebrow: "My goals", title: "Will you reach your goals?", subtitle: "For each goal, we tell you if you're likely to make it and how much to save each month to be safe." },
    analyst: { eyebrow: "Planning", title: "Goals", subtitle: "Success probability from 2,000 Monte Carlo paths, required monthly contribution and funding gap per goal." },
    executive: { eyebrow: "Objectives", title: "Objectives & funding", subtitle: "Funding status, shortfall and confidence across stated objectives." },
  },
  risk: {
    simple: { eyebrow: "Investing style", title: "What kind of investor are you?", subtitle: "Based on your answers and your money situation, here's an investing style that suits you." },
    analyst: { eyebrow: "XGBoost classifier", title: "Risk Assessment", subtitle: "Questionnaire + financial capacity → gradient-boosted classifier → profile probabilities, drivers and Indian asset allocation." },
    executive: { eyebrow: "Risk exposure", title: "Risk exposure", subtitle: "Mandate, allocation, expected return / volatility and estimated bad-year drawdown." },
  },
  anomalies: {
    simple: { eyebrow: "Unusual payments", title: "Payments worth a second look", subtitle: "These don't look like your usual spending. If you recognise one, just tell us it's fine." },
    analyst: { eyebrow: "Isolation Forest + robust z-score", title: "Anomaly detection", subtitle: "Flagged transactions with composite score, severity, reasons and score distribution." },
    executive: { eyebrow: "Exceptions", title: "Exceptions report", subtitle: "Value at stake and the items that need sign-off." },
  },
  assistant: {
    simple: { eyebrow: "Ask finVerse", title: "Ask anything about your money", subtitle: "Type a question like you'd ask a friend. Answers use your own numbers, in plain words." },
    analyst: { eyebrow: "Grounded in your data", title: "AI Financial Assistant", subtitle: "TF-IDF retrieval over your financial facts + intent engine. Answers include the metrics and assumptions used." },
    executive: { eyebrow: "Advisor", title: "Advisor", subtitle: "Ask a question; get the bottom line, the ₹ impact and the decision." },
  },
  settings: {
    simple: { eyebrow: "Settings", title: "Your details & preferences", subtitle: "Keep these up to date so the advice stays right for you." },
    analyst: { eyebrow: "Account", title: "Settings", subtitle: "Financial profile inputs drive every model. Display preferences, data source and account." },
    executive: { eyebrow: "Account", title: "Settings", subtitle: "Profile, display preferences and data source." },
  },
};

/** Navigation labels per audience (routes stay the same). */
export const NAV_LABEL: Record<string, Record<Audience, string>> = {
  "/dashboard": { simple: "Home", analyst: "Dashboard", executive: "Brief" },
  "/transactions": { simple: "Money in & out", analyst: "Transactions", executive: "Ledger" },
  "/health": { simple: "Money health", analyst: "Health score", executive: "Financial health" },
  "/anomalies": { simple: "Unusual payments", analyst: "Anomalies", executive: "Exceptions" },
  "/assistant": { simple: "Ask finVerse", analyst: "AI assistant", executive: "Advisor" },
  "/time-machine": { simple: "Future you", analyst: "Time machine", executive: "Trajectory" },
  "/what-if": { simple: "What if…", analyst: "What-if simulator", executive: "Stress tests" },
  "/goals": { simple: "My goals", analyst: "Goals", executive: "Objectives" },
  "/risk": { simple: "Investing style", analyst: "Risk profile", executive: "Risk exposure" },
  "/settings": { simple: "Settings", analyst: "Settings", executive: "Settings" },
};

export const NAV_GROUP_LABEL: Record<string, Record<Audience, string>> = {
  Overview: { simple: "Everyday", analyst: "Overview", executive: "Position" },
  Intelligence: { simple: "Check-ups", analyst: "Intelligence", executive: "Oversight" },
  Planning: { simple: "Plan ahead", analyst: "Planning", executive: "Strategy" },
  Account: { simple: "You", analyst: "Account", executive: "Account" },
};

/** Status (traffic-light) vocabulary. */
export type Light = "good" | "watch" | "act";
export const LIGHT_LABEL: Record<Light, Record<Audience, string>> = {
  good: { simple: "Looking good", analyst: "On target", executive: "Healthy" },
  watch: { simple: "Keep an eye on it", analyst: "Below target", executive: "Watch" },
  act: { simple: "Needs attention", analyst: "Off target", executive: "Action required" },
};
