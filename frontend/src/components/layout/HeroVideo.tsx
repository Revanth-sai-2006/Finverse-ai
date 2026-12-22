"use client";
import { useEffect, useRef, useState } from "react";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH || "";
const media = (f: string) => `${BASE}/media/${f}`;
export const HERO_POSTER = media("hero-finance-poster.jpg");

/**
 * Procedurally rendered finance loop (rising equity curves, candlesticks, ₹ glyphs, a transaction globe)
 * behind the landing hero. Blends over the aurora (screen in dark, inverted + multiply in light) under a
 * readability vignette. Loading is deliberately low priority: the poster paints first; the <video> mounts only
 * after the page is idle, uses a 360p file under 768px, pauses off-screen, and never mounts with
 * prefers-reduced-motion or Save-Data (poster only).
 */
export function HeroVideo() {
  const [src, setSrc] = useState<{ webm: string; mp4: string } | null>(null);
  const [playing, setPlaying] = useState(false);
  const ref = useRef<HTMLVideoElement>(null);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (reduce || saveData) return;
    const small = window.matchMedia("(max-width: 767px)").matches;
    const pick = () => setSrc(small
      ? { webm: media("hero-finance-mobile.webm"), mp4: media("hero-finance-mobile.mp4") }
      : { webm: media("hero-finance.webm"), mp4: media("hero-finance.mp4") });
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(pick, { timeout: 1200 });
      return () => w.cancelIdleCallback?.(id);
    }
    const t = window.setTimeout(pick, 400);
    return () => clearTimeout(t);
  }, []);

  // pause when the hero scrolls out of view (keeps the rest of the page's animations at 60fps)
  useEffect(() => {
    const v = ref.current, el = wrap.current;
    if (!v || !el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) v.play().catch(() => {}); else v.pause(); }, { threshold: 0.05 });
    io.observe(el);
    return () => io.disconnect();
  }, [src]);

  return (
    <>
      {/* media layer: blends over the aurora backdrop (see .hero-video in globals.css) */}
      <div ref={wrap} aria-hidden className="hero-video pointer-events-none absolute inset-x-0 top-0 -z-[5] h-[100svh] min-h-[640px] max-h-[1100px] overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={HERO_POSTER} alt="" decoding="async" {...{ fetchpriority: "low" }} className="absolute inset-0 h-full w-full object-cover" />
        {src && (
          <video
            ref={ref}
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
            poster={HERO_POSTER}
            disablePictureInPicture
            onPlaying={() => setPlaying(true)}
            className="absolute inset-0 h-full w-full object-cover transition-opacity duration-1000"
            style={{ opacity: playing ? 1 : 0 }}
          >
            <source src={src.webm} type="video/webm" />
            <source src={src.mp4} type="video/mp4" />
          </video>
        )}
      </div>
      {/* readability scrim: centred vignette behind the copy + fade under the sticky header */}
      <div aria-hidden className="hero-video-scrim pointer-events-none absolute inset-x-0 top-0 -z-[4] h-[100svh] min-h-[640px] max-h-[1100px]" />
    </>
  );
}
