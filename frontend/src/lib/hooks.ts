"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

/** Fetch helper with loading / error / reload and stale-response protection. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);

  const run = useCallback(async () => {
    const id = ++seq.current;
    setLoading(true);
    setError(null);
    try {
      const r = await fn();
      if (id === seq.current) setData(r);
    } catch (e) {
      if (id === seq.current) setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (id === seq.current) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    run();
  }, [run]);

  // refetch when demo fallback swaps the data source
  useEffect(() => {
    const h = () => run();
    window.addEventListener("fv:demo-fallback", h);
    return () => window.removeEventListener("fv:demo-fallback", h);
  }, [run]);

  return { data, error, loading, reload: run, setData };
}

export function useDebounced<T>(value: T, ms = 250): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function useMounted() {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

/** usePathname() without the trailing slash added by `trailingSlash: true` (static export). */
export function useRoute(): string {
  const p = usePathname() || "/";
  return p.length > 1 && p.endsWith("/") ? p.slice(0, -1) : p;
}
