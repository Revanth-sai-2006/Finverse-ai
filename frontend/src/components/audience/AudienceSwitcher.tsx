"use client";
import { AnimatePresence, motion } from "framer-motion";
import { BarChart3, Briefcase, Check, ChevronDown, Moon, Smile, Sun } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AUDIENCES, Audience, usePrefs } from "@/lib/audience/context";
import { cn } from "@/lib/format";
import { useToast } from "../ui/Toast";

export const AUDIENCE_ICON: Record<Audience, typeof Smile> = { simple: Smile, analyst: BarChart3, executive: Briefcase };

/** "View as" switcher: segmented on desktop, dropdown on small screens. */
export function AudienceSwitcher() {
  const { audience, setAudience } = usePrefs();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("mousedown", h);
    window.addEventListener("keydown", k);
    return () => { window.removeEventListener("mousedown", h); window.removeEventListener("keydown", k); };
  }, [open]);
  const choose = (a: Audience) => {
    setOpen(false);
    if (a === audience) return;
    setAudience(a);
    const meta = AUDIENCES.find((x) => x.id === a)!;
    toast({ type: "info", title: `Viewing as ${meta.label}`, description: meta.promise });
  };
  const cur = AUDIENCES.find((x) => x.id === audience)!;
  const CurIcon = AUDIENCE_ICON[audience];
  return (
    <div ref={ref} className="relative" data-tour="audience">
      {/* desktop segmented */}
      <div role="radiogroup" aria-label="View as" className="hidden items-center rounded-lg border border-line bg-sunken p-0.5 md:inline-flex">
        <span className="px-2 text-2xs font-medium uppercase tracking-[0.08em] text-subtle">View as</span>
        {AUDIENCES.map((x) => {
          const on = x.id === audience;
          const Icon = AUDIENCE_ICON[x.id];
          return (
            <button key={x.id} role="radio" aria-checked={on} title={`${x.who}: ${x.promise}`} onClick={() => choose(x.id)}
              className={cn("relative flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors duration-200", on ? "text-brand-fg" : "text-subtle hover:text-fg")}>
              {on && <motion.span layoutId="aud-pill" className="absolute inset-0 rounded-md bg-brand" transition={{ type: "spring", stiffness: 420, damping: 32 }} />}
              <Icon className="relative h-3.5 w-3.5" aria-hidden /><span className="relative">{x.label}</span>
            </button>
          );
        })}
      </div>
      {/* mobile dropdown */}
      <button onClick={() => setOpen((o) => !o)} aria-haspopup="listbox" aria-expanded={open} aria-label={`View as: ${cur.label}`}
        className="focus-ring flex h-9 items-center gap-1.5 rounded-lg border border-line bg-sunken px-2.5 text-xs font-medium text-fg md:hidden">
        <CurIcon className="h-3.5 w-3.5" aria-hidden />{cur.label}<ChevronDown className="h-3.5 w-3.5 text-subtle" aria-hidden />
      </button>
      <AnimatePresence>
        {open && (
          <motion.ul role="listbox" aria-label="View as" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.14 }}
            className="absolute right-0 top-11 z-50 w-72 rounded-xl border border-line bg-raised p-1.5 shadow-e3 md:hidden">
            {AUDIENCES.map((x) => {
              const Icon = AUDIENCE_ICON[x.id];
              return (
                <li key={x.id}>
                  <button role="option" aria-selected={x.id === audience} onClick={() => choose(x.id)} className="flex w-full items-start gap-3 rounded-lg p-2.5 text-left hover:bg-fg/[0.05]">
                    <Icon className="mt-0.5 h-4 w-4 text-muted" aria-hidden />
                    <span className="flex-1"><span className="block text-sm font-medium text-fg">{x.label} <span className="font-normal text-subtle">· {x.who}</span></span><span className="block text-xs text-subtle">{x.promise}</span></span>
                    {x.id === audience && <Check className="h-4 w-4 text-brand" aria-hidden />}
                  </button>
                </li>
              );
            })}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Three large cards (onboarding + settings + landing). */
export function AudiencePicker({ value, onChange }: { value: Audience; onChange: (a: Audience) => void }) {
  return (
    <div role="radiogroup" aria-label="View as" className="grid gap-3 sm:grid-cols-3">
      {AUDIENCES.map((x) => {
        const on = x.id === value;
        const Icon = AUDIENCE_ICON[x.id];
        return (
          <button key={x.id} role="radio" aria-checked={on} onClick={() => onChange(x.id)}
            className={cn("focus-ring flex flex-col items-start gap-2 rounded-xl border p-4 text-left transition-colors duration-150", on ? "border-brand bg-brand/[0.06] ring-1 ring-brand" : "border-line bg-surface hover:border-line-strong hover:bg-fg/[0.02]")}>
            <span className="flex w-full items-center justify-between">
              <span className={cn("grid h-8 w-8 place-items-center rounded-lg border", on ? "border-brand/40 text-brand" : "border-line text-muted")}><Icon className="h-4 w-4" aria-hidden /></span>
              {on && <Check className="h-4 w-4 text-brand" aria-hidden />}
            </span>
            <span className="text-md font-semibold text-fg">{x.label}</span>
            <span className="text-2xs font-medium uppercase tracking-[0.08em] text-accent">{x.who}</span>
            <span className="text-sm leading-relaxed text-muted">{x.promise}</span>
          </button>
        );
      })}
    </div>
  );
}

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, toggleTheme } = usePrefs();
  return (
    <button onClick={toggleTheme} aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`} title={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
      className={cn("focus-ring grid h-9 w-9 place-items-center rounded-lg border border-line text-muted transition-colors hover:bg-fg/[0.05] hover:text-fg", className)}>
      {theme === "dark" ? <Sun className="h-4 w-4" aria-hidden /> : <Moon className="h-4 w-4" aria-hidden />}
    </button>
  );
}
