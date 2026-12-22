"use client";
import { motion } from "framer-motion";
import { ArrowRight, CheckCircle2, Circle, CircleAlert, CircleDot, Sparkles } from "lucide-react";
import Link from "next/link";
import { useAudience } from "@/lib/audience/context";
import { LIGHT_LABEL, Light } from "@/lib/audience/copy";
import type { Action } from "@/lib/audience/narrative";
import { cn, inrCompact } from "@/lib/format";
import { Card, CardHeader, rise } from "../ui/primitives";

export const LIGHT_CLS: Record<Light, { text: string; bg: string; ring: string; dot: string }> = {
  good: { text: "text-pos", bg: "bg-pos/10", ring: "border-pos/25", dot: "bg-pos" },
  watch: { text: "text-warn", bg: "bg-warn/10", ring: "border-warn/30", dot: "bg-warn" },
  act: { text: "text-neg", bg: "bg-neg/10", ring: "border-neg/25", dot: "bg-neg" },
};
const LIGHT_ICON = { good: CheckCircle2, watch: CircleDot, act: CircleAlert };

/** Traffic-light status. Icon + words, never colour alone (accessibility). */
export function LightBadge({ light, label, className }: { light: Light; label?: string; className?: string }) {
  const a = useAudience();
  const Icon = LIGHT_ICON[light];
  const c = LIGHT_CLS[light];
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium", c.text, c.bg, c.ring, className)}>
      <Icon className="h-3.5 w-3.5" aria-hidden />{label ?? LIGHT_LABEL[light][a]}
    </span>
  );
}

/** Three-dot traffic light for big Simple-mode cards. */
export function TrafficLight({ light }: { light: Light }) {
  const order: Light[] = ["act", "watch", "good"];
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-line bg-sunken px-1.5 py-1" aria-hidden>
      {order.map((l) => <span key={l} className={cn("h-2 w-2 rounded-full", l === light ? LIGHT_CLS[l].dot : "bg-fg/10")} />)}
    </span>
  );
}

/** One-sentence takeaway under each chart. */
export function ChartCaption({ children }: { children: React.ReactNode }) {
  const a = useAudience();
  if (!children) return null;
  return (
    <p className={cn("mx-5 mb-4 mt-1 flex items-start gap-2 rounded-lg bg-fg/[0.03] px-3 py-2 sm:mx-6", a === "simple" ? "text-base text-fg" : "text-sm text-muted")}>
      <Sparkles className="mt-[3px] h-3.5 w-3.5 shrink-0 text-accent" aria-hidden />
      <span><span className="sr-only">Takeaway: </span>{children}</span>
    </p>
  );
}

/** "What should I do next?" list. */
export function NextActions({ actions, title, subtitle }: { actions: Action[]; title?: string; subtitle?: string }) {
  const a = useAudience();
  return (
    <Card data-tour="actions">
      <CardHeader title={title ?? (a === "simple" ? "What should I do next?" : "Recommended actions")} subtitle={subtitle ?? (a === "simple" ? "Start at the top. Each step takes a few minutes." : "Ranked by impact")} icon={<Sparkles className="h-4 w-4" />} />
      <motion.ol initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.04 } } }} className="mt-2 divide-y divide-line border-t border-line">
        {actions.map((x, i) => (
          <motion.li key={x.id} variants={rise}>
            <Link href={x.href} className="group flex items-start gap-4 px-5 py-3.5 transition-colors duration-200 hover:bg-fg/[0.03] focus-visible:bg-fg/[0.04] sm:px-6">
              <span className={cn("mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full border text-xs font-semibold", LIGHT_CLS[x.light].ring, LIGHT_CLS[x.light].text, LIGHT_CLS[x.light].bg)}>{i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className={cn("block font-semibold text-fg", a === "simple" ? "text-md" : "text-base")}>{x.title}</span>
                <span className={cn("mt-0.5 block leading-relaxed text-muted", a === "simple" ? "text-base" : "text-sm")}>{x.why}</span>
              </span>
              {a !== "simple" && x.impact ? <span className="num hidden shrink-0 text-sm font-semibold text-fg sm:block">{inrCompact(x.impact)}</span> : null}
              <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-subtle transition-transform duration-150 group-hover:translate-x-1 group-hover:text-brand" aria-hidden />
            </Link>
          </motion.li>
        ))}
      </motion.ol>
    </Card>
  );
}

/** Small "what you're seeing" banner explaining the active view. */
export function ViewNote({ children }: { children: React.ReactNode }) {
  return (
    <p className="mt-6 flex items-start gap-2 text-xs leading-relaxed text-subtle"><Circle className="mt-1 h-1.5 w-1.5 shrink-0 fill-current" aria-hidden />{children}</p>
  );
}

/** KPI tile with optional explain + delta. */
export function Kpi({ label, value, sub, delta, deltaGood, explain, className, big }: {
  label: React.ReactNode; value: React.ReactNode; sub?: React.ReactNode; delta?: string; deltaGood?: boolean; explain?: React.ReactNode; className?: string; big?: boolean;
}) {
  return (
    <Card className={cn("p-4 sm:p-5", className)}>
      <div className="flex items-center justify-between gap-1"><span className="label truncate">{label}</span>{explain}</div>
      <p className={cn("mt-2 text-fg", big ? "fig-kpi sm:text-[32px]" : "fig-kpi")}>{value}</p>
      {(delta || sub) && (
        <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-subtle">
          {delta && <span className={cn("num rounded-md px-1.5 py-px font-semibold", deltaGood === undefined ? "bg-fg/[0.06] text-muted" : deltaGood ? "bg-pos/10 text-pos" : "bg-neg/10 text-neg")}>{delta}</span>}
          {sub && <span>{sub}</span>}
        </p>
      )}
    </Card>
  );
}
