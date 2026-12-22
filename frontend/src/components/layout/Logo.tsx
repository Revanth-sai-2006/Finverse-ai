import { useId } from "react";
import { cn } from "@/lib/format";

/**
 * finVerse "Orbit f" mark: an f letterform ringed by an orbit (finance + verse, your financial universe).
 * The ring passes behind the stem at the top and in front at the bottom; the teal node on the ring is the AI
 * keeping track. Tile and letter follow the theme tokens, the ring keeps the brand gradient.
 */
export function LogoMark({ size = 28, className }: { size?: number; className?: string }) {
  const id = useId().replace(/:/g, "");
  const tile = "rgb(var(--c-raised))";
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden className={cn("shrink-0", className)}>
      <defs>
        <linearGradient id={`${id}g`} x1="8" y1="56" x2="56" y2="8" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#8298FF" />
          <stop offset="1" stopColor="#64DCC5" />
        </linearGradient>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fff" stopOpacity=".10" />
          <stop offset=".6" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill={tile} />
      <rect width="64" height="64" rx="15" fill={`url(#${id}s)`} />
      <rect x=".75" y=".75" width="62.5" height="62.5" rx="14.25" fill="none" stroke="rgb(var(--c-line) / 0.16)" strokeWidth="1.5" />
      <mask id={`${id}m`} maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64">
        <rect width="64" height="64" fill="#fff" />
        <path d="M30 52V26a10 10 0 0 1 10-10h3" fill="none" stroke="#000" strokeWidth="12" strokeLinecap="round" />
      </mask>
      <g mask={`url(#${id}m)`}><g transform="rotate(-20 32 36)"><ellipse cx="32" cy="36" rx="24" ry="8.2" fill="none" stroke={`url(#${id}g)`} strokeWidth="3" /></g></g>
      <path d="M30 52V26a10 10 0 0 1 10-10h3M22 29.5h15" fill="none" stroke="rgb(var(--c-fg))" strokeWidth="5.6" strokeLinecap="round" strokeLinejoin="round" />
      <g transform="rotate(-20 32 36)">
        <path d="M8 36A24 8.2 0 0 0 56 36" fill="none" stroke={`url(#${id}g)`} strokeWidth="3" strokeLinecap="round" />
        <circle cx="52.8" cy="40.1" r="3.8" fill="#64DCC5" stroke={tile} strokeWidth="2" />
      </g>
    </svg>
  );
}

export function Logo({ size = 28, withText = true, className }: { size?: number; withText?: boolean; className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <LogoMark size={size} />
      {withText && (
        <span className="flex items-center gap-1.5 font-display text-[17px] leading-none tracking-[-0.03em] text-fg">
          <span><span className="font-medium">fin</span><span className="font-semibold">Verse</span></span>
          <span className="rounded-[5px] border border-line-strong px-1 py-[3px] text-[9.5px] font-semibold leading-none tracking-[0.08em] text-muted">AI</span>
        </span>
      )}
    </span>
  );
}
