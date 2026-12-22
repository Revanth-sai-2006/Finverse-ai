"use client";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { TOUR_KEY, useAudience } from "@/lib/audience/context";
import { useRoute } from "@/lib/hooks";
import { Button } from "../ui/primitives";

interface Step { target: string | null; title: string; body: string }
const STEPS: Step[] = [
  { target: null, title: "Welcome to finVerse", body: "A 30-second tour of how to read your money here. You can skip any time." },
  { target: '[data-tour="audience"]', title: "Choose how you see things", body: "Simple uses plain words. Analyst shows every number and chart. Executive gives a one-page brief. Switch whenever you like." },
  { target: '[data-tour="hero"]', title: "Start with the big answer", body: "The first card tells you, in one sentence, how you're doing." },
  { target: '[data-tour="explain"]', title: "Tap to understand", body: "See a word you don't know? Tap “What does this mean?” for a simple explanation with an everyday example." },
  { target: '[data-tour="actions"]', title: "What to do next", body: "A short to-do list with the most useful step first. Tap one to go straight there." },
  { target: '[data-tour="search"]', title: "Find anything", body: "Search pages and actions, or press Ctrl / ⌘ + K." },
];

export const startTour = () => window.dispatchEvent(new Event("fv:tour"));

const visible = (sel: string): HTMLElement | null => {
  const els = Array.from(document.querySelectorAll<HTMLElement>(sel));
  return els.find((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }) ?? null;
};

export function GuidedTour() {
  const [i, setI] = useState<number | null>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const pathname = useRoute();
  const audience = useAudience();
  const reduce = useReducedMotion();
  const steps = useRef<Step[]>(STEPS);

  const finish = useCallback(() => { setI(null); try { localStorage.setItem(TOUR_KEY, "1"); } catch { /* ignore */ } }, []);

  const begin = useCallback(() => {
    steps.current = STEPS.filter((s) => !s.target || visible(s.target));
    setI(0);
  }, []);

  useEffect(() => {
    window.addEventListener("fv:tour", begin);
    return () => window.removeEventListener("fv:tour", begin);
  }, [begin]);

  // optional tour on first visit (Simple view, dashboard)
  useEffect(() => {
    if (pathname !== "/dashboard" || audience !== "simple") return;
    let done = "1";
    try { done = localStorage.getItem(TOUR_KEY) ?? ""; } catch { /* ignore */ }
    if (done) return;
    const t = setTimeout(begin, 1200);
    return () => clearTimeout(t);
  }, [pathname, audience, begin]);

  const step = i === null ? null : steps.current[i];

  const measure = useCallback(() => {
    if (!step?.target) { setRect(null); return; }
    const el = visible(step.target);
    setRect(el ? el.getBoundingClientRect() : null);
  }, [step]);

  useEffect(() => {
    if (!step) return;
    const el = step.target ? visible(step.target) : null;
    el?.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
    const t = setTimeout(measure, reduce ? 0 : 320);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    setTimeout(() => card.current?.focus(), 30);
    return () => { clearTimeout(t); window.removeEventListener("resize", measure); window.removeEventListener("scroll", measure, true); };
  }, [step, measure, reduce]);

  useEffect(() => {
    if (i === null) return;
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish();
      if (e.key === "ArrowRight") setI((x) => (x === null ? x : Math.min(x + 1, steps.current.length - 1)));
      if (e.key === "ArrowLeft") setI((x) => (x === null ? x : Math.max(x - 1, 0)));
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [i, finish]);

  if (i === null || !step) return null;
  const last = i === steps.current.length - 1;
  const pad = 6;
  const W = typeof window !== "undefined" ? Math.min(340, window.innerWidth - 24) : 340;
  let cardStyle: React.CSSProperties = { left: "50%", top: "50%", transform: "translate(-50%, -50%)", width: W };
  if (rect && typeof window !== "undefined") {
    const left = Math.min(Math.max(12, rect.left + rect.width / 2 - W / 2), window.innerWidth - W - 12);
    const below = window.innerHeight - rect.bottom > 200;
    cardStyle = below ? { left, top: Math.min(rect.bottom + 14, window.innerHeight - 190), width: W } : { left, bottom: Math.max(window.innerHeight - rect.top + 14, 12), width: W };
  }

  return (
    <AnimatePresence>
      <motion.div key="tour" className="fixed inset-0 z-[110]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
        {rect ? (
          <motion.div aria-hidden className="pointer-events-none fixed rounded-xl ring-2 ring-brand"
            animate={{ left: rect.left - pad, top: rect.top - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }}
            transition={reduce ? { duration: 0 } : { duration: 0.25, ease: [0.2, 0, 0, 1] }}
            style={{ boxShadow: "0 0 0 9999px rgba(5,7,10,0.62)" }} />
        ) : <div className="fixed inset-0 bg-black/60" aria-hidden />}
        <div ref={card} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="tour-title" style={cardStyle}
          className="fixed rounded-xl border border-line bg-raised p-5 shadow-e3 outline-none">
          <div className="flex items-start justify-between gap-3">
            <p className="label text-accent">Quick tour · {i + 1} of {steps.current.length}</p>
            <button onClick={finish} aria-label="Close tour" className="-m-1 rounded p-1 text-subtle hover:text-fg"><X className="h-4 w-4" /></button>
          </div>
          <h2 id="tour-title" className="mt-2 text-lg font-semibold text-fg">{step.title}</h2>
          <p className="mt-1 text-base leading-relaxed text-muted">{step.body}</p>
          <div className="mt-5 flex items-center justify-between">
            <button onClick={finish} className="text-sm text-subtle hover:text-fg">{i === 0 ? "Not now" : "Skip tour"}</button>
            <div className="flex gap-2">
              {i > 0 && <Button size="sm" variant="secondary" onClick={() => setI(i - 1)}>Back</Button>}
              <Button size="sm" onClick={() => (last ? finish() : setI(i + 1))}>{i === 0 ? "Take the tour" : last ? "Done" : "Next"}</Button>
            </div>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
