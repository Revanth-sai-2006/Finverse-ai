"use client";
import { AnimatePresence, motion } from "framer-motion";
import { HelpCircle, Info, Lightbulb, X } from "lucide-react";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAudience } from "@/lib/audience/context";
import { GLOSSARY, GlossaryEntry, GlossaryKey } from "@/lib/audience/glossary";
import { cn } from "@/lib/format";

/**
 * Tap-to-explain popover. Simple view: a visible "What does this mean?" link with plain words + an everyday
 * analogy. Analyst: definition + formula. Executive: why it matters for decisions.
 */
export function Explain({ term, compact, className }: { term: GlossaryKey; compact?: boolean; className?: string }) {
  const a = useAudience();
  const g: GlossaryEntry = GLOSSARY[term];
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top?: number; bottom?: number; left: number; above: boolean } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const id = useId();

  const place = useCallback(() => {
    const r = btn.current?.getBoundingClientRect();
    if (!r) return;
    const W = Math.min(320, window.innerWidth - 24);
    const left = Math.min(Math.max(12, r.left + r.width / 2 - W / 2), window.innerWidth - W - 12);
    const below = window.innerHeight - r.bottom;
    const above = below < 240 && r.top > below;
    setPos(above ? { bottom: window.innerHeight - r.top + 8, left, above } : { top: r.bottom + 8, left, above });
  }, []);

  useLayoutEffect(() => { if (open) place(); }, [open, place]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } };
    const onDown = (e: MouseEvent) => { if (!pop.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onDown);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("mousedown", onDown); window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true); };
  }, [open, place]);

  const simple = a === "simple";
  const title = simple ? g.simpleLabel ?? g.label : g.label;

  return (
    <>
      <button
        ref={btn} type="button" data-tour="explain" aria-expanded={open} aria-controls={id}
        aria-label={simple && !compact ? undefined : `What does “${title}” mean?`}
        onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }}
        className={cn(
          "focus-ring inline-flex shrink-0 items-center gap-1 rounded-md transition-colors",
          simple && !compact ? "text-xs font-medium text-subtle hover:text-brand" : "p-0.5 text-subtle hover:text-fg",
          className,
        )}
      >
        {simple ? <HelpCircle className="h-3.5 w-3.5" aria-hidden /> : <Info className="h-3.5 w-3.5" aria-hidden />}
        {simple && !compact && <span>What does this mean?</span>}
      </button>
      {typeof document !== "undefined" && createPortal(
        <AnimatePresence>
          {open && pos && (
            <motion.div
              ref={pop} id={id} role="dialog" aria-label={title}
              initial={{ opacity: 0, y: pos.above ? 4 : -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.14, ease: [0.2, 0, 0, 1] }}
              className="fixed z-[120] w-[min(320px,calc(100vw-24px))] rounded-xl border border-line bg-raised p-4 text-left shadow-e3"
              style={{ top: pos.top, bottom: pos.bottom, left: pos.left }}
            >
              <div className="mb-2 flex items-start justify-between gap-3">
                <p className="text-sm font-semibold text-fg">{title}</p>
                <button onClick={() => setOpen(false)} className="-m-1 rounded p-1 text-subtle hover:text-fg" aria-label="Close explanation"><X className="h-3.5 w-3.5" /></button>
              </div>
              {simple ? (
                <>
                  <p className="text-sm leading-relaxed text-muted">{g.simple}</p>
                  <div className="mt-3 flex gap-2 rounded-lg bg-accent/10 p-3">
                    <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
                    <p className="text-sm leading-relaxed text-fg"><span className="font-medium">Think of it like this: </span>{g.analogy}</p>
                  </div>
                </>
              ) : a === "analyst" ? (
                <>
                  <p className="text-sm leading-relaxed text-muted">{g.analyst}</p>
                  {g.formula && <code className="mt-3 block rounded-md border border-line bg-sunken px-2.5 py-2 font-mono text-xs text-fg">{g.formula}</code>}
                </>
              ) : (
                <>
                  <p className="text-sm leading-relaxed text-fg">{g.executive}</p>
                  <p className="mt-2 text-xs leading-relaxed text-subtle">{g.analyst}</p>
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}
