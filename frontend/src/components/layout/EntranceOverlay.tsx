"use client";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Audience } from "@/lib/audience/context";
import type { Entrance } from "@/lib/entrance";

const EASE = [0.16, 1, 0.3, 1] as const;
/** Timeline (ms): intro (logo + rings + sweep + text) → reveal (dashboard mounts underneath, overlay fades) → done. */
const REVEAL_AT = 1450;
const DONE_AT = 2050;
const REDUCED_REVEAL = 120;
const REDUCED_DONE = 520;

const SUBLINE: Record<Audience, string> = {
  simple: "Preparing your financial picture…",
  analyst: "Loading 24 months of ledger, models and bands…",
  executive: "Assembling your one-page brief…",
};

/**
 * Cinematic login → dashboard transition in the Aurora language. Transform/opacity only (blurs are static),
 * so it composites at 60fps. Click, Esc, Enter or Space skips straight to the reveal.
 * `onReveal` fires when the dashboard should mount (its own stagger, count-ups and chart draw-ins then play
 * as the overlay dissolves); `onDone` fires when the overlay is gone.
 */
export function EntranceOverlay({ entrance, name, audience, onReveal, onDone }: {
  entrance: Entrance; name?: string; audience: Audience; onReveal: () => void; onDone: () => void;
}) {
  const reduce = useReducedMotion();
  const [phase, setPhase] = useState<"intro" | "reveal">("intro");
  const [show, setShow] = useState(true);
  const fired = useRef(false);
  const timers = useRef<number[]>([]);
  const revealCb = useRef(onReveal);
  revealCb.current = onReveal;

  const reveal = useCallback((fast = false) => {
    if (fired.current) return;
    fired.current = true;
    if (fast) setSkipped(true);
    timers.current.forEach(clearTimeout);
    setPhase("reveal");
    revealCb.current();
    timers.current = [window.setTimeout(() => setShow(false), fast ? 0 : 40)];
  }, []);

  useEffect(() => {
    timers.current = [window.setTimeout(() => reveal(), reduce ? REDUCED_REVEAL : REVEAL_AT)];
    const key = (e: KeyboardEvent) => { if (["Escape", "Enter", " "].includes(e.key)) { e.preventDefault(); reveal(true); } };
    window.addEventListener("keydown", key);
    return () => { timers.current.forEach(clearTimeout); window.removeEventListener("keydown", key); };
  }, [reveal, reduce]);

  const first = (name || "").trim().split(/\s+/)[0];
  const greet = entrance.kind === "login" ? `Welcome back${first ? `, ${first}` : ""}` : `Welcome${first ? `, ${first}` : ""}`;
  const [skipped, setSkipped] = useState(false);
  const fadeOut = skipped ? 0.3 : reduce ? (REDUCED_DONE - REDUCED_REVEAL) / 1000 : (DONE_AT - REVEAL_AT) / 1000;

  return (
    <AnimatePresence onExitComplete={onDone}>
      {show && (
        <motion.div
          key="fv-entrance"
          role="status"
          aria-live="polite"
          aria-label={`${greet}. ${SUBLINE[audience]}`}
          onClick={() => reveal(true)}
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: fadeOut, ease: EASE } }}
          className="fixed inset-0 z-[300] grid cursor-pointer select-none place-items-center overflow-hidden bg-canvas"
        >
          {!reduce && (
            <>
              {/* aurora fields (static blur, animated transform/opacity only) */}
              <motion.div aria-hidden initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 1.2, ease: EASE }}
                className="pointer-events-none absolute left-1/2 top-1/2 h-[70vmin] w-[70vmin] -translate-x-1/2 -translate-y-1/2 rounded-full blur-[90px]"
                style={{ background: "radial-gradient(closest-side, rgb(var(--g-a) / 0.55), rgb(var(--g-c) / 0.18) 60%, transparent)" }} />
              <div aria-hidden className="hairline-grid pointer-events-none absolute inset-0 opacity-70 [mask-image:radial-gradient(circle_at_50%_50%,black,transparent_60%)]" />
              {/* gradient rings expanding outward */}
              {[0, 0.18, 0.36].map((d, i) => (
                <motion.span key={i} aria-hidden
                  initial={{ scale: 0.35, opacity: 0 }} animate={{ scale: [0.35, 1.0, 2.4], opacity: [0, 0.85, 0] }}
                  transition={{ duration: 1.5, delay: d, ease: "easeOut", times: [0, 0.35, 1] }}
                  className="bg-aurora pointer-events-none absolute left-1/2 top-1/2 -ml-[110px] -mt-[110px] h-[220px] w-[220px] rounded-full will-change-transform [mask:radial-gradient(farthest-side,transparent_calc(100%-2px),#000_calc(100%-1.5px))]" />
              ))}
              {/* aurora sweep */}
              <motion.div aria-hidden initial={{ x: "-120%" }} animate={{ x: "120%" }} transition={{ duration: 1.25, delay: 0.15, ease: [0.65, 0, 0.35, 1] }}
                className="pointer-events-none absolute inset-y-0 left-0 w-full will-change-transform">
                <div className="h-full w-[45%] -skew-x-12 opacity-30 blur-2xl" style={{ background: "linear-gradient(90deg, transparent, rgb(var(--g-b) / 0.7), rgb(var(--g-c) / 0.6), transparent)" }} />
              </motion.div>
            </>
          )}

          <motion.div className="relative flex flex-col items-center px-6 text-center"
            animate={phase === "reveal" && !reduce ? { scale: 1.06, y: -8 } : { scale: 1, y: 0 }} transition={{ duration: 0.6, ease: EASE }}>
            {/* logo mark: glows and expands */}
            <motion.span aria-hidden className="relative grid place-items-center"
              initial={reduce ? false : { scale: 0.55, opacity: 0, rotate: -12 }} animate={{ scale: 1, opacity: 1, rotate: 0 }}
              transition={{ duration: 0.75, ease: EASE }}>
              <motion.span aria-hidden className="bg-aurora absolute h-24 w-24 rounded-[30%] blur-2xl"
                initial={reduce ? false : { opacity: 0, scale: 0.6 }} animate={{ opacity: [0, 0.95, 0.6], scale: [0.6, 1.5, 1.25] }} transition={{ duration: 1.3, ease: "easeOut" }} />
              <span className="bg-aurora relative grid h-[72px] w-[72px] place-items-center rounded-[30%] shadow-glow">
                <svg viewBox="0 0 24 24" width={44} height={44} fill="none" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
                  <motion.path d="M4 16.5l4.5-4.5 3.5 2.5L19.5 7" stroke="#fff" initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.7, delay: 0.25, ease: EASE }} />
                  <motion.circle cx="19.5" cy="7" r="2.3" fill="#FFC857" initial={reduce ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ duration: 0.35, delay: 0.85, type: "spring", stiffness: 500, damping: 18 }} />
                </svg>
              </span>
            </motion.span>

            <motion.p className="mt-7 font-display text-2xl font-semibold tracking-[-0.03em] text-fg sm:text-[32px]"
              initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.3, ease: EASE }}>
              {greet.split(", ")[0]}{first && <>, <span className="text-aurora">{first}</span></>}
            </motion.p>
            <motion.p className="mt-2 text-sm text-muted sm:text-base"
              initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.42, ease: EASE }}>
              {SUBLINE[audience]}
            </motion.p>

            {/* progress with shimmer */}
            <div className="relative mt-6 h-1 w-56 overflow-hidden rounded-full bg-fg/10 sm:w-64" aria-hidden>
              <motion.div className="bg-aurora absolute inset-y-0 left-0 w-full origin-left rounded-full"
                initial={{ scaleX: reduce ? 1 : 0 }} animate={{ scaleX: phase === "reveal" ? 1 : 0.92 }}
                transition={{ duration: phase === "reveal" ? 0.25 : 1.3, delay: phase === "reveal" ? 0 : 0.2, ease: [0.4, 0, 0.2, 1] }} />
              {!reduce && <div className="absolute inset-0 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-white/60 to-transparent" />}
            </div>
            {!reduce && (
              <motion.p className="mt-5 text-2xs uppercase tracking-[0.14em] text-subtle" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.7 }}>
                <span className="sm:hidden">Tap to skip</span><span className="hidden sm:inline">Click or press Esc to skip</span>
              </motion.p>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
