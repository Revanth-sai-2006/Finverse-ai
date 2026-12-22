"use client";
import { motion } from "framer-motion";
import { BrainCircuit, ClipboardList, PieChart as PieIcon, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { Explain } from "@/components/audience/Explain";
import { ChartCaption } from "@/components/audience/bits";
import { useToast } from "@/components/ui/Toast";
import { ChartTooltip, useChartPalette } from "@/components/ui/data-viz";
import { Badge, Button, Card, CardHeader, ErrorState, Page, PageHeader, PageSkeleton } from "@/components/ui/primitives";
import { api } from "@/lib/api";
import { badYear } from "@/lib/audience/brief";
import { useAudience } from "@/lib/audience/context";
import { PAGE } from "@/lib/audience/copy";
import { RISK_PERSONA, simpleAsset } from "@/lib/audience/narrative";
import { RISK_QUESTIONS } from "@/lib/constants";
import { cn, inrCompact, inrWords } from "@/lib/format";
import { useAsync } from "@/lib/hooks";
import type { RiskAnswers, RiskResult } from "@/lib/types";

export default function RiskPage() {
  const a = useAudience();
  const { data, loading, error, reload, setData } = useAsync(() => Promise.all([api.risk(), api.dashboard()]), []);
  const { toast } = useToast();
  const p = useChartPalette();
  const [answers, setAnswers] = useState<RiskAnswers>({ horizon: 3, loss_reaction: 2, knowledge: 2, income_stability: 3, experience: 2, goal_priority: 2 });
  const [busy, setBusy] = useState(false);
  const risk = data?.[0];
  useEffect(() => { if (risk?.answers) setAnswers((s) => ({ ...s, ...risk.answers })); }, [risk?.answers]);

  const assess = async () => {
    if (!data) return;
    setBusy(true);
    try {
      const r = await api.assessRisk(answers);
      setData([{ ...r, answers }, data[1]]);
      toast({ title: a === "simple" ? `Your style: ${RISK_PERSONA[r.profile].name}` : `Profile: ${r.profile}`, description: a === "simple" ? RISK_PERSONA[r.profile].line : `${(r.confidence * 100).toFixed(0)}% confidence · ${r.method}` });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) { toast({ type: "error", title: "Assessment failed", description: e instanceof Error ? e.message : String(e) }); } finally { setBusy(false); }
  };

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading || !data || !risk) return <PageSkeleton />;
  const d = data[1];
  const colors = [p.brand, p.accent, p.series[2], p.series[4], p.slate, p.series[5], p.series[8]];
  const profileColor = { Conservative: p.accent, Moderate: p.brand, Aggressive: p.warn }[risk.profile];
  const by = badYear(risk, d.kpis.investments);
  const simple = a === "simple";
  const equity = risk.allocation.filter((x) => /equity|stock|international/i.test(x.asset)).reduce((s, x) => s + x.pct, 0);

  return (
    <Page>
      <PageHeader copy={PAGE.risk} />
      <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
        <Card data-tour="hero" className="p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <p className="label">{simple ? "Your investing style" : a === "executive" ? "Mandate" : "Predicted profile"}</p>
            {a === "analyst" ? <Badge tone="brand"><BrainCircuit className="h-3 w-3" />{risk.method}{risk.model_accuracy ? ` · acc ${(risk.model_accuracy * 100).toFixed(0)}%` : ""}</Badge> : <Explain term="risk_profile" />}
          </div>
          <motion.h2 key={risk.profile} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="mt-3 font-display text-[34px] font-semibold leading-tight tracking-[-0.03em] text-fg sm:text-4xl">
            {simple ? RISK_PERSONA[risk.profile].name : risk.profile}
          </motion.h2>
          {simple ? (
            <>
              <p className="mt-2 text-md leading-relaxed text-fg sm:text-lg">{RISK_PERSONA[risk.profile].line}</p>
              <p className="mt-3 text-base text-muted">On average your money might grow about <b className="text-fg">{risk.expected_return_pct}% a year</b>. In a bad year, it could drop by around <b className="text-fg">{inrWords(Math.abs(by.amount))}</b> before recovering. That&apos;s normal.</p>
            </>
          ) : a === "executive" ? (
            <dl className="mt-5 grid grid-cols-3 gap-3 rounded-lg bg-fg/[0.03] p-3 sm:gap-4 sm:p-4">
              {[["Expected return", `${risk.expected_return_pct}% p.a.`], ["Volatility", `${risk.expected_volatility_pct}%`], ["Bad-year drawdown", inrCompact(by.amount)]].map(([l, v]) => <div key={l}><dt className="text-2xs uppercase tracking-[0.06em] text-subtle">{l}</dt><dd className="fig-stat mt-1 text-fg">{v}</dd></div>)}
            </dl>
          ) : (
            <p className="mt-1 text-sm text-muted">{(risk.confidence * 100).toFixed(0)}% confidence · E[r] {risk.expected_return_pct}% · σ {risk.expected_volatility_pct}% · μ−2σ drawdown {by.pct.toFixed(1)}% ({inrCompact(by.amount)})</p>
          )}
          <div className="mt-6">
            <div className="relative h-1.5 rounded-full" role="img" aria-label={`Risk score ${Math.round(risk.risk_score)} of 100`} style={{ background: `linear-gradient(90deg, ${p.accent}, ${p.brand}, ${p.warn})` }}>
              <motion.div className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-fg shadow-e2" initial={{ left: "0%" }} animate={{ left: `${risk.risk_score}%` }} transition={{ duration: 0.6, ease: [0.2, 0, 0, 1] }} />
            </div>
            <div className="mt-2 flex justify-between text-2xs text-subtle"><span>{simple ? "Careful" : "Conservative"}</span><span>{simple ? "Balanced" : "Moderate"}</span><span>{simple ? "Growth" : "Aggressive"}</span></div>
          </div>
          {a === "analyst" && (
            <div className="mt-6 space-y-2">
              <p className="label">Class probabilities</p>
              {Object.entries(risk.probabilities).map(([k, v]) => (
                <div key={k} className="grid grid-cols-[100px_1fr_44px] items-center gap-3 text-sm">
                  <span className="text-muted">{k}</span>
                  <div className="h-1.5 overflow-hidden rounded-full bg-fg/[0.07]"><motion.div className={cn("h-full origin-left rounded-full", k === risk.profile ? "bg-brand" : "bg-slate-400/50")} initial={{ scaleX: 0 }} animate={{ scaleX: v }} transition={{ duration: 0.5 }} /></div>
                  <span className={cn("num text-right text-xs", k === risk.profile ? "font-semibold text-fg" : "text-muted")}>{(v * 100).toFixed(1)}%</span>
                </div>
              ))}
            </div>
          )}
          {!simple && <ul className="mt-5 space-y-1.5 text-sm text-muted">{risk.rationale.map((r, i) => <li key={i} className="flex gap-2"><span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-accent" />{r}</li>)}</ul>}
        </Card>

        <Card>
          <CardHeader title={simple ? "How we'd suggest splitting your investments" : "Suggested asset allocation"} subtitle={simple ? "Out of every ₹100 you invest" : "Age-based glide path"} icon={<PieIcon className="h-4 w-4" />} action={<Explain term="asset_allocation" compact />} />
          <div className="grid items-center gap-4 p-5 pt-3 sm:grid-cols-[200px_1fr] sm:p-6 sm:pt-3">
            <div className="relative mx-auto h-48 w-48">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={risk.allocation} dataKey="pct" nameKey="asset" innerRadius={62} outerRadius={88} paddingAngle={2} stroke="none" animationDuration={1000} animationEasing="ease-out">
                    {risk.allocation.map((x, i) => <Cell key={x.asset} fill={colors[i % colors.length]} />)}
                  </Pie>
                  <Tooltip content={<ChartTooltip formatter={(v) => `${v}%`} />} />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"><ShieldCheck className="h-5 w-5" style={{ color: profileColor }} aria-hidden /><span className="mt-1 text-xs text-muted">{simple ? RISK_PERSONA[risk.profile].name : risk.profile}</span></div>
            </div>
            <ul className="space-y-3">
              {risk.allocation.map((x, i) => (
                <li key={x.asset}>
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="flex items-center gap-2 font-medium text-fg"><span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: colors[i % colors.length] }} />{simple ? simpleAsset(x.asset) : x.asset}</span>
                    <span className="num font-semibold text-fg">{simple ? `₹${x.pct}` : `${x.pct}%`}</span>
                  </div>
                  {!simple && <p className="ml-[18px] text-2xs text-subtle">{x.instruments.join(" · ")}</p>}
                  {a === "executive" && <p className="num ml-[18px] text-2xs text-muted">{inrCompact((d.kpis.investments * x.pct) / 100)} on current book</p>}
                </li>
              ))}
            </ul>
          </div>
          <ChartCaption>{simple ? `About ₹${equity} of every ₹100 goes into growth investments like shares, the rest into safer options and gold.` : `${equity}% growth assets / ${100 - equity}% defensive. ${a === "executive" ? `Investment book ${inrCompact(d.kpis.investments)}.` : ""}`}</ChartCaption>
        </Card>
      </div>

      <div className={cn("mt-4 grid items-start gap-4", a === "analyst" && "lg:grid-cols-[1fr_1.2fr]")}>
        {a === "analyst" && <Drivers risk={risk} />}
        {a !== "executive" && (
          <Card>
            <CardHeader title={simple ? "Answer a few questions again" : "Retake the questionnaire"} subtitle={simple ? "Six quick questions. There are no wrong answers." : "Six items · instant re-classification"} icon={<ClipboardList className="h-4 w-4" />} />
            <div className="space-y-5 p-5 pt-3 sm:p-6 sm:pt-3">
              {RISK_QUESTIONS.map((q) => (
                <fieldset key={q.key}>
                  <legend className="mb-2 text-sm font-medium text-fg">{q.q}</legend>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4" role="radiogroup" aria-label={q.q}>
                    {q.options.map((o, i) => {
                      const on = answers[q.key] === i + 1;
                      return <button key={o} role="radio" aria-checked={on} onClick={() => setAnswers({ ...answers, [q.key]: i + 1 })} className={cn("focus-ring min-h-9 rounded-lg border px-2 py-2 text-xs transition-colors", on ? "border-brand bg-brand/[0.12] font-semibold text-fg ring-1 ring-inset ring-brand/40" : "border-line bg-surface text-muted hover:border-line-strong hover:text-fg")}>{o}</button>;
                    })}
                  </div>
                </fieldset>
              ))}
              <Button className="w-full" onClick={assess} loading={busy} icon={<BrainCircuit className="h-4 w-4" />}>{simple ? "Show my investing style" : "Run assessment"}</Button>
            </div>
          </Card>
        )}
      </div>
    </Page>
  );
}

function Drivers({ risk }: { risk: RiskResult }) {
  const max = Math.max(...risk.drivers.map((d) => Math.abs(d.effect)), 0.01);
  return (
    <Card>
      <CardHeader title="Feature drivers" subtitle="Importance × standardised deviation from population" icon={<BrainCircuit className="h-4 w-4" />} />
      <div className="space-y-2 p-5 pt-3 sm:p-6 sm:pt-3">
        {risk.drivers.slice(0, 11).map((d) => {
          const pos = d.effect >= 0;
          return (
            <div key={d.feature} className="grid grid-cols-[130px_1fr_52px] items-center gap-3 text-xs">
              <span className="truncate text-muted">{d.label}</span>
              <div className="relative h-3"><div className="absolute inset-y-0 left-1/2 w-px bg-fg/15" /><div className={cn("absolute top-0 h-3 rounded-sm", pos ? "left-1/2 bg-brand/80" : "right-1/2 bg-slate-400/60")} style={{ width: `${(Math.abs(d.effect) / max) * 50}%` }} /></div>
              <span className={cn("num text-right", pos ? "text-brand" : "text-muted")}>{pos ? "+" : ""}{d.effect.toFixed(3)}</span>
            </div>
          );
        })}
        <p className="pt-2 text-2xs text-subtle">Positive raises risk capacity; negative lowers it. Importance from the trained XGBoost model.</p>
      </div>
    </Card>
  );
}
