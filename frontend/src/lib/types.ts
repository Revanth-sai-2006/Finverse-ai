export type TxType = "income" | "expense" | "investment";

export interface User {
  id: number;
  email: string;
  full_name: string;
  is_demo: boolean;
  onboarded: boolean;
  cloud?: boolean;
  created_at?: string | null;
}

export interface Transaction {
  id: number;
  date: string; // YYYY-MM-DD
  amount: number;
  type: TxType;
  category: string;
  merchant: string;
  payment_method: string;
  description?: string | null;
  is_anomaly?: boolean;
  anomaly_score?: number;
  anomaly_reason?: string | null;
  anomaly_dismissed?: boolean;
}

export interface TransactionPage { items: Transaction[]; total: number; page: number; page_size: number }

export interface TxQuery {
  q?: string; category?: string; type?: TxType | ""; start?: string; end?: string;
  anomalies_only?: boolean; sort?: string; order?: "asc" | "desc"; page?: number; page_size?: number;
}

export interface Profile {
  age: number; city: string; occupation: string; dependents: number;
  monthly_income: number; monthly_expenses: number; monthly_rent: number; monthly_emi: number; monthly_sip: number;
  cash_savings: number; investments_value: number; other_assets: number; debt_outstanding: number;
  risk_appetite: string; salary_growth_pct: number; onboarded: boolean;
  risk_answers: Partial<RiskAnswers>; preferences: Record<string, unknown>;
}

export interface MonthPoint { month: string; income: number; expense: number; investment: number; emi: number; net_flow: number }

export interface Insight { type: "success" | "warning" | "danger" | "info"; title: string; text: string }

export interface Dashboard {
  user: { name: string; is_demo: boolean };
  kpis: {
    net_worth: number; net_worth_change_pct: number; monthly_income: number; monthly_expenses: number;
    monthly_investment: number; savings_rate: number; last_month_income: number; last_month_expense: number;
    cash: number; investments: number; other_assets: number; debt: number;
  };
  cash_flow: MonthPoint[];
  net_worth_history: { month: string; net_worth: number }[];
  spending_by_category: { category: string; amount: number }[];
  recent_transactions: Transaction[];
  health: { score: number; grade: string; label: string };
  anomaly_count: number;
  insights: Insight[];
}

export interface HealthFactor {
  key: string; label: string; weight: number; value: number; display_value: string; target: string;
  score: number; points: number; max_points: number; contribution: number; impact: "positive" | "negative"; description: string;
}

export interface HealthScore {
  score: number; grade: string; label: string; base_value: number; factors: HealthFactor[];
  tips: { factor: string; text: string; potential_gain: number }[]; summary: string;
  history: { month: string; score: number }[];
}

export interface ForecastYear { year: number; age: number; p10: number; p50: number; p90: number; expected: number; contributions: number; p50_real?: number }
export interface Milestone { label: string; amount: number; month: number; year: number; age: number; type: "wealth" | "goal" | "fire" }
export interface Forecast {
  method: string; model: string; years: ForecastYear[]; milestones: Milestone[]; near_term_flows: number[];
  start_net_worth: number; summary: string;
  assumptions: { risk_profile: string; expected_return_pct: number; volatility_pct: number; salary_growth_pct: number; inflation_pct: number; paths: number };
  model_meta?: Record<string, unknown>;
}

export interface SimParams {
  years: number; salary_hike_pct: number; salary_growth_pct?: number | null; new_emi: number; new_emi_months: number;
  sip_change: number; sip_step_up_pct: number; job_loss_months: number; job_loss_start_month: number;
  inflation_pct: number; market_return_pct: number; expense_change_pct: number; one_time_expense: number; one_time_expense_month: number;
}
export interface SimSummary {
  yearly: { month: number; year: number; net_worth: number; investments: number; cash: number; debt: number; income: number; expenses: number; sip: number }[];
  final_net_worth: number; final_investments: number; total_invested: number; interest_paid: number;
  runway_breach_month: number | null; sip_paused_months: number; emergency_runway_months: number;
}
export interface SimResult {
  params: SimParams; baseline: SimSummary; scenario: SimSummary;
  series: { month: number; year: number; baseline: number; scenario: number }[];
  delta: number; delta_pct: number; insights: string[];
}

export interface Goal {
  id: number; name: string; category: string; target_amount: number; current_amount: number; monthly_contribution: number;
  target_date: string; priority: string; progress: number; months_left: number; required_monthly: number;
  feasibility: number; status: "on_track" | "at_risk" | "off_track"; projected_amount: number;
}
export type GoalInput = Pick<Goal, "name" | "category" | "target_amount" | "current_amount" | "monthly_contribution" | "target_date" | "priority">;

export interface RiskAnswers { horizon: number; loss_reaction: number; knowledge: number; income_stability: number; experience: number; goal_priority: number }
export interface RiskResult {
  profile: "Conservative" | "Moderate" | "Aggressive"; risk_score: number; confidence: number;
  probabilities: Record<string, number>;
  allocation: { asset: string; pct: number; instruments: string[] }[];
  expected_return_pct: number; expected_volatility_pct: number;
  drivers: { feature: string; label: string; importance: number; effect: number; value: number }[];
  method: string; model_accuracy?: number | null; rationale: string[]; answers?: RiskAnswers;
}

export interface Anomaly {
  id: number; date: string; amount: number; category: string; merchant: string; payment_method: string;
  description?: string | null; anomaly_score: number; anomaly_reason: string; severity: "high" | "medium" | "low";
}
export interface AnomalyList { items: Anomaly[]; count: number; total_flagged_amount: number; model?: string }

export interface ChatResponse { answer: string; intent: string; sources: string[]; links?: { title: string; url: string }[]; suggestions: string[]; engine: string; data?: Record<string, unknown> }

export interface OnboardingPayload extends Omit<Profile, "onboarded" | "risk_answers" | "preferences"> {
  goals: Omit<GoalInput, "priority">[];
  risk_answers: RiskAnswers;
  generate_sample_transactions: boolean;
}
