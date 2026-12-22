"use client";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, Eye, HardDrive, KeyRound } from "lucide-react";
import Link from "next/link";
import { ThemeToggle } from "../audience/AudienceSwitcher";
import { Logo } from "./Logo";

const EASE = [0.16, 1, 0.3, 1] as const;

/** Mini forecast sparkline for the brand panel (solid history → dashed forecast inside a band). */
function ForecastMark() {
  const reduce = useReducedMotion();
  return (
    <svg viewBox="0 0 320 120" className="h-auto w-full max-w-[360px]" aria-hidden>
      <defs>
        <linearGradient id="af-band" x1="0" x2="1"><stop offset="0" stopColor="#64DCC5" stopOpacity="0" /><stop offset="1" stopColor="#64DCC5" stopOpacity=".22" /></linearGradient>
        <linearGradient id="af-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#8298FF" stopOpacity=".3" /><stop offset="1" stopColor="#8298FF" stopOpacity="0" /></linearGradient>
      </defs>
      <path d="M180 62 L320 14 L320 70 Z" fill="url(#af-band)" />
      <path d="M0 98 L30 92 L60 95 L90 84 L120 80 L150 72 L180 62 L180 120 L0 120 Z" fill="url(#af-fill)" />
      <motion.path d="M0 98 L30 92 L60 95 L90 84 L120 80 L150 72 L180 62" fill="none" stroke="#8298FF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"
        initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.2, delay: 0.3, ease: EASE }} />
      <motion.path d="M180 62 L320 40" fill="none" stroke="#64DCC5" strokeWidth="2.2" strokeDasharray="5 6" strokeLinecap="round"
        initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6, delay: 1.3 }} />
      <circle cx="180" cy="62" r="4" fill="#080D1B" stroke="#8298FF" strokeWidth="2" />
    </svg>
  );
}

export function AuthFrame({ title, subtitle, children, footer }: { title: string; subtitle: string; children: React.ReactNode; footer: React.ReactNode }) {
  return (
    <div className="relative grid min-h-screen bg-canvas lg:grid-cols-[1fr_1fr]">
      <div aria-hidden className="pointer-events-none fixed inset-0 -z-0" style={{ background: "radial-gradient(50% 40% at 75% 0%, rgb(var(--c-brand) / 0.12), transparent 70%)" }} />

      {/* brand panel */}
      <aside className="relative hidden overflow-hidden border-r border-line lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-14">
        <div aria-hidden className="lv-hero-grid absolute inset-0 opacity-70" />
        <div aria-hidden className="absolute inset-0" style={{ background: "radial-gradient(60% 50% at 20% 100%, rgb(var(--c-accent) / 0.08), transparent 70%)" }} />
        <Link href="/" className="focus-ring relative w-fit rounded-md" aria-label="finVerse AI home"><Logo size={30} /></Link>
        <motion.div className="relative" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: EASE }}>
          <p className="lv-eyebrow">Explainable planning</p>
          <h2 className="mt-4 font-display text-[40px] font-semibold leading-[1.05] tracking-[-0.04em] text-fg xl:text-[46px]">
            Your financial <span className="lv-grad-text">future</span>,<br />made <span className="lv-grad-text">understandable</span>.
          </h2>
          <div className="mt-10"><ForecastMark /></div>
          <ul className="mt-10 space-y-4">
            {[
              { i: Eye, t: "Forecasts that show their assumptions" },
              { i: KeyRound, t: "Signed sessions, scrypt-hashed passwords" },
              { i: HardDrive, t: "Your data syncs securely across devices" },
            ].map((x) => (
              <li key={x.t} className="flex items-center gap-3 text-sm text-muted">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand/10 text-brand ring-1 ring-inset ring-brand/20"><x.i className="h-4 w-4" aria-hidden /></span>{x.t}
              </li>
            ))}
          </ul>
        </motion.div>
        <p className="relative text-xs text-subtle">KL University · Y23-HTE-PROJECT-107 · Not SEBI-registered advice</p>
      </aside>

      {/* form */}
      <main id="main" className="relative flex flex-col px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <Link href="/" className="focus-ring inline-flex items-center gap-1.5 rounded-md text-sm text-muted transition-colors hover:text-fg">
            <ArrowLeft className="h-4 w-4" aria-hidden /><span className="lg:hidden"><Logo size={24} /></span><span className="hidden lg:inline">Back to home</span>
          </Link>
          <ThemeToggle />
        </div>
        <div className="flex flex-1 items-center justify-center py-10">
          <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: EASE }} className="lv-auth-card w-full max-w-[420px] p-7 sm:p-9">
            <h1 className="font-display text-[26px] font-semibold tracking-[-0.03em] text-fg">{title}</h1>
            <p className="mt-1.5 text-base text-muted">{subtitle}</p>
            <div className="mt-7">{children}</div>
            <div className="mt-6 text-center text-sm text-muted">{footer}</div>
          </motion.div>
        </div>
      </main>
    </div>
  );
}
