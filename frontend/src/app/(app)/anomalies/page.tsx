"use client";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, BrainCircuit, CheckCircle2, Radar, RefreshCw, ScanSearch, ShieldAlert } from "lucide-react";
import { useState } from "react";
import { CartesianGrid, Cell, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from "recharts";
import { Explain } from "@/components/audience/Explain";
import { ChartCaption, ViewNote } from "@/components/audience/bits";
import { DataTable } from "@/components/ui/DataTable";
import { useToast } from "@/components/ui/Toast";
import { AnimatedNumber, ChartLegend, InViewChart, axisProps, useChartPalette } from "@/components/ui/data-viz";
import { Badge, Button, Card, CardHeader, EmptyState, ErrorState, Page, PageHeader, Skeleton } from "@/components/ui/primitives";
import { api } from "@/lib/api";
import { useAudience } from "@/lib/audience/context";
import { PAGE } from "@/lib/audience/copy";
import { simpleReason } from "@/lib/audience/narrative";
import { cn, dateLabel, inr, inrAxis, inrCompact, inrWords } from "@/lib/format";
import { useAsync } from "@/lib/hooks";
import type { Anomaly } from "@/lib/types";

const SEV_TONE = { high: "neg", medium: "warn", low: "brand" } as const;
const SIMPLE_SEV = { high: "Check this first", medium: "Worth a look", low: "Probably fine" };

export default function AnomaliesPage() {
  const a = useAudience();
  const { data, loading, error, reload, setData } = useAsync(() => api.anomalies(), []);
  const { toast } = useToast();
  const [scanning, setScanning] = useState(false);
  const p = useChartPalette();
  const simple = a === "simple";

  const dismiss = async (id: number) => {
    if (data) setData({ ...data, items: data.items.filter((i) => i.id !== id), count: data.count - 1, total_flagged_amount: data.total_flagged_amount - (data.items.find((i) => i.id === id)?.amount ?? 0) });
    await api.dismissAnomaly(id);
    toast({ title: simple ? "Thanks! Marked as fine" : "Marked as normal", description: simple ? "We won't flag this one again." : "Excluded from future scans." });
  };
  const rescan = async () => {
    setScanning(true);
    try { const r = await api.scanAnomalies(); await reload(); toast({ title: "Scan complete", description: `${r.flagged} transactions flagged.` }); }
    catch (e) { toast({ type: "error", title: "Scan failed", description: e instanceof Error ? e.message : String(e) }); } finally { setScanning(false); }
  };

  if (error) return <ErrorState message={error} onRetry={reload} />;
  const items = data?.items ?? [];
  const high = items.filter((i) => i.severity === "high").length;
  const fmt = simple ? inrWords : inrCompact;
  const scatter = items.map((x) => ({ x: new Date(x.date).getTime(), y: x.amount, z: x.anomaly_score * 100, ...x }));

  return (
    <Page>
      <PageHeader copy={PAGE.anomalies} actions={<>{a === "analyst" && data?.model && <Badge tone="brand"><BrainCircuit className="h-3 w-3" />{data.model}</Badge>}<Button variant="secondary" icon={<RefreshCw className={cn("h-4 w-4", scanning && "animate-spin")} />} onClick={rescan} disabled={scanning}>{simple ? "Check again" : "Re-scan"}</Button></>} />
      {loading && !data ? <Skeleton className="h-96 rounded-xl" /> : (
        <>
          <div data-tour="hero" className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
            <Card className="p-4 sm:p-5"><div className="flex items-start justify-between gap-1"><p className="label">{simple ? "Payments to check" : a === "executive" ? "Open exceptions" : "Flagged"}</p><Explain term="anomaly" compact /></div><p className="fig-kpi mt-2 text-fg"><AnimatedNumber value={data?.count ?? 0} format={(n) => Math.round(n).toString()} /></p></Card>
            <Card className="p-4 sm:p-5"><p className="label">{simple ? "Total money involved" : "Value at stake"}</p><p className="fig-kpi mt-2 text-neg"><AnimatedNumber value={data?.total_flagged_amount ?? 0} format={fmt} /></p></Card>
            <Card className="col-span-2 p-4 sm:col-span-1 sm:p-5"><p className="label">{simple ? "Check these first" : "High severity"}</p><p className="fig-kpi mt-2 text-warn"><AnimatedNumber value={high} format={(n) => Math.round(n).toString()} /></p>{!simple && <p className="mt-1 text-xs text-subtle">score ≥ 0.80</p>}</Card>
          </div>

          {!data?.count ? (
            <Card className="mt-4"><EmptyState icon={<CheckCircle2 className="h-5 w-5" />} title="All clear" text={simple ? "Nothing unusual. Your spending looks normal." : "No anomalies detected in the current window."} /></Card>
          ) : a === "analyst" ? (
            <div className="mt-4 grid items-start gap-4 xl:grid-cols-[1.5fr_1fr]">
              <Card>
                <CardHeader title="Flagged transactions" subtitle="Sortable · export · dismiss to exclude from baseline" icon={<ShieldAlert className="h-4 w-4" />} />
                <DataTable rows={items} rowKey={(x) => x.id} exportName="finverse-anomalies.csv" caption="Flagged transactions" initialSort={{ key: "score", dir: "desc" }}
                  columns={[
                    { key: "date", label: "Date", value: (x) => x.date, hideOnMobile: true, render: (x) => <span className="whitespace-nowrap text-muted">{dateLabel(x.date)}</span> },
                    { key: "merchant", label: "Merchant", value: (x) => x.merchant, render: (x) => <div className="min-w-[150px]"><p className="font-medium text-fg">{x.merchant}</p><p className="text-2xs text-subtle sm:hidden">{dateLabel(x.date)}</p><p className="line-clamp-2 max-w-[320px] text-2xs leading-snug text-muted sm:line-clamp-none">{x.anomaly_reason}</p></div> },
                    { key: "category", label: "Category", value: (x) => x.category, hideOnMobile: true },
                    { key: "amount", label: "Amount", align: "right", value: (x) => x.amount, render: (x) => inr(x.amount) },
                    { key: "score", label: "Score", align: "right", value: (x) => +x.anomaly_score.toFixed(3), render: (x) => <Badge tone={SEV_TONE[x.severity]}>{(x.anomaly_score * 100).toFixed(0)} · {x.severity}</Badge> },
                    { key: "act", label: "", sortable: false, value: () => "", render: (x) => <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); dismiss(x.id); }}>Dismiss</Button> },
                  ]} />
              </Card>
              <div className="space-y-4">
                <Card>
                  <CardHeader title="Anomaly map" subtitle="Amount (log) vs date · size = score" icon={<Radar className="h-4 w-4" />} />
                  <div className="px-4 pt-2 sm:px-5"><ChartLegend items={[{ key: "h", label: "High", color: p.neg }, { key: "m", label: "Medium", color: p.warn }, { key: "l", label: "Low", color: p.brand }]} /></div>
                  <div className="px-2 pt-3">
                    <InViewChart height={240}>
                      <ResponsiveContainer width="100%" height="100%">
                        <ScatterChart margin={{ top: 12, right: 12, left: 0, bottom: 0 }}>
                          <CartesianGrid vertical={false} />
                          <XAxis dataKey="x" type="number" domain={["auto", "auto"]} tickFormatter={(v) => new Date(v).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} tickCount={5} {...axisProps(p)} />
                          <YAxis dataKey="y" tickFormatter={inrAxis} {...axisProps(p)} width={44} scale="log" domain={["auto", "auto"]} />
                          <ZAxis dataKey="z" range={[50, 360]} />
                          <Tooltip cursor={{ strokeDasharray: "3 3" }} content={({ active, payload }) => active && payload?.length ? <div className="rounded-lg border border-line bg-raised px-3 py-2 text-xs shadow-e3"><p className="font-semibold text-fg">{String(payload[0].payload.merchant)}</p><p className="num text-muted">{inr(Number(payload[0].payload.amount))} · {dateLabel(String(payload[0].payload.date))}</p><p className="num mt-0.5 text-subtle">Score {Math.round(Number(payload[0].payload.z))} · {String(payload[0].payload.severity)}</p></div> : null} />
                          <Scatter data={scatter} fillOpacity={0.75} animationDuration={500}>{scatter.map((d) => <Cell key={d.id} fill={d.severity === "high" ? p.neg : d.severity === "medium" ? p.warn : p.brand} />)}</Scatter>
                        </ScatterChart>
                      </ResponsiveContainer>
                    </InViewChart>
                  </div>
                </Card>
                <Card>
                  <CardHeader title="Detection pipeline" icon={<ScanSearch className="h-4 w-4" />} action={<Explain term="anomaly_score" />} />
                  <ol className="space-y-3 px-5 pb-5 pt-3 text-sm leading-relaxed text-muted sm:px-6">
                    <li><b className="text-fg">1 · Robust z-score.</b> Each spend vs your median for that merchant / category with MAD scaling.</li>
                    <li><b className="text-fg">2 · Isolation Forest.</b> 200 trees over amount, merchant rarity, weekday and payment method.</li>
                    <li><b className="text-fg">3 · Rules.</b> Same-day duplicates and large first-time merchants (e.g. unknown UPI collect).</li>
                  </ol>
                </Card>
              </div>
            </div>
          ) : (
            <Card className="mt-4">
              <CardHeader title={simple ? "Have a look at these" : "Exceptions for sign-off"} subtitle={simple ? "Most important first" : "Sorted by severity"} icon={<ShieldAlert className="h-4 w-4" />} />
              <ul className="mt-2 divide-y divide-line border-t border-line">
                <AnimatePresence initial={false}>
                  {items.map((x) => <AnomalyRow key={x.id} x={x} onDismiss={() => dismiss(x.id)} />)}
                </AnimatePresence>
              </ul>
              <ChartCaption>{simple ? `The biggest one is ${inrWords(items[0].amount)} at ${items[0].merchant}. If you don't recognise a payment, call your bank right away.` : `${high} high-severity item(s); largest ${inrCompact(Math.max(...items.map((i) => i.amount)))}.`}</ChartCaption>
            </Card>
          )}
          {simple && <ViewNote>We compare each payment with your usual habits. A flag doesn&apos;t mean something is wrong, just that it&apos;s worth a quick look.</ViewNote>}
        </>
      )}
    </Page>
  );
}

function AnomalyRow({ x, onDismiss }: { x: Anomaly; onDismiss: () => void }) {
  const a = useAudience();
  const simple = a === "simple";
  const reasons = x.anomaly_reason.split(" · ");
  return (
    <motion.li layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, x: 24, transition: { duration: 0.18 } }} className="relative px-5 py-4 sm:px-6">
      <span className={cn("absolute inset-y-3 left-0 w-[3px] rounded-r", { high: "bg-neg", medium: "bg-warn", low: "bg-brand" }[x.severity])} aria-hidden />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-md font-semibold text-fg">{x.merchant}<Badge tone={SEV_TONE[x.severity]}>{simple ? SIMPLE_SEV[x.severity] : x.severity}</Badge></p>
          <p className="text-sm text-subtle">{x.category} · {x.payment_method} · {dateLabel(x.date)}</p>
        </div>
        <p className="fig-stat text-fg">{simple ? inrWords(x.amount) : inr(x.amount)}</p>
      </div>
      <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <ul className="space-y-1">
          {reasons.map((r) => <li key={r} className="flex gap-2 text-sm text-muted"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warn" aria-hidden />{simple ? simpleReason(r) : r.replace(/,?\s*[\d.]+σ above normal/, "")}</li>)}
        </ul>
        <Button variant="secondary" size="sm" icon={<CheckCircle2 className="h-3.5 w-3.5" />} onClick={onDismiss}>{simple ? "Yes, this was me" : "Approve"}</Button>
      </div>
    </motion.li>
  );
}
