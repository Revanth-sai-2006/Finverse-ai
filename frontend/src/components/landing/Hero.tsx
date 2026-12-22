"use client";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { ArrowRight, Eye, Lock, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRef } from "react";
import { cn } from "@/lib/format";
import { CommandCenter } from "./CommandCenter";
import { EASE_OUT, Parallax } from "./Motion";

const item = { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0, transition: { duration: 0.7, ease: EASE_OUT } } };

export function Hero({ onDemo, busy }: { onDemo: () => void; busy: boolean }) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 85%", "start 30%"] });
  const rotateX = useTransform(scrollYProgress, [0, 1], reduce ? [0, 0] : [7, 0]);
  const scale = useTransform(scrollYProgress, [0, 1], reduce ? [1, 1] : [0.96, 1]);

  return (
    <section aria-labelledby="hero-title" className="relative overflow-hidden pb-20 pt-28 sm:pb-28 sm:pt-36">
      {/* decorative: horizon arc + faint grid, with gentle parallax */}
      <Parallax distance={40} className="pointer-events-none absolute inset-x-0 top-0 -z-[1] h-[900px]">
        <div className="lv-hero-grid absolute inset-0" />
      </Parallax>

      <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
        <motion.div variants={{ hidden: {}, show: { transition: { staggerChildren: 0.09 } } }} initial="hidden" animate="show" className="mx-auto max-w-3xl text-center">
          <motion.p variants={item} className="lv-chip mx-auto">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden />Personal financial planning · built for India
          </motion.p>
          <motion.h1 variants={item} id="hero-title" className="mt-7 text-balance font-display text-[42px] font-semibold leading-[1.02] tracking-[-0.045em] text-fg sm:text-[64px] lg:text-[76px]">
            Your financial <span className="lv-grad-text">future</span>,<br />made <span className="lv-grad-text">understandable</span>.
          </motion.h1>
          <motion.p variants={item} className="mx-auto mt-6 max-w-2xl text-pretty text-md leading-relaxed text-muted sm:text-lg">
            Turn your financial data into clear forecasts, smarter decisions, and an actionable plan for the life you want to build.
          </motion.p>
          <motion.div variants={item} className="mt-9 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
            <Link href="/register" className="lv-btn-primary focus-ring h-12 px-6 text-md">Create Free Account <ArrowRight className="h-4 w-4" aria-hidden /></Link>
            <button type="button" onClick={onDemo} disabled={busy} className={cn("lv-btn-ghost focus-ring h-12 px-6 text-md", busy && "opacity-70")}>
              {busy ? "Opening…" : "See it with sample data"}
            </button>
          </motion.div>
          <motion.ul variants={item} aria-label="Why trust finVerse" className="mt-7 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-muted">
            <li className="inline-flex items-center gap-1.5"><Eye className="h-3.5 w-3.5 text-accent" aria-hidden />Transparent forecasts</li>
            <li className="inline-flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-accent" aria-hidden />Explainable AI</li>
            <li className="inline-flex items-center gap-1.5"><Lock className="h-3.5 w-3.5 text-accent" aria-hidden />Private: encrypted sign-in, data stored in India</li>
          </motion.ul>
        </motion.div>

        <div ref={ref} className="relative mt-16 [perspective:1800px] sm:mt-20">
          <div aria-hidden className="lv-horizon pointer-events-none absolute left-1/2 hidden sm:block hidden sm:block top-[-60px] h-[700px] w-[900px] -translate-x-1/2 rounded-[50%] sm:top-[-60px] sm:h-[900px] sm:w-[1700px]" />
          <div aria-hidden className="lv-frame-glow absolute -inset-x-10 -top-16 h-64" />
          <motion.div style={{ rotateX, scale, transformOrigin: "50% 0%" }}>
            <CommandCenter />
          </motion.div>
        </div>
      </div>
    </section>
  );
}
