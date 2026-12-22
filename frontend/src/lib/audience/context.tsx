"use client";
/**
 * Global preferences: audience mode ("View as") + colour theme.
 * Persisted in localStorage, shared via React context, applied to <html data-theme>.
 * New users default to the Simple (layman) view.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

export type Audience = "simple" | "analyst" | "executive";
export type Theme = "dark" | "light";

export const AUDIENCE_KEY = "fv_audience";
export const THEME_KEY = "fv_theme_v5";
export const TOUR_KEY = "fv_tour_done";

export const AUDIENCES: { id: Audience; label: string; short: string; who: string; promise: string }[] = [
  { id: "simple", label: "Simple", short: "Everyday", who: "For everyone", promise: "Plain English, clear yes/no answers, and one list of what to do next. No jargon." },
  { id: "analyst", label: "Analyst", short: "Full detail", who: "For business analysts", promise: "Every KPI, percentile band, factor contribution, model detail, sortable tables and CSV export." },
  { id: "executive", label: "Executive", short: "Board brief", who: "For CXOs & wealth owners", promise: "A one-page brief: net worth, trajectory, liquidity, risk exposure and the top 3 decisions in ₹." },
];

interface Prefs {
  audience: Audience;
  setAudience: (a: Audience) => void;
  theme: Theme;
  setTheme: (t: Theme) => void;
  toggleTheme: () => void;
  /** Temporarily force a theme (e.g. the printable brief is always paper/light). null clears. */
  forceTheme: (t: Theme | null) => void;
  ready: boolean;
}

const PrefsCtx = createContext<Prefs>({
  audience: "simple", setAudience: () => {}, theme: "dark", setTheme: () => {}, toggleTheme: () => {}, forceTheme: () => {}, ready: false,
});

export const isAudience = (x: unknown): x is Audience => x === "simple" || x === "analyst" || x === "executive";

/** Inline, pre-hydration script: applies the saved theme before first paint (no flash). */
export const THEME_BOOT_SCRIPT = `(function(){try{var t=localStorage.getItem('${THEME_KEY}');if(t!=='light'&&t!=='dark')t='dark';var d=document.documentElement;d.setAttribute('data-theme',t);d.style.colorScheme=t;}catch(e){}})();`;

export function PrefsProvider({ children }: { children: React.ReactNode }) {
  const [audience, setAud] = useState<Audience>("simple");
  const [theme, setTh] = useState<Theme>("dark");
  const [ready, setReady] = useState(false);
  const [forced, setForced] = useState<Theme | null>(null);
  const effective = forced ?? theme;

  useEffect(() => {
    try {
      const a = localStorage.getItem(AUDIENCE_KEY);
      if (isAudience(a)) setAud(a);
      const t = localStorage.getItem(THEME_KEY);
      if (t === "light" || t === "dark") setTh(t);
    } catch { /* private mode */ }
    setReady(true);
    const onStorage = (e: StorageEvent) => {
      if (e.key === AUDIENCE_KEY && isAudience(e.newValue)) setAud(e.newValue);
      if (e.key === THEME_KEY && (e.newValue === "light" || e.newValue === "dark")) setTh(e.newValue);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    const d = document.documentElement;
    d.setAttribute("data-theme", effective);
    d.style.colorScheme = effective;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", effective === "dark" ? "#080D1B" : "#F8F9FB");
  }, [effective]);

  const setAudience = useCallback((a: Audience) => {
    setAud(a);
    try { localStorage.setItem(AUDIENCE_KEY, a); } catch { /* ignore */ }
    window.dispatchEvent(new CustomEvent("fv:audience", { detail: a }));
  }, []);
  const setTheme = useCallback((t: Theme) => {
    setTh(t);
    try { localStorage.setItem(THEME_KEY, t); } catch { /* ignore */ }
  }, []);
  const toggleTheme = useCallback(() => setTheme(theme === "dark" ? "light" : "dark"), [theme, setTheme]);

  const forceTheme = useCallback((t: Theme | null) => setForced(t), []);
  const value = useMemo(() => ({ audience, setAudience, theme: effective, setTheme, toggleTheme, forceTheme, ready }), [audience, setAudience, effective, setTheme, toggleTheme, forceTheme, ready]);
  return <PrefsCtx.Provider value={value}>{children}</PrefsCtx.Provider>;
}

export const usePrefs = () => useContext(PrefsCtx);
export const useAudience = () => useContext(PrefsCtx).audience;

/** Pick a value for the active audience. */
export function pick<T>(a: Audience, m: Record<Audience, T>): T {
  return m[a];
}
