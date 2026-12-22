"use client";
import { motion } from "framer-motion";
import { BarChart3, Info, Lightbulb, LineChart as LineIcon, ShieldCheck, Sigma } from "lucide-react";
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Explain } from "@/components/audience/Explain";
import { ChartCaption, LightBadge, TrafficLight, ViewNote } from "@/components/audience/bits";
import { DataTable } from "@/components/ui/DataTable";
import { ChartTooltip, Gauge, InViewChart, axisProps, useChartAnim, useChartPalette } from "@/components/ui/data-viz";
import { Badge, Card, CardHeader, ErrorState, Page, PageHeader, PageSkeleton } from "@/components/ui/primitives";
import { api } from "@/lib/api";
import { useAudience } from "@/lib/audience/context";
import { PAGE } from "@/lib/audience/copy";
import { FACTOR_TERM, healthHistoryCaption, lightFactor, lightScore, simpleFactor } from "@/lib/audience/narrative";
import { cn, monthLabel } from "@/lib/format";
import { useAsync } from "@/lib/hooks";
import type { HealthScore } from "@/lib/types";

/** The score is finVerse's own planning index, never a bureau credit score: say so wherever it is shown. */
function IndexNote({ className }: { className?: string }) {
  const a = useAudience();
  return (
    <p className={cn("inline-flex items-center gap-1.5 rounded-md border border-line bg-fg/[0.03] px-2 py-1 text-2xs font-medium text-subtle", className)}>
      <ShieldCheck className="h-3.5 w-3.5 text-accent" aria-hidden />
      {a === "simple" ? "finVerse planning index · not your credit score" : "finVerse planning index (0–100) · not a credit bureau score"}
    </p>
  );
}

const SIMPLE_LABEL: Record<string, string> = { Excellent: "Excellent", Good: "Good", Fair: "Okay", "Needs attention": "Needs attention", Critical: "Needs urgent attention" };

export default function HealthPage() {
  const a = useAudience();
  const { data, loading, error, reload } = useAsync(() => api.health(), []);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading || !data) return <PageSkeleton />;
  return (
    <Page>
      <PageHeader copy={PAGE.health} />
      {a === "simple" ? <SimpleHealth h={data} /> : a === "executive" ? <ExecHealth h={data} /> : <AnalystHealth h={data} />}
    </Page>
  );
}

function SimpleHealth({ h }: { h: HealthScore }) {
  const l = lightScore(h.score);
  const sorted = [...h.factors].sort((a, b) => a.score - b.score);
  return (
    <>
      <Card data-tour="hero" className="p-6 sm:p-8">
        <div className="grid items-center justify-items-center gap-6 md:grid-cols-[auto_1fr] md:justify-items-start">
          <div className="flex flex-col items-center"><Gauge value={h.score} size={190} label={SIMPLE_LABEL[h.label] ?? h.label} sublabel="out of 100" /><IndexNote className="mt-2" /></div>
          <div>
            <div className="flex items-center gap-2"><TrafficLight light={l} /><LightBadge light={l} /></div>
            <h2 className="mt-3 font-display text-2xl font-semibold tracking-[-0.02em] text-fg sm:text-[28px] sm:leading-tight">Your money health is {(SIMPLE_LABEL[h.label] ?? h.label).toLowerCase()}: {Math.round(h.score)} out of 100.</h2>
            <p className="mt-2 text-lg leading-relaxed text-muted">
              {h.score >= 80 ? "Above 80 is great. You're in a strong position." : h.score >= 65 ? "Above 80 is great, below 50 needs attention. You're in a good place with room to grow." : h.score >= 50 ? "Above 80 is great, below 50 needs attention. A few changes will move you up." : "Below 50 means your money needs attention. The steps below are the place to start."}
            </p>
            <div className="mt-3"><Explain term="health_score" /></div>
          </div>
        </div>
      </Card>
      <h2 className="mb-3 mt-8 font-display text-lg font-semibold text-fg">The six habits we check</h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {sorted.map((f) => {
          const s = simpleFactor(f);
          const fl = lightFactor(f.score);
          return (
            <Card key={f.key} className="flex flex-col p-5">
              <div className="flex items-center justify-between"><p className="text-md font-semibold text-fg">{s.title}</p><TrafficLight light={fl} /></div>
              <p className="mt-2 flex-1 text-base leading-relaxed text-muted">{s.line}</p>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5"><LightBadge light={fl} /><Explain term={FACTOR_TERM[f.key]} /></div>
            </Card>
          );
        })}
      </div>
      <Card className="mt-4" data-tour="actions">
        <CardHeader title="How to get a better score" subtitle="Most helpful first" icon={<Lightbulb className="h-4 w-4" />} />
        <ol className="mt-2 divide-y divide-line border-t border-line">
          {h.tips.length === 0 && <li className="px-6 py-5 text-base text-muted">You&apos;re doing great on every habit. Keep it up!</li>}
          {h.tips.map((t, i) => (
            <li key={i} className="flex gap-4 px-5 py-4 sm:px-6">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-line bg-sunken text-xs font-semibold text-fg">{i + 1}</span>
              <div><p className="text-md font-semibold text-fg">{simpleFactor(h.factors.find((f) => f.label === t.factor)!).title}</p><p className="mt-0.5 text-base leading-relaxed text-muted">{t.text}</p><p className="mt-1 text-sm text-pos">Could add up to {Math.round(t.potential_gain)} points</p></div>
            </li>
          ))}
        </ol>
      </Card>
      <HistoryCard h={h} />
      <ViewNote>Simple view. Switch to Analyst to see exact weights, points and the formula behind your score.</ViewNote>
    </>
  );
}

function ExecHealth({ h }: { h: HealthScore }) {
  const levers = h.tips.slice(0, 2);
  return (
    <>
      <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <Card data-tour="hero" className="flex flex-col items-center justify-center p-6 text-center">
          <Gauge value={h.score} size={180} label={h.label} sublabel={`Grade ${h.grade}`} />
          <p className="mt-2 max-w-xs text-sm text-muted">{h.summary}</p>
          <IndexNote className="mt-3" />
        </Card>
        <Card data-tour="actions">
          <CardHeader title="Two levers that move the score" subtitle="Highest point gain" />
          <ol className="mt-2 divide-y divide-line border-t border-line">
            {levers.map((t, i) => (
              <li key={i} className="flex items-start gap-4 px-5 py-4 sm:px-6">
                <span className="num grid h-7 w-7 shrink-0 place-items-center rounded-md bg-brand/10 text-sm font-semibold text-brand">{i + 1}</span>
                <div className="flex-1"><p className="text-base font-semibold text-fg">{t.factor}</p><p className="mt-0.5 text-sm text-muted">{t.text}</p></div>
                <span className="num whitespace-nowrap text-md font-semibold text-pos">+{t.potential_gain} pts</span>
              </li>
            ))}
          </ol>
        </Card>
      </div>
      <Card className="mt-4">
        <CardHeader title="Scorecard" subtitle="Six factors behind the index" />
        <div className="grid gap-px p-5 pt-3 sm:grid-cols-2 sm:p-6 sm:pt-3 lg:grid-cols-3">
          {h.factors.map((f) => (
            <div key={f.key} className="flex items-center justify-between gap-3 rounded-lg px-3 py-3 hover:bg-fg/[0.03]">
              <div><p className="text-sm text-muted">{f.label}</p><p className="num text-lg font-semibold text-fg">{f.display_value}</p></div>
              <LightBadge light={lightFactor(f.score)} />
            </div>
          ))}
        </div>
      </Card>
      <HistoryCard h={h} />
    </>
  );
}

function AnalystHealth({ h }: { h: HealthScore }) {
  return (
    <>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card data-tour="hero" className="flex flex-col items-center p-6 text-center">
          <Gauge value={h.score} label={h.label} sublabel={`Grade ${h.grade}`} size={190} />
          <IndexNote className="mt-1" />
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-muted">{h.summary}</p>
          <div className="mt-4 flex items-start gap-2 rounded-lg border border-line bg-sunken px-3 py-2 text-left text-xs text-muted">
            <Sigma className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" aria-hidden />
            <span className="num">Base {h.base_value} {h.factors.map((f) => `${f.contribution >= 0 ? "+" : "−"} ${Math.abs(f.contribution).toFixed(1)}`).join(" ")} = <b className="text-fg">{h.score.toFixed(1)}</b></span>
          </div>
        </Card>
        <ContributionCard h={h} />
      </div>
      <Card className="mt-4">
        <CardHeader title="Factor table" subtitle="Weights, sub-scores, points and contribution" action={<Explain term="health_score" />} />
        <DataTable rows={h.factors} rowKey={(f) => f.key} exportName="finverse-health-factors.csv" caption="Health score factors" initialSort={{ key: "contribution", dir: "desc" }}
          columns={[
            { key: "label", label: "Factor", value: (f) => f.label, render: (f) => <span className="flex items-center gap-1.5 font-medium text-fg">{f.label}<Explain term={FACTOR_TERM[f.key]} /></span> },
            { key: "display", label: "Value", align: "right", value: (f) => f.display_value, sortable: false },
            { key: "target", label: "Target", value: (f) => f.target, hideOnMobile: true, render: (f) => <span className="text-muted">{f.target}</span> },
            { key: "weight", label: "Weight", align: "right", value: (f) => +(f.weight * 100).toFixed(0), render: (f) => `${(f.weight * 100).toFixed(0)}%` },
            { key: "score", label: "Sub-score", align: "right", value: (f) => +f.score.toFixed(3), render: (f) => <Badge tone={f.score >= 0.75 ? "pos" : f.score >= 0.45 ? "warn" : "neg"}>{f.score.toFixed(2)}</Badge> },
            { key: "points", label: "Points", align: "right", value: (f) => +f.points.toFixed(1), render: (f) => `${f.points.toFixed(1)} / ${f.max_points}`, hideOnMobile: true },
            { key: "contribution", label: "Contribution", align: "right", value: (f) => +f.contribution.toFixed(2), render: (f) => <span className={f.contribution >= 0 ? "text-pos" : "text-neg"}>{f.contribution >= 0 ? "+" : ""}{f.contribution.toFixed(2)}</span> },
          ]} />
      </Card>
      <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Improvement levers" subtitle="Ranked by potential point gain" icon={<Lightbulb className="h-4 w-4" />} />
          <ul className="mt-2 divide-y divide-line border-t border-line">
            {h.tips.map((t, i) => (
              <li key={i} className="px-5 py-3.5 sm:px-6"><div className="flex items-center justify-between"><span className="text-sm font-semibold text-fg">{t.factor}</span><Badge tone="pos">+{t.potential_gain} pts max</Badge></div><p className="mt-1 text-sm text-muted">{t.text}</p></li>
            ))}
          </ul>
        </Card>
        <HistoryCard h={h} inline />
      </div>
      <p className="mt-4 flex items-start gap-2 text-xs text-subtle"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />finVerse planning index (not a credit score). Index = 50 + Σ wᵢ × 100 × (sᵢ − 0.5). Sub-scores normalised against Indian benchmarks: 30% savings, 6-month emergency fund, EMI ≤ 15%, 20% invested, expense CV ≤ 10%.</p>
    </>
  );
}

function ContributionCard({ h }: { h: HealthScore }) {
  const max = Math.max(...h.factors.map((f) => Math.abs(f.contribution)), 1);
  const sorted = [...h.factors].sort((a, b) => b.contribution - a.contribution);
  return (
    <Card className="lg:col-span-2">
      <CardHeader title="Factor contributions" subtitle="SHAP-equivalent: points added (+) or removed (−) vs the 50-point baseline" icon={<BarChart3 className="h-4 w-4" />} />
      <div className="space-y-3 p-5 sm:p-6">
        {sorted.map((f, i) => {
          const w = (Math.abs(f.contribution) / max) * 50;
          const pos = f.contribution >= 0;
          return (
            <div key={f.key} className="grid grid-cols-[120px_1fr_56px] items-center gap-3 sm:grid-cols-[170px_1fr_64px]">
              <div className="min-w-0"><p className="truncate text-sm font-medium text-fg">{f.label}</p><p className="num text-2xs text-subtle">{f.display_value}</p></div>
              <div className="relative h-6">
                <div className="absolute inset-y-0 left-1/2 w-px bg-fg/15" />
                <motion.div className={cn("absolute top-1/2 h-4 -translate-y-1/2 rounded-sm", pos ? "left-1/2 origin-left bg-pos/75" : "right-1/2 origin-right bg-neg/75")} style={{ width: `${w}%` }}
                  initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 0.05 + i * 0.04, duration: 0.5, ease: [0.2, 0, 0, 1] }} />
              </div>
              <span className={cn("num text-right text-sm font-semibold", pos ? "text-pos" : "text-neg")}>{pos ? "+" : ""}{f.contribution.toFixed(1)}</span>
            </div>
          );
        })}
        <div className="grid grid-cols-[120px_1fr_56px] gap-3 pt-1 text-2xs uppercase tracking-[0.06em] text-subtle sm:grid-cols-[170px_1fr_64px]"><span /><div className="flex justify-between"><span>← lowers</span><span>raises →</span></div><span /></div>
      </div>
    </Card>
  );
}

function HistoryCard({ h, inline }: { h: HealthScore; inline?: boolean }) {
  const a = useAudience();
  const p = useChartPalette();
  const anim = useChartAnim(1100);
  const min = Math.min(...h.history.map((x) => x.score), 50);
  const lo = Math.max(0, Math.floor((min - 10) / 10) * 10);
  return (
    <Card className={inline ? "" : "mt-4"}>
      <CardHeader title={a === "simple" ? "Your score over time" : "Index history"} subtitle={a === "simple" ? "End of each month" : "Month-end planning index"} icon={<LineIcon className="h-4 w-4" />}
        action={<span className="flex items-center gap-3 text-2xs text-subtle"><span className="flex items-center gap-1"><span className="h-px w-3 border-t border-dashed" style={{ borderColor: p.pos }} />80 strong</span><span className="flex items-center gap-1"><span className="h-px w-3 border-t border-dashed" style={{ borderColor: p.warn }} />50 attention</span></span>} />
      <div className="px-2 pt-3 sm:px-4">
        <InViewChart height={220}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={h.history} margin={{ top: 12, right: 16, left: 0, bottom: 0 }}>
              <defs><linearGradient id="hsA" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={p.brand} stopOpacity={0.28} /><stop offset="100%" stopColor={p.brand} stopOpacity={0} /></linearGradient></defs>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="month" tickFormatter={monthLabel} {...axisProps(p)} minTickGap={16} />
              <YAxis domain={[lo, 100]} {...axisProps(p)} width={32} />
              <ReferenceLine y={80} stroke={p.pos} strokeDasharray="4 4" strokeOpacity={0.55} />
              {lo < 50 && <ReferenceLine y={50} stroke={p.warn} strokeDasharray="4 4" strokeOpacity={0.45} />}
              <Tooltip content={<ChartTooltip labelFormatter={(l) => monthLabel(String(l))} formatter={(v) => `${v.toFixed(1)} / 100`} />} />
              <Area type="monotone" dataKey="score" name="Planning index" stroke={p.brand} strokeWidth={2.2} fill="url(#hsA)" dot={{ r: 3, fill: p.surface, stroke: p.brand, strokeWidth: 2 }} activeDot={{ r: 5, strokeWidth: 0 }} {...anim} />
            </AreaChart>
          </ResponsiveContainer>
        </InViewChart>
      </div>
      <ChartCaption>{healthHistoryCaption(h, a)}</ChartCaption>
    </Card>
  );
}
