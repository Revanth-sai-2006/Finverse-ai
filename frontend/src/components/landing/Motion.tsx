"use client";
import { animate, motion, MotionValue, useInView, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { usePrefs } from "@/lib/audience/context";
import { cn } from "@/lib/format";

export const EASE_OUT = [0.16, 1, 0.3, 1] as const;

/** Chart colours for the landing (Recharts needs concrete values). Dark matches the v5 tokens. */
export function useLandingPalette() {
  const { theme } = usePrefs();
  return theme === "light"
    ? { brand: "#3B5BDB", accent: "#0E8F7E", fg: "#0C1221", muted: "#475467", grid: "rgba(16,24,40,0.07)", axis: "#667085", neg: "#C8281E", warn: "#B54708", pos: "#067647", track: "rgba(16,24,40,0.08)" }
    : { brand: "#8298FF", accent: "#64DCC5", fg: "#F4F6FF", muted: "#A4AEC7", grid: "rgba(190,205,255,0.07)", axis: "#7A86A6", neg: "#FF8078", warn: "#FDBA50", pos: "#4ADE96", track: "rgba(190,205,255,0.08)" };
}

/** Fades + lifts its children in once, when scrolled into view. */
export function Reveal({ children, className, delay = 0, y = 16, as = "div" }: { children: React.ReactNode; className?: string; delay?: number; y?: number; as?: "div" | "section" | "li" }) {
  const reduce = useReducedMotion();
  const M = motion[as];
  return (
    <M initial={reduce ? false : { opacity: 0, y }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-80px" }}
      transition={{ duration: 0.6, delay, ease: EASE_OUT }} className={className}>
      {children}
    </M>
  );
}

export const staggerParent = { hidden: {}, show: { transition: { staggerChildren: 0.08, delayChildren: 0.05 } } };
export const riseChild = { hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0, transition: { duration: 0.55, ease: EASE_OUT } } };

/** Section intro: eyebrow, display title, optional lede. */
export function SectionHeading({ eyebrow, title, lede, className, align = "left" }: { eyebrow: string; title: React.ReactNode; lede?: React.ReactNode; className?: string; align?: "left" | "center" }) {
  return (
    <Reveal className={cn("max-w-2xl", align === "center" && "mx-auto text-center", className)}>
      <p className="lv-eyebrow">{eyebrow}</p>
      <h2 className="mt-4 text-balance font-display text-[32px] font-semibold leading-[1.08] tracking-[-0.035em] text-fg sm:text-[44px]">{title}</h2>
      {lede && <p className="mt-5 text-pretty text-md leading-relaxed text-muted sm:text-lg">{lede}</p>}
    </Reveal>
  );
}

/** Counts from 0 (or the previous value) to `value` when visible; re-animates when value changes. */
export function CountUp({ value, format, duration = 1.2, delay = 0, immediate = false, className }: { value: number; format: (n: number) => string; duration?: number; delay?: number; immediate?: boolean; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const prev = useRef(0);
  const reduce = useReducedMotion();
  const inView = useInView(ref, { once: true, margin: "-40px" });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduce) { el.textContent = format(value); prev.current = value; return; }
    if (!inView && !immediate) return;
    const c = animate(prev.current, value, { duration: prev.current === 0 ? duration : 0.5, delay: prev.current === 0 ? delay : 0, ease: EASE_OUT, onUpdate: (v) => { el.textContent = format(v); } });
    prev.current = value;
    return () => c.stop();
  }, [value, format, duration, delay, immediate, reduce, inView]);
  return <span ref={ref} className={cn("num", className)} suppressHydrationWarning>{format(0)}</span>;
}

/** True once the page has scrolled past `px`. */
export function useScrolled(px = 12) {
  const [s, set] = useState(false);
  useEffect(() => {
    const f = () => set(window.scrollY > px);
    f();
    window.addEventListener("scroll", f, { passive: true });
    return () => window.removeEventListener("scroll", f);
  }, [px]);
  return s;
}

/** Fixed, low-opacity radial light that drifts and shifts hue as the page scrolls. */
export function ScrollGlow() {
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const x = useTransform(scrollYProgress, [0, 0.5, 1], ["62%", "28%", "70%"]);
  const y = useTransform(scrollYProgress, [0, 1], ["-8%", "18%"]);
  const o = useTransform(scrollYProgress, [0, 0.15, 1], [1, 0.75, 0.6]);
  const bg = useTransform([x, y] as MotionValue<string>[], ([a, b]: string[]) =>
    `radial-gradient(60% 50% at ${a} ${b}, rgb(var(--c-brand) / 0.16), transparent 70%), radial-gradient(45% 40% at calc(100% - ${a}) calc(${b} + 30%), rgb(var(--c-accent) / 0.08), transparent 70%)`);
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 bg-canvas">
      <motion.div className="absolute inset-0" style={reduce ? { background: "radial-gradient(60% 50% at 62% -8%, rgb(var(--c-brand) / 0.16), transparent 70%)" } : { background: bg, opacity: o }} />
      <div className="lv-grain absolute inset-0" />
    </div>
  );
}

/** Subtle vertical parallax for decorative elements only. */
export function Parallax({ children, className, distance = 60 }: { children?: React.ReactNode; className?: string; distance?: number }) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], reduce ? [0, 0] : [distance, -distance]);
  return <motion.div ref={ref} aria-hidden style={{ y }} className={className}>{children}</motion.div>;
}

/** Mounts children (charts) only once in view, so their draw-in animation is seen. */
export function WhenVisible({ children, className, style }: { children: React.ReactNode; className?: string; style?: React.CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "0px 0px -60px 0px" });
  return <div ref={ref} className={className} style={style}>{inView ? children : null}</div>;
}
