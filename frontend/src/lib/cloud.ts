/** Cloud accounts + sync via the finverse_accounts Catalyst function. */
export const ACCOUNTS_URL = process.env.NEXT_PUBLIC_ACCOUNTS_URL || "";

export class CloudError extends Error {
  constructor(message: string, public status = 0, public code?: string) { super(message); }
}

export async function cloudCall<T>(action: string, payload: Record<string, unknown>, timeoutMs = 15000): Promise<T> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  let r: Response;
  try {
    // text/plain avoids a CORS preflight on Catalyst
    r = await fetch(ACCOUNTS_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=UTF-8" }, body: JSON.stringify({ action, ...payload }), signal: ctrl.signal });
  } catch {
    throw new CloudError("Can't reach the finVerse server. Check your connection.", 0);
  } finally { clearTimeout(t); }
  let j: Record<string, unknown> = {};
  try { j = await r.json(); } catch { /* empty */ }
  if (!r.ok) throw new CloudError(String(j.error || `Server error (${r.status})`), r.status, j.code as string | undefined);
  return j as T;
}

/** Permanently delete the signed-in cloud account (password re-checked server-side). */
export function cloudDeleteAccount(token: string, password: string) {
  return cloudCall<{ ok: boolean }>("delete", { token, password });
}

export function cloudBeacon(action: string, payload: Record<string, unknown>) {
  if (typeof navigator === "undefined" || !navigator.sendBeacon) return false;
  return navigator.sendBeacon(ACCOUNTS_URL, new Blob([JSON.stringify({ action, ...payload })], { type: "text/plain;charset=UTF-8" }));
}

const toB64 = (u8: Uint8Array) => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
const fromB64 = (b: string) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));

export async function pack(obj: unknown): Promise<string> {
  const json = JSON.stringify(obj);
  if (typeof CompressionStream === "undefined") return "j1:" + json;
  const stream = new Blob([json]).stream().pipeThrough(new CompressionStream("gzip"));
  return "g1:" + toB64(new Uint8Array(await new Response(stream).arrayBuffer()));
}
export async function unpack<T>(s: string): Promise<T> {
  if (s.startsWith("j1:")) return JSON.parse(s.slice(3)) as T;
  if (s.startsWith("g1:")) {
    const stream = new Blob([fromB64(s.slice(3))]).stream().pipeThrough(new DecompressionStream("gzip"));
    return JSON.parse(await new Response(stream).text()) as T;
  }
  return JSON.parse(s) as T;
}
