"use client";
import { motion } from "framer-motion";
import { Calculator, CircleSlash, HardDrive, KeyRound } from "lucide-react";
import { Reveal, riseChild, SectionHeading, staggerParent } from "./Motion";

const FACTS = [
  { icon: HardDrive, t: "The demo never leaves your browser", d: "The live demo generates its sample data and runs every model in your browser, storing it in localStorage. Nothing is sent to a server in demo mode." },
  { icon: KeyRound, t: "Real accounts use standard auth", d: "In full-stack mode, a FastAPI backend issues JWT sessions, and passwords are stored only as bcrypt hashes." },
  { icon: Calculator, t: "Projections are estimates", d: "Forecasts are model estimates built on stated assumptions (return, contributions, history). Each one shows its inputs, so you can judge it." },
];
const UNKNOWNS = [
  "Accounts, loans or assets you haven’t added",
  "Future changes to your income, job or family",
  "Detailed tax treatment (only simplified where noted)",
  "Market shocks, inflation spikes and rate changes",
];

export function Trust() {
  return (
    <section id="trust" aria-labelledby="trust-title" className="relative scroll-mt-20 border-t border-line py-20 sm:py-28">
      <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
        <SectionHeading eyebrow="Trust & privacy" title={<span id="trust-title">Clear about what we do, and what we don’t know.</span>} />
        <div className="mt-14 grid gap-4 lg:grid-cols-[1.6fr_1fr]">
          <motion.ul variants={staggerParent} initial="hidden" whileInView="show" viewport={{ once: true, margin: "-80px" }} className="grid gap-4 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
            {FACTS.map((f) => (
              <motion.li key={f.t} variants={riseChild} className="lv-tile lv-hover">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand/10 text-brand ring-1 ring-inset ring-brand/20"><f.icon className="h-4 w-4" aria-hidden /></span>
                <h3 className="mt-5 text-md font-semibold text-fg">{f.t}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{f.d}</p>
              </motion.li>
            ))}
          </motion.ul>
          <Reveal delay={0.15} className="lv-tile">
            <p className="flex items-center gap-2 text-md font-semibold text-fg"><CircleSlash className="h-4 w-4 text-warn" aria-hidden />What finVerse doesn’t know</p>
            <ul className="mt-4 space-y-3">
              {UNKNOWNS.map((u) => <li key={u} className="flex gap-3 text-sm text-muted"><span className="mt-2 h-px w-3 shrink-0 bg-subtle" aria-hidden />{u}</li>)}
            </ul>
            <p className="mt-6 border-t border-line pt-4 text-xs leading-relaxed text-subtle">
              finVerse AI is an academic project for planning and education. It is not SEBI-registered investment advice; consider a registered adviser before acting on any projection.
            </p>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
