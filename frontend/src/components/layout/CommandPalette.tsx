"use client";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, BarChart3, Briefcase, CornerDownLeft, FileText, Compass, LogOut, MessageSquarePlus, Moon, Plus, RotateCcw, Search, Smile, Sun } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, session } from "@/lib/api";
import { AUDIENCES, usePrefs } from "@/lib/audience/context";
import { NAV_LABEL } from "@/lib/audience/copy";
import { cn } from "@/lib/format";
import { useRoute } from "@/lib/hooks";
import { startTour } from "../audience/GuidedTour";
import { useToast } from "../ui/Toast";
import { NAV } from "./nav";

interface Cmd { id: string; label: string; hint: string; group: string; icon: React.ComponentType<{ className?: string }>; run: () => void; keywords?: string; active?: boolean }

export function openCommandPalette() {
  window.dispatchEvent(new Event("fv:cmdk"));
}

const AUD_ICON = { simple: Smile, analyst: BarChart3, executive: Briefcase };

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [idx, setIdx] = useState(0);
  const router = useRouter();
  const pathname = useRoute();
  const { toast } = useToast();
  const { audience, setAudience, theme, setTheme } = usePrefs();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [authed, setAuthed] = useState(false);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => !o); }
    };
    const ev = () => setOpen(true);
    window.addEventListener("keydown", key);
    window.addEventListener("fv:cmdk", ev);
    return () => { window.removeEventListener("keydown", key); window.removeEventListener("fv:cmdk", ev); };
  }, []);

  useEffect(() => {
    if (open) { setAuthed(session.isAuthed); setQ(""); setIdx(0); setTimeout(() => inputRef.current?.focus(), 30); }
  }, [open]);
  useEffect(() => setOpen(false), [pathname]);

  const go = useCallback((href: string) => { setOpen(false); router.push(href); }, [router]);

  const commands: Cmd[] = useMemo(() => {
    const view: Cmd[] = AUDIENCES.map((a) => ({
      id: `view-${a.id}`, group: "View as", label: `View as ${a.label}`, hint: a.who, icon: AUD_ICON[a.id], active: audience === a.id,
      keywords: `${a.short} mode audience ${a.id === "simple" ? "layman easy plain beginner" : a.id === "analyst" ? "detail data percentile csv" : "ceo cxo board brief wealth"}`,
      run: () => { setOpen(false); setAudience(a.id); toast({ type: "info", title: `Viewing as ${a.label}`, description: a.promise }); },
    }));
    const prefs: Cmd[] = [
      { id: "theme", group: "Preferences", label: theme === "dark" ? "Switch to light theme" : "Switch to dark theme", hint: "Theme", icon: theme === "dark" ? Sun : Moon, keywords: "theme dark light mode appearance", run: () => { setOpen(false); setTheme(theme === "dark" ? "light" : "dark"); } },
    ];
    if (!authed) return [
      ...view, ...prefs,
      { id: "demo", group: "Get started", label: "Open the sample workspace", hint: "Action", icon: ArrowRight, run: async () => { setOpen(false); await api.tryDemo(); router.push("/dashboard"); } },
      { id: "login", group: "Get started", label: "Log in", hint: "Go to", icon: ArrowRight, run: () => go("/login") },
      { id: "register", group: "Get started", label: "Create account", hint: "Go to", icon: ArrowRight, run: () => go("/register") },
    ];
    const nav: Cmd[] = NAV.map((n) => ({ id: n.href, group: "Go to", label: NAV_LABEL[n.href]?.[audience] ?? n.label, hint: n.label, icon: n.icon, run: () => go(n.href), keywords: `${n.label} ${n.keywords ?? ""}` }));
    const actions: Cmd[] = [
      { id: "brief", group: "Actions", label: "Download executive brief (PDF)", hint: "Report", icon: FileText, run: () => go("/brief?print=1"), keywords: "pdf print report board one page" },
      { id: "tour", group: "Actions", label: "Start the guided tour", hint: "Help", icon: Compass, run: () => { setOpen(false); if (pathname !== "/dashboard") { router.push("/dashboard"); setTimeout(startTour, 900); } else startTour(); }, keywords: "help onboarding walkthrough" },
      { id: "add-tx", group: "Actions", label: "Add a transaction", hint: "Action", icon: Plus, run: () => go("/transactions?new=1"), keywords: "new expense income payment" },
      { id: "ask", group: "Actions", label: "Ask the AI assistant", hint: "Action", icon: MessageSquarePlus, run: () => go("/assistant"), keywords: "chat question advisor" },
      { id: "sim-job", group: "Scenarios", label: "Simulate a 6-month job loss", hint: "Scenario", icon: ArrowRight, run: () => go("/what-if?preset=jobloss"), keywords: "layoff stress" },
      { id: "sim-car", group: "Scenarios", label: "Simulate buying a car (new EMI)", hint: "Scenario", icon: ArrowRight, run: () => go("/what-if?preset=car"), keywords: "emi loan" },
      { id: "reset", group: "Account", label: "Reset sample data", hint: "Action", icon: RotateCcw, run: async () => { setOpen(false); await api.resetDemo(); toast({ title: "Demo data regenerated" }); window.location.reload(); }, keywords: "seed regenerate" },
      { id: "logout", group: "Account", label: "Log out", hint: "Account", icon: LogOut, run: () => { setOpen(false); api.logout(); router.push("/"); }, keywords: "sign out" },
    ];
    return [...nav, ...view, ...actions, ...prefs];
  }, [authed, audience, theme, go, router, toast, setAudience, setTheme, pathname]);

  const filtered = useMemo(() => {
    const s = q.toLowerCase().trim();
    if (!s) return commands;
    return commands.filter((c) => `${c.label} ${c.hint} ${c.keywords ?? ""}`.toLowerCase().includes(s));
  }, [q, commands]);

  useEffect(() => setIdx(0), [q]);
  useEffect(() => { listRef.current?.querySelector(`[data-idx="${idx}"]`)?.scrollIntoView({ block: "nearest" }); }, [idx]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setIdx((i) => Math.min(i + 1, filtered.length - 1)); }
    if (e.key === "ArrowUp") { e.preventDefault(); setIdx((i) => Math.max(i - 1, 0)); }
    if (e.key === "Enter") { e.preventDefault(); filtered[idx]?.run(); }
    if (e.key === "Escape") setOpen(false);
  };

  let lastGroup = "";
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[90] flex items-start justify-center px-4 pt-[12vh]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }}>
          <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={() => setOpen(false)} />
          <motion.div initial={{ opacity: 0, scale: 0.985, y: -6 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.99 }} transition={{ duration: 0.16, ease: [0.2, 0, 0, 1] }}
            className="relative w-full max-w-xl overflow-hidden rounded-xl border border-line bg-raised shadow-e3" role="dialog" aria-modal="true" aria-label="Command palette">
            <div className="flex items-center gap-3 border-b border-line px-4">
              <Search className="h-4 w-4 text-subtle" aria-hidden />
              <input ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} placeholder="Search pages, views and actions…" aria-label="Search commands"
                role="combobox" aria-expanded="true" aria-controls="cmdk-list" aria-activedescendant={filtered[idx] ? `cmd-${filtered[idx].id}` : undefined}
                className="h-12 flex-1 bg-transparent text-md text-fg placeholder:text-subtle focus:outline-none" />
              <kbd className="rounded border border-line bg-sunken px-1.5 py-0.5 text-2xs text-subtle">ESC</kbd>
            </div>
            <div ref={listRef} id="cmdk-list" role="listbox" className="max-h-[56vh] overflow-y-auto p-1.5">
              {filtered.length === 0 && <p className="px-3 py-8 text-center text-sm text-subtle">No results for “{q}”</p>}
              {filtered.map((c, i) => {
                const header = c.group !== lastGroup ? c.group : null;
                lastGroup = c.group;
                return (
                  <div key={c.id}>
                    {header && <p className="px-2.5 pb-1 pt-2.5 text-2xs font-medium uppercase tracking-[0.08em] text-subtle">{header}</p>}
                    <button id={`cmd-${c.id}`} data-idx={i} role="option" aria-selected={i === idx} onMouseMove={() => setIdx(i)} onClick={c.run}
                      className={cn("flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left text-sm transition-colors", i === idx ? "bg-fg/[0.06] text-fg" : "text-muted")}>
                      <c.icon className="h-4 w-4 text-subtle" />
                      <span className="flex-1">{c.label}</span>
                      {c.active && <span className="rounded border border-brand/30 bg-brand/10 px-1.5 text-2xs text-brand">Active</span>}
                      <span className="text-2xs text-subtle">{c.hint}</span>
                      {i === idx && <CornerDownLeft className="h-3.5 w-3.5 text-subtle" aria-hidden />}
                    </button>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-between border-t border-line px-4 py-2 text-2xs text-subtle">
              <span>↑↓ navigate · ↵ select · esc close</span>
              <span>finVerse AI</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
