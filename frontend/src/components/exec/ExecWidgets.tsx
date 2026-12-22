"use client";
import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { Area, Cell, ComposedChart, Line, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from "recharts";
import { useReducedMotion } from "framer-motion";
import { ChartLegend, ChartTooltip, axisProps, useChartPalette } from "@/components/ui/data-viz";
import type { ExecBrief } from "@/lib/audience/brief";
import { badYear, balanceSheet } from "@/lib/audience/brief";
import { cn, inrAxis, inrCompact } from "@/lib/format";

/** 24-month history (solid) + 10-year projection: base case (dashed) inside its P10–P90 band. */
export function TrajectoryChart({ b, height = 260, animate = true, legend = true }: { b: ExecBrief; height?: number; animate?: boolean; legend?: boolean }) {
  const p = useChartPalette();
  const reduce = useReducedMotion();
  const anim = animate && !reduce;
  const hist = b.d.net_worth_history.slice(-24);
  const nw = b.d.kpis.net_worth;
  const data: { t: number; hist?: number; p50?: number; band?: [number, number] }[] = hist.map((h, i) => ({ t: +(-(hist.length - 1 - i) / 12).toFixed(2), hist: h.net_worth }));
  data[data.length - 1] = { ...data[data.length - 1], t: 0, hist: nw, p50: nw, band: [nw, nw] };
  b.forecast.years.slice(0, 10).forEach((y) => data.push({ t: y.year, p50: y.p50, band: [y.p10, y.p90] }));
  return (
    <div className="w-full">
      {legend && <div className="mb-1 px-1"><ChartLegend items={[{ key: "a", label: "Actual", color: p.brand, kind: "line" }, { key: "b", label: "Base case (P50)", color: p.brand, kind: "dashed" }, { key: "c", label: "Range P10–P90", color: p.brand, kind: "band" }]} /></div>}
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <defs><linearGradient id="trajBand" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={p.brand} stopOpacity={0.3} /><stop offset="100%" stopColor={p.brand} stopOpacity={0.1} /></linearGradient></defs>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="t" type="number" domain={[-2, 10]} ticks={[-2, -1, 0, 2, 4, 6, 8, 10]} tickFormatter={(v) => (v === 0 ? "Today" : v < 0 ? `${v}y` : `+${v}y`)} {...axisProps(p)} />
            <YAxis tickFormatter={inrAxis} {...axisProps(p)} width={48} />
            <Tooltip content={<ChartTooltip labelFormatter={(l) => (Number(l) < 0 ? `${Math.abs(Number(l) * 12).toFixed(0)} months ago` : Number(l) === 0 ? "Today" : `Year ${l}`)} formatter={(v) => inrCompact(v)}
              footer={(r) => Array.isArray(r.band) && r.band[0] !== r.band[1] ? <span>Range <b className="num text-fg">{inrCompact(r.band[0])} – {inrCompact(r.band[1])}</b></span> : null} />} />
            <Area type="monotone" dataKey="band" name="Range" stroke={p.brand} strokeOpacity={0.25} strokeWidth={1} fill="url(#trajBand)" isAnimationActive={anim} animationDuration={1200} animationEasing="ease-out" />
            <Line type="monotone" dataKey="hist" name="Actual" stroke={p.brand} strokeWidth={2.4} dot={false} activeDot={{ r: 4, strokeWidth: 0 }} isAnimationActive={anim} animationDuration={1100} animationEasing="ease-out" connectNulls />
            <Line type="monotone" dataKey="p50" name="Base case" stroke={p.brand} strokeWidth={2} strokeDasharray="5 4" dot={false} activeDot={{ r: 4, strokeWidth: 0 }} isAnimationActive={anim} animationDuration={1400} connectNulls />
            <ReferenceLine x={0} stroke={p.axis} strokeOpacity={0.6} strokeDasharray="2 3" />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function AllocationDonut({ b, size = 168, stacked }: { b: ExecBrief; size?: number; stacked?: boolean }) {
  const p = useChartPalette();
  const rows = balanceSheet(b.d);
  const gross = rows.reduce((s, r) => s + r.value, 0);
  const colors = [p.brand, p.accent, p.slate];
  return (
    <div className={cn("flex flex-col items-center gap-5", !stacked && "sm:flex-row")}>
      <div style={{ width: size, height: size }} className="relative shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={rows} dataKey="value" nameKey="label" innerRadius={size * 0.33} outerRadius={size * 0.47} paddingAngle={2} stroke="none" isAnimationActive={false}>
              {rows.map((r, i) => <Cell key={r.key} fill={colors[i % colors.length]} />)}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"><span className="text-2xs uppercase tracking-[0.08em] text-subtle">Gross</span><span className="num text-md font-semibold text-fg">{inrCompact(gross)}</span></div>
      </div>
      <table className="w-full text-sm">
        <caption className="sr-only">Balance sheet allocation</caption>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.key} className="border-b border-line">
              <th scope="row" className="whitespace-nowrap py-2 text-left font-normal text-muted"><span className="mr-2 inline-block h-2 w-2 rounded-sm align-middle" style={{ background: colors[i % colors.length] }} />{r.label}</th>
              <td className="num whitespace-nowrap py-2 text-right text-fg">{inrCompact(r.value)}</td>
              <td className="num w-14 py-2 text-right text-subtle">{((r.value / Math.max(gross, 1)) * 100).toFixed(0)}%</td>
            </tr>
          ))}
          <tr className="border-b border-line">
            <th scope="row" className="py-2 text-left font-normal text-muted"><span className="mr-2 inline-block h-2 w-2 rounded-sm bg-neg align-middle" />Liabilities</th>
            <td className="num whitespace-nowrap py-2 text-right text-neg">−{inrCompact(b.d.kpis.debt)}</td>
            <td className="num py-2 text-right text-subtle">{b.x.debtRatio.toFixed(0)}%</td>
          </tr>
          <tr><th scope="row" className="pt-2 text-left font-medium text-fg">Net worth</th><td className="num whitespace-nowrap pt-2 text-right font-semibold text-fg">{inrCompact(b.d.kpis.net_worth)}</td><td /></tr>
        </tbody>
      </table>
    </div>
  );
}

export function DecisionsList({ b, links = true }: { b: ExecBrief; links?: boolean }) {
  return (
    <ol className="divide-y divide-line">
      {b.decisions.map((dec, i) => {
        const inner = (
          <>
            <span className="num grid h-7 w-7 shrink-0 place-items-center rounded-md bg-brand/10 text-sm font-semibold text-brand">{i + 1}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-base font-semibold text-fg">{dec.title}</span>
              <span className="mt-0.5 block text-sm leading-relaxed text-muted">{dec.rationale}</span>
            </span>
            <span className="shrink-0 text-right">
              <span className="num block text-md font-semibold text-pos">+{inrCompact(dec.impact)}</span>
              <span className="block text-2xs uppercase tracking-[0.06em] text-subtle">{dec.impactLabel}</span>
            </span>
            {links && <ArrowUpRight className="mt-1 h-4 w-4 shrink-0 text-subtle transition-colors group-hover:text-fg" aria-hidden />}
          </>
        );
        return (
          <li key={dec.id} className="avoid-break">
            {links ? <Link href={dec.href} className="group flex items-start gap-4 px-5 py-4 transition-colors hover:bg-fg/[0.03] sm:px-6">{inner}</Link> : <div className="flex items-start gap-4 py-3">{inner}</div>}
          </li>
        );
      })}
    </ol>
  );
}

export function StressTable({ b, className }: { b: ExecBrief; className?: string }) {
  const base = b.stress[0]?.result.baseline.final_net_worth ?? 0;
  return (
    <div className={cn("overflow-x-auto", className)}>
      <table className="w-full text-sm">
        <caption className="sr-only">Scenario stress test summary at 10 years</caption>
        <thead><tr className="border-b border-line text-2xs uppercase tracking-[0.06em] text-subtle">
          <th scope="col" className="px-5 py-2 text-left font-medium">Scenario</th>
          <th scope="col" className="px-3 py-2 text-right font-medium">Net worth · 10y</th>
          <th scope="col" className="px-3 py-2 text-right font-medium">Δ vs base</th>
          <th scope="col" className="px-5 py-2 text-right font-medium">Liquidity</th>
        </tr></thead>
        <tbody>
          <tr className="border-b border-line"><th scope="row" className="px-5 py-2.5 text-left font-medium text-fg">Base case <span className="font-normal text-subtle">· no shocks</span></th><td className="num px-3 py-2.5 text-right text-fg">{inrCompact(base)}</td><td className="num px-3 py-2.5 text-right text-subtle">–</td><td className="px-5 py-2.5 text-right text-subtle">–</td></tr>
          {b.stress.map((s) => (
            <tr key={s.id} className="border-b border-line last:border-0">
              <th scope="row" className="px-5 py-2.5 text-left font-normal text-muted">{s.label}</th>
              <td className="num px-3 py-2.5 text-right text-fg">{inrCompact(s.result.scenario.final_net_worth)}</td>
              <td className={cn("num px-3 py-2.5 text-right font-medium", s.result.delta >= 0 ? "text-pos" : "text-neg")}>{s.result.delta >= 0 ? "+" : "−"}{inrCompact(Math.abs(s.result.delta))} <span className="text-2xs font-normal text-subtle">({s.result.delta_pct.toFixed(0)}%)</span></td>
              <td className="px-5 py-2.5 text-right text-xs">{s.result.scenario.runway_breach_month ? <span className="text-neg">Breach · month {s.result.scenario.runway_breach_month}</span> : <span className="text-pos">Holds</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="px-5 pb-3 pt-1 text-2xs text-subtle">Deterministic scenario engine at default economy (6% inflation, 11% returns); may differ slightly from the Monte Carlo median.</p>
    </div>
  );
}

export function execKpis(b: ExecBrief) {
  const k = b.d.kpis;
  const by = badYear(b.risk, k.investments);
  const equity = b.risk.allocation.filter((a) => /equity|stock|international/i.test(a.asset)).reduce((s, a) => s + a.pct, 0);
  return [
    { label: "Liquidity", value: `${b.x.runway.toFixed(1)} months`, sub: `${inrCompact(k.cash)} cash · policy 6 mo`, ok: b.x.runway >= 6, term: "liquidity" as const },
    { label: "Risk exposure", value: b.risk.profile, sub: `${equity}% growth assets · bad year ${inrCompact(by.amount)}`, ok: true, term: "risk_profile" as const },
    { label: "Leverage", value: `${b.x.dti.toFixed(1)}% DTI`, sub: `${inrCompact(k.debt)} debt · ${b.x.debtRatio.toFixed(0)}% of assets`, ok: b.x.dti <= 15, term: "debt_to_income" as const },
    { label: "Planning index", value: `${Math.round(b.health.score)} / 100`, sub: `${b.health.label} · grade ${b.health.grade}`, ok: b.health.score >= 65, term: "health_score" as const },
  ];
}
