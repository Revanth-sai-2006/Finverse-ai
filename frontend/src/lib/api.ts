/**
 * API client with automatic Demo-mode fallback.
 *
 * mode "live": talks to FastAPI at NEXT_PUBLIC_API_URL with a JWT.
 * mode "demo": everything runs in the browser (lib/demo). Chosen when the user clicks
 * "Try demo" and the backend is down, when NEXT_PUBLIC_DEMO_ONLY=1 (static deploy), or
 * automatically if the backend becomes unreachable mid-session.
 */
import { demo } from "./demo/backend";
import { readStatementFile } from "./statement";
export type StatementSummary = { from: string; to: string; count: number; income: number; spent: number; invested: number; top_categories: { category: string; amount: number }[]; flagged: { date: string; merchant: string; amount: number }[] };
import type {
  AnomalyList, ChatResponse, Dashboard, Forecast, Goal, GoalInput, HealthScore, OnboardingPayload, Profile,
  RiskAnswers, RiskResult, SimParams, SimResult, Transaction, TransactionPage, TxQuery, User,
} from "./types";

export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "") + "/api/v1";
const DEMO_ONLY = process.env.NEXT_PUBLIC_DEMO_ONLY === "1";
const TOKEN_KEY = "fv_token";
const MODE_KEY = "fv_mode";
const USER_KEY = "fv_user";

export type Mode = "live" | "demo";

export class ApiError extends Error {
  constructor(message: string, public status = 0) { super(message); }
}
class NetworkError extends Error {}

const isBrowser = () => typeof window !== "undefined";

export const session = {
  get token() { return isBrowser() ? localStorage.getItem(TOKEN_KEY) : null; },
  get mode(): Mode { if (DEMO_ONLY) return "demo"; return (isBrowser() && (localStorage.getItem(MODE_KEY) as Mode)) || "live"; },
  get user(): User | null { try { return isBrowser() ? JSON.parse(localStorage.getItem(USER_KEY) || "null") : null; } catch { return null; } },
  set(token: string, user: User, mode: Mode) {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    localStorage.setItem(MODE_KEY, mode);
    window.dispatchEvent(new Event("fv:session"));
  },
  setUser(user: User) { localStorage.setItem(USER_KEY, JSON.stringify(user)); window.dispatchEvent(new Event("fv:session")); },
  /** `quiet` skips the session event, so the caller (not the app shell's /login guard) decides where to go next. */
  clear(quiet = false) {
    [TOKEN_KEY, USER_KEY, MODE_KEY].forEach((k) => localStorage.removeItem(k));
    if (!quiet) window.dispatchEvent(new Event("fv:session"));
  },
  get isAuthed() { return !!this.token; },
};

async function http<T>(path: string, init: RequestInit = {}, timeoutMs = 15000): Promise<T> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  const headers: Record<string, string> = { ...(init.headers as Record<string, string>) };
  if (!(init.body instanceof FormData) && init.body) headers["Content-Type"] = "application/json";
  if (session.token && session.mode === "live") headers.Authorization = `Bearer ${session.token}`;
  let res: Response;
  try {
    res = await fetch(API_URL + path, { ...init, headers, signal: ctrl.signal });
  } catch {
    // a timeout means the server is alive but slow: surface it, don't fall back to demo
    if (ctrl.signal.aborted) throw new ApiError("The server is taking too long. Please retry.", 408);
    throw new NetworkError("Backend unreachable");
  } finally {
    clearTimeout(t);
  }
  if (res.status === 401 && session.token && !path.startsWith("/auth/")) {
    session.clear();
    if (isBrowser()) window.location.href = `${process.env.NEXT_PUBLIC_BASE_PATH || ""}/login`;
    throw new ApiError("Session expired", 401);
  }
  if (!res.ok) {
    let msg = res.statusText;
    try { const j = await res.json(); msg = typeof j.detail === "string" ? j.detail : JSON.stringify(j.detail); } catch { /* not JSON */ }
    throw new ApiError(msg || "Request failed", res.status);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

/** Run live, falling back to demo on network failure (and switching mode). */
async function call<T>(live: () => Promise<T>, local: () => Promise<T>): Promise<T> {
  if (session.mode === "demo") return local();
  try {
    return await live();
  } catch (e) {
    if (e instanceof NetworkError) {
      await switchToDemo();
      return local();
    }
    throw e;
  }
}

async function switchToDemo() {
  if (!isBrowser()) return;
  const { user, access_token } = await demo.demoLogin();
  session.set(access_token, user, "demo");
  window.dispatchEvent(new CustomEvent("fv:demo-fallback"));
}

const qs = (o: Record<string, unknown>) =>
  "?" + Object.entries(o).filter(([, v]) => v !== undefined && v !== "" && v !== null && v !== false).map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join("&");

export async function pingBackend(): Promise<boolean> {
  if (DEMO_ONLY) return false;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 2500);
    const r = await fetch(API_URL.replace(/\/api\/v1$/, "") + "/health", { signal: ctrl.signal });
    clearTimeout(t);
    return r.ok;
  } catch {
    return false;
  }
}

type AuthRes = { access_token: string; user: User };

export const api = {
  // ------------------------------------------------ auth
  async tryDemo(): Promise<{ user: User; mode: Mode }> {
    if (!DEMO_ONLY) {
      try {
        const r = await http<AuthRes>("/auth/demo", { method: "POST" }, 8000);
        session.set(r.access_token, r.user, "live");
        return { user: r.user, mode: "live" };
      } catch (e) {
        if (!(e instanceof NetworkError)) throw e;
      }
    }
    const r = await demo.demoLogin();
    session.set(r.access_token, r.user, "demo");
    return { user: r.user, mode: "demo" };
  },
  async login(email: string, password: string): Promise<{ user: User; mode: Mode }> {
    if (!DEMO_ONLY) {
      try {
        const r = await http<AuthRes>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
        session.set(r.access_token, r.user, "live");
        return { user: r.user, mode: "live" };
      } catch (e) {
        if (!(e instanceof NetworkError)) throw e;
      }
    }
    const r = await demo.login(email, password);
    session.set(r.access_token, r.user, "demo");
    return { user: r.user, mode: "demo" };
  },
  async register(full_name: string, email: string, password: string): Promise<{ user: User; mode: Mode }> {
    if (!DEMO_ONLY) {
      try {
        const r = await http<AuthRes>("/auth/register", { method: "POST", body: JSON.stringify({ full_name, email, password }) });
        session.set(r.access_token, r.user, "live");
        return { user: r.user, mode: "live" };
      } catch (e) {
        if (!(e instanceof NetworkError)) throw e;
      }
    }
    const r = await demo.register(full_name, email, password);
    session.set(r.access_token, r.user, "demo");
    return { user: r.user, mode: "demo" };
  },
  logout() { if (session.mode === "demo") demo.logout(); session.clear(); },
  me: () => call<User>(() => http("/auth/me"), () => demo.me()),

  // ------------------------------------------------ profile
  profile: () => call<Profile>(() => http("/profile"), () => demo.profile()),
  updateProfile: (p: Partial<Profile>) => call<Profile>(() => http("/profile", { method: "PUT", body: JSON.stringify(p) }), () => demo.updateProfile(p)),
  onboarding: (b: OnboardingPayload) => call<Profile>(() => http("/profile/onboarding", { method: "POST", body: JSON.stringify(b) }, 30000), () => demo.onboarding(b)),
  clearMyData: () => demo.clearMyData(),
  exportMyData: () => demo.exportState(),
  async deleteAccount(password: string) {
    await demo.deleteAccount(password);
    session.clear(true);
    try { Object.keys(localStorage).filter((k) => k.startsWith("fv_import_consent:")).forEach((k) => localStorage.removeItem(k)); } catch { /* ignore */ }
  },
  hasImportConsent: () => { const u = session.user; if (!u || u.is_demo) return true; try { if (localStorage.getItem(`fv_import_consent:${u.email}`)) return true; } catch { /* ignore */ } try { return demo.hasImportConsent(); } catch { return false; } },
  async grantImportConsent() { const u = session.user; try { if (u) localStorage.setItem(`fv_import_consent:${u.email}`, new Date().toISOString()); } catch { /* ignore */ } try { await demo.grantImportConsent(); } catch { /* not signed in locally */ } },
  resetDemo: () => call<{ ok: boolean }>(() => http("/profile/reset-demo", { method: "POST" }, 30000), () => demo.resetDemo()),

  // ------------------------------------------------ transactions
  transactions: (q: TxQuery = {}) => call<TransactionPage>(() => http(`/transactions${qs(q as Record<string, unknown>)}`), () => demo.transactions(q)),
  createTransaction: (t: Omit<Transaction, "id">) => call<Transaction>(() => http("/transactions", { method: "POST", body: JSON.stringify(t) }), () => demo.createTransaction(t)),
  updateTransaction: (id: number, t: Partial<Transaction>) => call<Transaction>(() => http(`/transactions/${id}`, { method: "PUT", body: JSON.stringify(t) }), () => demo.updateTransaction(id, t)),
  deleteTransaction: (id: number) => call<void>(() => http(`/transactions/${id}`, { method: "DELETE" }), () => demo.deleteTransaction(id)),
  uploadCsv: (file: File) =>
    call<{ imported: number; skipped: number; errors: string[]; anomalies_found: number; duplicates?: number; summary?: StatementSummary | null }>(
      () => { const fd = new FormData(); fd.append("file", file); return http("/transactions/upload", { method: "POST", body: fd }, 60000); },
      async () => { const r = await readStatementFile(file); return demo.importRows(r.rows, r.skipped, r.errors); },
    ),
  async exportCsv(): Promise<string> {
    if (session.mode === "live") {
      try {
        const r = await fetch(`${API_URL}/transactions/export`, { headers: { Authorization: `Bearer ${session.token}` } });
        if (r.ok) return r.text();
      } catch { /* fall through */ }
    }
    const rows = demo.exportRows();
    return ["date,amount,type,category,merchant,payment_method,description", ...rows.map((t) => [t.date, t.amount, t.type, t.category, `"${t.merchant}"`, t.payment_method, `"${t.description ?? ""}"`].join(","))].join("\n");
  },

  // ------------------------------------------------ analytics
  dashboard: () => call<Dashboard>(() => http("/dashboard"), () => demo.dashboard()),
  health: () => call<HealthScore>(() => http("/health-score"), () => demo.health()),
  forecast: (years = 30) => call<Forecast>(() => http(`/forecast?years=${years}`, {}, 40000), () => demo.forecast(years)),
  simulate: (p: SimParams) => call<SimResult>(() => http("/simulate", { method: "POST", body: JSON.stringify(p) }), () => demo.simulate(p)),
  goals: () => call<Goal[]>(() => http("/goals"), () => demo.goals()),
  createGoal: (g: GoalInput) => call<Goal>(() => http("/goals", { method: "POST", body: JSON.stringify(g) }), () => demo.createGoal(g)),
  updateGoal: (id: number, g: Partial<GoalInput>) => call<Goal>(() => http(`/goals/${id}`, { method: "PUT", body: JSON.stringify(g) }), () => demo.updateGoal(id, g)),
  deleteGoal: (id: number) => call<void>(() => http(`/goals/${id}`, { method: "DELETE" }), () => demo.deleteGoal(id)),
  risk: () => call<RiskResult>(() => http("/risk"), () => demo.risk()),
  assessRisk: (a: RiskAnswers) => call<RiskResult>(() => http("/risk/assess", { method: "POST", body: JSON.stringify(a) }), () => demo.assessRisk(a)),
  anomalies: () => call<AnomalyList>(() => http("/anomalies"), () => demo.anomalies()),
  dismissAnomaly: (id: number) => call<{ ok: boolean }>(() => http(`/anomalies/${id}/dismiss`, { method: "POST" }), () => demo.dismissAnomaly(id)),
  scanAnomalies: () => call<{ flagged: number }>(() => http("/anomalies/scan", { method: "POST" }), () => demo.scanAnomalies()),
  /** mode = active audience: "simple" (plain English) · "analyst" (metrics) · "executive" (bottom line + ₹ impact). */
  chat: (message: string, history: { role: string; content: string }[] = [], mode: "simple" | "analyst" | "executive" = "analyst") =>
    call<ChatResponse>(() => http("/assistant/chat", { method: "POST", body: JSON.stringify({ message, history, mode }) }, 30000), () => demo.chat(message, mode, history)),
};

/** Minimal CSV parser for demo-mode imports (same column aliases as the backend). */
export function parseCsvLocal(text: string): Omit<Transaction, "id">[] {
  const lines = text.replace(/\r/g, "").split("\n").filter((l) => l.trim());
  if (lines.length < 2) return [];
  const split = (l: string) => { const out: string[] = []; let cur = "", q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === "," && !q) { out.push(cur); cur = ""; } else cur += ch; } out.push(cur); return out.map((s) => s.trim()); };
  const head = split(lines[0]).map((h) => h.toLowerCase());
  const find = (...names: string[]) => head.findIndex((h) => names.includes(h));
  const iD = find("date", "txn date", "transaction date", "value date"), iA = find("amount", "amt"), iDr = find("debit", "withdrawal", "withdrawal amt"), iCr = find("credit", "deposit", "deposit amt");
  const iT = find("type"), iC = find("category"), iM = find("merchant", "narration", "description", "particulars", "payee"), iP = find("payment_method", "payment method", "mode");
  const toIso = (s: string) => { if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10); const m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/); if (m) { const y = m[3].length === 2 ? "20" + m[3] : m[3]; return `${y}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`; } return ""; };
  const num = (s?: string) => parseFloat((s || "0").replace(/[₹,\s]/g, "")) || 0;
  const out: Omit<Transaction, "id">[] = [];
  for (const l of lines.slice(1)) {
    const c = split(l);
    const date = toIso(c[iD] || "");
    if (!date) continue;
    let amount = iA >= 0 ? num(c[iA]) : num(c[iCr]) - num(c[iDr]);
    let type = (iT >= 0 ? c[iT] : "").toLowerCase() as Transaction["type"];
    if (!["income", "expense", "investment"].includes(type)) type = amount < 0 || (iA < 0 && num(c[iDr]) > 0) ? "expense" : iA >= 0 ? "expense" : "income";
    amount = Math.abs(amount);
    if (!amount) continue;
    out.push({ date, amount, type, category: (iC >= 0 && c[iC]) || "Others", merchant: (iM >= 0 && c[iM]) || "Imported", payment_method: (iP >= 0 && c[iP]) || "UPI", description: null });
  }
  return out;
}
