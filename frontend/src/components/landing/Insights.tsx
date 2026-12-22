"use client";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertTriangle, ShieldCheck, TrendingUp } from "lucide-react";
import { useId, useState } from "react";
import { cn } from "@/lib/format";
import { riseChild, SectionHeading, staggerParent } from "./Motion";

type Part = "observed" | "why" | "assumptions" | "next";
const PARTS: { id: Part; label: string }[] = [
  { id: "observed", label: "Observed" },
  { id: "why", label: "Why it matters" },
  { id: "assumptions", label: "Assumptions" },
  { id: "next", label: "Next step" },
];

const CARDS = [
  {
    icon: AlertTriangle, tone: "warn", kind: "Spending pattern", title: "Dining & delivery is up 31% in 3 months",
    observed: "Average Food & Dining spend was ₹14,200 a month for Jul–Sep, against ₹10,850 for Apr–Jun. 62% of the increase is weeknight delivery orders.",
    why: "At this pace it adds roughly ₹40,000 a year to spending, which pushes your 6-month emergency-fund target out by about two months.",
    assumptions: "Categories come from merchant names on your statement. Two shared group bills marked as split are excluded. Assumes the trend neither grows nor reverses.",
    next: "Set a ₹11,500 monthly Food & Dining budget with an alert at 80%. Redirecting the difference (~₹2,700/mo) to your liquid fund closes most of the gap.",
  },
  {
    icon: ShieldCheck, tone: "brand", kind: "Resilience", title: "Your emergency fund covers 4.2 of 6 months",
    observed: "Liquid savings are ₹2.6 L. Essential monthly costs (rent, groceries, utilities, EMI, insurance) average ₹62,000.",
    why: "If income stopped for more than about four months, you would need to sell investments, possibly at a bad time, or borrow.",
    assumptions: "Essentials are taken from the last 6 months of categorised spending. Liquid means savings account + liquid fund balances you have added. Investments are not counted.",
    next: "Route ₹15,000 a month into a liquid fund or sweep FD. At that rate you reach the 6-month target in about 8 months.",
  },
  {
    icon: TrendingUp, tone: "accent", kind: "Growth opportunity", title: "A 10% yearly SIP step-up adds ~₹24 L over 10 years",
    observed: "Your ₹25,000 monthly SIP has stayed flat for 18 months while take-home income rose 9.9% over the same period.",
    why: "Raising the SIP by 10% each year grows the 10-year value from about ₹50 L to about ₹74 L, without changing the share of income you invest by much.",
    assumptions: "Constant 10% annual return compounded monthly, step-up applied every 12 months, nominal rupees. No taxes or fund expenses modelled; real returns vary.",
    next: "Enable an annual step-up on your existing SIP mandate, timed with your salary revision month. Try other rates in the forecast above first.",
  },
] as const;

export function Insights() {
  return (
    <section id="insights" aria-labelledby="insights-title" className="relative scroll-mt-20 border-y border-line bg-surface/40 py-20 sm:py-28">
      <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <SectionHeading eyebrow="AI that explains itself" title={<span id="insights-title">Every insight comes with its reasoning.</span>}
            lede="No black-box tips. Each recommendation states what was observed, why it matters to you, what it assumes, and the one step worth taking next." />
          <span className="lv-chip mb-2"><span className="h-1.5 w-1.5 rounded-full bg-warn" aria-hidden />Sample insights</span>
        </div>
        <motion.ul variants={staggerParent} initial="hidden" whileInView="show" viewport={{ once: true, margin: "-80px" }} className="mt-14 grid gap-4 lg:grid-cols-3">
          {CARDS.map((c) => <InsightCard key={c.title} c={c} />)}
        </motion.ul>
      </div>
    </section>
  );
}

function InsightCard({ c }: { c: (typeof CARDS)[number] }) {
  const [part, setPart] = useState<Part>("observed");
  const reduce = useReducedMotion();
  const base = useId();
  const toneCls = c.tone === "warn" ? "text-warn bg-warn/10 ring-warn/25" : c.tone === "brand" ? "text-brand bg-brand/10 ring-brand/25" : "text-accent bg-accent/10 ring-accent/25";
  const onKey = (e: React.KeyboardEvent) => {
    const i = PARTS.findIndex((x) => x.id === part);
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const n = PARTS[(i + (e.key === "ArrowRight" ? 1 : PARTS.length - 1)) % PARTS.length].id;
      setPart(n);
      document.getElementById(`${base}-t-${n}`)?.focus();
    }
  };
  return (
    <motion.li variants={riseChild} className="lv-tile lv-hover flex flex-col !p-0">
      <div className="p-5 sm:p-6">
        <div className="flex items-center gap-2.5">
          <span className={cn("grid h-8 w-8 place-items-center rounded-lg ring-1 ring-inset", toneCls)}><c.icon className="h-4 w-4" aria-hidden /></span>
          <p className="text-2xs font-semibold uppercase tracking-[0.1em] text-subtle">{c.kind}</p>
        </div>
        <h3 className="mt-4 text-lg font-semibold leading-snug tracking-[-0.01em] text-fg lg:min-h-[52px]">{c.title}</h3>
      </div>
      <div role="tablist" aria-label={`${c.title}: details`} onKeyDown={onKey} className="grid grid-cols-2 gap-1 border-y border-line px-3 py-2 sm:grid-cols-4 lg:grid-cols-2">
        {PARTS.map((x) => (
          <button key={x.id} id={`${base}-t-${x.id}`} role="tab" type="button" aria-selected={part === x.id} aria-controls={`${base}-p`} tabIndex={part === x.id ? 0 : -1}
            onClick={() => setPart(x.id)}
            className={cn("focus-ring relative shrink-0 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors", part === x.id ? "text-fg" : "text-subtle hover:text-fg")}>
            {part === x.id && <motion.span layoutId={`${base}-pill`} className="absolute inset-0 rounded-md bg-fg/[0.07] ring-1 ring-inset ring-line-strong" transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
            <span className="relative">{x.label}</span>
          </button>
        ))}
      </div>
      <div id={`${base}-p`} role="tabpanel" aria-labelledby={`${base}-t-${part}`} className="relative min-h-[140px] flex-1 p-5 sm:p-6">
        <AnimatePresence mode="wait" initial={false}>
          <motion.p key={part} initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? undefined : { opacity: 0, y: -4 }} transition={{ duration: 0.22 }}
            className={cn("text-sm leading-relaxed", part === "next" ? "text-fg" : "text-muted")}>
            {c[part]}
          </motion.p>
        </AnimatePresence>
      </div>
    </motion.li>
  );
}
