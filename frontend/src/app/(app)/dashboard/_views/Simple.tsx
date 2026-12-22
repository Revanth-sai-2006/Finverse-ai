"use client";
import { AlertTriangle, ArrowRight, MessageCircleQuestion, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Explain } from "@/components/audience/Explain";
import { ChartCaption, LightBadge, NextActions, TrafficLight, ViewNote } from "@/components/audience/bits";
import { ChartLegend, ChartTooltip, InViewChart, axisProps, catColorFor, useChartAnim, useChartPalette, useSeriesToggle } from "@/components/ui/data-viz";
import { Button, Card, CardHeader, ErrorState, Page, PageHeader, PageSkeleton } from "@/components/ui/primitives";
import { api } from "@/lib/api";
import { PAGE } from "@/lib/audience/copy";
import { cashFlowCaption, completeMonths, lightScore, netWorthCaption, nextActions, simpleTiles, spendingCaption, verdict } from "@/lib/audience/narrative";
import { dateLabel, inrAxis, inrWords, monthLabel } from "@/lib/format";
import { useAsync } from "@/lib/hooks";

export const greeting = () => { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; };

export function SimpleDashboard() {
  const { data, loading, error, reload } = useAsync(() => Promise.all([api.dashboard(), api.health(), api.goals()]), []);
  const router = useRouter();
  const p = useChartPalette();
  const anim = useChartAnim(1000);
  const { hidden, toggle, isOn } = useSeriesToggle(["in", "out"] as const);
  const [d, h, goals] = data ?? [null, null, null];
  const v = useMemo(() => (d && h ? verdict(d, h) : null), [d, h]);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading || !d || !h || !v) return <PageSkeleton />;
  const tiles = simpleTiles(d, h);
  const actions = nextActions(d, h, goals, "simple");
  const flows = completeMonths(d.cash_flow).slice(-6).map((m) => ({ month: m.month, in: m.income, out: m.expense }));
  const cats = d.spending_by_category.slice(0, 5);
  const catTotal = d.spending_by_category.reduce((s, c) => s + c.amount, 0);

  return (
    <Page>
      <PageHeader copy={PAGE.dashboard} title={`${greeting()}, ${d.user.name.split(" ")[0]}`}
        actions={<>
          <Button variant="secondary" icon={<MessageCircleQuestion className="h-4 w-4" />} onClick={() => router.push("/assistant")}>Ask a question</Button>
          <Button icon={<Plus className="h-4 w-4" />} onClick={() => router.push("/transactions?new=1")}>Add a payment</Button>
        </>} />

      {/* the big answer */}
      <Card data-tour="hero" className="overflow-hidden">
        <div className="grid gap-6 p-6 sm:p-8 lg:grid-cols-[1.4fr_1fr] lg:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2"><TrafficLight light={v.light} /><LightBadge light={v.light} /></div>
            <h2 className="mt-4 font-display text-[26px] font-semibold leading-tight tracking-[-0.025em] text-fg sm:text-[32px]">{v.headline}</h2>
            <p className="mt-2 max-w-xl text-md leading-relaxed text-muted sm:text-lg">{v.sub}</p>
            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
              <p className="text-base text-muted">Your money health: <span className="num font-semibold text-fg">{Math.round(d.health.score)} out of 100</span> <LightBadge light={lightScore(d.health.score)} className="ml-1" /></p>
              <Explain term="health_score" />
            </div>
          </div>
          <div className="rounded-xl border border-brand/20 bg-brand/[0.07] p-5 sm:p-6">
            <p className="label text-brand">What you&apos;re worth</p>
            <p className="mt-1 text-sm text-muted">Everything you own, minus what you owe</p>
            <p className="fig-hero mt-3 text-fg">{inrWords(d.kpis.net_worth)}</p>
            <p className="mt-3 text-sm text-muted">{netWorthCaption(d.net_worth_history, "simple")}</p>
            <div className="mt-3 w-fit"><Explain term="net_worth" /></div>
          </div>
        </div>
      </Card>

      {/* traffic lights */}
      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {tiles.map((t) => (
          <Card key={t.key} className="flex flex-col p-5">
            <div className="flex items-center justify-between"><span className="text-base font-semibold text-fg">{t.title}</span><TrafficLight light={t.light} /></div>
            <p className="fig-kpi mt-3 text-fg">{t.big}</p>
            <p className="mt-1 flex-1 text-sm leading-relaxed text-muted sm:text-base">{t.line}</p>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5"><LightBadge light={t.light} /><Explain term={t.term} /></div>
          </Card>
        ))}
      </div>

      <div className="mt-4 grid items-start gap-4 xl:grid-cols-[1.25fr_1fr]">
        <NextActions actions={actions} />
        <Card>
          <CardHeader title="Money in vs money out" subtitle="Last 6 months" action={<Explain term="cash_flow" compact />} />
          <div className="px-2 pt-4 sm:px-4">
            <InViewChart height={240}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={flows} margin={{ top: 4, right: 8, left: 0, bottom: 0 }} barGap={4}>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="month" tickFormatter={(m) => monthLabel(m).split(" ")[0]} {...axisProps(p)} />
                  <YAxis tickFormatter={inrAxis} {...axisProps(p)} width={44} />
                  <Tooltip content={<ChartTooltip labelFormatter={(l) => monthLabel(String(l))} formatter={(v) => inrWords(v)} />} />
                  {isOn("in") && <Bar dataKey="in" name="Came in" fill={p.brand} radius={[4, 4, 0, 0]} maxBarSize={20} {...anim} />}
                  {isOn("out") && <Bar dataKey="out" name="Spent" fill={p.slate} radius={[4, 4, 0, 0]} maxBarSize={20} {...anim} />}
                </BarChart>
              </ResponsiveContainer>
            </InViewChart>
          </div>
          <div className="px-4 pb-2 sm:px-5"><ChartLegend hidden={hidden} onToggle={toggle} items={[{ key: "in", label: "Came in", color: p.brand }, { key: "out", label: "Spent", color: p.slate }]} /></div>
          <ChartCaption>{cashFlowCaption(d.cash_flow, "simple")}</ChartCaption>
        </Card>
      </div>

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Where your money went" subtitle="Last 30 days" />
          <div className="flex flex-col items-center gap-6 p-5 sm:flex-row sm:p-6">
            <div className="h-40 w-40 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={cats} dataKey="amount" nameKey="category" innerRadius={52} outerRadius={76} paddingAngle={2} stroke="none" {...anim}>
                    {cats.map((x) => <Cell key={x.category} fill={catColorFor(p, x.category)} />)}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
            </div>
            <ul className="w-full space-y-2.5">
              {cats.map((x) => (
                <li key={x.category} className="flex items-center justify-between gap-3 text-base">
                  <span className="flex min-w-0 items-center gap-2 text-fg"><span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: catColorFor(p, x.category) }} /><span className="truncate">{x.category}</span></span>
                  <span className="num text-muted">{inrWords(x.amount)} <span className="text-subtle">· ₹{Math.round((x.amount / Math.max(catTotal, 1)) * 100)} of ₹100</span></span>
                </li>
              ))}
            </ul>
          </div>
          <ChartCaption>{spendingCaption(d.spending_by_category, "simple")}</ChartCaption>
        </Card>
        <Card>
          <CardHeader title="Latest payments" action={<Link href="/transactions" className="link text-sm">See all <ArrowRight className="inline h-3.5 w-3.5" /></Link>} />
          <ul className="mt-2 divide-y divide-line border-t border-line">
            {d.recent_transactions.slice(0, 6).map((t) => (
              <li key={t.id} className="flex items-center gap-3 px-5 py-3 sm:px-6">
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-line bg-sunken text-sm font-semibold text-muted">{t.merchant.slice(0, 1)}</div>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 truncate text-base font-medium text-fg">{t.merchant}{t.is_anomaly && <span className="inline-flex items-center gap-1 rounded-full bg-neg/10 px-2 py-0.5 text-2xs font-medium text-neg"><AlertTriangle className="h-3 w-3" />Looks unusual</span>}</p>
                  <p className="text-sm text-subtle">{t.category} · {dateLabel(t.date)}</p>
                </div>
                <span className={`num text-base font-semibold ${t.type === "income" ? "text-pos" : "text-fg"}`}>{t.type === "income" ? "+" : "−"}{inrWords(t.amount)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <ViewNote>You&apos;re seeing the Simple view: plain words, no jargon. Switch to Analyst (top bar) for every number, or Executive for a one-page brief.</ViewNote>
    </Page>
  );
}
