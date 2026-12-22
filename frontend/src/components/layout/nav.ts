import {
  AlertTriangle, Bot, Clock3, Gauge, LayoutDashboard, type LucideIcon, Receipt, Settings, ShieldCheck, Sparkles, Target,
} from "lucide-react";

export interface NavItem { href: string; label: string; icon: LucideIcon; group: "Overview" | "Intelligence" | "Planning" | "Account"; keywords?: string }

export const NAV: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, group: "Overview", keywords: "home overview net worth brief" },
  { href: "/transactions", label: "Transactions", icon: Receipt, group: "Overview", keywords: "expenses upi csv import ledger payments" },
  { href: "/health", label: "Health Score", icon: Gauge, group: "Intelligence", keywords: "financial health explainable shap money health" },
  { href: "/anomalies", label: "Anomalies", icon: AlertTriangle, group: "Intelligence", keywords: "fraud unusual isolation forest exceptions" },
  { href: "/assistant", label: "AI Assistant", icon: Bot, group: "Intelligence", keywords: "chat ask ai advisor" },
  { href: "/time-machine", label: "Time Machine", icon: Clock3, group: "Planning", keywords: "forecast lstm future wealth trajectory" },
  { href: "/what-if", label: "What-If Simulator", icon: Sparkles, group: "Planning", keywords: "scenario simulation emi sip job loss stress test" },
  { href: "/goals", label: "Goals", icon: Target, group: "Planning", keywords: "targets feasibility objectives" },
  { href: "/risk", label: "Risk Profile", icon: ShieldCheck, group: "Planning", keywords: "xgboost allocation questionnaire exposure" },
  { href: "/settings", label: "Settings", icon: Settings, group: "Account", keywords: "profile preferences logout theme view" },
];

export const GROUPS: NavItem["group"][] = ["Overview", "Intelligence", "Planning", "Account"];
