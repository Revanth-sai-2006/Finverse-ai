"use client";
import { FileDown, FileText, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Explain } from "@/components/audience/Explain";
import { ChartCaption, LightBadge, ViewNote } from "@/components/audience/bits";
import { AllocationDonut, DecisionsList, StressTable, TrajectoryChart, execKpis } from "@/components/exec/ExecWidgets";
import { Button, Card, CardHeader, ErrorState, Page, PageHeader, PageSkeleton } from "@/components/ui/primitives";
import { loadExecBrief } from "@/lib/audience/brief";
import { PAGE } from "@/lib/audience/copy";
import { netWorthCaption } from "@/lib/audience/narrative";
import { cn, inrCompact, signedPct } from "@/lib/format";
import { useAsync } from "@/lib/hooks";

export function ExecutiveDashboard() {
  const { data: b, loading, error, reload } = useAsync(loadExecBrief, []);
  const router = useRouter();
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading || !b) return <PageSkeleton />;
  const k = b.d.kpis;
  const y10 = b.forecast.years[9];
  const month = b.asOf.toLocaleDateString("en-IN", { month: "long", year: "numeric" });

  return (
    <Page>
      <PageHeader copy={PAGE.dashboard} eyebrow={`Executive brief · ${month}`} actions={<>
        <Button variant="secondary" icon={<FileText className="h-4 w-4" />} onClick={() => router.push("/brief")}>Open report</Button>
        <Button icon={<FileDown className="h-4 w-4" />} onClick={() => router.push("/brief?print=1")}>Download brief (PDF)</Button>
      </>} />

      <Card data-tour="hero" className="overflow-hidden">
        <div className="grid lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.4fr)]">
          <div className="border-b border-line p-5 sm:p-8 lg:border-b-0 lg:border-r">
            <div className="flex items-center justify-between"><p className="label">Net worth</p><Explain term="net_worth" /></div>
            <p className="fig-hero mt-3 text-fg">{inrCompact(k.net_worth)}</p>
            <p className="mt-2 text-sm text-muted"><span className={cn("num font-medium", k.net_worth_change_pct >= 0 ? "text-pos" : "text-neg")}>{signedPct(k.net_worth_change_pct)}</span> over 12 months</p>
            <dl className="mt-6 grid grid-cols-3 gap-3 rounded-lg bg-fg/[0.03] p-3 sm:gap-4 sm:p-4">
              {[["Base · 10y", inrCompact(y10.p50)], ["Downside", inrCompact(y10.p10)], ["Upside", inrCompact(y10.p90)]].map(([l, v]) => (
                <div key={l}><dt className="text-2xs uppercase tracking-[0.06em] text-subtle">{l}</dt><dd className="fig-stat mt-1 text-[15px] text-fg sm:text-lg">{v}</dd></div>
              ))}
            </dl>
            <div className="mt-4 flex items-center gap-2 text-xs text-subtle">Downside / upside = P10 / P90 <Explain term="likely_range" /></div>
          </div>
          <div className="p-4 sm:p-6">
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 px-1"><p className="font-display text-md font-semibold text-fg">Wealth trajectory</p><span className="text-2xs text-subtle">24-mo history · 10-yr projection</span></div>
            <TrajectoryChart b={b} height={250} />
          </div>
        </div>
        <ChartCaption>{netWorthCaption(b.d.net_worth_history, "executive")} Base case reaches {inrCompact(y10.p50)} in 10 years.</ChartCaption>
      </Card>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {execKpis(b).map((m) => (
          <Card key={m.label} className="p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2"><span className="label">{m.label}</span><Explain term={m.term} /></div>
            <p className="fig-kpi mt-2 text-fg">{m.value}</p>
            <p className="mt-1 text-xs text-subtle">{m.sub}</p>
            <div className="mt-3"><LightBadge light={m.ok ? "good" : "watch"} /></div>
          </Card>
        ))}
      </div>

      <div className="mt-4 grid items-start gap-4 xl:grid-cols-[1fr_1.25fr]">
        <Card>
          <CardHeader title="Portfolio allocation" subtitle="Balance sheet composition" action={<Explain term="asset_allocation" />} />
          <div className="p-5 pt-3 sm:p-6 sm:pt-3"><AllocationDonut b={b} /></div>
        </Card>
        <Card data-tour="actions">
          <CardHeader title="Top 3 decisions" subtitle="Ranked by ₹ impact" action={<span className="text-2xs text-subtle">Select to act</span>} />
          <div className="mt-2 border-t border-line"><DecisionsList b={b} /></div>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader title="Scenario stress test" subtitle="10-year outcome vs base case" icon={<ShieldAlert className="h-4 w-4" />} action={<><Explain term="stress_test" /><Link href="/what-if" className="link text-sm">All scenarios</Link></>} />
        <StressTable b={b} className="mt-2 border-t border-line" />
        <ChartCaption>{(() => { const worst = [...b.stress].sort((a, c) => a.result.delta - c.result.delta)[0]; return worst ? `Largest exposure: ${worst.label.toLowerCase()} (${inrCompact(worst.result.delta)} at 10 years). ${b.stress.some((s) => s.result.scenario.runway_breach_month) ? "Liquidity breaches under at least one scenario." : "Liquidity holds in all scenarios."}` : ""; })()}</ChartCaption>
      </Card>
      <ViewNote>Executive view: values in lakh (L) / crore (Cr). Projections are probabilistic estimates, not SEBI-registered advice.</ViewNote>
    </Page>
  );
}
