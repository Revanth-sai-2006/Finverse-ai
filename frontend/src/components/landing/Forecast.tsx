"use client";
import { useReducedMotion } from "framer-motion";
import { Briefcase, Home } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { Area, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { cn, inrAxis, inrCompact } from "@/lib/format";
import { CountUp, Reveal, SectionHeading, useLandingPalette, WhenVisible } from "./Motion";
import { BREAK_START_YEAR, HOME_COST, HOME_YEAR, project } from "./data";

const START = 500000;
/** Evenly spaced ticks at a 1 / 2 / 5 × 10^k step. */
function niceTicks(max: number): number[] {
  const raw = Math.max(max, 1) / 4;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, k) => k * step);
}
const fmtL = (n: number) => inrCompact(n, n >= 1e7 ? 2 : 1);

function ScenarioTooltip({ active, payload }: { active?: boolean; payload?: { payload: { label: string; value: number; contributed: number; year: number } }[] }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="lv-tooltip">
      <p className="mb-1 text-muted">{d.year === 0 ? "Today" : `Year ${d.year}`}</p>
      <p className="num font-semibold text-fg">Projected {fmtL(d.value)}</p>
      <p className="num text-muted">Net contributions {fmtL(d.contributed)}</p>
    </div>
  );
}

export function Forecast() {
  const p = useLandingPalette();
  const reduce = useReducedMotion();
  const [monthly, setMonthly] = useState(25000);
  const [ret, setRet] = useState(10);
  const [years, setYears] = useState(15);
  const [careerBreak, setBreak] = useState(false);
  const [home, setHome] = useState(false);

  const r = useMemo(() => project({ start: START, monthly, ret, years, careerBreak, home }), [monthly, ret, years, careerBreak, home]);
  const base = useMemo(() => project({ start: START, monthly, ret, years, careerBreak: false, home: false }), [monthly, ret, years]);
  const delta = r.final - base.final;
  const ticks = useMemo(() => niceTicks(Math.max(...r.points.map((x) => Math.max(x.value, x.contributed)))), [r.points]);
  const multiple = r.contributed > 0 ? r.final / r.contributed : 0;

  return (
    <section id="forecasting" aria-labelledby="forecast-title" className="relative scroll-mt-20 border-y border-line bg-surface/40 py-20 sm:py-28">
      <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
        <SectionHeading eyebrow="Forecast your future" title={<span id="forecast-title">Move a slider. Watch the next 30 years respond.</span>}
          lede="A transparent compound-growth projection, computed right here in your browser. Change the inputs and every number below is recalculated." />

        <Reveal delay={0.1} className="mt-14">
          <div className="lv-frame grid lg:grid-cols-[360px_1fr]">
            {/* controls */}
            <div className="border-b border-line p-5 sm:p-7 lg:border-b-0 lg:border-r">
              <p className="text-xs font-semibold uppercase tracking-[0.1em] text-subtle">Your inputs</p>
              <div className="mt-6 space-y-7">
                <Range label="Monthly savings" value={monthly} min={5000} max={150000} step={2500} onChange={setMonthly} format={(v) => `₹${v.toLocaleString("en-IN")}`} />
                <Range label="Expected annual return" value={ret} min={4} max={14} step={0.5} onChange={setRet} format={(v) => `${v.toFixed(1)}%`} hint="Debt funds ≈ 6–7%, diversified equity has historically been higher but volatile" />
                <Range label="Time horizon" value={years} min={5} max={30} step={1} onChange={setYears} format={(v) => `${v} years`} />
              </div>
              <fieldset className="mt-8">
                <legend className="text-xs font-semibold uppercase tracking-[0.1em] text-subtle">Life events</legend>
                <div className="mt-3 space-y-2">
                  <Toggle on={careerBreak} set={setBreak} icon={<Briefcase className="h-4 w-4" aria-hidden />} title="Career break" desc={`No contributions for 12 months, starting year ${BREAK_START_YEAR}`} />
                  <Toggle on={home} set={setHome} disabled={years < HOME_YEAR} icon={<Home className="h-4 w-4" aria-hidden />} title="Home purchase" desc={`${inrCompact(HOME_COST, 0)} down payment at end of year ${HOME_YEAR}`} />
                </div>
              </fieldset>
            </div>

            {/* output */}
            <div className="min-w-0 p-5 sm:p-7">
              <div className="flex flex-wrap items-end justify-between gap-6">
                <div aria-live="polite">
                  <p className="text-sm text-muted">Projected value in {years} years</p>
                  <p className="mt-1 font-display text-[44px] font-semibold leading-none tracking-[-0.045em] text-fg sm:text-[56px]">
                    <CountUp value={r.final} format={fmtL} />
                  </p>
                  {(careerBreak || home) && (
                    <p className="mt-2 text-xs text-muted">
                      <span className={cn("num font-semibold", delta < 0 ? "text-neg" : "text-pos")}>{delta < 0 ? "−" : "+"}{fmtL(Math.abs(delta))}</span> vs. no life events
                    </p>
                  )}
                  {r.shortfall > 0 && (
                    <p className="mt-1 text-xs text-warn">Only {fmtL(HOME_COST - r.shortfall)} saved by year {HOME_YEAR}: {fmtL(r.shortfall)} short of the down payment.</p>
                  )}
                </div>
                <dl className="grid grid-cols-3 gap-6 text-sm">
                  <div><dt className="text-2xs text-subtle">Net contributions</dt><dd className="num mt-0.5 font-semibold text-fg">{fmtL(r.contributed)}</dd></div>
                  <div><dt className="text-2xs text-subtle">Growth</dt><dd className="num mt-0.5 font-semibold text-accent">{fmtL(Math.max(r.growth, 0))}</dd></div>
                  <div><dt className="text-2xs text-subtle">Multiple</dt><dd className="num mt-0.5 font-semibold text-fg">{r.contributed > 0 ? `${multiple.toFixed(2)}×` : "—"}</dd></div>
                </dl>
              </div>

              <WhenVisible className="mt-6 h-[260px] sm:h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={r.points} margin={{ top: 8, right: 8, bottom: 0, left: -6 }}>
                    <defs>
                      <linearGradient id="fc-val" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor={p.brand} stopOpacity={0.35} /><stop offset="100%" stopColor={p.brand} stopOpacity={0} /></linearGradient>
                    </defs>
                    <XAxis dataKey="year" tickLine={false} axisLine={false} tickFormatter={(y) => (y === 0 ? "Now" : `Y${y}`)} interval="preserveStartEnd" minTickGap={24} tickMargin={8} />
                    <YAxis tickLine={false} axisLine={false} tickFormatter={inrAxis} width={48} ticks={ticks} domain={[Math.min(0, ...r.points.map((x) => x.contributed)), ticks[ticks.length - 1]]} />
                    <Tooltip content={<ScenarioTooltip />} cursor={{ stroke: p.grid }} />
                    {careerBreak && years >= BREAK_START_YEAR && <ReferenceLine x={BREAK_START_YEAR} stroke={p.warn} strokeDasharray="3 3" label={{ value: "Break", position: "insideTopLeft", fill: p.warn, fontSize: 10 }} />}
                    {home && years >= HOME_YEAR && <ReferenceLine x={HOME_YEAR} stroke={p.neg} strokeDasharray="3 3" label={{ value: "Home", position: "insideTopLeft", fill: p.neg, fontSize: 10 }} />}
                    <Area type="monotone" dataKey="value" name="Projected value" stroke={p.brand} strokeWidth={2.4} fill="url(#fc-val)" isAnimationActive={!reduce} animationDuration={700} />
                    <Line type="monotone" dataKey="contributed" name="Net contributions" stroke={p.accent} strokeWidth={1.6} strokeDasharray="4 4" dot={false} isAnimationActive={!reduce} animationDuration={700} />
                  </ComposedChart>
                </ResponsiveContainer>
              </WhenVisible>
              <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-2xs text-muted">
                <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 rounded" style={{ background: p.brand }} />Projected value</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4" style={{ background: `repeating-linear-gradient(90deg, ${p.accent} 0 4px, transparent 4px 7px)` }} />Net contributions</span>
              </div>

              {/* transparency */}
              <div className="mt-6 grid gap-4 rounded-xl border border-line bg-canvas/50 p-4 text-xs sm:grid-cols-[auto_1fr] sm:gap-6">
                <div>
                  <p className="font-semibold uppercase tracking-[0.1em] text-subtle">Formula</p>
                  <p className="mt-1.5 font-mono text-[12px] text-fg">FV = S·(1+i)<sup>n</sup> + C·((1+i)<sup>n</sup> − 1) / i</p>
                  <p className="mt-1 font-mono text-[11px] text-subtle">i = (1 + {ret.toFixed(1)}%)<sup>1/12</sup> − 1 · n = {years * 12} months</p>
                </div>
                <ul className="space-y-1 text-muted">
                  <li>Starts from <span className="num text-fg">{inrCompact(START, 0)}</span> already saved (S); contributions (C) added at each month end.</li>
                  <li>Assumes a constant <span className="num text-fg">{ret.toFixed(1)}%</span> annual return, compounded monthly. Real returns vary year to year.</li>
                  <li>Nominal rupees: inflation is not applied, and taxes, fees and salary growth are not modelled.</li>
                </ul>
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

function Range({ label, value, min, max, step, onChange, format, hint }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; format: (v: number) => string; hint?: string }) {
  const id = useId();
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium text-fg">{label}</label>
        <output htmlFor={id} className="num text-sm font-semibold text-fg">{format(value)}</output>
      </div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))}
        aria-valuetext={format(value)} className="lv-range mt-2" style={{ "--pct": `${pct}%` } as React.CSSProperties} />
      <div className="mt-1 flex justify-between text-2xs text-subtle"><span>{format(min)}</span><span>{format(max)}</span></div>
      {hint && <p className="mt-1.5 text-2xs leading-relaxed text-subtle">{hint}</p>}
    </div>
  );
}

function Toggle({ on, set, title, desc, icon, disabled }: { on: boolean; set: (v: boolean) => void; title: string; desc: string; icon: React.ReactNode; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on && !disabled} disabled={disabled} onClick={() => set(!on)}
      className={cn("focus-ring flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-45",
        on && !disabled ? "border-brand/40 bg-brand/[0.08]" : "border-line hover:border-line-strong hover:bg-fg/[0.02]")}>
      <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-lg", on && !disabled ? "bg-brand/15 text-brand" : "bg-fg/[0.05] text-muted")}>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-fg">{title}</span>
        <span className="block text-2xs text-subtle">{disabled ? `Needs a horizon of ${HOME_YEAR}+ years` : desc}</span>
      </span>
      <span aria-hidden className={cn("relative h-5 w-9 shrink-0 rounded-full transition-colors duration-200", on && !disabled ? "bg-brand" : "bg-fg/15")}>
        <span className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform duration-200", on && !disabled ? "translate-x-[18px]" : "translate-x-0.5")} />
      </span>
    </button>
  );
}
