"use client";
import { animate, motion, useInView, useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { usePrefs } from "@/lib/audience/context";
import { cn, inr } from "@/lib/format";

// ------------------------------------------------------------------ chart palette (Recharts needs concrete colours)
const PALETTES = {
  // brand = primary series, accent = secondary, slate = comparison/baseline, pos/neg only for good/bad
  dark: {
    grid: "rgba(190,205,255,0.07)", axis: "#8792AE", fg: "#F4F6FF", muted: "#A4AEC7", surface: "#121D39",
    brand: "#8298FF", accent: "#64DCC5", slate: "#5D6A8C", pos: "#4ADE96", neg: "#FF8078", warn: "#FDBA50", neutral: "#46516F",
    series: ["#8298FF", "#64DCC5", "#B4C0FF", "#4ADE96", "#E8BE60", "#60C8FA", "#FF8078", "#8792AE", "#C3A6FF", "#9FEBDC"],
  },
  light: {
    grid: "rgba(16,24,40,0.07)", axis: "#667085", fg: "#0C1221", muted: "#475467", surface: "#FFFFFF",
    brand: "#2547D0", accent: "#0D7680", slate: "#98A2B3", pos: "#067647", neg: "#C8281E", warn: "#B54708", neutral: "#D0D5DD",
    series: ["#2547D0", "#0D7680", "#7B93F0", "#067647", "#B7791F", "#0278B4", "#C8281E", "#667085", "#7C3AED", "#14B8A6"],
  },
};
export type ChartPalette = (typeof PALETTES)["dark"];

/** Shared axis props: 11px+ tabular labels, no tick lines or axis rules. */
export function axisProps(p: ChartPalette) {
  return { tickLine: false, axisLine: false, tick: { fill: p.axis, fontSize: 11 } } as const;
}

/** Recharts animation props that honour prefers-reduced-motion. */
export function useChartAnim(duration = 900) {
  const reduce = useReducedMotion();
  return reduce ? ({ isAnimationActive: false } as const) : ({ animationDuration: duration, animationEasing: "ease-out" } as const);
}

/** Click-to-toggle series visibility for multi-series charts. */
export function useSeriesToggle<K extends string>(keys: readonly K[], initiallyHidden: K[] = []) {
  const [hidden, setHidden] = useState<Set<K>>(() => new Set(initiallyHidden));
  const toggle = useCallback((k: K) => setHidden((h) => {
    const n = new Set(h);
    if (n.has(k)) n.delete(k);
    else if (keys.length - n.size > 1) n.add(k); // never hide the last visible series
    return n;
  }), [keys.length]);
  return { hidden, toggle, isOn: (k: K) => !hidden.has(k) };
}

/** Interactive legend: each item is a toggle button (aria-pressed). */
export function ChartLegend<K extends string>({ items, hidden, onToggle }: {
  items: { key: K; label: string; color: string; kind?: "line" | "dashed" | "bar" | "band" }[]; hidden?: Set<K>; onToggle?: (k: K) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Chart series">
      {items.map((it) => {
        const off = hidden?.has(it.key);
        const swatch = <Swatch color={it.color} kind={it.kind} />;
        if (!onToggle) return <span key={it.key} className="inline-flex items-center gap-1.5 px-1.5 py-1 text-xs text-muted">{swatch}{it.label}</span>;
        return (
          <button key={it.key} type="button" aria-pressed={!off} onClick={() => onToggle(it.key)} title={off ? `Show ${it.label}` : `Hide ${it.label}`}
            className={cn("inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-xs transition-[color,opacity,background-color] hover:bg-fg/[0.05]", off ? "text-subtle opacity-55 line-through decoration-subtle/60" : "text-muted hover:text-fg")}>
            {swatch}{it.label}
          </button>
        );
      })}
    </div>
  );
}

function Swatch({ color, kind = "bar" }: { color: string; kind?: "line" | "dashed" | "bar" | "band" }) {
  if (kind === "line") return <span aria-hidden className="inline-block h-[2px] w-3.5 rounded-full" style={{ background: color }} />;
  if (kind === "dashed") return <span aria-hidden className="inline-block h-[2px] w-3.5" style={{ background: `repeating-linear-gradient(90deg, ${color} 0 4px, transparent 4px 6px)` }} />;
  if (kind === "band") return <span aria-hidden className="inline-block h-2.5 w-3.5 rounded-sm" style={{ background: color, opacity: 0.35 }} />;
  return <span aria-hidden className="inline-block h-2 w-2 rounded-sm" style={{ background: color }} />;
}
export function useChartPalette(): ChartPalette {
  const { theme } = usePrefs();
  return PALETTES[theme];
}
const CATEGORY_INDEX: Record<string, number> = {
  Rent: 0, Groceries: 2, "Food & Dining": 1, Transport: 5, Fuel: 9, Utilities: 7, "Mobile & Internet": 3, Shopping: 6, Entertainment: 4,
  Health: 7, Insurance: 3, Education: 1, Travel: 5, EMI: 4, "UPI Transfer": 8, "Personal Care": 6, "Gifts & Festivals": 1, Others: 8,
};
export const catColorFor = (p: ChartPalette, c: string) => p.series[CATEGORY_INDEX[c] ?? 8];

/** Count-up number (text only; no layout thrash). */
export function AnimatedNumber({ value, format = inr, duration = 1.1, className, style }: { value: number; format?: (n: number) => string; duration?: number; className?: string; style?: React.CSSProperties }) {
  const ref = useRef<HTMLSpanElement>(null);
  const prev = useRef(0);
  const reduce = useReducedMotion();
  const inView = useInView(ref, { once: true, margin: "-20px" });
  useEffect(() => {
    if (!ref.current) return;
    if (reduce) { ref.current.textContent = format(value); prev.current = value; return; }
    if (!inView) return;
    const controls = animate(prev.current, value, {
      duration, ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => { if (ref.current) ref.current.textContent = format(v); },
    });
    prev.current = value;
    return () => controls.stop();
  }, [value, format, duration, reduce, inView]);
  // server and first client render must match (reduced motion is only known on the client); the effect writes the final value
  return <span ref={ref} style={style} className={`num ${className ?? ""}`} suppressHydrationWarning>{format(0)}</span>;
}

/** Restrained 240° gauge with a single semantic colour. */
export function Gauge({ value, size = 200, label, sublabel, showNumber = true }: { value: number; size?: number; label?: string; sublabel?: string; showNumber?: boolean }) {
  const reduce = useReducedMotion();
  const p = useChartPalette();
  const stroke = Math.max(8, size * 0.05);
  const r = (size - stroke) / 2 - 2;
  const pct = Math.max(0, Math.min(value, 100)) / 100;
  const pt = (deg: number) => [size / 2 + r * Math.cos((deg * Math.PI) / 180), size / 2 + r * Math.sin((deg * Math.PI) / 180)];
  const [sx, sy] = pt(150);
  const [ex, ey] = pt(30);
  const arc = `M ${sx} ${sy} A ${r} ${r} 0 1 1 ${ex} ${ey}`;
  const color = value >= 75 ? p.pos : value >= 55 ? p.warn : p.neg;
  const gid = `g${useId().replace(/:/g, "")}`;
  return (
    <div className="relative" style={{ width: size, height: size * 0.82 }} role="img" aria-label={`${Math.round(value)} out of 100${label ? `, ${label}` : ""}`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="overflow-visible">
        <defs>
          <linearGradient id={gid} x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor={color} stopOpacity={0.55} /><stop offset="100%" stopColor={color} />
          </linearGradient>
        </defs>
        <path d={arc} fill="none" stroke={p.grid} strokeWidth={stroke} strokeLinecap="round" />
        {[0.55, 0.75].map((t) => { const a = 150 + 240 * t; const [x1, y1] = pt(a); return <circle key={t} cx={x1} cy={y1} r={1.6} fill={p.axis} />; })}
        <motion.path d={arc} fill="none" stroke={`url(#${gid})`} strokeWidth={stroke} strokeLinecap="round"
          initial={{ pathLength: 0 }} animate={{ pathLength: Math.max(pct, 0.001) }} transition={reduce ? { duration: 0 } : { duration: 1.4, ease: [0.16, 1, 0.3, 1], delay: 0.15 }} />
      </svg>
      <div className="absolute inset-x-0 top-0 flex flex-col items-center justify-center" style={{ height: size }}>
        {showNumber && <AnimatedNumber value={value} format={(n) => n.toFixed(0)} className="font-display font-bold tracking-[-0.04em] text-fg" style={{ fontSize: Math.round(size * 0.24), lineHeight: 1 }} duration={1.4} />}
        {label && <span className="mt-0.5 text-sm font-medium" style={{ color }}>{label}</span>}
        {sublabel && <span className="text-2xs text-subtle">{sublabel}</span>}
      </div>
    </div>
  );
}

export function ProgressRing({ value, size = 76, stroke = 6, color, children, label }: { value: number; size?: number; stroke?: number; color?: string; children?: React.ReactNode; label?: string }) {
  const reduce = useReducedMotion();
  const p = useChartPalette();
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(value, 1));
  const gid = `r${useId().replace(/:/g, "")}`;
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }} role="img" aria-label={label ?? `${Math.round(pct * 100)}%`}>
      <svg width={size} height={size} className="-rotate-90">
        <defs><linearGradient id={gid} x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor={color ?? p.brand} /><stop offset="100%" stopColor={color ? color : p.accent} stopOpacity={color ? 0.55 : 1} /></linearGradient></defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={p.grid} strokeWidth={stroke} />
        <motion.circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={`url(#${gid})`} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c}
          initial={{ strokeDashoffset: c }} whileInView={{ strokeDashoffset: c * (1 - pct) }} viewport={{ once: true }}
          transition={reduce ? { duration: 0 } : { duration: 1.2, ease: [0.16, 1, 0.3, 1] }} />
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  );
}

/** Tooltip for Recharts: solid raised surface, swatch per series, ₹ formatting by default, optional footer row. */
export function ChartTooltip({ active, payload, label, formatter, labelFormatter, footer, hideKeys }: {
  active?: boolean; payload?: { name?: string; value?: number | number[]; color?: string; stroke?: string; fill?: string; dataKey?: string; payload?: Record<string, unknown> }[]; label?: string | number;
  formatter?: (v: number, name?: string) => string; labelFormatter?: (l: string | number) => string; footer?: (row: Record<string, unknown>) => React.ReactNode; hideKeys?: string[];
}) {
  if (!active || !payload?.length) return null;
  const rows = payload.filter((x) => x.value !== undefined && x.value !== null && !Array.isArray(x.value) && x.dataKey !== "band" && x.dataKey !== "gap" && !hideKeys?.includes(String(x.dataKey)));
  if (!rows.length) return null;
  const row = payload[0]?.payload ?? {};
  return (
    <div className="min-w-[180px] rounded-lg border border-line-strong bg-raised px-3 py-2.5 text-xs shadow-e3">
      {label !== undefined && <p className="mb-1.5 font-medium text-subtle">{labelFormatter ? labelFormatter(label) : label}</p>}
      <div className="space-y-1">
        {rows.map((x, i) => {
          const c = x.color && x.color !== "none" ? x.color : x.stroke && x.stroke !== "none" ? x.stroke : x.fill;
          return (
            <div key={i} className="flex items-center justify-between gap-5">
              <span className="flex items-center gap-1.5 text-muted"><span className="h-2 w-2 rounded-sm" style={{ background: c }} />{x.name}</span>
              <span className="num font-semibold text-fg">{formatter ? formatter(x.value as number, x.name) : inr(x.value as number)}</span>
            </div>
          );
        })}
      </div>
      {footer && <div className="mt-2 border-t border-line pt-1.5 text-muted">{footer(row)}</div>}
    </div>
  );
}

/** Mount charts when scrolled into view so draw-in animations are seen (and offscreen work is skipped). */
export function InViewChart({ children, height = 280 }: { children: React.ReactNode; height?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "0px 0px -20px 0px" });
  const [ready, setReady] = useState(false);
  useEffect(() => { if (inView) setReady(true); }, [inView]);
  return <div ref={ref} style={{ height }} className="w-full">{ready ? children : null}</div>;
}

/** Chart legend chip. */
export function LegendDot({ color, label, dashed }: { color: string; label: string; dashed?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted">
      <span className="inline-block h-0.5 w-3.5 rounded" style={{ background: dashed ? `repeating-linear-gradient(90deg, ${color} 0 3px, transparent 3px 5px)` : color, height: dashed ? 2 : 8, width: dashed ? 14 : 8, borderRadius: dashed ? 0 : 2 }} />
      {label}
    </span>
  );
}
