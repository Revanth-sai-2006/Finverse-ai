"use client";
import { AnimatePresence, motion } from "framer-motion";
import { Flame, Lightbulb, Loader2, RotateCcw, ShieldAlert, SlidersHorizontal, TrendingDown, TrendingUp, Zap } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Explain } from "@/components/audience/Explain";
import { ChartCaption, LightBadge } from "@/components/audience/bits";
import { StressTable } from "@/components/exec/ExecWidgets";
import { AnimatedNumber, ChartTooltip, LegendDot, axisProps, useChartPalette } from "@/components/ui/data-viz";
import { Badge, Button, Card, CardHeader, ErrorState, Page, PageHeader, Skeleton, Slider } from "@/components/ui/primitives";
import { api } from "@/lib/api";
import { loadExecBrief } from "@/lib/audience/brief";
import { useAudience } from "@/lib/audience/context";
import { PAGE } from "@/lib/audience/copy";
import { simCaption } from "@/lib/audience/narrative";
import { cn, inrAxis, inrCompact, inrWords } from "@/lib/format";
import { useAsync, useDebounced } from "@/lib/hooks";
import { PRESETS, SIM_DEFAULTS, baselineFor, vsDefaultBaseline } from "@/lib/scenarios";
import type { SimParams, SimResult } from "@/lib/types";

export default function WhatIfPage() {
  const a = useAudience();
  const p = useChartPalette();
  const [prm, setP] = useState<SimParams>(SIM_DEFAULTS);
  const [preset, setPreset] = useState<string | null>(null);
  const [res, setRes] = useState<SimResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const dp = useDebounced(prm, 140);
  const seq = useRef(0);
  const simple = a === "simple";
  const fmt = simple ? inrWords : inrCompact;

  useEffect(() => {
    const pr = new URLSearchParams(window.location.search).get("preset");
    const found = PRESETS.find((x) => x.id === pr);
    if (found) { setP({ ...SIM_DEFAULTS, ...found.p }); setPreset(found.id); }
  }, []);

  useEffect(() => {
    const id = ++seq.current;
    setBusy(true);
    Promise.all([api.simulate(dp), api.simulate(baselineFor(dp))]).then(([r, b]) => { if (id === seq.current) { setRes(vsDefaultBaseline(r, b)); setErr(null); } }).catch((e) => id === seq.current && setErr(String(e))).finally(() => { if (id === seq.current) setBusy(false); });
  }, [dp]);

  const set = <K extends keyof SimParams>(k: K, v: SimParams[K]) => { setPreset(null); setP((s) => ({ ...s, [k]: v })); };
  const chart = useMemo(() => res?.series.map((s) => ({ ...s, gap: [Math.min(s.baseline, s.scenario), Math.max(s.baseline, s.scenario)] })) ?? [], [res]);
  const better = (res?.delta ?? 0) >= 0;
  const flat = Math.abs(res?.delta ?? 0) < 1000;
  const scColor = flat ? p.brand : better ? p.pos : p.neg;
  const showLevers = !simple || advanced;
  const untouched = JSON.stringify(prm) === JSON.stringify(SIM_DEFAULTS);

  return (
    <Page>
      <PageHeader copy={PAGE.whatIf} actions={<Button variant="ghost" icon={<RotateCcw className="h-4 w-4" />} onClick={() => { setP(SIM_DEFAULTS); setPreset(null); }}>{simple ? "Start over" : "Reset"}</Button>} />

      {a === "executive" && <ExecStressSummary />}

      <div className={cn("mb-4 gap-2", simple ? "grid sm:grid-cols-2 xl:grid-cols-3" : "flex flex-wrap items-center")} role="group" aria-label="Scenario presets">
        {!simple && <span className="mr-1 text-xs font-medium text-subtle">Presets</span>}
        {PRESETS.map((x) => {
          const on = preset === x.id;
          return simple ? (
            <button key={x.id} aria-pressed={on} onClick={() => { setP({ ...SIM_DEFAULTS, ...x.p }); setPreset(x.id); }}
              className={cn("focus-ring flex items-center gap-3 rounded-xl border p-4 text-left transition-colors", on ? "border-brand bg-brand/[0.08] ring-1 ring-brand" : "border-line bg-surface hover:border-line-strong hover:bg-fg/[0.02]")}>
              <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-lg border", x.kind === "shock" ? "border-neg/25 text-neg" : "border-pos/25 text-pos")}><x.icon className="h-4 w-4" aria-hidden /></span>
              <span className="text-base font-medium text-fg">{x.simple}</span>
            </button>
          ) : (
            <button key={x.id} aria-pressed={on} onClick={() => { setP({ ...SIM_DEFAULTS, ...x.p }); setPreset(x.id); }}
              className={cn("focus-ring inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors", on ? "border-brand/50 bg-brand/10 text-fg" : "border-line bg-surface text-muted hover:border-line-strong hover:text-fg")}>
              <x.icon className="h-3.5 w-3.5" aria-hidden />{a === "executive" ? x.exec : x.label}
            </button>
          );
        })}
      </div>

      <div className={cn("grid gap-4", showLevers && "xl:grid-cols-[360px_1fr]")}>
        {showLevers && (
          <Card className="p-5 sm:p-6">
            <div className="mb-5 flex items-center gap-2"><SlidersHorizontal className="h-4 w-4 text-muted" aria-hidden /><h3 className="text-sm font-semibold text-fg">{simple ? "Fine-tune" : "Levers"}</h3></div>
            <div className="space-y-5">
              <Group title={simple ? "Your pay" : "Income"}>
                <Slider label={simple ? "Pay rise or cut" : "Salary hike (one-time)"} value={prm.salary_hike_pct} min={-50} max={100} onChange={(v) => set("salary_hike_pct", v)} format={(v) => `${v > 0 ? "+" : ""}${v}%`} />
                <Slider label={simple ? "Months without a job" : "Job loss duration"} value={prm.job_loss_months} min={0} max={18} onChange={(v) => set("job_loss_months", v)} format={(v) => (v ? `${v} months` : "None")} tone="neg" />
                {prm.job_loss_months > 0 && <Slider label={simple ? "Starting in" : "Job loss starts in"} value={prm.job_loss_start_month} min={1} max={60} onChange={(v) => set("job_loss_start_month", v)} format={(v) => `Month ${v}`} tone="neg" />}
              </Group>
              <Group title={simple ? "Spending & loans" : "Spending & debt"}>
                <Slider label={simple ? "New loan payment (EMI)" : "New EMI"} value={prm.new_emi} min={0} max={100000} step={500} onChange={(v) => set("new_emi", v)} format={(v) => (v ? `${fmt(v)}/mo` : "None")} tone="accent" help={<Explain term="emi" compact />} />
                {prm.new_emi > 0 && <Slider label="EMI tenure" value={prm.new_emi_months} min={6} max={240} step={6} onChange={(v) => set("new_emi_months", v)} format={(v) => `${v} months`} tone="accent" />}
                <Slider label={simple ? "Spend more or less each month" : "Lifestyle spending change"} value={prm.expense_change_pct} min={-40} max={60} onChange={(v) => set("expense_change_pct", v)} format={(v) => `${v > 0 ? "+" : ""}${v}%`} tone="accent" />
                <Slider label={simple ? "A one-time big expense" : "One-time expense"} value={prm.one_time_expense} min={0} max={3000000} step={10000} onChange={(v) => set("one_time_expense", v)} format={(v) => (v ? fmt(v) : "None")} tone="accent" />
              </Group>
              <Group title="Investing">
                <Slider label={simple ? "Change monthly investment" : "Change monthly SIP"} value={prm.sip_change} min={-30000} max={100000} step={1000} onChange={(v) => set("sip_change", v)} format={(v) => `${v >= 0 ? "+" : "−"}${fmt(Math.abs(v))}`} help={<Explain term="sip" compact />} />
                <Slider label={simple ? "Raise it every year by" : "Annual SIP step-up"} value={prm.sip_step_up_pct} min={0} max={25} onChange={(v) => set("sip_step_up_pct", v)} format={(v) => `${v}%`} help={<Explain term="step_up" compact />} />
              </Group>
              <Group title={simple ? "The world around you" : "Economy"}>
                <Slider label={simple ? "Rising prices" : "Inflation"} value={prm.inflation_pct} min={2} max={12} step={0.5} onChange={(v) => set("inflation_pct", v)} format={(v) => `${v}%`} tone="neg" help={<Explain term="inflation" compact />} />
                <Slider label={simple ? "Investment growth per year" : "Market return"} value={prm.market_return_pct} min={0} max={18} step={0.5} onChange={(v) => set("market_return_pct", v)} format={(v) => `${v}%`} help={<Explain term="expected_return" compact />} />
                <Slider label={simple ? "Look ahead" : "Horizon"} value={prm.years} min={1} max={30} onChange={(v) => set("years", v)} format={(v) => `${v} years`} />
              </Group>
            </div>
          </Card>
        )}

        <div className="min-w-0 space-y-4">
          {err ? <ErrorState message={err} /> : !res ? <Skeleton className="h-[480px] rounded-xl" /> : (
            <>
              {simple ? (
                untouched ? (
                <Card data-tour="hero" className="p-6 sm:p-8">
                  <p className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.025em] text-fg sm:text-4xl">Pick a situation above to see what happens.</p>
                  <p className="mt-3 text-lg text-muted">If nothing changes, you&apos;d have about <b className="num text-fg">{inrWords(res.baseline.final_net_worth)}</b> in {prm.years} years. Choose a “what if” and we&apos;ll compare it with this in plain words.</p>
                  <button onClick={() => setAdvanced(true)} className="link mt-5 text-sm">Or fine-tune the details yourself →</button>
                </Card>
                ) : (
                <Card data-tour="hero" className="p-6 sm:p-8">
                  <div className="flex flex-wrap items-center gap-2"><LightBadge light={Math.abs(res.delta) < 1000 ? "good" : better ? "good" : res.scenario.runway_breach_month ? "act" : "watch"} label={Math.abs(res.delta) < 1000 ? "No big change" : better ? "Good for you" : "Costs you"} /></div>
                  <p className={cn("mt-3 font-display text-2xl font-semibold tracking-[-0.025em] sm:text-3xl", Math.abs(res.delta) < 1000 ? "text-fg" : better ? "text-pos" : "text-neg")}>{simCaption(res, prm.years, "simple")}</p>
                  <p className="mt-3 text-lg text-muted">You&apos;d have about <b className="num text-fg">{inrWords(res.scenario.final_net_worth)}</b> in {prm.years} years, compared with <b className="num text-fg">{inrWords(res.baseline.final_net_worth)}</b> if nothing changes.</p>
                  <p className="mt-2 text-base text-muted">{res.scenario.runway_breach_month ? "Your savings wouldn't be enough to get through this on their own." : `Your savings would last about ${res.scenario.emergency_runway_months} months if your income stopped.`} <Explain term="runway" /></p>
                  {!advanced && <button onClick={() => setAdvanced(true)} className="link mt-5 text-sm">Fine-tune the details yourself →</button>}
                </Card>
                )
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
                  <Card className="p-5"><p className="label">{a === "executive" ? "Base case" : "Baseline"} · {prm.years}y</p><p className="fig-kpi mt-2 text-fg"><AnimatedNumber value={res.baseline.final_net_worth} format={inrCompact} duration={0.3} /></p><p className="mt-1 text-xs text-subtle">Net worth if nothing changes</p></Card>
                  <Card className="p-5"><p className="label">Scenario · {prm.years}y</p><p className={cn("fig-kpi mt-2", flat ? "text-fg" : better ? "text-pos" : "text-neg")}><AnimatedNumber value={res.scenario.final_net_worth} format={inrCompact} duration={0.3} /></p><p className="mt-1 text-xs text-subtle">Invested {inrCompact(res.scenario.total_invested)}</p></Card>
                  <Card className="col-span-2 p-5 sm:col-span-1"><p className="label">Δ vs baseline</p><p className={cn("fig-kpi mt-2 flex items-center gap-1.5", flat ? "text-fg" : better ? "text-pos" : "text-neg")}>{better ? <TrendingUp className="h-5 w-5" aria-hidden /> : <TrendingDown className="h-5 w-5" aria-hidden />}<AnimatedNumber value={res.delta} format={(v) => `${v >= 0 ? "+" : "−"}${inrCompact(Math.abs(v))}`} duration={0.3} /></p><p className="num mt-1 text-xs text-subtle">{res.delta_pct >= 0 ? "+" : ""}{res.delta_pct.toFixed(1)}%</p></Card>
                </div>
              )}

              <Card>
                <CardHeader title={simple ? "Your future: with and without this change" : "Baseline vs scenario"} subtitle={simple ? "Shaded area = the difference" : "Net worth over time · shaded = gap"} icon={<Zap className="h-4 w-4" />}
                  action={<div className="flex items-center gap-3"><LegendDot color={p.slate} label={simple ? "If nothing changes" : "Baseline"} dashed /><LegendDot color={scColor} label={simple ? "With this change" : "Scenario"} /><AnimatePresence>{busy && <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}><Loader2 className="h-4 w-4 animate-spin text-subtle" aria-label="Recalculating" /></motion.span>}</AnimatePresence></div>} />
                <div className="h-[320px] px-2 pt-3 sm:h-[360px] sm:px-4">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={chart} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                      <CartesianGrid vertical={false} />
                      <XAxis dataKey="year" type="number" domain={[0, prm.years]} {...axisProps(p)} tickFormatter={(v) => `Y${Math.round(v)}`} tickCount={Math.min(prm.years + 1, 11)} />
                      <YAxis tickFormatter={inrAxis} {...axisProps(p)} width={52} />
                      <Tooltip content={<ChartTooltip labelFormatter={(l) => `Year ${Number(l).toFixed(1)}`} formatter={(v) => fmt(v)} />} />
                      <Area dataKey="gap" name="Gap" stroke="none" fill={scColor} fillOpacity={0.12} isAnimationActive={false} />
                      <Line type="monotone" dataKey="baseline" name={simple ? "If nothing changes" : "Baseline"} stroke={p.slate} strokeWidth={1.8} strokeDasharray="5 4" dot={false} animationDuration={300} />
                      <Line type="monotone" dataKey="scenario" name={simple ? "With this change" : "Scenario"} stroke={scColor} strokeWidth={2.4} dot={false} activeDot={{ r: 4, strokeWidth: 0 }} animationDuration={300} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
                <ChartCaption>{simCaption(res, prm.years, a)}</ChartCaption>
              </Card>

              {!simple && (
                <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
                  <Card>
                    <CardHeader title="What this means" subtitle="Generated from the simulation" icon={<Lightbulb className="h-4 w-4" />} />
                    <ul className="mt-2 divide-y divide-line border-t border-line">
                      {res.insights.map((t) => <li key={t} className="flex gap-2.5 px-5 py-3 text-sm sm:px-6 leading-relaxed text-muted"><span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-accent" />{t}</li>)}
                    </ul>
                  </Card>
                  <Card>
                    <CardHeader title="Stress indicators" icon={<Flame className="h-4 w-4" />} action={<Explain term="runway" />} />
                    <dl className="mt-2 divide-y divide-line border-t border-line text-sm">
                      <Row k="Emergency runway" v={`${res.scenario.emergency_runway_months} months`} tone={res.scenario.emergency_runway_months >= 6 ? "pos" : "warn"} />
                      <Row k="Savings exhausted" v={res.scenario.runway_breach_month ? `Month ${res.scenario.runway_breach_month}` : "Never"} tone={res.scenario.runway_breach_month ? "neg" : "pos"} />
                      <Row k="SIP paused" v={`${res.scenario.sip_paused_months} months`} tone={res.scenario.sip_paused_months ? "warn" : "pos"} />
                      <Row k="Loan interest paid" v={inrCompact(res.scenario.interest_paid)} tone="neutral" />
                      <Row k="Final investments" v={inrCompact(res.scenario.final_investments)} tone="neutral" />
                    </dl>
                  </Card>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </Page>
  );
}

function ExecStressSummary() {
  const { data: b } = useAsync(loadExecBrief, []);
  return (
    <Card className="mb-4">
      <CardHeader title="Standard stress tests" subtitle="10-year outcome vs base case · auto-run" icon={<ShieldAlert className="h-4 w-4" />} action={<Explain term="stress_test" />} />
      {b ? <StressTable b={b} /> : <div className="p-5"><Skeleton className="h-28" /></div>}
    </Card>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return <fieldset><legend className="label mb-3">{title}</legend><div className="space-y-4">{children}</div></fieldset>;
}
function Row({ k, v, tone }: { k: string; v: string; tone: "pos" | "warn" | "neg" | "neutral" }) {
  return <div className="flex items-center justify-between px-5 py-2.5"><dt className="text-muted">{k}</dt><dd><Badge tone={tone}>{v}</Badge></dd></div>;
}
