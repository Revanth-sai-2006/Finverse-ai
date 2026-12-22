"use client";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronRight, ChevronsUpDown, Command, LogOut, Menu, Search, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useState } from "react";
import { api, session } from "@/lib/api";
import { demo } from "@/lib/demo/backend";
import { usePrefs } from "@/lib/audience/context";
import { NAV_GROUP_LABEL, NAV_LABEL } from "@/lib/audience/copy";
import { cn } from "@/lib/format";
import { useRoute } from "@/lib/hooks";
import type { User } from "@/lib/types";
import { AudienceSwitcher, ThemeToggle } from "../audience/AudienceSwitcher";
import { GuidedTour } from "../audience/GuidedTour";
import { openCommandPalette } from "./CommandPalette";
import { Backdrop } from "./Backdrop";
import { EntranceOverlay } from "./EntranceOverlay";
import { takeEntrance, type Entrance } from "@/lib/entrance";
import { Logo } from "./Logo";
import { GROUPS, NAV } from "./nav";
import { Notifications } from "./Notifications";
import { Skeleton } from "../ui/primitives";

const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

export const workspaceName = (u: User | null) => {
  const parts = (u?.full_name || "My").trim().split(/\s+/);
  return `${parts[parts.length - 1]} ${parts.length > 1 ? "Household" : "Workspace"}`;
};

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = useRoute();
  const { audience } = usePrefs();
  return (
    <nav aria-label="Main" className="flex-1 space-y-5 overflow-y-auto px-3 py-3">
      {GROUPS.map((g) => (
        <div key={g}>
          <p className="mb-1.5 px-2.5 text-2xs font-semibold uppercase tracking-[0.12em] text-subtle">{NAV_GROUP_LABEL[g][audience]}</p>
          <ul className="space-y-px">
            {NAV.filter((n) => n.group === g).map((n) => {
              const active = pathname === n.href || pathname.startsWith(n.href + "/");
              return (
                <li key={n.href}>
                  <Link href={n.href} onClick={onNavigate} aria-current={active ? "page" : undefined}
                    className={cn("focus-ring group relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors duration-200", active ? "text-fg" : "text-muted hover:bg-white/[0.04] hover:text-fg")}>
                    {active && <motion.span layoutId="nav-bar" className="absolute inset-0 rounded-lg bg-brand/[0.12] ring-1 ring-inset ring-brand/20" transition={{ type: "spring", stiffness: 420, damping: 34 }}><span className="absolute -left-3 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-brand" /></motion.span>}
                    <span className="relative grid h-5 w-5 shrink-0 place-items-center"><n.icon className={cn("h-4 w-4 transition-colors", active ? "text-brand" : "text-subtle group-hover:text-fg")} aria-hidden /></span>
                    <span className="relative truncate">{NAV_LABEL[n.href]?.[audience] ?? n.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function Breadcrumbs({ user }: { user: User | null }) {
  const pathname = useRoute();
  const { audience } = usePrefs();
  const item = NAV.find((n) => pathname === n.href || pathname.startsWith(n.href + "/"));
  return (
    <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1.5 text-sm lg:flex">
      <span className="truncate text-subtle">{workspaceName(user)}</span>
      {item && <>
        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-subtle/60" aria-hidden />
        <span className="truncate text-subtle">{NAV_GROUP_LABEL[item.group][audience]}</span>
        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-subtle/60" aria-hidden />
        <span className="truncate font-medium text-fg" aria-current="page">{NAV_LABEL[item.href]?.[audience] ?? item.label}</span>
      </>}
    </nav>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = useRoute();
  const prefs = usePrefs();
  const [user, setUser] = useState<User | null>(null);
  const [mode, setMode] = useState<"live" | "demo">("live");
  const [ready, setReady] = useState(false);
  const [drawer, setDrawer] = useState(false);
  // login → dashboard entrance (once per session); "hold" keeps the page unmounted until the overlay reveals it,
  // so the dashboard's own stagger, count-ups and chart draw-ins play as the reveal.
  const [entrance, setEntrance] = useState<Entrance | null>(null);
  const [hold, setHold] = useState(false);

  useIsoLayoutEffect(() => {
    if (!session.isAuthed) return;
    const u = session.user;
    if (!u?.onboarded) return; // keep it queued until the user actually reaches the app (e.g. after onboarding)
    const e = takeEntrance();
    if (e) { setEntrance(e); setHold(true); }
  }, []);

  useEffect(() => {
    const sync = () => {
      if (!session.isAuthed) { router.replace("/login"); return; }
      const u = session.user;
      setUser(u);
      setMode(session.mode);
      if (u && !u.onboarded) router.replace("/onboarding");
      else setReady(true);
    };
    sync();
    window.addEventListener("fv:session", sync);
    return () => window.removeEventListener("fv:session", sync);
  }, [router]);

  // cloud accounts: pick up changes made on another device, handle expired sessions
  useEffect(() => {
    if (!session.user?.cloud) return;
    const expired = () => { try { sessionStorage.setItem("fv_notice", "Your session expired. Please sign in again to keep your data in sync."); } catch { /* ignore */ } session.clear(); router.replace("/login"); };
    window.addEventListener("fv:session-expired", expired);
    demo.syncPull().then((changed) => { if (changed) window.location.reload(); });
    const onFocus = () => { demo.syncPull().then((changed) => { if (changed) window.location.reload(); }); };
    window.addEventListener("focus", onFocus);
    return () => { window.removeEventListener("fv:session-expired", expired); window.removeEventListener("focus", onFocus); };
  }, [router]);

  useEffect(() => setDrawer(false), [pathname]);

  const logout = () => { api.logout(); router.push("/"); };
  const initials = (user?.full_name || "U").split(" ").map((s) => s[0]).slice(0, 2).join("").toUpperCase();

  const workspace = (
    <div className="flex items-center gap-2.5 rounded-lg border border-line bg-white/[0.04] px-2.5 py-2">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-brand text-2xs font-semibold text-brand-fg">{initials}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-fg">{workspaceName(user)}</span>
        <span className="block truncate text-2xs text-subtle">{user?.is_demo ? "Demo workspace · sample data" : "Personal workspace"}</span>
      </span>
      <ChevronsUpDown className="h-3.5 w-3.5 text-subtle" aria-hidden />
    </div>
  );

  const footer = (
    <div className="border-t border-line p-3">
      <div className="flex items-center gap-2.5 px-1">
        <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/10 text-2xs font-semibold text-fg">{initials}</div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-fg">{user?.full_name}</p>
          <p className="flex items-center gap-1.5 truncate text-2xs text-subtle">
            <span className={cn("h-1.5 w-1.5 rounded-full", user?.is_demo ? "bg-warn" : "animate-pulse-ring bg-pos")} aria-hidden />
            {user?.is_demo ? "Sample workspace · not saved" : user?.cloud ? "Your data · synced to cloud" : mode === "demo" ? "Your data · saved on this device" : "Live · API connected"}
          </p>
        </div>
        <button onClick={logout} className="rounded-md p-1.5 text-subtle transition hover:bg-fg/5 hover:text-neg" aria-label="Log out" title="Log out"><LogOut className="h-4 w-4" /></button>
      </div>
    </div>
  );

  return (
    <div className="relative min-h-screen">
      <Backdrop intensity="soft" />
      <aside aria-label="Sidebar" className="navy-island bg-navy app-sidebar fixed inset-y-0 left-0 z-40 hidden w-[248px] flex-col lg:flex">
        <div className="flex h-16 items-center px-5"><Link href="/dashboard" className="focus-ring rounded-md"><Logo /></Link></div>
        <div className="px-3">{workspace}</div>
        <NavList />
        {footer}
      </aside>

      <AnimatePresence>
        {drawer && (
          <>
            <motion.div className="fixed inset-0 z-50 bg-canvas/70 backdrop-blur-[2px] lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} onClick={() => setDrawer(false)} />
            <motion.aside role="dialog" aria-modal="true" aria-label="Menu" className="navy-island bg-navy app-sidebar fixed inset-y-0 left-0 z-50 flex w-[284px] flex-col lg:hidden" initial={{ x: -290 }} animate={{ x: 0 }} exit={{ x: -290 }} transition={{ type: "spring", stiffness: 380, damping: 36 }}>
              <div className="flex h-14 items-center justify-between px-4"><Logo /><button onClick={() => setDrawer(false)} className="rounded-md p-1.5 text-subtle hover:bg-fg/5" aria-label="Close menu"><X className="h-5 w-5" /></button></div>
              <div className="px-3">{workspace}</div>
              <NavList onNavigate={() => setDrawer(false)} />
              {footer}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <div className="lg:pl-[248px]">
        <header className="no-print app-topbar sticky top-0 z-30 border-b border-line">
          <div className="mx-auto flex h-14 max-w-[1320px] items-center gap-2 px-3 sm:h-16 sm:gap-3 sm:px-6 lg:px-8">
            <button onClick={() => setDrawer(true)} className="rounded-md p-2 text-muted hover:bg-fg/5 lg:hidden" aria-label="Open menu"><Menu className="h-5 w-5" /></button>
            <div className="lg:hidden"><Logo withText={false} size={26} /></div>
            <Breadcrumbs user={user} />
            <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
              <button data-tour="search" onClick={openCommandPalette} className="focus-ring hidden h-9 w-56 items-center gap-2 rounded-lg border border-line bg-surface/70 px-2.5 text-left text-sm text-subtle transition-colors duration-200 hover:border-brand/40 xl:flex" aria-label="Search or jump to (Ctrl K)">
                <Search className="h-4 w-4" aria-hidden /><span className="flex-1 truncate">Search or jump to…</span>
                <kbd className="flex items-center gap-0.5 rounded border border-line bg-surface px-1.5 py-0.5 text-2xs text-subtle"><Command className="h-3 w-3" />K</kbd>
              </button>
              <button data-tour="search" onClick={openCommandPalette} className="focus-ring grid h-9 w-9 place-items-center rounded-lg border border-line text-muted hover:bg-fg/[0.05] hover:text-fg xl:hidden" aria-label="Search (Ctrl K)"><Search className="h-4 w-4" /></button>
              <AudienceSwitcher />
              <ThemeToggle />
              {ready && <Notifications />}
            </div>
          </div>
        </header>
        <main id="main" tabIndex={-1} className="px-4 pb-16 pt-5 outline-none sm:px-6 sm:pt-6 lg:px-8 lg:pt-8">{ready && prefs.ready && !hold ? children : <ShellSkeleton />}</main>
      </div>
      {ready && !entrance && <GuidedTour />}
      {entrance && (
        <EntranceOverlay entrance={entrance} name={user?.full_name ?? session.user?.full_name} audience={prefs.audience}
          onReveal={() => setHold(false)} onDone={() => setEntrance(null)} />
      )}
    </div>
  );
}

function ShellSkeleton() {
  return (
    <div className="mx-auto max-w-[1320px] space-y-4" aria-busy="true">
      <Skeleton className="h-8 w-56" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)}</div>
      <Skeleton className="h-80 rounded-xl" />
    </div>
  );
}
