"use client";
import { BrainCircuit, CalendarClock, Download, Flag, Pause, Play, Target, TrendingUp } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Area, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Explain } from "@/components/audience/Explain";
import { ChartCaption, ViewNote } from "@/components/audience/bits";
import { DataTable } from "@/components/ui/DataTable";
import { AnimatedNumber, ChartLegend, ChartTooltip, InViewChart, axisProps, useChartAnim, useChartPalette, useSeriesToggle } from "@/components/ui/data-viz";
import { Badge, Button, Card, CardHeader, ErrorState, Page, PageHeader, PageSkeleton, Segmented, Slider } from "@/components/ui/primitives";
import { api } from "@/lib/api";
import { useAudience } from "@/lib/audience/context";
import { PAGE } from "@/lib/audience/copy";
import { forecastCaption } from "@/lib/audience/narrative";
import { cn, inr, inrAxis, inrCompact, inrWords } from "@/lib/format";
import { useAsync } from "@/lib/hooks";
import type { Forecast, Milestone } from "@/lib/types";

const TM_KEYS = ["actual", "p50", "band", "contributions", "expected"] as const;
const MS_ICON = { wealth: TrendingUp, goal: Target, fire: Flag };
const simpleMilestone = (m: Milestone) => (m.type === "fire" ? "Enough to stop working if you want (financial freedom)" : m.type === "goal" ? `Reach your goal: ${m.label}` : `${inrWords(m.amount)} in total`);

export default function TimeMachinePage() {
  const a = useAudience();
  const { data: res, loading, error, reload } = useAsync(() => Promise.all([api.forecast(30), api.dashboard().then((d) => d.net_worth_history).catch(() => [])]), []);
  const data = res?.[0];
  const history = res?.[1];
  const { hidden, toggle, isOn } = useSeriesToggle(TM_KEYS);
  const [year, setYear] = useState(10);
  const [real, setReal] = useState(false);
  const [playing, setPlaying] = useState(false);
  const p = useChartPalette();
  const anim = useChartAnim(1100);

  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => setYear((y) => { if (y >= 30) { setPlaying(false); return 30; } return y + 1; }), 380);
    return () => clearInterval(t);
  }, [playing]);

  const chart = useMemo(() => {
    if (!data) return [];
    const defl = (v: number, y: number) => (real ? v / 1.06 ** y : v);
    type Pt = { year: number; age?: number; actual?: number; p50?: number; band?: [number, number]; expected?: number; contributions?: number };
    const hist = (history ?? []).slice(-25, -1);
    const past: Pt[] = hist.map((h, i) => ({ year: +(-(hist.length - i) / 12).toFixed(3), actual: h.net_worth }));
    const s0 = data.start_net_worth;
    return [...past, { year: 0, age: data.years[0].age - 1, actual: s0, p50: s0, band: [s0, s0], expected: s0, contributions: s0 } as Pt,
      ...data.years.map((y): Pt => ({ year: y.year, age: y.age, p50: defl(y.p50, y.year), band: [defl(y.p10, y.year), defl(y.p90, y.year)], expected: defl(y.expected, y.year), contributions: defl(y.contributions, y.year) }))];
  }, [data, history, real]);

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading || !data) return <div><PageSkeleton /><p className="mt-3 text-center text-xs text-subtle">{a === "simple" ? "Imagining hundreds of possible futures…" : "Running forecast + Monte Carlo simulation…"}</p></div>;

  const sel = data.years[year - 1];
  const f = (v: number) => (real ? v / 1.06 ** year : v);
  const reached = data.milestones.filter((m) => m.year <= year);
  const next = data.milestones.find((m) => m.year > year);
  const fmt = a === "simple" ? inrWords : inrCompact;
  const simple = a === "simple";
  const exec = a === "executive";

  return (
    <Page>
      <PageHeader copy={PAGE.timeMachine} actions={<>
        {a === "analyst" && <Badge tone={data.method === "lstm" ? "brand" : "neutral"}><BrainCircuit className="h-3 w-3" />{data.model}</Badge>}
        <Segmented label="Rupee basis" layoutId="tm-real" value={real ? "real" : "nom"} onChange={(v) => setReal(v === "real")}
          options={simple ? [{ value: "nom", label: "Future prices" }, { value: "real", label: "Today's prices" }] : [{ value: "nom", label: "Nominal ₹" }, { value: "real", label: "Today's ₹" }]} />
        <Explain term="real_rupees" compact />
      </>} />

      <Card data-tour="hero" className="p-5 sm:p-8">
        <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr] lg:items-center">
          <div>
            <p className="label">{simple ? `In ${year} ${year === 1 ? "year" : "years"} (you'll be ${sel.age})` : `Year ${year} · age ${sel.age} · ${new Date().getFullYear() + year}`}</p>
            <p className="fig-hero mt-3 text-fg"><AnimatedNumber value={f(sel.p50)} format={fmt} duration={0.35} /></p>
            <p className="mt-3 flex flex-wrap items-center gap-x-2 text-sm text-muted sm:text-base">
              {simple ? <>Most likely amount. It could be anywhere from <b className="num text-fg">{fmt(f(sel.p10))}</b> to <b className="num text-fg">{fmt(f(sel.p90))}</b>.</> : <>{exec ? "Downside–upside" : "P10–P90"} <span className="num text-fg">{fmt(f(sel.p10))}</span> – <span className="num text-fg">{fmt(f(sel.p90))}</span><span className="text-subtle">·</span>contributed <span className="num text-fg">{fmt(f(sel.contributions))}</span></>}
              <Explain term="likely_range" compact={!simple} />
            </p>
            {next && <p className="mt-4 inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg border border-line bg-fg/[0.03] px-3 py-1.5 text-sm text-muted"><Flag className="h-3.5 w-3.5 text-accent" aria-hidden />{simple ? "Next: " : "Next milestone: "}<b className="text-fg">{simple ? simpleMilestone(next) : next.label}</b> in {(next.year - year).toFixed(1)} yrs</p>}
          </div>
          <div className="space-y-4">
            <Slider label={simple ? "Slide to a year" : "Horizon"} value={year} min={1} max={30} onChange={(v) => { setPlaying(false); setYear(v); }} format={(v) => (simple ? `${v} years from now` : `Year ${v}`)} />
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" size="sm" icon={playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />} onClick={() => { if (year >= 30) setYear(1); setPlaying((x) => !x); }}>{playing ? "Pause" : simple ? "Play the years" : "Play"}</Button>
              <Segmented label="Jump to year" layoutId="tm-jump" value={[5, 10, 20, 30].includes(year) ? year : 0} onChange={(v) => { setPlaying(false); if (v) setYear(v); }} options={[5, 10, 20, 30].map((y) => ({ value: y, label: `${y}y` }))} />
            </div>
          </div>
        </div>
      </Card>

      <div className="mt-4 grid items-start gap-4 xl:grid-cols-[1fr_340px]">
        <Card>
          <CardHeader title={simple ? "How your money could grow" : exec ? "Net worth: base, downside, upside" : "Projected net worth"} subtitle={simple ? "The shaded area is the likely range" : `${data.assumptions.paths} simulated paths · ${real ? "inflation-adjusted" : "nominal"}`} icon={<TrendingUp className="h-4 w-4" />} action={<Explain term={simple ? "monte_carlo" : "median"} compact />} />
          <div className="px-4 pt-2 sm:px-5">
            <ChartLegend hidden={hidden} onToggle={toggle} items={[
              ...(chart.some((c) => c.actual !== undefined && c.year < 0) ? [{ key: "actual" as const, label: simple ? "So far" : "Actual (24 mo)", color: p.brand, kind: "line" as const }] : []),
              { key: "p50", label: simple ? "Most likely" : exec ? "Base case" : "Median (P50)", color: p.brand, kind: "dashed" },
              { key: "band", label: simple ? "Likely range" : exec ? "Downside–upside" : "P10–P90 band", color: p.brand, kind: "band" },
              { key: "contributions", label: simple ? "Money you put in" : "Contributions", color: p.slate, kind: "dashed" },
              ...(a === "analyst" ? [{ key: "expected" as const, label: "Expected (mean)", color: p.accent, kind: "dashed" as const }] : []),
            ]} />
          </div>
          <div className="px-2 pb-2 pt-2 sm:px-4">
            <InViewChart height={simple ? 320 : 380}>
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chart} margin={{ top: 16, right: 12, left: 4, bottom: 0 }}>
                  <defs><linearGradient id="tmBand" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={p.brand} stopOpacity={0.34} /><stop offset="100%" stopColor={p.brand} stopOpacity={0.1} /></linearGradient></defs>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="year" type="number" domain={[chart[0]?.year ?? 0, 30]} ticks={[0, 5, 10, 15, 20, 25, 30]} {...axisProps(p)} tickFormatter={(v) => (v === 0 ? (simple ? "Now" : "Today") : simple ? `${v}y` : `Y${v}`)} />
                  <YAxis tickFormatter={inrAxis} {...axisProps(p)} width={52} />
                  <Tooltip content={<ChartTooltip labelFormatter={(l) => (Number(l) < 0 ? `${Math.round(Math.abs(Number(l)) * 12)} months ago` : Number(l) === 0 ? "Today" : `Year ${l}`)} formatter={(v) => fmt(v)}
                    footer={(r) => Array.isArray(r.band) && r.band[0] !== r.band[1] ? <span>{simple ? "Likely range" : "P10–P90"} <b className="num text-fg">{fmt(r.band[0])} – {fmt(r.band[1])}</b></span> : null} />} />
                  {isOn("band") && <Area type="monotone" dataKey="band" name={simple ? "Likely range" : "P10–P90"} stroke={p.brand} strokeOpacity={0.25} strokeWidth={1} fill="url(#tmBand)" {...anim} />}
                  {isOn("contributions") && <Line type="monotone" dataKey="contributions" name={simple ? "Money you put in" : "Contributions"} stroke={p.slate} strokeWidth={1.5} strokeDasharray="2 4" dot={false} {...anim} />}
                  {a === "analyst" && isOn("expected") && <Line type="monotone" dataKey="expected" name="Expected (mean)" stroke={p.accent} strokeWidth={1.5} strokeDasharray="6 4" dot={false} {...anim} />}
                  {isOn("actual") && <Line type="monotone" dataKey="actual" name={simple ? "So far" : "Actual"} stroke={p.brand} strokeWidth={2.4} dot={false} connectNulls={false} {...anim} />}
                  {isOn("p50") && <Line type="monotone" dataKey="p50" name={simple ? "Most likely" : exec ? "Base case" : "Median (P50)"} stroke={p.brand} strokeWidth={2.6} strokeDasharray="7 4" dot={false} activeDot={{ r: 5, strokeWidth: 0 }} {...anim} />}
                  <ReferenceLine x={0} stroke={p.axis} strokeOpacity={0.5} strokeDasharray="2 3" />
                  <ReferenceLine x={year} stroke={p.brand} strokeOpacity={0.5} strokeDasharray="2 3" />
                  <ReferenceDot x={year} y={f(sel.p50)} r={5} fill={p.brand} stroke={p.surface} strokeWidth={2} />
                </ComposedChart>
              </ResponsiveContainer>
            </InViewChart>
          </div>
          <ChartCaption>{forecastCaption(data, year, a, real)}</ChartCaption>
        </Card>

        <Card>
          <CardHeader title={simple ? "Milestones ahead" : "Milestones"} subtitle={`${reached.length} of ${data.milestones.length} reached by year ${year}`} icon={<CalendarClock className="h-4 w-4" />} />
          <ol className="mt-2 divide-y divide-line border-t border-line">
            {data.milestones.slice(0, 9).map((m) => {
              const on = m.year <= year;
              const Icon = MS_ICON[m.type];
              return (
                <li key={m.label + m.month} className={cn("flex items-center gap-3 px-5 py-3 transition-opacity duration-200", !on && "opacity-55")}>
                  <span className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-md border", on ? "border-pos/30 bg-pos/10 text-pos" : "border-line text-subtle")}><Icon className="h-3.5 w-3.5" aria-hidden /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-fg">{simple ? simpleMilestone(m) : m.label}</p>
                    <p className="num text-2xs text-subtle">{m.year < 1 ? `${m.month} months` : `${m.year} yrs`} · age {m.age}{!simple && ` · ${inrCompact(m.amount)}`}</p>
                  </div>
                  {on && <span className="sr-only">reached</span>}
                </li>
              );
            })}
          </ol>
        </Card>
      </div>

      {a === "analyst" && <AnalystExtras data={data} real={real} />}
      {exec && <ExecHorizon data={data} />}
      {simple && <ViewNote>These are estimates based on your saving and investing so far. The future can be better or worse. Switch to Analyst to see the model and assumptions.</ViewNote>}
    </Page>
  );
}

function ExecHorizon({ data }: { data: Forecast }) {
  return (
    <Card className="mt-4">
      <CardHeader title="Horizon summary" subtitle="Nominal ₹" />
      <div className="grid grid-cols-2 gap-3 p-5 pt-3 sm:grid-cols-4 sm:p-6 sm:pt-3">
        {[5, 10, 20, 30].map((y) => { const r = data.years[y - 1]; return (
          <div key={y} className="rounded-lg bg-fg/[0.03] px-4 py-3">
            <p className="label">{y} years · age {r.age}</p>
            <p className="fig-kpi mt-1 text-fg">{inrCompact(r.p50)}</p>
            <p className="num text-2xs text-subtle">{inrCompact(r.p10)} – {inrCompact(r.p90)}</p>
          </div>
        ); })}
      </div>
    </Card>
  );
}

function AnalystExtras({ data, real }: { data: Forecast; real: boolean }) {
  const p = useChartPalette();
  const anim = useChartAnim(900);
  const rows = data.years.map((y) => { const d = (v: number) => (real ? v / 1.06 ** y.year : v); return { ...y, p10: d(y.p10), p50: d(y.p50), p90: d(y.p90), expected: d(y.expected), contributions: d(y.contributions) }; });
  return (
    <>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Next 12 months: predicted savings" subtitle={data.method === "lstm" ? "LSTM monthly net flow incl. SIP; learned bonus / festival seasonality" : "Seasonal-trend prediction"} icon={<BrainCircuit className="h-4 w-4" />} />
          <div className="px-2 pt-3">
            <InViewChart height={260}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.near_term_flows.map((v, i) => { const d = new Date(); d.setMonth(d.getMonth() + i + 1); return { m: d.toLocaleDateString("en-IN", { month: "short" }), v }; })} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="m" {...axisProps(p)} />
                  <YAxis tickFormatter={inrAxis} {...axisProps(p)} width={44} />
                  <ReferenceLine y={0} stroke={p.axis} strokeOpacity={0.4} />
                  <Tooltip content={<ChartTooltip formatter={(v) => inr(v)} />} />
                  <Bar dataKey="v" name="Predicted net flow" radius={[3, 3, 0, 0]} maxBarSize={26} {...anim}>{data.near_term_flows.map((v, i) => <Cell key={i} fill={v >= 0 ? p.brand : p.neg} />)}</Bar>
                </BarChart>
              </ResponsiveContainer>
            </InViewChart>
          </div>
        </Card>
        <Card>
          <CardHeader title="Assumptions & model" subtitle="Change in Settings or test in What-If" />
          <dl className="mt-3 grid grid-cols-2 gap-px border-y border-line bg-fg/[0.06]">
            {[
              ["Risk profile", data.assumptions.risk_profile], ["Expected return", `${data.assumptions.expected_return_pct.toFixed(1)}% p.a.`], ["Volatility", `${data.assumptions.volatility_pct.toFixed(1)}%`],
              ["Salary growth", `${data.assumptions.salary_growth_pct}% (tapers after 10y)`], ["Inflation", `${data.assumptions.inflation_pct}%`], ["Paths", String(data.assumptions.paths)],
              ["Method", data.method], ["Model", data.model],
            ].map(([k, v]) => <div key={k} className="bg-surface px-5 py-3"><dt className="label">{k}</dt><dd className="num mt-0.5 truncate text-sm font-medium text-fg">{v}</dd></div>)}
          </dl>
          <p className="px-5 py-3 text-xs leading-relaxed text-subtle">{data.summary}</p>
        </Card>
      </div>
      <Card className="mt-4">
        <CardHeader title="Projection table" subtitle={`Percentiles by year · ${real ? "today's ₹" : "nominal ₹"}`} icon={<Download className="h-4 w-4" />} />
        <div className="max-h-[420px] overflow-y-auto" data-scroll>
          <DataTable dense rows={rows} rowKey={(r) => r.year} exportName="finverse-forecast.csv" caption="Forecast percentiles by year" initialSort={{ key: "year", dir: "asc" }}
            columns={[
              { key: "year", label: "Year", value: (r) => r.year },
              { key: "age", label: "Age", value: (r) => r.age, hideOnMobile: true },
              { key: "p10", label: "P10", align: "right", value: (r) => Math.round(r.p10), render: (r) => inrCompact(r.p10) },
              { key: "p50", label: "P50", align: "right", value: (r) => Math.round(r.p50), render: (r) => <b className="font-semibold text-fg">{inrCompact(r.p50)}</b> },
              { key: "p90", label: "P90", align: "right", value: (r) => Math.round(r.p90), render: (r) => inrCompact(r.p90) },
              { key: "expected", label: "Mean", align: "right", value: (r) => Math.round(r.expected), render: (r) => inrCompact(r.expected), hideOnMobile: true },
              { key: "contributions", label: "Contrib.", align: "right", value: (r) => Math.round(r.contributions), render: (r) => <span className="text-muted">{inrCompact(r.contributions)}</span>, hideOnMobile: true },
            ]} />
        </div>
      </Card>
    </>
  );
}
