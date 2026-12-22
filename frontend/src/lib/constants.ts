import type { RiskAnswers } from "./types";

export const RISK_QUESTIONS: { key: keyof RiskAnswers; q: string; options: string[] }[] = [
  { key: "horizon", q: "When will you need most of this money?", options: ["Within 1 year", "1–3 years", "3–7 years", "7+ years"] },
  { key: "loss_reaction", q: "Markets fall 20% in a month. You…", options: ["Sell everything", "Sell some", "Hold calmly", "Buy more"] },
  { key: "knowledge", q: "How well do you understand mutual funds & stocks?", options: ["Not at all", "Basics", "Fairly well", "Expert"] },
  { key: "income_stability", q: "How stable is your income?", options: ["Very uncertain", "Somewhat variable", "Stable", "Very stable"] },
  { key: "experience", q: "How long have you invested in equity?", options: ["Never", "< 2 years", "2–5 years", "5+ years"] },
  { key: "goal_priority", q: "What matters more to you?", options: ["Protect capital", "Mostly safety", "Balanced growth", "Maximum growth"] },
];

export const CATEGORIES = [
  "Salary", "Bonus", "Freelance", "Interest", "Refund",
  "Rent", "Groceries", "Food & Dining", "Transport", "Fuel", "Utilities", "Mobile & Internet",
  "Shopping", "Entertainment", "Health", "Insurance", "Education", "Travel", "EMI",
  "SIP", "Stocks", "PPF/EPF", "Gold", "UPI Transfer", "Personal Care", "Gifts & Festivals", "Others",
];
export const PAYMENT_METHODS = ["UPI", "Debit Card", "Credit Card", "Net Banking", "Auto-debit", "Cash", "NEFT/IMPS"];

export const CATEGORY_COLORS: Record<string, string> = {
  Rent: "#8B5CF6", Groceries: "#34D399", "Food & Dining": "#F2BA5C", Transport: "#22D3EE", Fuel: "#60A5FA", Utilities: "#2DD4BF",
  "Mobile & Internet": "#38BDF8", Shopping: "#F472B6", Entertainment: "#FB7185", Health: "#A3E635", Insurance: "#818CF8", Education: "#FBBF24",
  Travel: "#06B6D4", EMI: "#E879F9", "UPI Transfer": "#94A3B8", "Personal Care": "#FDA4AF", "Gifts & Festivals": "#FCD34D", Others: "#64748B",
  SIP: "#10B981", Stocks: "#14B8A6", "PPF/EPF": "#0EA5E9", Gold: "#EAB308", Salary: "#34D399", Bonus: "#F7D08A", Freelance: "#22D3EE", Interest: "#A7F3D0", Refund: "#CBD5E1",
};
export const catColor = (c: string) => CATEGORY_COLORS[c] ?? "#64748B";
