"use client";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight, Sparkles, TrendingUp } from "lucide-react";
import { Area, Bar, BarChart, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { inrAxis, inrCompact } from "@/lib/format";
import { CountUp, EASE_OUT, useLandingPalette } from "./Motion";
import { FLOW, HEALTH_INDEX, HERO_END, HERO_RETURN, HERO_SERIES, niceAxis, SAMPLE, SAVINGS, SAVINGS_RATE } from "./data";

const fmtL = (n: number) => inrCompact(n, 1);
const panel = { hidden: { opacity: 0, y: 18 }, show: { opacity: 1, y: 0, transition: { duration: 0.7, ease: EASE_OUT } } };

const INSIGHTS = [
  { tone: "warn", t: "Dining & delivery is up 31% over the last 3 months", d: "≈ ₹40K a year at this pace" },
  { tone: "brand", t: "A 10% yearly SIP step-up adds about ₹24 L in 10 years", d: "assumes 10% return" },
  { tone: "pos", t: "EMIs are 9.1% of income, well inside the 15% target", d: "room to prepay or invest" },
] as const;

function NWTooltip({ active, payload, label }: { active?: boolean; payload?: { payload: { actual?: number; p50?: number; band?: [number, number] } }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="lv-tooltip">
      <p className="mb-1 text-muted">{label}</p>
      {d.actual !== undefined ? <p className="num font-semibold text-fg">Actual {fmtL(d.actual)}</p> : null}
      {d.p50 !== undefined && d.actual === undefined ? (
        <>
          <p className="num font-semibold text-fg">Forecast {fmtL(d.p50)}</p>
          {d.band && <p className="num text-muted">P10–P90 {fmtL(d.band[0])} – {fmtL(d.band[1])}</p>}
        </>
      ) : null}
    </div>
  );
}

export function CommandCenter() {
  const p = useLandingPalette();
  const reduce = useReducedMotion();
  const gain = HERO_END.p50! - SAMPLE.netWorth;
  const [lo, hi] = HERO_END.band!;
  const spread = ((hi - lo) / 2 / HERO_END.p50!) * 100;
  const R = 26, C = 2 * Math.PI * R;

  return (
    <motion.div variants={{ hidden: {}, show: { transition: { staggerChildren: 0.09, delayChildren: 0.45 } } }} initial="hidden" animate="show"
      className="lv-frame relative" role="group" aria-label="Sample financial command center">
      {/* frame chrome */}
      <motion.div variants={panel} className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2.5">
          <span className="flex gap-1" aria-hidden><span className="h-2 w-2 rounded-full bg-fg/15" /><span className="h-2 w-2 rounded-full bg-fg/15" /><span className="h-2 w-2 rounded-full bg-fg/15" /></span>
          <p className="text-xs font-medium text-muted"><span className="text-fg">Command center</span> · Sharma household</p>
        </div>
        <span className="lv-chip"><span className="h-1.5 w-1.5 rounded-full bg-warn" aria-hidden />Sample data</span>
      </motion.div>

      <div className="grid gap-3 p-3 sm:gap-4 sm:p-4 lg:grid-cols-12">
        {/* projected net worth */}
        <motion.section variants={panel} className="lv-tile flex flex-col lg:col-span-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-muted">Projected net worth · {HERO_END.m}</p>
              <p className="mt-1.5 font-display text-[34px] font-semibold leading-none tracking-[-0.04em] text-fg sm:text-[42px]">
                <CountUp value={HERO_END.p50!} format={(n) => inrCompact(n, 1)} duration={1.6} delay={0.5} immediate />
              </p>
              <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                <span className="num inline-flex items-center gap-1 font-semibold text-pos"><TrendingUp className="h-3.5 w-3.5" aria-hidden />+{fmtL(gain)}</span>
                <span>from {fmtL(SAMPLE.netWorth)} today</span>
              </p>
            </div>
            <dl className="grid grid-cols-2 gap-x-5 gap-y-1 text-right text-xs">
              <dt className="text-subtle">P10</dt><dd className="num font-medium text-fg">{fmtL(lo)}</dd>
              <dt className="text-subtle">P90</dt><dd className="num font-medium text-fg">{fmtL(hi)}</dd>
            </dl>
          </div>
          <div className="mt-4 h-[200px] sm:h-[240px] lg:h-auto lg:min-h-[240px] lg:flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={HERO_SERIES} margin={{ top: 6, right: 4, bottom: 0, left: -8 }}>
                <defs>
                  <linearGradient id="hc-act" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor={p.brand} stopOpacity={0.28} /><stop offset="100%" stopColor={p.brand} stopOpacity={0} /></linearGradient>
                </defs>
                <XAxis dataKey="m" tickLine={false} axisLine={false} interval={11} tickMargin={8} />
                <YAxis tickLine={false} axisLine={false} tickFormatter={inrAxis} width={44} {...niceAxis(HERO_SERIES)} />
                <Tooltip content={<NWTooltip />} cursor={{ stroke: p.grid, strokeWidth: 1 }} />
                <Area dataKey="band" stroke="none" fill={p.accent} fillOpacity={0.13} isAnimationActive={!reduce} animationDuration={1400} animationBegin={500} name="P10–P90" />
                <Area dataKey="actual" stroke={p.brand} strokeWidth={2.2} fill="url(#hc-act)" isAnimationActive={!reduce} animationDuration={1300} animationBegin={300} name="Actual" dot={false} />
                <Line dataKey="p50" stroke={p.accent} strokeWidth={2} strokeDasharray="5 5" dot={false} isAnimationActive={!reduce} animationDuration={1400} animationBegin={700} name="Forecast" />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-2xs text-muted">
            <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 rounded" style={{ background: p.brand }} />Actual (24 mo)</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4" style={{ background: `repeating-linear-gradient(90deg, ${p.accent} 0 4px, transparent 4px 7px)` }} />Forecast (median)</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-sm" style={{ background: p.accent, opacity: 0.25 }} />P10–P90 range</span>
          </div>
        </motion.section>

        {/* right rail */}
        <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:col-span-4 lg:grid-cols-1">
          <motion.section variants={panel} className="lv-tile flex items-center gap-4">
            <div className="relative grid h-[68px] w-[68px] shrink-0 place-items-center">
              <svg width="68" height="68" className="-rotate-90" aria-hidden>
                <circle cx="34" cy="34" r={R} fill="none" stroke={p.track} strokeWidth="6" />
                <motion.circle cx="34" cy="34" r={R} fill="none" stroke={p.accent} strokeWidth="6" strokeLinecap="round" strokeDasharray={C}
                  initial={{ strokeDashoffset: C }} animate={{ strokeDashoffset: C * (1 - HEALTH_INDEX / 100) }} transition={{ duration: reduce ? 0 : 1.4, delay: 0.9, ease: EASE_OUT }} />
              </svg>
              <span className="num absolute font-display text-xl font-semibold text-fg">{HEALTH_INDEX}</span>
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted">Health index <span className="text-subtle">(finVerse model)</span></p>
              <p className="mt-1 text-md font-semibold text-fg">Good · {HEALTH_INDEX}/100</p>
              <p className="text-2xs text-subtle">Planning index, not a credit score</p>
            </div>
          </motion.section>

          <motion.section variants={panel} className="lv-tile">
            <div className="flex items-baseline justify-between">
              <p className="text-xs font-medium text-muted">Savings rate</p>
              <p className="num text-2xs text-subtle">target 30%</p>
            </div>
            <p className="mt-1 font-display text-2xl font-semibold tracking-[-0.03em] text-fg"><CountUp value={SAVINGS_RATE * 100} format={(n) => `${n.toFixed(1)}%`} delay={0.9} immediate /></p>
            <div className="relative mt-2.5 h-1.5 rounded-full" style={{ background: p.track }}>
              <motion.div className="absolute inset-y-0 left-0 rounded-full" style={{ background: `linear-gradient(90deg, ${p.brand}, ${p.accent})` }}
                initial={{ width: 0 }} animate={{ width: `${(SAVINGS_RATE / 0.4) * 100}%` }} transition={{ duration: reduce ? 0 : 1.2, delay: 1, ease: EASE_OUT }} />
              <span className="absolute -top-1 h-3.5 w-px bg-fg/50" style={{ left: `${(0.3 / 0.4) * 100}%` }} aria-hidden />
            </div>
            <p className="mt-2 text-2xs text-subtle"><span className="num">{inrCompact(SAVINGS, 1)}</span> saved a month</p>
          </motion.section>

          <motion.section variants={panel} className="lv-tile sm:col-span-2 lg:col-span-1">
            <div className="flex items-baseline justify-between">
              <p className="text-xs font-medium text-muted">Income vs expenditure</p>
              <p className="text-2xs text-subtle">₹ L · 6 mo</p>
            </div>
            <div className="mt-2 h-[96px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={FLOW} barGap={2} margin={{ top: 4, right: 0, bottom: 2, left: 0 }}>
                  <XAxis dataKey="m" tickLine={false} axisLine={false} tickMargin={4} height={20} interval={0} />
                  <Bar dataKey="inc" name="Income" fill={p.brand} radius={[3, 3, 0, 0]} isAnimationActive={!reduce} animationBegin={900} animationDuration={900} />
                  <Bar dataKey="exp" name="Expenditure" fill={p.accent} fillOpacity={0.55} radius={[3, 3, 0, 0]} isAnimationActive={!reduce} animationBegin={1000} animationDuration={900} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-1 flex gap-4 text-2xs text-muted">
              <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm" style={{ background: p.brand }} />Income</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm" style={{ background: p.accent, opacity: 0.6 }} />Expenditure</span>
            </div>
          </motion.section>
        </div>

        {/* AI insights */}
        <motion.section variants={panel} className="lv-tile lg:col-span-8">
          <div className="mb-1 flex items-center justify-between">
            <p className="flex items-center gap-1.5 text-xs font-medium text-muted"><Sparkles className="h-3.5 w-3.5 text-brand" aria-hidden />AI insights</p>
            <a href="#insights" className="focus-ring inline-flex items-center gap-0.5 rounded text-2xs font-medium text-brand hover:underline">How they’re built<ArrowUpRight className="h-3 w-3" aria-hidden /></a>
          </div>
          <ul className="divide-y divide-line">
            {INSIGHTS.map((x, i) => (
              <motion.li key={x.t} initial={reduce ? false : { opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 1.2 + i * 0.12, duration: 0.5, ease: EASE_OUT }}
                className="flex items-start gap-3 py-2.5">
                <span className={x.tone === "warn" ? "mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-warn" : x.tone === "pos" ? "mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-pos" : "mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand"} aria-hidden />
                <p className="min-w-0 flex-1 text-sm text-fg">{x.t}</p>
                <p className="hidden shrink-0 text-2xs text-subtle sm:block">{x.d}</p>
              </motion.li>
            ))}
          </ul>
        </motion.section>

        {/* forecast confidence */}
        <motion.section variants={panel} className="lv-tile lg:col-span-4">
          <p className="text-xs font-medium text-muted">Forecast confidence</p>
          <p className="mt-1 text-md font-semibold text-fg">Moderate</p>
          <div className="mt-3 flex gap-1" aria-hidden>
            {[0, 1, 2, 3, 4].map((i) => <span key={i} className="h-1.5 flex-1 rounded-full" style={{ background: i < 3 ? p.accent : p.track, opacity: i < 3 ? 0.4 + i * 0.25 : 1 }} />)}
          </div>
          <p className="mt-3 text-2xs leading-relaxed text-subtle">
            ±{spread.toFixed(0)}% range at 3 years · {HERO_RETURN}% assumed return · contributions of <span className="num">{inrCompact(SAVINGS, 1)}</span>/mo · 24 months of history
          </p>
        </motion.section>
      </div>
    </motion.div>
  );
}
