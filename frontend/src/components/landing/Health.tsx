"use client";
import { motion, useReducedMotion } from "framer-motion";
import { Info } from "lucide-react";
import { cn } from "@/lib/format";
import { EASE_OUT, Reveal, riseChild, SectionHeading, staggerParent, useLandingPalette } from "./Motion";
import { HEALTH_INDEX, INDICATORS } from "./data";

export function Health() {
  const p = useLandingPalette();
  const reduce = useReducedMotion();
  return (
    <section id="health" aria-labelledby="health-title" className="relative scroll-mt-20 py-20 sm:py-28">
      <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,380px)_1fr] lg:gap-16">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <SectionHeading eyebrow="Understand your financial health" title={<span id="health-title">Six indicators. One index that shows its work.</span>}
              lede="Each indicator is scored against a planning target and weighted. Every point in the index traces back to a habit you can change." />
            <Reveal delay={0.15} className="mt-10">
              <div className="lv-tile">
                <div className="flex items-end justify-between">
                  <div>
                    <p className="text-xs font-medium text-muted">Health index (finVerse model)</p>
                    <p className="mt-1 font-display text-5xl font-semibold tracking-[-0.04em] text-fg">{HEALTH_INDEX}<span className="text-xl text-subtle">/100</span></p>
                  </div>
                  <span className="lv-chip">Sample data</span>
                </div>
                {/* stacked weight bar: each segment = points earned out of that factor's weight */}
                <div className="mt-5 flex h-2.5 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={`Index made of ${INDICATORS.map((x) => `${x.label} ${Math.round(x.weight * 100 * x.sub)} of ${Math.round(x.weight * 100)}`).join(", ")}`}>
                  {INDICATORS.map((x, i) => (
                    <div key={x.key} className="relative h-full" style={{ width: `${x.weight * 100}%`, background: p.track }}>
                      <motion.div className="absolute inset-y-0 left-0" style={{ background: i % 2 ? p.accent : p.brand }}
                        initial={reduce ? false : { width: 0 }} whileInView={{ width: `${x.sub * 100}%` }} viewport={{ once: true }} transition={{ delay: 0.3 + i * 0.08, duration: 0.8, ease: EASE_OUT }} />
                    </div>
                  ))}
                </div>
                <p className="mt-4 flex gap-2 text-2xs leading-relaxed text-subtle">
                  <Info className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
                  A planning index built from your own numbers. It is not a credit score, is not reported to anyone, and has not been validated against lending outcomes.
                </p>
              </div>
            </Reveal>
          </div>

          <motion.ul variants={staggerParent} initial="hidden" whileInView="show" viewport={{ once: true, margin: "-80px" }} className="grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2">
            {INDICATORS.map((x) => {
              const pts = x.weight * 100 * x.sub;
              const good = x.sub >= 0.85, ok = x.sub >= 0.6;
              return (
                <motion.li key={x.key} variants={riseChild} className="group flex flex-col bg-canvas p-5 transition-colors duration-300 hover:bg-surface sm:p-6">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-md font-semibold text-fg">{x.label}</h3>
                    <span className={cn("num shrink-0 rounded-full border px-2 py-0.5 text-2xs font-semibold", good ? "border-pos/25 bg-pos/10 text-pos" : ok ? "border-warn/25 bg-warn/10 text-warn" : "border-neg/25 bg-neg/10 text-neg")}>
                      {pts.toFixed(1)} / {Math.round(x.weight * 100)} pts
                    </span>
                  </div>
                  <p className="mt-3 font-display text-3xl font-semibold tracking-[-0.03em] text-fg">{x.value}</p>
                  <div className="mt-3 h-1 rounded-full" style={{ background: p.track }}>
                    <motion.div className="h-full rounded-full" style={{ background: good ? p.pos : ok ? p.warn : p.neg }}
                      initial={reduce ? false : { width: 0 }} whileInView={{ width: `${x.sub * 100}%` }} viewport={{ once: true }} transition={{ duration: 0.9, delay: 0.2, ease: EASE_OUT }} />
                  </div>
                  <dl className="mt-4 space-y-2.5 text-xs">
                    <div><dt className="font-semibold uppercase tracking-[0.08em] text-subtle">Target</dt><dd className="mt-0.5 text-fg">{x.target}</dd></div>
                    <div><dt className="font-semibold uppercase tracking-[0.08em] text-subtle">Inputs</dt><dd className="mt-0.5 text-muted">{x.inputs}</dd></div>
                    <div><dt className="font-semibold uppercase tracking-[0.08em] text-subtle">Why it matters</dt><dd className="mt-0.5 text-muted">{x.why}</dd></div>
                  </dl>
                </motion.li>
              );
            })}
          </motion.ul>
        </div>
      </div>
    </section>
  );
}
