"use strict";
/**
 * finVerse accounts + cloud sync: Catalyst Advanced I/O function.
 * POST (text/plain JSON) { action, ... }
 *   register { full_name, email, password, state? } -> { token, user, state }
 *   login    { email, password }                   -> { token, user, state }
 *   load     { token }                              -> { state, updated_at }
 *   save     { token, state }                       -> { ok, updated_at }
 *   delete   { token, password }                    -> { ok }
 * Data Store tables: fv_users(email, full_name, pw_hash, salt, created_ms)
 *                    fv_state(email, seq, chunk)   chunk = Text (<=10000 chars)
 * `state` is an opaque string produced by the browser (gzip+base64 JSON).
 */
const crypto = require("crypto");
const catalyst = require("zcatalyst-sdk-node");

const ALLOWED = (process.env.ALLOWED_ORIGINS || "https://revanth-sai-2006.github.io,http://localhost:3000,http://localhost:8765").split(",");
const SECRET = process.env.TOKEN_SECRET || crypto.createHash("sha256").update("fv-auth:" + (process.env.GEMINI_API_KEY || "dev")).digest("hex");
const CHUNK = 9000, MAX_STATE = 900000, TOKEN_DAYS = 30;
const EMAIL_RE = /^[a-z0-9._%+-]{1,64}@[a-z0-9.-]{1,180}\.[a-z]{2,24}$/;
const hits = new Map();

function cors(req, res) {
  const o = req.headers.origin || "";
  res.setHeader("Access-Control-Allow-Origin", ALLOWED.includes(o) ? o : ALLOWED[0]);
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Max-Age", "86400");
}
function send(res, code, obj) { res.statusCode = code; res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(obj)); }
function body(req) {
  return new Promise((ok, bad) => {
    let d = ""; req.on("data", (c) => { d += c; if (d.length > MAX_STATE + 20000) { bad(new Error("too large")); req.destroy(); } });
    req.on("end", () => { try { ok(d ? JSON.parse(d) : {}); } catch (e) { bad(e); } }); req.on("error", bad);
  });
}
function limited(key, max, win) {
  const now = Date.now(), arr = (hits.get(key) || []).filter((t) => now - t < win);
  arr.push(now); hits.set(key, arr); return arr.length > max;
}
const b64u = (b) => Buffer.from(b).toString("base64url");
function sign(email) {
  const p = b64u(JSON.stringify({ e: email, x: Date.now() + TOKEN_DAYS * 864e5 }));
  return p + "." + crypto.createHmac("sha256", SECRET).update(p).digest("base64url");
}
function verify(tok) {
  if (typeof tok !== "string" || !tok.includes(".")) return null;
  const [p, s] = tok.split(".");
  const exp = crypto.createHmac("sha256", SECRET).update(p).digest("base64url");
  if (s.length !== exp.length || !crypto.timingSafeEqual(Buffer.from(s), Buffer.from(exp))) return null;
  try { const j = JSON.parse(Buffer.from(p, "base64url").toString()); return j.x > Date.now() && EMAIL_RE.test(j.e) ? j.e : null; } catch { return null; }
}
const scrypt = (pw, salt) => new Promise((ok, bad) => crypto.scrypt(pw, salt, 32, (e, k) => (e ? bad(e) : ok(k.toString("hex")))));
const q = (s) => String(s).replace(/'/g, "''");

async function getUser(app, email) {
  const r = await app.zcql().executeZCQLQuery(`SELECT * FROM fv_users WHERE email = '${q(email)}'`);
  return r && r[0] ? r[0].fv_users : null;
}
async function loadState(app, email) {
  const r = await app.zcql().executeZCQLQuery(`SELECT seq, chunk FROM fv_state WHERE email = '${q(email)}' ORDER BY seq ASC LIMIT 0, 300`);
  if (!r || !r.length) return null;
  return r.map((x) => x.fv_state).sort((a, b) => Number(a.seq) - Number(b.seq)).map((x) => x.chunk || "").join("");
}
async function saveState(app, email, state) {
  const rows = [];
  for (let i = 0; i * CHUNK < state.length; i++) rows.push({ email, seq: i, chunk: state.slice(i * CHUNK, (i + 1) * CHUNK) });
  await app.zcql().executeZCQLQuery(`DELETE FROM fv_state WHERE email = '${q(email)}'`).catch(() => {});
  const t = app.datastore().table("fv_state");
  for (let i = 0; i < rows.length; i += 100) await t.insertRows(rows.slice(i, i + 100));
}
const publicUser = (u) => ({ email: u.email, full_name: u.full_name });

module.exports = async (req, res) => {
  cors(req, res);
  if (req.method === "OPTIONS") { res.statusCode = 204; return res.end(); }
  if (req.method === "GET") return send(res, 200, { ok: true, service: "finverse_accounts" });
  if (req.method !== "POST") return send(res, 405, { error: "POST only" });
  const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "?").split(",")[0].trim();
  if (limited("ip:" + ip, 120, 300000)) return send(res, 429, { error: "Too many requests, try again in a few minutes." });

  let b; try { b = await body(req); } catch { return send(res, 400, { error: "Bad request" }); }
  const action = String(b.action || "");
  let app; try { app = catalyst.initialize(req, { scope: "admin" }); } catch { app = catalyst.initialize(req); }

  try {
    if (action === "register" || action === "login") {
      const email = String(b.email || "").trim().toLowerCase();
      const pw = String(b.password || "");
      if (!EMAIL_RE.test(email)) return send(res, 400, { error: "Enter a valid email address" });
      if (!pw || pw.length > 200 || (action === "register" && pw.length < 8)) return send(res, 400, { error: action === "register" ? "Password must be at least 8 characters" : "Invalid email or password" });
      if (limited("auth:" + email, 10, 600000)) return send(res, 429, { error: "Too many attempts. Wait 10 minutes and try again." });
      const existing = await getUser(app, email);
      if (action === "register") {
        if (existing) return send(res, 409, { error: "An account with this email already exists" });
        const full_name = String(b.full_name || "").trim().slice(0, 120) || email.split("@")[0];
        const salt = crypto.randomBytes(16).toString("hex");
        const pw_hash = await scrypt(pw, salt);
        await app.datastore().table("fv_users").insertRow({ email, full_name, pw_hash, salt, created_ms: String(Date.now()) });
        const st = typeof b.state === "string" && b.state.length <= MAX_STATE ? b.state : "";
        if (st) await saveState(app, email, st);
        return send(res, 200, { token: sign(email), user: { email, full_name }, state: st || null });
      }
      if (!existing) return send(res, 401, { error: "Invalid email or password", code: "no_account" });
      const h = await scrypt(pw, existing.salt);
      if (!crypto.timingSafeEqual(Buffer.from(h), Buffer.from(String(existing.pw_hash)))) return send(res, 401, { error: "Invalid email or password" });
      return send(res, 200, { token: sign(email), user: publicUser(existing), state: await loadState(app, email) });
    }

    const email = verify(b.token);
    if (!email) return send(res, 401, { error: "Session expired. Please log in again." });
    if (action === "load") return send(res, 200, { state: await loadState(app, email) });
    if (action === "save") {
      if (typeof b.state !== "string" || b.state.length > MAX_STATE) return send(res, 400, { error: "State too large" });
      if (limited("save:" + email, 60, 60000)) return send(res, 429, { error: "Saving too often" });
      await saveState(app, email, b.state);
      return send(res, 200, { ok: true, updated_at: Date.now() });
    }
    if (action === "delete") {
      const u = await getUser(app, email);
      if (!u || (await scrypt(String(b.password || ""), u.salt)) !== u.pw_hash) return send(res, 401, { error: "Wrong password" });
      await app.zcql().executeZCQLQuery(`DELETE FROM fv_state WHERE email = '${q(email)}'`).catch(() => {});
      await app.zcql().executeZCQLQuery(`DELETE FROM fv_users WHERE email = '${q(email)}'`);
      return send(res, 200, { ok: true });
    }
    return send(res, 400, { error: "Unknown action" });
  } catch (e) {
    console.error("accounts error", action, e && (e.message || e));
    return send(res, 500, { error: "Server error. Please try again." });
  }
};
