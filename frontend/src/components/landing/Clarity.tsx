"use client";
import { AnimatePresence, motion, useInView, useReducedMotion } from "framer-motion";
import { ArrowDown, ArrowRight, RotateCcw, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/format";
import { EASE_OUT, Reveal, SectionHeading, useLandingPalette } from "./Motion";

type Cat = "Income" | "Food & Dining" | "Groceries" | "Utilities" | "EMI" | "Investments";
const TX: { raw: string; amt: string; merchant: string; cat: Cat; credit?: boolean }[] = [
  { raw: "NEFT CR ACME TECH PVT LTD SAL SEP", amt: "+1,78,000.00", merchant: "Acme Tech · salary", cat: "Income", credit: true },
  { raw: "ACH D- ICICIPRU MF SIP 88213", amt: "25,000.00", merchant: "ICICI Pru MF · SIP", cat: "Investments" },
  { raw: "NACH DR HDFC LTD EMI 0093/HL", amt: "16,200.00", merchant: "HDFC · home loan", cat: "EMI" },
  { raw: "POS 4512XXXX BIGBASKET BLR", amt: "3,186.40", merchant: "BigBasket", cat: "Groceries" },
  { raw: "UPI/BESCOM/bescom.bbps@hdfc", amt: "1,940.00", merchant: "BESCOM · electricity", cat: "Utilities" },
  { raw: "UPI/ZOMATO LTD/zomato@hdfcbank", amt: "742.00", merchant: "Zomato", cat: "Food & Dining" },
  { raw: "UPI/SWIGGY/swiggy@icici/4471", amt: "486.00", merchant: "Swiggy", cat: "Food & Dining" },
];
const CAT_TONE: Record<Cat, string> = {
  Income: "text-pos border-pos/25 bg-pos/10",
  Investments: "text-brand border-brand/30 bg-brand/10",
  EMI: "text-muted border-line-strong bg-fg/[0.04]",
  Groceries: "text-accent border-accent/25 bg-accent/10",
  Utilities: "text-cyan border-cyan/25 bg-cyan/10",
  "Food & Dining": "text-warn border-warn/30 bg-warn/10",
};
const MONTH = [
  { k: "Investments", v: 31300 },
  { k: "EMI", v: 16200 },
  { k: "Food & Dining", v: 14200, flag: true },
  { k: "Groceries", v: 11800 },
  { k: "Utilities", v: 4900 },
];

export function Clarity() {
  const p = useLandingPalette();
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-120px" });
  const [step, setStep] = useState(0);
  const [run, setRun] = useState(0);

  useEffect(() => {
    if (!inView) return;
    if (reduce) { setStep(3); return; }
    setStep(1);
    const a = setTimeout(() => setStep(2), 1300);
    const b = setTimeout(() => setStep(3), 2600);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [inView, reduce, run]);

  const replay = () => { setStep(0); setTimeout(() => setRun((r) => r + 1), 60); };
  const max = Math.max(...MONTH.map((m) => m.v));

  return (
    <section id="features" aria-labelledby="clarity-title" className="relative scroll-mt-20 py-20 sm:py-28">
      <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
        <div className="grid items-end gap-8 lg:grid-cols-[1.1fr_1fr]">
          <SectionHeading eyebrow="Financial clarity" title={<span id="clarity-title">From a messy statement to one clear sentence.</span>} />
          <Reveal delay={0.1}>
            <p className="text-md leading-relaxed text-muted lg:pb-2">
              Bank narrations are written for banks. finVerse cleans each line, names the merchant, puts it in a category and then looks across months to tell you what actually changed.
            </p>
          </Reveal>
        </div>

        <Reveal delay={0.1} className="mt-14">
          <div ref={ref} className="lv-frame grid lg:grid-cols-[1.15fr_auto_1fr_auto_0.95fr]">
            {/* 01 raw */}
            <Col n="01" title="Raw transactions" note="As exported from your bank">
              <ul className="space-y-1.5 font-mono text-[11.5px]">
                {TX.map((t, i) => (
                  <motion.li key={t.raw + run} initial={reduce ? false : { opacity: 0, x: -10 }} animate={step >= 1 ? { opacity: 1, x: 0 } : { opacity: 0, x: -10 }}
                    transition={{ delay: i * 0.12, duration: 0.45, ease: EASE_OUT }}
                    className={cn("flex items-center justify-between gap-3 rounded-md border border-line px-2.5 py-2 transition-colors duration-500", step >= 2 ? "text-subtle" : "text-muted")}>
                    <span className="truncate">{t.raw}</span>
                    <span className={cn("num shrink-0", t.credit ? "text-pos" : "")}>{t.amt}</span>
                  </motion.li>
                ))}
              </ul>
            </Col>
            <Arrow active={step >= 2} />
            {/* 02 categorised */}
            <Col n="02" title="Categorised" note="Merchant named · category assigned">
              <ul className="space-y-1.5">
                {TX.map((t, i) => (
                  <motion.li key={t.merchant + run} initial={reduce ? false : { opacity: 0, x: -10 }} animate={step >= 2 ? { opacity: 1, x: 0 } : { opacity: 0, x: -10 }}
                    transition={{ delay: i * 0.1, duration: 0.45, ease: EASE_OUT }}
                    className="flex items-center justify-between gap-2 rounded-md border border-line bg-fg/[0.02] px-2.5 py-[7px]">
                    <span className="truncate text-sm text-fg">{t.merchant}</span>
                    <span className={cn("shrink-0 rounded-full border px-2 py-px text-[10.5px] font-medium", CAT_TONE[t.cat])}>{t.cat}</span>
                  </motion.li>
                ))}
              </ul>
            </Col>
            <Arrow active={step >= 3} />
            {/* 03 insight */}
            <Col n="03" title="Insight" note="September, by category">
              <div className="space-y-3">
                {MONTH.map((m, i) => (
                  <div key={m.k}>
                    <div className="flex justify-between text-xs"><span className={m.flag ? "font-medium text-fg" : "text-muted"}>{m.k}</span><span className="num text-muted">₹{(m.v / 1000).toFixed(1)}K</span></div>
                    <div className="mt-1 h-1.5 rounded-full" style={{ background: p.track }}>
                      <motion.div className="h-full rounded-full" style={{ background: m.flag ? p.warn : p.brand, opacity: m.flag ? 1 : 0.7 }}
                        initial={reduce ? false : { width: 0 }} animate={{ width: step >= 3 ? `${(m.v / max) * 100}%` : 0 }} transition={{ delay: i * 0.08, duration: 0.8, ease: EASE_OUT }} />
                    </div>
                  </div>
                ))}
              </div>
              <AnimatePresence>
                {step >= 3 && (
                  <motion.div key={"ins" + run} initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5, duration: 0.5, ease: EASE_OUT }}
                    className="mt-5 rounded-lg border border-warn/25 bg-warn/[0.07] p-3.5">
                    <p className="flex items-center gap-1.5 text-2xs font-semibold uppercase tracking-[0.1em] text-warn"><Sparkles className="h-3 w-3" aria-hidden />Insight</p>
                    <p className="mt-1.5 text-sm leading-snug text-fg">Food &amp; Dining reached <span className="num font-semibold">₹14.2K</span>, 31% above your 3-month average. Most of the rise is weeknight delivery.</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </Col>
          </div>
        </Reveal>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-subtle">
          <p>Sample transactions. Imported CSV statements are categorised by merchant keyword rules.</p>
          <button type="button" onClick={replay} className="focus-ring inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-medium text-muted transition-colors hover:text-fg">
            <RotateCcw className="h-3.5 w-3.5" aria-hidden />Replay
          </button>
        </div>
      </div>
    </section>
  );
}

function Col({ n, title, note, children }: { n: string; title: string; note: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 p-5 sm:p-6">
      <div className="mb-4 flex items-baseline gap-2.5">
        <span className="num font-mono text-2xs text-brand">{n}</span>
        <div><p className="text-sm font-semibold text-fg">{title}</p><p className="text-2xs text-subtle">{note}</p></div>
      </div>
      {children}
    </div>
  );
}

function Arrow({ active }: { active: boolean }) {
  return (
    <div aria-hidden className="relative flex items-center justify-center border-line py-1 lg:border-x lg:px-2 lg:py-0">
      <span className={cn("grid h-7 w-7 place-items-center rounded-full border transition-colors duration-500", active ? "border-brand/40 bg-brand/10 text-brand" : "border-line text-subtle")}>
        <ArrowRight className="hidden h-3.5 w-3.5 lg:block" /><ArrowDown className="h-3.5 w-3.5 lg:hidden" />
      </span>
    </div>
  );
}
