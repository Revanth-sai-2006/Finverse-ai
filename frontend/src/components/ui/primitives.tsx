"use client";
import { AnimatePresence, HTMLMotionProps, motion, useReducedMotion } from "framer-motion";
import { AlertCircle, Loader2, RefreshCw, X } from "lucide-react";
import { forwardRef, useEffect, useId, useRef } from "react";
import type { Audience } from "@/lib/audience/context";
import { useAudience } from "@/lib/audience/context";
import type { HeaderCopy } from "@/lib/audience/copy";
import { cn } from "@/lib/format";

// ------------------------------------------------------------------ motion presets (short, eased, purposeful)
export const EASE = [0.2, 0, 0, 1] as const;
export const EASE_OUT = [0.16, 1, 0.3, 1] as const;
export const spring = { type: "spring", stiffness: 420, damping: 34, mass: 0.7 } as const;
export const stagger = { hidden: {}, show: { transition: { staggerChildren: 0.06, delayChildren: 0.04 } } };
export const rise = { hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0, transition: { duration: 0.45, ease: EASE_OUT } } };

// ------------------------------------------------------------------ Button
type BtnVariant = "primary" | "secondary" | "ghost" | "accent" | "danger" | "brand";
interface ButtonProps extends Omit<HTMLMotionProps<"button">, "children"> {
  variant?: BtnVariant;
  size?: "sm" | "md" | "lg";
  loading?: boolean;
  icon?: React.ReactNode;
  children?: React.ReactNode;
}
/** One state model for every variant: hover lifts tone, active presses, focus shows the brand ring, disabled fades. */
const VARIANTS: Record<BtnVariant, string> = {
  primary: "bg-brand text-brand-fg shadow-e1 hover:brightness-[1.08] active:brightness-95",
  brand: "bg-brand text-brand-fg shadow-e1 hover:brightness-[1.08] active:brightness-95",
  accent: "bg-accent text-accent-fg shadow-e1 hover:brightness-[1.06] active:brightness-95",
  secondary: "border border-line-strong bg-raised text-fg hover:border-brand/40 hover:bg-fg/[0.04] active:bg-fg/[0.06]",
  ghost: "text-muted hover:bg-fg/[0.06] hover:text-fg active:bg-fg/[0.08]",
  danger: "border border-neg/30 bg-neg/10 text-neg hover:bg-neg/15 active:bg-neg/20",
};
const SIZES = { sm: "h-8 px-3 text-sm gap-1.5 rounded-lg", md: "h-9 px-3.5 text-sm gap-2 rounded-lg", lg: "h-11 px-5 text-md gap-2 rounded-lg" };

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size = "md", loading, icon, children, className, disabled, ...rest },
  ref,
) {
  const reduce = useReducedMotion();
  return (
    <motion.button
      ref={ref}
      whileTap={reduce || disabled ? undefined : { scale: 0.98 }}
      transition={{ type: "spring", stiffness: 500, damping: 30 }}
      disabled={disabled || loading}
      className={cn(
        "focus-ring relative inline-flex select-none items-center justify-center whitespace-nowrap font-medium transition-[filter,opacity,background-color,border-color,color] duration-200 disabled:cursor-not-allowed disabled:opacity-50",
        VARIANTS[variant], SIZES[size], className,
      )}
      {...rest}
    >
      <span className="relative z-[2] inline-flex items-center gap-[inherit]">{loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : icon}{children}</span>
    </motion.button>
  );
});

// ------------------------------------------------------------------ Card
interface CardProps extends HTMLMotionProps<"div"> { reveal?: boolean; padded?: boolean; tilt?: boolean; fx?: boolean }
/** Surface card: 12px radius, hairline border, single elevation; joins the page stagger. `fx` adds a quiet hover. */
export function Card({ className, children, reveal = true, padded = false, tilt: _tilt, fx = false, ...rest }: CardProps) {
  return (
    <motion.div variants={reveal ? rise : undefined} className={cn("card", fx && "card-fx", padded && "p-5 sm:p-6", className)} {...rest}>
      {children as React.ReactNode}
    </motion.div>
  );
}

export function CardHeader({ title, subtitle, icon, action, className, divider = false }: { title: React.ReactNode; subtitle?: React.ReactNode; icon?: React.ReactNode; action?: React.ReactNode; className?: string; divider?: boolean }) {
  return (
    <div className={cn("flex flex-wrap items-start justify-between gap-x-3 gap-y-2 px-5 pt-4 sm:px-6 sm:pt-5", divider ? "border-b border-line pb-4" : "pb-1", className)}>
      <div className="flex min-w-0 items-center gap-3">
        {icon && <div className="icon-tile h-8 w-8 [&_svg]:h-4 [&_svg]:w-4">{icon}</div>}
        <div className="min-w-0">
          <h3 className="font-display text-md font-semibold tracking-[-0.012em] text-fg">{title}</h3>
          {subtitle && <p className="text-xs text-subtle sm:text-sm">{subtitle}</p>}
        </div>
      </div>
      {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
    </div>
  );
}

/** Chart container: header, optional legend row, fixed-height plot area and a takeaway caption. */
export function ChartCard({ title, subtitle, icon, action, legend, children, caption, className, ...rest }: {
  title: React.ReactNode; subtitle?: React.ReactNode; icon?: React.ReactNode; action?: React.ReactNode; legend?: React.ReactNode; children: React.ReactNode; caption?: React.ReactNode; className?: string;
} & Omit<CardProps, "title" | "children">) {
  return (
    <Card className={cn("flex flex-col", className)} {...rest}>
      <CardHeader title={title} subtitle={subtitle} icon={icon} action={action} />
      {legend && <div className="flex flex-wrap items-center gap-x-1 gap-y-1 px-4 pt-2 sm:px-5">{legend}</div>}
      <div className="flex-1 px-2 pb-2 pt-3 sm:px-4">{children}</div>
      {caption}
    </Card>
  );
}

// ------------------------------------------------------------------ misc
export function Skeleton({ className }: { className?: string }) {
  return (
    <div className={cn("relative overflow-hidden rounded-lg bg-fg/[0.06]", className)} aria-hidden>
      <div className="absolute inset-0 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-fg/[0.05] to-transparent" />
    </div>
  );
}

export type Tone = "neutral" | "pos" | "neg" | "warn" | "brand" | "accent";
const TONES: Record<Tone, string> = {
  neutral: "bg-fg/[0.05] text-muted border-line",
  pos: "bg-pos/10 text-pos border-pos/20",
  neg: "bg-neg/10 text-neg border-neg/20",
  warn: "bg-warn/10 text-warn border-warn/25",
  brand: "bg-brand/10 text-brand border-brand/25",
  accent: "bg-accent/10 text-accent border-accent/25",
};
export function Badge({ children, tone = "neutral", className }: { children: React.ReactNode; tone?: Tone; className?: string }) {
  return <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-2xs font-semibold leading-4", TONES[tone], className)}>{children}</span>;
}

export function PageHeader({ copy, title, subtitle, eyebrow, actions }: { copy?: Record<Audience, HeaderCopy>; title?: string; subtitle?: string; eyebrow?: string; actions?: React.ReactNode }) {
  const a = useAudience();
  const c = copy?.[a];
  const t = title ?? c?.title ?? "";
  const s = subtitle ?? c?.subtitle;
  const e = eyebrow ?? c?.eyebrow;
  return (
    <motion.header variants={rise} className="mb-5 flex flex-col gap-3 sm:mb-7 md:flex-row md:items-end md:justify-between md:gap-6">
      <div className="min-w-0">
        {e && <p className="label mb-1.5 text-accent/90">{e}</p>}
        <h1 className="font-display text-[26px] font-semibold leading-[1.15] tracking-[-0.025em] text-fg sm:text-[30px]">{t}</h1>
        {s && <p className={cn("mt-1.5 max-w-2xl text-muted", a === "simple" ? "text-md" : "text-sm sm:text-base")}>{s}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </motion.header>
  );
}

export function Page({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <motion.div variants={stagger} initial="hidden" animate="show" className={cn("mx-auto w-full max-w-[1320px]", className)}>
      {children}
    </motion.div>
  );
}

export function Field({ label, hint, error, children, className }: { label: string; hint?: string; error?: string | null; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1.5 block text-sm font-medium text-fg">{label}</span>
      {children}
      {error ? <span role="alert" className="mt-1 flex items-center gap-1 text-xs font-medium text-neg"><AlertCircle className="h-3.5 w-3.5" aria-hidden />{error}</span>
        : hint && <span className="mt-1 block text-xs text-subtle">{hint}</span>}
    </label>
  );
}

/** Text input with the shared field styling; pass `invalid` to show the error state. */
export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }>(function Input({ className, invalid, ...rest }, ref) {
  return <input ref={ref} aria-invalid={invalid || undefined} className={cn("input", className)} {...rest} />;
});

export const Select = forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }>(function Select({ className, invalid, children, ...rest }, ref) {
  return <select ref={ref} aria-invalid={invalid || undefined} className={cn("input", className)} {...rest}>{children}</select>;
});

/** Underline tabs (role=tablist, arrow-key navigation). Use for switching panels within a page. */
export function Tabs<T extends string>({ value, onChange, options, label, layoutId, className }: {
  value: T; onChange: (v: T) => void; options: { value: T; label: React.ReactNode; count?: number }[]; label: string; layoutId: string; className?: string;
}) {
  const onKey = (e: React.KeyboardEvent, i: number) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const n = options[(i + (e.key === "ArrowRight" ? 1 : options.length - 1)) % options.length];
    onChange(n.value);
    (e.currentTarget.parentElement?.querySelector(`[data-tab="${n.value}"]`) as HTMLElement | null)?.focus();
  };
  return (
    <div role="tablist" aria-label={label} className={cn("flex gap-1 overflow-x-auto border-b border-line", className)}>
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <button key={o.value} role="tab" data-tab={o.value} aria-selected={on} tabIndex={on ? 0 : -1} onClick={() => onChange(o.value)} onKeyDown={(e) => onKey(e, i)}
            className={cn("relative -mb-px flex shrink-0 items-center gap-1.5 px-3 pb-2.5 pt-1.5 text-sm font-medium transition-colors", on ? "text-fg" : "text-subtle hover:text-fg")}>
            {o.label}
            {o.count !== undefined && <span className={cn("num rounded-md px-1.5 text-2xs", on ? "bg-brand/15 text-brand" : "bg-fg/[0.06] text-subtle")}>{o.count}</span>}
            {on && <motion.span layoutId={layoutId} className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-brand" transition={spring} />}
          </button>
        );
      })}
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab" && ref.current) {
        const els = ref.current.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
        if (!els.length) return;
        const first = els[0], last = els[els.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener("keydown", h);
    setTimeout(() => ref.current?.querySelector<HTMLElement>("input, select, textarea, button")?.focus(), 40);
    return () => { window.removeEventListener("keydown", h); prev?.focus?.(); };
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[80] grid place-items-center p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
          <div className="absolute inset-0 bg-canvas/70 backdrop-blur-sm" onClick={onClose} />
          <motion.div
            ref={ref} role="dialog" aria-modal="true" aria-labelledby={id}
            initial={{ opacity: 0, y: 12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 6, scale: 0.98 }}
            transition={{ duration: 0.22, ease: EASE_OUT }}
            className={cn("relative max-h-[90vh] w-full overflow-y-auto rounded-xl border border-line-strong bg-raised p-5 shadow-e3 sm:p-6", wide ? "max-w-2xl" : "max-w-lg")}
          >
            <div className="mb-5 flex items-center justify-between">
              <h2 id={id} className="text-lg font-semibold text-fg">{title}</h2>
              <button onClick={onClose} className="rounded-md p-1.5 text-subtle transition hover:bg-fg/5 hover:text-fg" aria-label="Close"><X className="h-4 w-4" /></button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Slider({ label, value, min, max, step = 1, onChange, format, hint, tone = "brand", help }: {
  label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; format?: (v: number) => string; hint?: string; tone?: "brand" | "accent" | "neg"; help?: React.ReactNode;
}) {
  const pct = ((value - min) / (max - min)) * 100;
  const fill = { brand: "bg-brand", accent: "bg-accent", neg: "bg-neg/80" }[tone];
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <span className="flex items-center gap-1.5 text-sm font-medium text-fg">{label}{help}</span>
        <span className="num text-sm font-semibold text-fg">{format ? format(value) : value}</span>
      </div>
      <div className="relative">
        <div className="pointer-events-none absolute left-0 right-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-fg/10" />
        <div className={cn("pointer-events-none absolute left-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full", fill)} style={{ width: `${pct}%` }} />
        <input type="range" className="fv-range relative" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label={label} aria-valuetext={format ? format(value) : String(value)} />
      </div>
      {hint && <p className="text-xs text-subtle">{hint}</p>}
    </div>
  );
}

export function Segmented<T extends string | number>({ value, onChange, options, layoutId, size = "sm", label }: {
  value: T; onChange: (v: T) => void; options: { value: T; label: React.ReactNode; title?: string }[]; layoutId: string; size?: "sm" | "md"; label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex shrink-0 rounded-lg border border-line bg-sunken p-0.5">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button key={String(o.value)} role="radio" aria-checked={on} title={o.title} onClick={() => onChange(o.value)}
            className={cn("relative rounded-md font-semibold transition-colors duration-200", size === "sm" ? "px-2.5 py-1 text-xs" : "px-3 py-1.5 text-sm", on ? "text-fg" : "text-subtle hover:text-fg")}>
            {on && <motion.span layoutId={layoutId} className="absolute inset-0 rounded-md border border-line-strong bg-raised shadow-e1" transition={spring} />}
            <span className="relative">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function EmptyState({ icon, title, text, action }: { icon: React.ReactNode; title: string; text: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="icon-tile mb-4 h-12 w-12 [&_svg]:h-5 [&_svg]:w-5">{icon}</div>
      <h3 className="text-md font-semibold text-fg">{title}</h3>
      <p className="mt-1 max-w-sm text-base text-muted">{text}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="card mx-auto flex max-w-lg flex-col items-center gap-3 p-10 text-center">
      <div className="grid h-12 w-12 place-items-center rounded-lg bg-neg/10 text-neg ring-1 ring-inset ring-neg/20"><AlertCircle className="h-5 w-5" aria-hidden /></div>
      <h3 className="text-md font-semibold text-fg">We couldn&apos;t load this</h3>
      <p className="text-base text-muted">{message}</p>
      {onRetry && <Button variant="secondary" size="sm" icon={<RefreshCw className="h-3.5 w-3.5" />} onClick={onRetry}>Try again</Button>}
    </div>
  );
}

export function PageSkeleton({ blocks = 3 }: { blocks?: number }) {
  return (
    <div className="mx-auto max-w-[1320px] space-y-4" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-3 w-28" />
      <Skeleton className="h-8 w-72" />
      <div className="grid gap-4 pt-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)}</div>
      {Array.from({ length: blocks - 1 }).map((_, i) => <Skeleton key={i} className="h-72 rounded-xl" />)}
    </div>
  );
}
