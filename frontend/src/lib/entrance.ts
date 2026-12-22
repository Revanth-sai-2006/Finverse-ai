/** Login → dashboard entrance: queued by the auth flows, played once per browser session by AppShell. */
export type EntranceKind = "login" | "register" | "demo";
export type Entrance = { kind: EntranceKind; name?: string };

const PENDING = "fv_entrance_pending";
const SEEN = "fv_entrance_seen";

/** Queue the cinematic entrance for the next AppShell mount. Returns false if it already played this session. */
export function queueEntrance(kind: EntranceKind, name?: string): boolean {
  try {
    if (sessionStorage.getItem(SEEN)) return false;
    sessionStorage.setItem(PENDING, JSON.stringify({ kind, name } satisfies Entrance));
    return true;
  } catch {
    return false;
  }
}

/** Consume a queued entrance (marks it seen, so it plays only once per session). */
export function takeEntrance(): Entrance | null {
  try {
    const raw = sessionStorage.getItem(PENDING);
    if (!raw) return null;
    sessionStorage.removeItem(PENDING);
    if (sessionStorage.getItem(SEEN)) return null;
    sessionStorage.setItem(SEEN, "1");
    return JSON.parse(raw) as Entrance;
  } catch {
    return null;
  }
}
