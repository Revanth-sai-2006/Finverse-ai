"use client";
import { ArrowLeft, Printer } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { AllocationDonut, DecisionsList, StressTable, TrajectoryChart, execKpis } from "@/components/exec/ExecWidgets";
import { Logo } from "@/components/layout/Logo";
import { Button, ErrorState, Skeleton } from "@/components/ui/primitives";
import { session } from "@/lib/api";
import { badYear, loadExecBrief } from "@/lib/audience/brief";
import { usePrefs } from "@/lib/audience/context";
import { workspaceName } from "@/components/layout/AppShell";
import { inrCompact, signedPct } from "@/lib/format";
import { useAsync, useMounted } from "@/lib/hooks";

/**
 * Board-style, A4 one-page executive brief. Always rendered in the light (paper) theme so
 * print-to-PDF looks like a private-bank report. ?print=1 opens the print dialog automatically.
 */
export default function BriefPage() {
  const router = useRouter();
  const { forceTheme } = usePrefs();
  const mounted = useMounted();
  const authed = mounted && session.isAuthed;

  useEffect(() => { if (!session.isAuthed) router.replace("/login"); }, [router]);
  // force the paper theme while the report is open; the user's theme returns afterwards
  useEffect(() => { forceTheme("light"); return () => forceTheme(null); }, [forceTheme]);

  const { data: b, error, reload } = useAsync(() => (session.isAuthed ? loadExecBrief() : Promise.reject(new Error("Please log in"))), []);

  useEffect(() => {
    if (!b) return;
    if (new URLSearchParams(window.location.search).get("print") === "1") {
      const t = setTimeout(() => window.print(), 700);
      return () => clearTimeout(t);
    }
  }, [b]);

  if (!authed) return null;
  if (error) return <div className="p-10"><ErrorState message={error} onRetry={reload} /></div>;

  const user = session.user;
  const k = b?.d.kpis;
  const y10 = b?.forecast.years[9];
  const y20 = b?.forecast.years[19];
  const by = b ? badYear(b.risk, b.d.kpis.investments) : null;

  return (
    <div className="min-h-screen bg-canvas py-6 print:py-0">
      <div className="no-print mx-auto mb-4 flex max-w-[860px] items-center justify-between px-4">
        <Link href="/dashboard" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg"><ArrowLeft className="h-4 w-4" />Back to app</Link>
        <div className="flex items-center gap-2">
          <span className="hidden text-xs text-subtle sm:inline">Tip: choose “Save as PDF” in the print dialog</span>
          <Button variant="primary" icon={<Printer className="h-4 w-4" />} onClick={() => window.print()} disabled={!b}>Print / Save PDF</Button>
        </div>
      </div>

      <article className="print-page mx-auto max-w-[860px] rounded-xl border border-line bg-surface px-5 py-7 shadow-e2 sm:px-12 sm:py-9" aria-label="Executive brief">
        <header className="flex flex-col items-start justify-between gap-4 border-b border-fg/80 pb-5 sm:flex-row sm:gap-6 print:flex-row">
          <div>
            <Logo size={24} />
            <p className="mt-5 text-2xs font-medium uppercase tracking-[0.14em] text-accent">Executive wealth brief · Private & confidential</p>
            <h1 className="mt-1 font-display text-[28px] font-semibold leading-tight tracking-[-0.02em] text-fg sm:text-3xl">{workspaceName(user)}</h1>
          </div>
          <dl className="shrink-0 text-xs text-muted sm:text-right print:text-right">
            <div><dt className="inline text-subtle">Prepared for </dt><dd className="inline font-medium text-fg">{user?.full_name}</dd></div>
            <div className="mt-0.5"><dt className="inline text-subtle">As of </dt><dd className="inline num">{(b?.asOf ?? new Date()).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}</dd></div>
            <div className="mt-0.5"><dt className="inline text-subtle">Currency </dt><dd className="inline">INR · L = lakh, Cr = crore</dd></div>
          </dl>
        </header>

        {!b || !k || !y10 || !y20 || !by ? (
          <div className="space-y-4 py-8"><Skeleton className="h-24" /><Skeleton className="h-60" /><Skeleton className="h-40" /></div>
        ) : (
          <>
            <section className="avoid-break grid grid-cols-2 gap-y-5 border-b border-line py-5 sm:grid-cols-4 print:grid-cols-4">
              {[
                ["Net worth", inrCompact(k.net_worth), `${signedPct(k.net_worth_change_pct)} · 12 mo`],
                ["Base case · 10y", inrCompact(y10.p50), `range ${inrCompact(y10.p10)} – ${inrCompact(y10.p90)}`],
                ["Base case · 20y", inrCompact(y20.p50), `range ${inrCompact(y20.p10)} – ${inrCompact(y20.p90)}`],
                ["Planning index", `${Math.round(b.health.score)}/100`, `${b.health.label} · grade ${b.health.grade}`],
              ].map(([l, v, s], i) => (
                <div key={l} className={i % 2 ? "border-l border-line pl-4" : i ? "pr-4 sm:border-l sm:border-line sm:pl-4 print:border-l print:pl-4" : "pr-4"}>
                  <p className="text-2xs uppercase tracking-[0.08em] text-subtle">{l}</p>
                  <p className="num mt-1 font-display text-xl font-semibold tracking-[-0.02em] text-fg sm:text-2xl">{v}</p>
                  <p className="num mt-0.5 text-2xs text-muted">{s}</p>
                </div>
              ))}
            </section>

            <section className="avoid-break border-b border-line py-5">
              <h2 className="mb-1 text-sm font-semibold text-fg">Summary</h2>
              <p className="text-sm leading-relaxed text-muted">
                Net worth stands at <b className="text-fg">{inrCompact(k.net_worth)}</b>, {k.net_worth_change_pct >= 0 ? "up" : "down"} {Math.abs(k.net_worth_change_pct).toFixed(1)}% over twelve months, with a {k.savings_rate.toFixed(0)}% savings rate and {inrCompact(k.monthly_investment)} deployed monthly.
                Liquidity covers <b className="text-fg">{b.x.runway.toFixed(1)} months</b> of essential spend {b.x.runway >= 6 ? "(above the 6-month policy)" : "(below the 6-month policy)"}; leverage is {b.x.dti.toFixed(1)}% of income.
                The {b.risk.profile.toLowerCase()} mandate targets {b.risk.expected_return_pct}% p.a. with an estimated bad-year drawdown of {inrCompact(Math.abs(by.amount))} on the investment book.
                {b.anomalies.count ? ` ${b.anomalies.count} exceptions (${inrCompact(b.anomalies.total_flagged_amount)}) await review.` : " No open exceptions."}
              </p>
            </section>

            <section className="avoid-break grid gap-6 border-b border-line py-5 sm:grid-cols-[1.5fr_1fr]">
              <div>
                <h2 className="mb-2 text-sm font-semibold text-fg">Wealth trajectory</h2>
                <TrajectoryChart b={b} height={200} animate={false} legend={false} />
                <p className="mt-1 text-2xs text-subtle">Solid: 24-month history. Dashed: base case (P50). Band: downside–upside (P10–P90), {b.forecast.assumptions.paths} simulated paths.</p>
              </div>
              <div>
                <h2 className="mb-2 text-sm font-semibold text-fg">Balance sheet</h2>
                <AllocationDonut b={b} size={120} stacked />
              </div>
            </section>

            <section className="avoid-break border-b border-line py-5">
              <h2 className="text-sm font-semibold text-fg">Key indicators</h2>
              <div className="mt-2 grid grid-cols-2 gap-x-6 sm:grid-cols-4">
                {execKpis(b).map((m) => (
                  <div key={m.label} className="border-t border-line py-2">
                    <p className="text-2xs uppercase tracking-[0.08em] text-subtle">{m.label}</p>
                    <p className="num text-md font-semibold text-fg">{m.value}</p>
                    <p className="text-2xs text-muted">{m.sub}</p>
                  </div>
                ))}
              </div>
            </section>

            <section className="avoid-break border-b border-line py-5">
              <h2 className="text-sm font-semibold text-fg">Recommended decisions</h2>
              <DecisionsList b={b} links={false} />
            </section>

            <section className="avoid-break py-5">
              <h2 className="mb-2 text-sm font-semibold text-fg">Stress test · 10-year horizon</h2>
              <div className="-mx-5"><StressTable b={b} /></div>
            </section>

            <footer className="mt-2 border-t border-line pt-3 text-2xs leading-relaxed text-subtle">
              Generated by finVerse AI from your transactions and profile. Forecasts use LSTM / statistical cash-flow models with Monte Carlo simulation; scenarios use a deterministic monthly engine.
              Figures are estimates for planning only and are not SEBI-registered investment advice.
            </footer>
          </>
        )}
      </article>
    </div>
  );
}
