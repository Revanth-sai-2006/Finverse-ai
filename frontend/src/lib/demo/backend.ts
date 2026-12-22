/**
 * Local "backend" used in Demo mode. Persists to localStorage and implements every
 * API the UI needs using the in-browser engine, so the app is fully functional with
 * no server (e.g. static export on Vercel).
 */
import type {
  AnomalyList, ChatResponse, Dashboard, Forecast, Goal, GoalInput, HealthScore, OnboardingPayload, Profile,
  RiskAnswers, RiskResult, SimParams, SimResult, Transaction, TransactionPage, TxQuery, User,
} from "../types";
import { answer } from "./assistant";
import { ANALYST_URL, askLive, snapshotContext } from "../analyst";
import { ACCOUNTS_URL, CloudError, cloudBeacon, cloudCall, cloudDeleteAccount, pack, unpack } from "../cloud";
import * as E from "./engine";
import { applyAnomalies, mlAnomalies, mlForecast, mlRisk } from "../ml";
import { DEMO_PERSONA, generateTransactions, personaFromProfile } from "./generator";
import { dedupe } from "../statement";

type StoredGoal = GoalInput & { id: number };
interface UserState { user: User; password?: string; pw_hash?: string; salt?: string; profile: Profile; transactions: Transaction[]; goals: StoredGoal[]; risk: RiskResult | null; version: number; saved_at?: number }
interface DB { users: Record<string, UserState>; current: string | null; tokens?: Record<string, string> }
type CloudState = Pick<UserState, "profile" | "transactions" | "goals" | "risk"> & { full_name: string; onboarded: boolean; saved_at: number };
type CloudAuth = { token: string; user: { email: string; full_name: string }; state: string | null };

const KEY = "fv_demo_db_v1";
export const DEMO_EMAIL = "demo@finverse.ai";
export const DEMO_PASSWORD = "demo1234";

let mem: DB | null = null;
const memo = new Map<string, unknown>();

function load(): DB {
  if (mem) return mem;
  if (typeof window !== "undefined") {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) return (mem = JSON.parse(raw) as DB);
    } catch { /* ignore corrupted storage */ }
  }
  return (mem = { users: {}, current: null });
}
function save() {
  if (typeof window !== "undefined" && mem) {
    try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch { /* quota: keep in memory */ }
  }
}
function cur(): UserState {
  const db = load();
  const st = db.current ? db.users[db.current] : null;
  if (!st) throw new Error("Not signed in (demo)");
  return st;
}
function touch(st: UserState) {
  st.version++;
  st.saved_at = Date.now();
  memo.clear();
  save();
  if (st.user.cloud) schedulePush(st.user.email);
}

// ---------- cloud sync
const toCloud = (st: UserState): CloudState => ({ profile: st.profile, transactions: st.transactions, goals: st.goals, risk: st.risk, full_name: st.user.full_name, onboarded: st.user.onboarded, saved_at: st.saved_at ?? Date.now() });
let pushTimer: ReturnType<typeof setTimeout> | null = null;
let pendingEmail: string | null = null;
let pendingPacked: string | null = null;
function schedulePush(email: string) {
  pendingEmail = email;
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(() => { void flushPush(); }, 1200);
  const st = load().users[email];
  if (st) pack(toCloud(st)).then((p) => { if (pendingEmail === email) pendingPacked = p; }).catch(() => {});
}
async function flushPush(): Promise<void> {
  const email = pendingEmail; pushTimer = null;
  if (!email) return;
  const db = load(); const st = db.users[email]; const token = db.tokens?.[email];
  if (!st || !token) return;
  try {
    const state = await pack(toCloud(st));
    await cloudCall("save", { token, state });
    if (pendingEmail === email) { pendingEmail = null; pendingPacked = null; }
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("fv:synced"));
  } catch (e) {
    if (e instanceof CloudError && e.status === 401) {
      // signed token expired: stop retrying and send the user back to sign in
      pendingEmail = null; pendingPacked = null;
      if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("fv:session-expired"));
      return;
    }
    console.warn("Cloud save failed, will retry", e);
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("fv:sync-error"));
    pushTimer = setTimeout(() => { void flushPush(); }, 8000);
  }
}
if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => {
    if (!pendingEmail || !pendingPacked) return;
    const token = load().tokens?.[pendingEmail];
    if (token) cloudBeacon("save", { token, state: pendingPacked });
  });
}
async function adoptCloud(email: string, auth: CloudAuth, fallback?: UserState): Promise<UserState> {
  const db = load();
  db.tokens = { ...(db.tokens || {}), [email]: auth.token };
  const prev = db.users[email] ?? fallback;
  const id = prev?.user.id ?? Object.keys(db.users).length + 2;
  let cs: CloudState | null = null;
  if (auth.state) { try { cs = await unpack<CloudState>(auth.state); } catch { cs = null; } }
  const st: UserState = cs
    ? { user: { id, email, full_name: cs.full_name || auth.user.full_name, is_demo: false, onboarded: cs.onboarded, cloud: true }, profile: cs.profile, transactions: cs.transactions || [], goals: cs.goals || [], risk: cs.risk ?? null, version: (prev?.version ?? 0) + 1, saved_at: cs.saved_at }
    : prev
      ? { ...prev, user: { ...prev.user, cloud: true }, password: undefined, pw_hash: undefined, salt: undefined }
      : { user: { id, email, full_name: auth.user.full_name, is_demo: false, onboarded: false, cloud: true }, profile: emptyProfile(), transactions: [], goals: [], risk: null, version: 1, saved_at: Date.now() };
  delete st.password; delete st.pw_hash; delete st.salt;
  db.users[email] = st;
  db.current = email;
  memo.clear();
  save();
  return st;
}
function cached<T>(name: string, fn: () => T): T {
  const st = cur();
  const k = `${st.user.email}:${st.version}:${name}`;
  if (!memo.has(k)) memo.set(k, fn());
  return memo.get(k) as T;
}
const riskName = (st: UserState) => st.risk?.profile ?? ({ low: "Conservative", high: "Aggressive" } as Record<string, string>)[st.profile.risk_appetite] ?? "Moderate";
const snap = (st: UserState) => E.buildSnapshot(st.profile, st.transactions, st.goals, riskName(st));
const rescan = (st: UserState) => { st.transactions = E.detectAnomalies(st.transactions); };
async function hashPw(pw: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${pw}`);
  const buf = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
const newSalt = () => Array.from(crypto.getRandomValues(new Uint8Array(16))).map((b) => b.toString(16).padStart(2, "0")).join("");
async function checkPw(st: UserState, pw: string): Promise<boolean> {
  if (st.pw_hash && st.salt) return (await hashPw(pw, st.salt)) === st.pw_hash;
  if (st.password !== undefined && st.password === pw) {
    // upgrade legacy plain-text password to a salted hash
    st.salt = newSalt(); st.pw_hash = await hashPw(pw, st.salt); delete st.password;
    return true;
  }
  return false;
}
const delay = <T,>(v: T, ms = 220) => new Promise<T>((r) => setTimeout(() => r(v), ms));
/** Try the live ML endpoint (cached per state version); on any error fall back silently to the in-browser engine. */
async function viaMl<T>(name: string, ml: () => Promise<T>, fallback: () => T, ms: number): Promise<T> {
  const st = cur();
  const k = `${st.user.email}:${st.version}:ml:${name}`;
  if (memo.has(k)) return memo.get(k) as T;
  try { const v = await ml(); memo.set(k, v); return v; }
  catch { return delay(fallback(), ms); }
}
const isMlRisk = (r: RiskResult | null) => !!r && (r as RiskResult & { served_by?: string }).served_by === "finverse_ml";
const defaultAnswers = (st: UserState): RiskAnswers => ({ horizon: 2, loss_reaction: 2, knowledge: 2, income_stability: 3, experience: 2, goal_priority: 2, ...st.profile.risk_answers, ...st.risk?.answers });
/** Run the server Isolation Forest pipeline and store its flags; returns the model label, or null when unavailable. */
async function mlScan(st: UserState): Promise<string | null> {
  try {
    const r = await mlAnomalies(st.transactions);
    const next = applyAnomalies(st.transactions, r.results);
    const changed = next.some((t, i) => t.is_anomaly !== st.transactions[i].is_anomaly || t.anomaly_score !== st.transactions[i].anomaly_score || t.anomaly_reason !== st.transactions[i].anomaly_reason);
    if (changed) { st.transactions = next; touch(st); }
    return r.model;
  } catch { return null; }
}

const emptyProfile = (): Profile => ({
  age: 28, city: "Bengaluru", occupation: "Salaried", dependents: 0, monthly_income: 0, monthly_expenses: 0, monthly_rent: 0, monthly_emi: 0,
  monthly_sip: 0, cash_savings: 0, investments_value: 0, other_assets: 0, debt_outstanding: 0, risk_appetite: "moderate", salary_growth_pct: 8,
  onboarded: false, risk_answers: {}, preferences: {},
});

function seedDemo(): UserState {
  const y = new Date().getFullYear();
  const txs = E.detectAnomalies(generateTransactions(DEMO_PERSONA, 24, 2027, true));
  const salaries = txs.filter((t) => t.category === "Salary");
  const profile: Profile = {
    ...emptyProfile(), age: 27, occupation: "Software Engineer", monthly_income: Math.round(salaries[salaries.length - 1]?.amount ?? 160000), monthly_expenses: 42000,
    monthly_rent: 30000, monthly_emi: 14500, monthly_sip: 27300, cash_savings: 650000, investments_value: 1400000, other_assets: 300000,
    debt_outstanding: 340000, salary_growth_pct: 9, onboarded: true,
    risk_answers: { horizon: 3, loss_reaction: 2, knowledge: 2, income_stability: 3, experience: 1, goal_priority: 1 },
  };
  const goals: StoredGoal[] = [
    { id: 1, name: "Emergency Fund", category: "Emergency", target_amount: 600000, current_amount: 520000, monthly_contribution: 18000, target_date: `${y + 1}-03-31`, priority: "high" },
    { id: 2, name: "Home Down Payment", category: "Home", target_amount: 2500000, current_amount: 620000, monthly_contribution: 25000, target_date: `${y + 4}-12-31`, priority: "high" },
    { id: 3, name: "Europe Trip", category: "Travel", target_amount: 350000, current_amount: 90000, monthly_contribution: 12000, target_date: `${y + 1}-09-30`, priority: "medium" },
    { id: 4, name: "Retirement Corpus", category: "Retirement", target_amount: 50000000, current_amount: 1400000, monthly_contribution: 22000, target_date: `${y + 30}-06-30`, priority: "medium" },
  ];
  const st: UserState = { user: { id: 1, email: DEMO_EMAIL, full_name: String(DEMO_PERSONA.full_name), is_demo: true, onboarded: true }, password: DEMO_PASSWORD, profile, transactions: txs, goals, risk: null, version: 1 };
  st.risk = E.assessRisk(profile.risk_answers as RiskAnswers, E.buildSnapshot(profile, txs, goals));
  return st;
}

export const demo = {
  // ---------- auth
  async demoLogin(): Promise<{ user: User; access_token: string }> {
    const db = load();
    if (!db.users[DEMO_EMAIL]) db.users[DEMO_EMAIL] = seedDemo();
    db.current = DEMO_EMAIL;
    memo.clear();
    save();
    return delay({ user: db.users[DEMO_EMAIL].user, access_token: "demo-token" }, 350);
  },
  async login(email: string, password: string) {
    const db = load();
    const e = email.toLowerCase();
    if (e === DEMO_EMAIL && password === DEMO_PASSWORD) return demo.demoLogin();
    if (ACCOUNTS_URL && e !== DEMO_EMAIL) {
      const local = db.users[e];
      try {
        const auth = await cloudCall<CloudAuth>("login", { email: e, password });
        const st = await adoptCloud(e, auth);
        return delay({ user: st.user, access_token: "cloud-token" });
      } catch (err) {
        // migrate an older browser-only account to the cloud on first login
        if (err instanceof CloudError && err.code === "no_account" && local && !local.user.cloud && (await checkPw(local, password))) {
          const st0 = { ...local, saved_at: local.saved_at ?? Date.now() };
          const auth = await cloudCall<CloudAuth>("register", { full_name: local.user.full_name, email: e, password, state: await pack(toCloud(st0)) });
          const st = await adoptCloud(e, { ...auth, state: null }, st0);
          return delay({ user: st.user, access_token: "cloud-token" });
        }
        throw err;
      }
    }
    const st = db.users[e];
    if (!st || !(await checkPw(st, password))) throw new Error("Invalid email or password");
    db.current = e;
    save();
    return delay({ user: st.user, access_token: "demo-token" });
  },
  async register(full_name: string, email: string, password: string) {
    const db = load();
    const e = email.toLowerCase().trim();
    if (ACCOUNTS_URL && e !== DEMO_EMAIL) {
      const auth = await cloudCall<CloudAuth>("register", { full_name, email: e, password });
      const st = await adoptCloud(e, auth);
      return delay({ user: st.user, access_token: "cloud-token" });
    }
    if (db.users[e]) throw new Error("An account with this email already exists");
    const id = Object.keys(db.users).length + 2;
    const salt = newSalt();
    db.users[e] = { user: { id, email: e, full_name, is_demo: false, onboarded: false }, salt, pw_hash: await hashPw(password, salt), profile: emptyProfile(), transactions: [], goals: [], risk: null, version: 1 };
    db.current = e;
    save();
    return delay({ user: db.users[e].user, access_token: "demo-token" });
  },
  async me(): Promise<User> { return cur().user; },
  /** Pull the latest cloud copy (e.g. edits made on another device). Returns true if local data changed. */
  async syncPull(): Promise<boolean> {
    const db = load(); const email = db.current; const st = email ? db.users[email] : null; const token = email ? db.tokens?.[email] : null;
    if (!ACCOUNTS_URL || !st || !st.user.cloud || !token || pendingEmail) return false;
    try {
      const r = await cloudCall<{ state: string | null }>("load", { token }, 10000);
      if (!r.state) return false;
      const cs = await unpack<CloudState>(r.state);
      if ((cs.saved_at ?? 0) <= (st.saved_at ?? 0)) return false;
      await adoptCloud(email!, { token, user: { email: email!, full_name: cs.full_name }, state: r.state });
      return true;
    } catch (e) {
      if (e instanceof CloudError && e.status === 401) { db.current = null; save(); if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("fv:session-expired")); }
      return false;
    }
  },
  async flush() { if (pushTimer) { clearTimeout(pushTimer); await flushPush(); } },
  logout() {
    const db = load();
    const email = db.current;
    if (email && pendingEmail === email && pendingPacked) { const token = db.tokens?.[email]; if (token) cloudBeacon("save", { token, state: pendingPacked }); }
    if (email && db.users[email]?.user.cloud) { if (db.tokens) delete db.tokens[email]; delete db.users[email]; }
    db.current = null; save();
  },
  async clearMyData() { const st = cur(); if (st.user.is_demo) return demo.resetDemo(); st.transactions = []; touch(st); return { ok: true }; },
  /** Statement-import consent (stored in the synced profile so it is asked once per account). */
  hasImportConsent(): boolean { const st = cur(); return st.user.is_demo || !!st.profile.preferences?.statement_import_consent; },
  async grantImportConsent() { const st = cur(); st.profile = { ...st.profile, preferences: { ...(st.profile.preferences || {}), statement_import_consent: new Date().toISOString() } }; touch(st); },
  /** Everything finVerse holds for the signed-in user, without password material. */
  exportState() {
    const st = cur();
    const { id: _id, ...user } = st.user;
    return { app: "finVerse AI", format: "finverse-export-v1", exported_at: new Date().toISOString(), user, profile: st.profile, transactions: st.transactions, goals: st.goals, risk: st.risk };
  },
  /** Permanently delete the current (non-demo) account: cloud copy first, then everything in this browser. */
  async deleteAccount(password: string) {
    const db = load(); const email = db.current; const st = email ? db.users[email] : null;
    if (!email || !st) throw new Error("Not signed in");
    if (st.user.is_demo) throw new Error("The sample workspace has no account to delete");
    if (st.user.cloud) {
      const token = db.tokens?.[email];
      if (!token) throw new CloudError("Session expired. Please log in again.", 401);
      await cloudDeleteAccount(token, password);
    } else if (!(await checkPw(st, password))) throw new Error("Wrong password");
    if (pendingEmail === email) { if (pushTimer) clearTimeout(pushTimer); pushTimer = null; pendingEmail = null; pendingPacked = null; }
    delete db.users[email]; if (db.tokens) delete db.tokens[email];
    db.current = null; memo.clear(); save();
    return { ok: true };
  },
  async resetDemo() { const db = load(); db.users[DEMO_EMAIL] = seedDemo(); db.current = DEMO_EMAIL; memo.clear(); save(); return { ok: true }; },

  // ---------- profile
  async profile(): Promise<Profile> { return cur().profile; },
  async updateProfile(p: Partial<Profile>): Promise<Profile> { const st = cur(); st.profile = { ...st.profile, ...p }; touch(st); return st.profile; },
  async onboarding(body: OnboardingPayload): Promise<Profile> {
    const st = cur();
    const { goals, risk_answers, generate_sample_transactions, ...rest } = body;
    st.profile = { ...st.profile, ...rest, onboarded: true, risk_answers };
    let gid = Math.max(0, ...st.goals.map((g) => g.id)) + 1;
    goals.forEach((g) => st.goals.push({ ...g, id: gid++, priority: "medium" }));
    if (generate_sample_transactions && !st.transactions.length) {
      st.transactions = E.detectAnomalies(generateTransactions(personaFromProfile(st.profile), 12, st.user.id * 97 + 11, true));
    }
    st.risk = await mlRisk(risk_answers, snap(st)).catch(() => E.assessRisk(risk_answers, snap(st)));
    st.profile.risk_appetite = { Conservative: "low", Moderate: "moderate", Aggressive: "high" }[st.risk.profile];
    st.user.onboarded = true;
    touch(st);
    return delay(st.profile, 600);
  },

  // ---------- transactions
  async transactions(q: TxQuery = {}): Promise<TransactionPage> {
    const st = cur();
    let items = st.transactions;
    if (q.q) { const s = q.q.toLowerCase(); items = items.filter((t) => t.merchant.toLowerCase().includes(s) || (t.description ?? "").toLowerCase().includes(s) || t.category.toLowerCase().includes(s)); }
    if (q.category) items = items.filter((t) => t.category === q.category);
    if (q.type) items = items.filter((t) => t.type === q.type);
    if (q.start) items = items.filter((t) => t.date >= q.start!);
    if (q.end) items = items.filter((t) => t.date <= q.end!);
    if (q.anomalies_only) items = items.filter((t) => t.is_anomaly);
    const key = (q.sort ?? "date") as keyof Transaction;
    const dir = q.order === "asc" ? 1 : -1;
    items = [...items].sort((a, b) => { const x = a[key] ?? "", y = b[key] ?? ""; return (x < y ? -1 : x > y ? 1 : b.id - a.id) * dir; });
    const page = q.page ?? 1, size = q.page_size ?? 25;
    return delay({ items: items.slice((page - 1) * size, page * size), total: items.length, page, page_size: size }, 120);
  },
  async createTransaction(t: Omit<Transaction, "id">): Promise<Transaction> {
    const st = cur();
    const id = Math.max(0, ...st.transactions.map((x) => x.id)) + 1;
    st.transactions.push({ ...t, id });
    st.transactions.sort((a, b) => a.date.localeCompare(b.date));
    rescan(st); touch(st);
    return st.transactions.find((x) => x.id === id)!;
  },
  async updateTransaction(id: number, patch: Partial<Transaction>): Promise<Transaction> {
    const st = cur();
    st.transactions = st.transactions.map((t) => (t.id === id ? { ...t, ...patch } : t));
    rescan(st); touch(st);
    return st.transactions.find((x) => x.id === id)!;
  },
  async deleteTransaction(id: number) { const st = cur(); st.transactions = st.transactions.filter((t) => t.id !== id); touch(st); },
  async importRows(rows: Omit<Transaction, "id">[], skipped = 0, errors: string[] = []) {
    const st = cur();
    const { fresh, dupes } = dedupe(rows, st.transactions);
    const before = new Set(st.transactions.filter((t) => t.is_anomaly).map((t) => t.id));
    let id = Math.max(0, ...st.transactions.map((x) => x.id)) + 1;
    const newIds = new Set<number>();
    fresh.forEach((r) => { newIds.add(id); st.transactions.push({ ...r, id: id++ }); });
    st.transactions.sort((a, b) => a.date.localeCompare(b.date));
    if (fresh.length) { rescan(st); touch(st); }
    const anomalies_found = st.transactions.filter((t) => t.is_anomaly && newIds.has(t.id) && !before.has(t.id)).length;
    const sum = (f: (r: Omit<Transaction, "id">) => boolean) => Math.round(fresh.filter(f).reduce((a, r) => a + r.amount, 0));
    const byCat: Record<string, number> = {};
    fresh.filter((r) => r.type === "expense").forEach((r) => { byCat[r.category] = (byCat[r.category] || 0) + r.amount; });
    const dates = fresh.map((r) => r.date).sort();
    const flaggedRows = st.transactions.filter((t) => t.is_anomaly && newIds.has(t.id)).slice(0, 5).map((t) => ({ date: t.date, merchant: t.merchant, amount: t.amount }));
    const summary = fresh.length ? {
      from: dates[0], to: dates[dates.length - 1], count: fresh.length,
      income: sum((r) => r.type === "income"), spent: sum((r) => r.type === "expense"), invested: sum((r) => r.type === "investment"),
      top_categories: Object.entries(byCat).sort((x, y) => y[1] - x[1]).slice(0, 6).map(([category, amount]) => ({ category, amount: Math.round(amount) })),
      flagged: flaggedRows,
    } : null;
    return { imported: fresh.length, skipped, duplicates: dupes, errors, anomalies_found, summary };
  },
  exportRows(): Transaction[] { return cur().transactions; },

  // ---------- analytics
  async dashboard(): Promise<Dashboard> { const st = cur(); return delay(cached("dash", () => E.dashboard(st.user.full_name, st.user.is_demo, st.profile, st.transactions, st.goals, riskName(st))), 380); },
  async health(): Promise<HealthScore> { const st = cur(); return delay(cached("health", () => E.healthWithHistory(st.profile, st.transactions, st.goals, riskName(st))), 300); },
  async forecast(years = 30): Promise<Forecast> { const st = cur(); return viaMl(`fc${years}`, () => mlForecast(snap(st), years, st.goals), () => cached(`fc${years}`, () => E.forecast(snap(st), years, st.goals)), 450); },
  simulateSync(p: SimParams): SimResult { const st = cur(); return E.simulate(cached("snap", () => snap(st)), p); },
  async simulate(p: SimParams): Promise<SimResult> { return demo.simulateSync(p); },
  async goals(): Promise<Goal[]> { const st = cur(); return delay(cached("goals", () => st.goals.map(E.goalAnalytics)), 250); },
  async createGoal(g: GoalInput): Promise<Goal> { const st = cur(); const id = Math.max(0, ...st.goals.map((x) => x.id)) + 1; st.goals.push({ ...g, id }); touch(st); return E.goalAnalytics({ ...g, id }); },
  async updateGoal(id: number, g: Partial<GoalInput>): Promise<Goal> { const st = cur(); st.goals = st.goals.map((x) => (x.id === id ? { ...x, ...g } : x)); touch(st); return E.goalAnalytics(st.goals.find((x) => x.id === id)!); },
  async deleteGoal(id: number) { const st = cur(); st.goals = st.goals.filter((g) => g.id !== id); touch(st); },
  async risk(): Promise<RiskResult> {
    const st = cur();
    if (!isMlRisk(st.risk)) {
      try { st.risk = await mlRisk(defaultAnswers(st), snap(st)); touch(st); return st.risk; }
      catch { /* fall back to the in-browser scorer */ }
    }
    if (!st.risk) st.risk = E.assessRisk(defaultAnswers(st), snap(st));
    return delay(st.risk, 250);
  },
  async assessRisk(a: RiskAnswers): Promise<RiskResult> {
    const st = cur();
    let ml = true;
    st.risk = await mlRisk(a, snap(st)).catch(() => { ml = false; return E.assessRisk(a, snap(st)); });
    st.profile.risk_answers = a; touch(st);
    return ml ? st.risk : delay(st.risk, 500);
  },
  async anomalies(): Promise<AnomalyList> {
    const st = cur();
    const k = `${st.user.email}:${st.version}:ml:anom`;
    if (memo.has(k)) return memo.get(k) as AnomalyList;
    const model = await mlScan(st);
    if (!model) return delay(cached("anom", () => E.anomalyList(st.transactions)), 250);
    const list = { ...E.anomalyList(st.transactions), model };
    memo.set(`${st.user.email}:${st.version}:ml:anom`, list);
    return list;
  },
  async dismissAnomaly(id: number) { const st = cur(); st.transactions = st.transactions.map((t) => (t.id === id ? { ...t, anomaly_dismissed: true, is_anomaly: false } : t)); touch(st); return { ok: true }; },
  async scanAnomalies() {
    const st = cur();
    if (!(await mlScan(st))) { rescan(st); touch(st); }
    return { flagged: st.transactions.filter((t) => t.is_anomaly).length };
  },
  async chat(message: string, mode: "simple" | "analyst" | "executive" = "analyst", history: { role: string; content: string }[] = []): Promise<ChatResponse> {
    const st = cur();
    const s = snap(st);
    const ctx = {
      s, health: E.healthWithHistory(st.profile, st.transactions, st.goals, riskName(st)), anomalies: E.anomalyList(st.transactions),
      goals: st.goals.map(E.goalAnalytics), risk: st.risk, forecast: cached("fc30", () => E.forecast(s, 30, st.goals)),
    };
    if (ANALYST_URL) {
      try { return await askLive(message, history, mode, snapshotContext(ctx)); }
      catch (e) { console.warn("Live analyst unavailable, using offline engine:", e); }
    }
    return delay(answer(message, ctx, mode), 500);
  },
};
