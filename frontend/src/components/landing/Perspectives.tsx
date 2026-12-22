"use client";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, BarChart3, Briefcase, Smile } from "lucide-react";
import { useState } from "react";
import { Area, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Audience } from "@/lib/audience/context";
import { cn, inrAxis, inrCompact } from "@/lib/format";
import { EASE_OUT, Reveal, SectionHeading, useLandingPalette } from "./Motion";
import { HEALTH_INDEX, HERO_END, HERO_SERIES, INDICATORS, niceAxis, SAMPLE, SAVINGS, SAVINGS_RATE } from "./data";

const MODES: { id: Audience; label: string; icon: typeof Smile; who: string; blurb: string }[] = [
  { id: "simple", label: "Simple", icon: Smile, who: "For everyone", blurb: "Plain-English sentences, traffic-light status, one list of what to do next." },
  { id: "analyst", label: "Analyst", icon: BarChart3, who: "For analysts", blurb: "Metrics tables, percentile bands, factor-level detail and exports." },
  { id: "executive", label: "Executive", icon: Briefcase, who: "For decision-makers", blurb: "Three numbers, the top risks and the three actions that matter most." },
];

export function Perspectives({ onDemo, busy }: { onDemo: (a: Audience) => void; busy: Audience | "any" | null }) {
  const [mode, setMode] = useState<Audience>("simple");
  const reduce = useReducedMotion();
  const m = MODES.find((x) => x.id === mode)!;
  return (
    <section id="product" aria-labelledby="persp-title" className="relative scroll-mt-20 py-20 sm:py-28">
      <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
        <SectionHeading align="center" eyebrow="Multiple perspectives" title={<span id="persp-title">The same numbers, told three ways.</span>}
          lede="finVerse rewrites every screen for the person reading it. Switch the view below: the data stays identical, the depth and language change." />

        <Reveal delay={0.1} className="mt-12 flex justify-center">
          <div role="tablist" aria-label="Choose a perspective" className="inline-flex rounded-xl border border-line bg-surface/70 p-1">
            {MODES.map((x) => (
              <button key={x.id} role="tab" type="button" id={`persp-tab-${x.id}`} aria-selected={mode === x.id} aria-controls="persp-panel" onClick={() => setMode(x.id)}
                className={cn("focus-ring relative flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors sm:px-5", mode === x.id ? "text-fg" : "text-subtle hover:text-fg")}>
                {mode === x.id && <motion.span layoutId="persp-pill" className="absolute inset-0 rounded-lg bg-raised ring-1 ring-inset ring-line-strong" transition={{ type: "spring", stiffness: 450, damping: 38 }} />}
                <x.icon className="relative h-4 w-4" aria-hidden /><span className="relative">{x.label}</span>
              </button>
            ))}
          </div>
        </Reveal>

        <Reveal delay={0.15} className="mt-8">
          <div className="lv-frame">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5 sm:px-6">
              <p className="text-sm text-muted"><span className="font-semibold text-fg">{m.label} view</span> · {m.who} · <span className="hidden sm:inline">{m.blurb}</span></p>
              <span className="lv-chip">Sample data</span>
            </div>
            <div id="persp-panel" role="tabpanel" aria-labelledby={`persp-tab-${mode}`} className="min-h-[400px] p-5 sm:p-7">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={mode} initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? undefined : { opacity: 0, y: -6 }} transition={{ duration: 0.35, ease: EASE_OUT }}>
                  {mode === "simple" ? <SimpleView /> : mode === "analyst" ? <AnalystView /> : <ExecView />}
                </motion.div>
              </AnimatePresence>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-4 sm:px-6">
              <p className="text-xs text-subtle">You can switch views any time inside the app.</p>
              <button type="button" onClick={() => onDemo(mode)} disabled={busy !== null} className="lv-btn-primary focus-ring h-10 px-4 text-sm disabled:opacity-70">
                {busy === mode ? "Opening…" : `Preview the ${m.label} view`} <ArrowRight className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

function SimpleView() {
  const rows = [
    { tone: "pos", t: `You keep ₹${Math.round(SAVINGS_RATE * 100)} of every ₹100 you earn.`, d: "That’s good. ₹30 would be great, and you’re close." },
    { tone: "warn", t: "Your safety money would last about 4 months.", d: "Aim for 6 months, in case work stops for a while." },
    { tone: "pos", t: "Your loan payments are small.", d: "Only ₹9 of every ₹100 goes to EMIs, so you have room to breathe." },
    { tone: "warn", t: "Eating out has crept up lately.", d: "About ₹3,400 more a month than in the spring." },
  ];
  return (
    <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
      <div>
        <p className="font-display text-[28px] font-semibold leading-tight tracking-[-0.03em] text-fg sm:text-[34px]">You’re in good shape, with two things to tidy up.</p>
        <ul className="mt-6 space-y-4">
          {rows.map((r) => (
            <li key={r.t} className="flex gap-3">
              <span className={cn("mt-2 h-2 w-2 shrink-0 rounded-full", r.tone === "pos" ? "bg-pos" : "bg-warn")} aria-hidden />
              <div><p className="text-md font-medium text-fg">{r.t}</p><p className="text-sm text-muted">{r.d}</p></div>
            </li>
          ))}
        </ul>
      </div>
      <div className="self-start rounded-xl border border-line bg-canvas/50 p-5">
        <p className="text-sm font-semibold text-fg">What should I do next?</p>
        <ol className="mt-4 space-y-3">
          {["Put ₹15,000 a month into your safety fund", "Keep eating out under ₹11,500 a month", "Raise your SIP a little each year"].map((t, i) => (
            <li key={t} className="flex items-start gap-3 text-sm text-fg"><span className="num grid h-6 w-6 shrink-0 place-items-center rounded-full border border-brand/30 text-2xs font-semibold text-brand">{i + 1}</span><span className="pt-0.5">{t}</span></li>
          ))}
        </ol>
      </div>
    </div>
  );
}

function AnalystView() {
  const p = useLandingPalette();
  const data = HERO_SERIES.slice(12);
  const metrics: [string, string, string, string][] = [
    ["Savings rate (3M)", `${(SAVINGS_RATE * 100).toFixed(1)}%`, "≥ 30%", "−0.8 pts MoM"],
    ["Emergency runway", `${(SAMPLE.liquid / SAMPLE.essentials).toFixed(1)} mo`, "≥ 6 mo", "+0.3 mo MoM"],
    ["Debt-to-income", `${((SAMPLE.emi / SAMPLE.income) * 100).toFixed(1)}%`, "≤ 15%", "flat"],
    ["Investment ratio", `${((SAMPLE.invest / SAMPLE.income) * 100).toFixed(1)}%`, "≥ 20%", "−1.4 pts YoY"],
    ["Spend volatility (CV)", `${(SAMPLE.volatility * 100).toFixed(1)}%`, "≤ 10%", "+2.1 pts YoY"],
    ["Health index", `${HEALTH_INDEX}/100`, "—", `${INDICATORS.length} factors`],
  ];
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_1.15fr]">
      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full min-w-[420px] text-left text-xs">
          <thead className="border-b border-line bg-fg/[0.03] text-subtle"><tr><th scope="col" className="px-3 py-2.5 font-semibold">Metric</th><th scope="col" className="px-3 py-2.5 text-right font-semibold">Value</th><th scope="col" className="px-3 py-2.5 text-right font-semibold">Target</th><th scope="col" className="px-3 py-2.5 text-right font-semibold">Change</th></tr></thead>
          <tbody className="divide-y divide-line">
            {metrics.map(([k, v, t, c]) => (
              <tr key={k}><th scope="row" className="px-3 py-2.5 font-medium text-muted">{k}</th><td className="num px-3 py-2.5 text-right font-semibold text-fg">{v}</td><td className="num px-3 py-2.5 text-right text-subtle">{t}</td><td className="num px-3 py-2.5 text-right text-muted">{c}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="rounded-xl border border-line p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-xs font-semibold text-fg">Net worth · 12M actual + 36M forecast</p>
          <p className="num text-2xs text-subtle">P10 {inrCompact(HERO_END.band![0], 1)} · P50 {inrCompact(HERO_END.p50!, 1)} · P90 {inrCompact(HERO_END.band![1], 1)}</p>
        </div>
        <div className="mt-3 h-[230px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 6, right: 4, bottom: 0, left: -8 }}>
              <XAxis dataKey="m" tickLine={false} axisLine={false} interval={11} tickMargin={8} />
              <YAxis tickLine={false} axisLine={false} tickFormatter={inrAxis} width={44} {...niceAxis(data)} />
              <Tooltip formatter={(v: number | number[]) => (Array.isArray(v) ? `${inrCompact(v[0], 1)} – ${inrCompact(v[1], 1)}` : inrCompact(v, 1))} contentStyle={{ background: "rgb(var(--c-raised))", border: "1px solid rgb(var(--c-line) / 0.14)", borderRadius: 10, fontSize: 12 }} labelStyle={{ color: "rgb(var(--c-muted))" }} />
              <Area dataKey="band" name="P10–P90" stroke="none" fill={p.accent} fillOpacity={0.14} animationDuration={900} />
              <Line dataKey="actual" name="Actual" stroke={p.brand} strokeWidth={2} dot={false} animationDuration={900} />
              <Line dataKey="p50" name="P50" stroke={p.accent} strokeWidth={2} strokeDasharray="5 5" dot={false} animationDuration={900} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <p className="mt-2 text-2xs text-subtle">Band: illustrative P10–P90 widening with √t · median at {9}% annual return · contributions {inrCompact(SAVINGS, 1)}/mo</p>
      </div>
    </div>
  );
}

function ExecView() {
  const kpis = [
    ["Net worth today", inrCompact(SAMPLE.netWorth, 1), "+35.8% over 24 months"],
    ["Projected, 3 years", inrCompact(HERO_END.p50!, 1), `range ${inrCompact(HERO_END.band![0], 1)} – ${inrCompact(HERO_END.band![1], 1)}`],
    ["Monthly surplus", inrCompact(SAVINGS, 1), `${(SAVINGS_RATE * 100).toFixed(1)}% of income`],
  ];
  return (
    <div className="space-y-5">
      <div className="grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-3">
        {kpis.map(([l, v, d]) => (
          <div key={l} className="bg-canvas p-5"><p className="text-xs text-muted">{l}</p><p className="num mt-1.5 font-display text-[34px] font-semibold leading-none tracking-[-0.04em] text-fg">{v}</p><p className="mt-2 text-2xs text-subtle">{d}</p></div>
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-line p-5">
          <p className="text-sm font-semibold text-fg">Top risks</p>
          <ul className="mt-3 space-y-3 text-sm">
            {[["Liquidity", "Runway of 4.2 months; a 6-month income gap would require selling investments."], ["Spending drift", "Discretionary spend +31% in a quarter, eroding the savings rate."], ["Concentration", "Projection relies on one salary income; no second income modelled."]].map(([k, v]) => (
              <li key={k} className="flex gap-3"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-warn" aria-hidden /><p><span className="font-medium text-fg">{k}. </span><span className="text-muted">{v}</span></p></li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl border border-line p-5">
          <p className="text-sm font-semibold text-fg">Top 3 actions <span className="font-normal text-subtle">· ranked by 10-year impact</span></p>
          <ol className="mt-3 divide-y divide-line">
            {[["10% annual SIP step-up", "≈ +₹24 L"], ["Cap dining at ₹11.5K, invest the difference", "≈ +₹5.5 L"], ["Build runway to 6 months", "risk reduction"]].map(([t, v], i) => (
              <li key={t} className="flex items-center gap-3 py-2.5"><span className="num w-5 font-display text-lg font-semibold text-brand">{i + 1}</span><span className="flex-1 text-sm text-fg">{t}</span><span className="num shrink-0 text-sm font-semibold text-fg">{v}</span></li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}
