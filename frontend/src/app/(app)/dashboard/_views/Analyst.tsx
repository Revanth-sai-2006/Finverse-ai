"use client";
import { BrainCircuit, Download, Plus, Table2, TrendingUp } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Area, AreaChart, Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Explain } from "@/components/audience/Explain";
import { ChartCaption, Kpi, ViewNote } from "@/components/audience/bits";
import { DataTable } from "@/components/ui/DataTable";
import { ChartLegend, ChartTooltip, InViewChart, axisProps, catColorFor, useChartAnim, useChartPalette, useSeriesToggle } from "@/components/ui/data-viz";
import { Badge, Button, Card, CardHeader, ErrorState, Page, PageHeader, PageSkeleton, Segmented } from "@/components/ui/primitives";
import { api } from "@/lib/api";
import { PAGE } from "@/lib/audience/copy";
import { cashFlowCaption, derive, netWorthCaption } from "@/lib/audience/narrative";
import { cn, dateLabel, downloadCsv, inr, inrAxis, inrCompact, monthLabel, signedPct } from "@/lib/format";
import { useAsync } from "@/lib/hooks";
import type { Dashboard, MonthPoint, Transaction } from "@/lib/types";

async function fetchExpenses(start: string): Promise<Transaction[]> {
  const out: Transaction[] = [];
  for (let page = 1; page <= 6; page++) {
    const r = await api.transactions({ type: "expense", start, page, page_size: 500, sort: "date", order: "desc" });
    out.push(...r.items);
    if (out.length >= r.total || !r.items.length) break;
  }
  return out;
}

const firstOfMonthsAgo = (n: number) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - n); return d.toISOString().slice(0, 7) + "-01"; };
const pctCh = (a?: number, b?: number) => (a !== undefined && b ? ((a - b) / Math.abs(b)) * 100 : NaN);

export function AnalystDashboard() {
  const { data, loading, error, reload } = useAsync(() => Promise.all([api.dashboard(), api.health(), api.risk(), fetchExpenses(firstOfMonthsAgo(7))]), []);
  const router = useRouter();
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading || !data) return <PageSkeleton blocks={4} />;
  const [d, h, risk, txs] = data;
  const x = derive(d, h);
  const k = d.kpis;
  const exportSeries = () => downloadCsv("finverse-monthly-cashflow.csv", [["month", "income", "expense", "investment", "emi", "net_flow"], ...d.cash_flow.map((m) => [m.month, m.income, m.expense, m.investment, m.emi, m.net_flow])]);

  return (
    <Page>
      <PageHeader copy={PAGE.dashboard} actions={<>
        <Button variant="secondary" icon={<Download className="h-4 w-4" />} onClick={exportSeries}>Export CSV</Button>
        <Button icon={<Plus className="h-4 w-4" />} onClick={() => router.push("/transactions?new=1")}>Add transaction</Button>
      </>} />

      <div data-tour="hero" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Kpi label="Net worth" value={inrCompact(k.net_worth)} delta={signedPct(k.net_worth_change_pct)} deltaGood={k.net_worth_change_pct >= 0} sub="vs 12 mo" explain={<Explain term="net_worth" />} />
        <Kpi label="Avg income (6m)" value={inr(k.monthly_income)} delta={isNaN(pctCh(x.lastFull?.income, x.prevFull?.income)) ? undefined : signedPct(pctCh(x.lastFull?.income, x.prevFull?.income))} deltaGood={pctCh(x.lastFull?.income, x.prevFull?.income) >= 0} sub="MoM" explain={<Explain term="cash_flow" />} />
        <Kpi label="Avg expense (6m)" value={inr(k.monthly_expenses)} delta={isNaN(pctCh(x.lastFull?.expense, x.prevFull?.expense)) ? undefined : signedPct(pctCh(x.lastFull?.expense, x.prevFull?.expense))} deltaGood={pctCh(x.lastFull?.expense, x.prevFull?.expense) <= 0} sub="MoM" />
        <Kpi label="Savings rate" value={`${k.savings_rate.toFixed(1)}%`} delta={`${k.savings_rate - 30 >= 0 ? "+" : "−"}${Math.abs(k.savings_rate - 30).toFixed(1)} pts`} deltaGood={k.savings_rate >= 30} sub="vs 30% target" explain={<Explain term="savings_rate" />} />
        <Kpi label="Investment ratio" value={`${x.investRate.toFixed(1)}%`} delta={`${inrCompact(k.monthly_investment)}/mo`} sub="target ≥ 20%" explain={<Explain term="investment_ratio" />} />
        <Kpi label="Debt-to-income" value={`${x.dti.toFixed(1)}%`} delta={`EMI ${inrCompact(x.emi)}/mo`} deltaGood={x.dti <= 15} sub="target ≤ 15%" explain={<Explain term="debt_to_income" />} />
        <Kpi label="Liquidity runway" value={`${x.runway.toFixed(1)} mo`} delta={inrCompact(k.cash)} sub="liquid · target ≥ 6" explain={<Explain term="emergency_fund" />} />
        <Kpi label="Planning index" value={`${d.health.score.toFixed(1)}`} delta={`Grade ${d.health.grade}`} deltaGood={d.health.score >= 65} sub={d.health.label} explain={<Explain term="health_score" />} />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <CashFlowCard d={d} />
        <PeriodTable d={d} />
      </div>

      <div className="mt-4 grid items-start gap-4 xl:grid-cols-[1.6fr_1fr]">
        <CategoryTable d={d} txs={txs} />
        <div className="space-y-4">
          <Card>
            <CardHeader title="Factor contributions" subtitle="Points vs 50-pt baseline" icon={<BrainCircuit className="h-4 w-4" />} action={<Link href="/health" className="link text-sm">Detail</Link>} />
            <div className="space-y-2 px-5 pb-5 pt-3">
              {[...h.factors].sort((a, b) => b.contribution - a.contribution).map((f) => {
                const max = Math.max(...h.factors.map((z) => Math.abs(z.contribution)), 1);
                const pos = f.contribution >= 0;
                return (
                  <div key={f.key} className="grid grid-cols-[120px_1fr_48px] items-center gap-2 text-xs">
                    <span className="truncate text-muted">{f.label}</span>
                    <div className="relative h-3"><div className="absolute inset-y-0 left-1/2 w-px bg-fg/15" /><div className={cn("absolute top-0 h-3 rounded-sm", pos ? "left-1/2 bg-pos/70" : "right-1/2 bg-neg/70")} style={{ width: `${(Math.abs(f.contribution) / max) * 50}%` }} /></div>
                    <span className={cn("num text-right font-medium", pos ? "text-pos" : "text-neg")}>{pos ? "+" : ""}{f.contribution.toFixed(1)}</span>
                  </div>
                );
              })}
            </div>
          </Card>
          <Card>
            <CardHeader title="Model registry" subtitle="What produced these numbers" icon={<Table2 className="h-4 w-4" />} />
            <dl className="mt-2 divide-y divide-line border-t border-line text-sm">
              {[
                ["Planning index", "Additive explainable model", "exact attribution"],
                ["Risk profile", risk.method, risk.model_accuracy ? `acc ${(risk.model_accuracy * 100).toFixed(0)}%` : "acc 81% (test)"],
                ["Anomalies", "Isolation Forest + robust z", `${d.anomaly_count} flagged`],
                ["Forecast", "LSTM + Monte Carlo", "val MAE 0.070"],
                ["What-If", "Deterministic monthly sim", "seeded"],
              ].map(([a, b, c]) => (
                <div key={a} className="grid grid-cols-[110px_1fr_auto] gap-2 px-5 py-2.5"><dt className="text-subtle">{a}</dt><dd className="truncate text-fg">{b}</dd><dd className="num text-2xs text-muted">{c}</dd></div>
              ))}
            </dl>
          </Card>
        </div>
      </div>

      <div className="mt-4 grid items-start gap-4 xl:grid-cols-3">
        <NetWorthCard d={d} />
        <Card className="xl:col-span-1">
          <CardHeader title="Model insights" subtitle="Rule + model output" />
          <ul className="mt-2 divide-y divide-line border-t border-line">
            {d.insights.map((it, i) => (
              <li key={i} className="px-5 py-3">
                <p className="flex items-center gap-2 text-sm font-medium text-fg"><span className={cn("h-1.5 w-1.5 rounded-full", { success: "bg-pos", warning: "bg-warn", danger: "bg-neg", info: "bg-brand" }[it.type])} />{it.title}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted">{it.text}</p>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader title="Recent transactions" subtitle="Latest 8 · click to open ledger" action={<Link href="/transactions" className="link text-sm">Ledger</Link>} />
        <DataTable dense rows={d.recent_transactions} rowKey={(t) => t.id} onRowClick={(t) => router.push(`/transactions?q=${encodeURIComponent(t.merchant)}`)} caption="Recent transactions"
          initialSort={{ key: "date", dir: "desc" }}
          columns={[
            { key: "date", label: "Date", value: (t) => t.date, render: (t) => <span className="text-muted">{dateLabel(t.date)}</span> },
            { key: "merchant", label: "Merchant", value: (t) => t.merchant, render: (t) => <span className="flex items-center gap-2 font-medium text-fg">{t.merchant}{t.is_anomaly && <Badge tone="neg">score {Math.round((t.anomaly_score ?? 0) * 100)}</Badge>}</span> },
            { key: "category", label: "Category", value: (t) => t.category, hideOnMobile: true },
            { key: "method", label: "Method", value: (t) => t.payment_method, hideOnMobile: true },
            { key: "type", label: "Type", value: (t) => t.type, hideOnMobile: true, render: (t) => <span className="capitalize text-muted">{t.type}</span> },
            { key: "amount", label: "Amount", align: "right", value: (t) => (t.type === "income" ? t.amount : -t.amount), render: (t) => <span className={t.type === "income" ? "text-pos" : "text-fg"}>{t.type === "income" ? "+" : "−"}{inr(t.amount)}</span> },
          ]} />
      </Card>
      <ViewNote>Analyst view: trailing-6-month averages exclude the current partial month. MoM compares the last two complete months; YoY compares with the same month last year.</ViewNote>
    </Page>
  );
}

const CF_KEYS = ["income", "expense", "investment", "net_flow"] as const;
function CashFlowCard({ d }: { d: Dashboard }) {
  const p = useChartPalette();
  const anim = useChartAnim(1000);
  const [range, setRange] = useState<6 | 12 | 24>(12);
  const { hidden, toggle, isOn } = useSeriesToggle(CF_KEYS);
  const data = d.cash_flow.slice(-range);
  return (
    <Card className="flex flex-col xl:col-span-2">
      <CardHeader title="Cash flow" subtitle="Monthly income, expense, investment and net flow" icon={<TrendingUp className="h-4 w-4" />}
        action={<Segmented label="Range" layoutId="cf-range" value={range} onChange={setRange} options={[{ value: 6, label: "6M" }, { value: 12, label: "12M" }, { value: 24, label: "24M" }]} />} />
      <div className="px-4 pt-2 sm:px-5">
        <ChartLegend hidden={hidden} onToggle={toggle} items={[
          { key: "income", label: "Income", color: p.brand, kind: "line" },
          { key: "expense", label: "Expense", color: p.slate },
          { key: "investment", label: "Investment", color: p.accent },
          { key: "net_flow", label: "Net flow", color: p.pos, kind: "dashed" },
        ]} />
      </div>
      <div className="flex-1 px-2 pb-2 pt-2 sm:px-4">
        <InViewChart height={290}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={2}>
              <defs><linearGradient id="incA" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={p.brand} stopOpacity={0.22} /><stop offset="100%" stopColor={p.brand} stopOpacity={0} /></linearGradient></defs>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="month" tickFormatter={monthLabel} {...axisProps(p)} minTickGap={16} />
              <YAxis tickFormatter={inrAxis} {...axisProps(p)} width={48} />
              <Tooltip content={<ChartTooltip labelFormatter={(l) => monthLabel(String(l))} footer={(r) => { const inc = Number(r.income) || 0; const exp = Number(r.expense) || 0; return inc ? <span>Savings rate <b className="num text-fg">{(((inc - exp) / inc) * 100).toFixed(1)}%</b></span> : null; }} />} />
              {isOn("expense") && <Bar dataKey="expense" name="Expense" fill={p.slate} radius={[3, 3, 0, 0]} maxBarSize={12} {...anim} />}
              {isOn("investment") && <Bar dataKey="investment" name="Investment" fill={p.accent} radius={[3, 3, 0, 0]} maxBarSize={12} {...anim} />}
              {isOn("income") && <Area type="monotone" dataKey="income" name="Income" stroke={p.brand} strokeWidth={2.2} fill="url(#incA)" activeDot={{ r: 4, strokeWidth: 0 }} {...anim} />}
              {isOn("net_flow") && <Line type="monotone" dataKey="net_flow" name="Net flow" stroke={p.pos} strokeWidth={1.6} strokeDasharray="4 3" dot={false} activeDot={{ r: 3.5, strokeWidth: 0 }} {...anim} />}
            </ComposedChart>
          </ResponsiveContainer>
        </InViewChart>
      </div>
      <ChartCaption>{cashFlowCaption(d.cash_flow, "analyst")}</ChartCaption>
    </Card>
  );
}

function PeriodTable({ d }: { d: Dashboard }) {
  const x = derive(d);
  const L = x.lastFull, P = x.prevFull, Y = x.yoyFull;
  const sr = (m?: MonthPoint) => (m && m.income ? ((m.income - m.expense) / m.income) * 100 : undefined);
  const rows: { k: string; f: (m?: MonthPoint) => number | undefined; pts?: boolean; invert?: boolean }[] = [
    { k: "Income", f: (m) => m?.income },
    { k: "Expense", f: (m) => m?.expense, invert: true },
    { k: "Investment", f: (m) => m?.investment },
    { k: "Net flow", f: (m) => m?.net_flow },
    { k: "Savings rate", f: sr, pts: true },
  ];
  const fmt = (v: number | undefined, pts?: boolean) => (v === undefined ? "–" : pts ? `${v.toFixed(1)}%` : inrCompact(v));
  const delta = (a?: number, b?: number, pts?: boolean, invert?: boolean) => {
    if (a === undefined || b === undefined || (!pts && !b)) return <span className="text-subtle">–</span>;
    const v = pts ? a - b : ((a - b) / Math.abs(b)) * 100;
    const good = invert ? v <= 0 : v >= 0;
    return <span className={good ? "text-pos" : "text-neg"}>{v >= 0 ? "+" : "−"}{Math.abs(v).toFixed(1)}{pts ? " pts" : "%"}</span>;
  };
  return (
    <Card>
      <CardHeader title="Period comparison" subtitle={L ? `${monthLabel(L.month)} vs prior month & last year` : "Not enough history"} />
      <div className="mt-2 overflow-x-auto border-t border-line">
        <table className="w-full text-xs">
          <caption className="sr-only">Month over month and year over year comparison</caption>
          <thead><tr className="border-b border-line text-2xs uppercase tracking-[0.06em] text-subtle">
            <th scope="col" className="px-4 py-2 text-left font-medium">Metric</th>
            <th scope="col" className="px-2 py-2 text-right font-medium">{L ? monthLabel(L.month) : "–"}</th>
            <th scope="col" className="px-2 py-2 text-right font-medium">MoM</th>
            <th scope="col" className="px-4 py-2 text-right font-medium">YoY</th>
          </tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.k} className="border-b border-line last:border-0">
                <th scope="row" className="px-4 py-2.5 text-left font-medium text-fg">{r.k}</th>
                <td className="num px-2 py-2.5 text-right text-fg">{fmt(r.f(L), r.pts)}</td>
                <td className="num px-2 py-2.5 text-right">{delta(r.f(L), r.f(P), r.pts, r.invert)}</td>
                <td className="num px-4 py-2.5 text-right">{delta(r.f(L), r.f(Y), r.pts, r.invert)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="border-t border-line px-4 py-2.5 text-2xs text-subtle">Prior: {P ? monthLabel(P.month) : "–"} · Last year: {Y ? monthLabel(Y.month) : "n/a"}</p>
    </Card>
  );
}

function CategoryTable({ d, txs }: { d: Dashboard; txs: Transaction[] }) {
  const router = useRouter();
  const p = useChartPalette();
  const x = derive(d);
  const rows = useMemo(() => {
    const L = x.lastFull?.month, P = x.prevFull?.month;
    const months = new Set(txs.map((t) => t.date.slice(0, 7)).filter((m) => m <= (L ?? "")));
    const recent = [...months].sort().slice(-6);
    const m = new Map<string, { last: number; prev: number; six: number }>();
    for (const t of txs) {
      const mo = t.date.slice(0, 7);
      const r = m.get(t.category) ?? { last: 0, prev: 0, six: 0 };
      if (mo === L) r.last += t.amount;
      if (mo === P) r.prev += t.amount;
      if (recent.includes(mo)) r.six += t.amount;
      m.set(t.category, r);
    }
    const total = [...m.values()].reduce((s, r) => s + r.last, 0);
    return [...m.entries()].map(([category, r]) => ({ category, ...r, avg: r.six / Math.max(recent.length, 1), share: total ? (r.last / total) * 100 : 0 })).filter((r) => r.six > 0);
  }, [txs, x.lastFull?.month, x.prevFull?.month]);
  return (
    <Card>
      <CardHeader title="Spend by category" subtitle={`${x.lastFull ? monthLabel(x.lastFull.month) : ""} · click a row to drill into transactions`} />
      <DataTable rows={rows} rowKey={(r) => r.category} exportName="finverse-category-spend.csv" caption="Spend by category" initialSort={{ key: "last", dir: "desc" }}
        onRowClick={(r) => router.push(`/transactions?category=${encodeURIComponent(r.category)}`)}
        columns={[
          { key: "category", label: "Category", value: (r) => r.category, render: (r) => <span className="flex items-center gap-2 font-medium text-fg"><span className="h-2 w-2 rounded-sm" style={{ background: catColorFor(p, r.category) }} />{r.category}</span> },
          { key: "last", label: "Last month", align: "right", value: (r) => Math.round(r.last), render: (r) => inr(r.last) },
          { key: "prev", label: "Prior", align: "right", value: (r) => Math.round(r.prev), render: (r) => <span className="text-muted">{inr(r.prev)}</span>, hideOnMobile: true },
          { key: "mom", label: "MoM", align: "right", value: (r) => (r.prev ? ((r.last - r.prev) / r.prev) * 100 : 0), render: (r) => r.prev ? <span className={r.last <= r.prev ? "text-pos" : "text-neg"}>{signedPct(((r.last - r.prev) / r.prev) * 100, 0)}</span> : <span className="text-subtle">new</span> },
          { key: "avg", label: "6-mo avg", align: "right", value: (r) => Math.round(r.avg), render: (r) => <span className="text-muted">{inr(r.avg)}</span>, hideOnMobile: true },
          { key: "share", label: "Share", align: "right", value: (r) => +r.share.toFixed(1), render: (r) => `${r.share.toFixed(1)}%` },
        ]} />
    </Card>
  );
}

function NetWorthCard({ d }: { d: Dashboard }) {
  const p = useChartPalette();
  const anim = useChartAnim(1100);
  return (
    <Card className="xl:col-span-2">
      <CardHeader title="Net worth" subtitle={`${d.net_worth_history.length}-month history`} action={<Explain term="net_worth" />} />
      <div className="px-2 pt-3 sm:px-4">
        <InViewChart height={220}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={d.net_worth_history} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <defs><linearGradient id="nwA" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={p.brand} stopOpacity={0.26} /><stop offset="100%" stopColor={p.brand} stopOpacity={0} /></linearGradient></defs>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="month" tickFormatter={monthLabel} {...axisProps(p)} minTickGap={24} />
              <YAxis tickFormatter={inrAxis} {...axisProps(p)} width={48} domain={["auto", "auto"]} />
              <Tooltip content={<ChartTooltip labelFormatter={(l) => monthLabel(String(l))} formatter={(v) => inrCompact(v)} />} />
              <Area type="monotone" dataKey="net_worth" name="Net worth" stroke={p.brand} strokeWidth={2.2} fill="url(#nwA)" activeDot={{ r: 4, strokeWidth: 0 }} {...anim} />
            </AreaChart>
          </ResponsiveContainer>
        </InViewChart>
      </div>
      <ChartCaption>{netWorthCaption(d.net_worth_history, "analyst")}</ChartCaption>
    </Card>
  );
}
