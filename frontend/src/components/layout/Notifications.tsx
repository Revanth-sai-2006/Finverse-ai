"use client";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, Bell, CheckCircle2, Info, Target } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useAudience } from "@/lib/audience/context";
import { cn } from "@/lib/format";

interface Note { id: string; title: string; text: string; href: string; tone: "neg" | "warn" | "pos" | "brand" }
const ICON = { neg: AlertTriangle, warn: Target, pos: CheckCircle2, brand: Info };
const SEEN_KEY = "fv_notif_seen";

export function Notifications() {
  const a = useAudience();
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [unread, setUnread] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    Promise.all([api.dashboard(), api.goals()]).then(([d, goals]) => {
      if (!alive) return;
      const out: Note[] = [];
      if (d.anomaly_count) out.push({ id: "anom", tone: "neg", href: "/anomalies", title: a === "simple" ? `${d.anomaly_count} unusual payments to check` : a === "executive" ? `${d.anomaly_count} exceptions pending sign-off` : `${d.anomaly_count} transactions flagged`, text: a === "simple" ? "Make sure you recognise them." : "Isolation Forest + z-score review queue." });
      goals.filter((g) => g.status !== "on_track").slice(0, 2).forEach((g) => out.push({ id: `g${g.id}`, tone: "warn", href: "/goals", title: a === "simple" ? `“${g.name}” needs a push` : `${g.name}: ${(g.feasibility * 100).toFixed(0)}% confidence`, text: a === "simple" ? "Saving a little more each month will get you there." : "Below 70% funding confidence." }));
      d.insights.filter((i) => i.type === "warning" || i.type === "success").slice(0, 2).forEach((i, k) => out.push({ id: `i${k}`, tone: i.type === "success" ? "pos" : "warn", href: "/dashboard", title: i.title, text: i.text }));
      setNotes(out);
      const sig = out.map((n) => n.id + n.title).join("|");
      try { setUnread(!!out.length && localStorage.getItem(SEEN_KEY) !== sig); } catch { setUnread(false); }
    }).catch(() => setNotes([]));
    return () => { alive = false; };
  }, [a]);

  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("mousedown", h);
    window.addEventListener("keydown", k);
    return () => { window.removeEventListener("mousedown", h); window.removeEventListener("keydown", k); };
  }, [open]);

  const toggle = () => {
    setOpen((o) => !o);
    if (notes) { try { localStorage.setItem(SEEN_KEY, notes.map((n) => n.id + n.title).join("|")); } catch { /* ignore */ } setUnread(false); }
  };

  return (
    <div ref={ref} className="relative">
      <button onClick={toggle} aria-label={`Notifications${unread ? " (new)" : ""}`} aria-expanded={open} aria-haspopup="dialog"
        className="focus-ring relative grid h-9 w-9 place-items-center rounded-lg border border-line text-muted transition-colors hover:bg-fg/[0.05] hover:text-fg">
        <Bell className="h-4 w-4" aria-hidden />
        {unread && <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-accent ring-2 ring-canvas" />}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div role="dialog" aria-label="Notifications" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.14 }}
            className="absolute right-0 top-11 z-50 w-[min(360px,calc(100vw-24px))] overflow-hidden rounded-xl border border-line bg-raised shadow-e3">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <p className="text-sm font-semibold text-fg">Notifications</p>
              <span className="text-2xs text-subtle">{notes?.length ?? 0} items</span>
            </div>
            <ul className="max-h-[60vh] divide-y divide-line overflow-y-auto">
              {notes === null && <li className="px-4 py-6 text-center text-sm text-subtle">Loading…</li>}
              {notes?.length === 0 && <li className="px-4 py-8 text-center text-sm text-subtle">You're all caught up.</li>}
              {notes?.map((n) => {
                const Icon = ICON[n.tone];
                return (
                  <li key={n.id}>
                    <Link href={n.href} onClick={() => setOpen(false)} className="flex gap-3 px-4 py-3 transition-colors hover:bg-fg/[0.03]">
                      <span className={cn("mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-md", { neg: "bg-neg/10 text-neg", warn: "bg-warn/10 text-warn", pos: "bg-pos/10 text-pos", brand: "bg-brand/10 text-brand" }[n.tone])}><Icon className="h-3.5 w-3.5" aria-hidden /></span>
                      <span className="min-w-0"><span className="block text-sm font-medium text-fg">{n.title}</span><span className="block text-xs leading-snug text-muted">{n.text}</span></span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
