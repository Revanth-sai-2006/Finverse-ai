"use client";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/layout/Logo";
import { Parallax, Reveal } from "./Motion";

export const PROJECT = [
  ["Team", "Y23-HTE-PROJECT-107"],
  ["Domain", "Data Science"],
  ["Students", "2300031900 · 2300031897"],
  ["Mentor", "Dr. Sadam Kavitha"],
  ["Institution", "KL University"],
] as const;

export function FinalCTA({ onDemo, busy }: { onDemo: () => void; busy: boolean }) {
  return (
    <section aria-labelledby="cta-title" className="relative px-5 pb-20 sm:px-8 sm:pb-28">
      <Reveal className="relative mx-auto max-w-[1136px] overflow-hidden rounded-[28px] border border-line-strong">
        <div aria-hidden className="lv-cta-bg absolute inset-0" />
        <Parallax distance={30} className="pointer-events-none absolute -right-24 -top-24 h-[420px] w-[420px]">
          <div className="lv-cta-orb h-full w-full rounded-full" />
        </Parallax>
        <div className="relative px-6 py-16 text-center sm:px-12 sm:py-24">
          <h2 id="cta-title" className="mx-auto max-w-2xl text-balance font-display text-[34px] font-semibold leading-[1.05] tracking-[-0.04em] text-fg sm:text-[52px]">
            See your next ten years <span className="lv-grad-text">clearly</span>.
          </h2>
          <p className="mx-auto mt-5 max-w-xl text-md leading-relaxed text-muted">Create a free account, upload your bank statement (PDF or CSV) and get your forecast, health score and AI insights in minutes. Your data syncs securely across your devices.</p>
          <div className="mt-9 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
            <Link href="/register" className="lv-btn-primary focus-ring h-12 px-6 text-md">Create Free Account <ArrowRight className="h-4 w-4" aria-hidden /></Link>
            <button type="button" onClick={onDemo} disabled={busy} className="lv-btn-ghost focus-ring h-12 px-6 text-md disabled:opacity-70">
              {busy ? "Opening…" : "See it with sample data"}
            </button>
          </div>
        </div>
      </Reveal>
    </section>
  );
}

export function LandingFooter() {
  const cols: [string, [string, string][]][] = [
    ["Product", [["Perspectives", "#product"], ["Financial clarity", "#features"], ["Forecasting", "#forecasting"], ["Health index", "#health"], ["Insights", "#insights"]]],
    ["Account", [["Sign In", "/login"], ["Get Started", "/register"], ["Trust & privacy", "#trust"], ["Privacy Policy", "/privacy"], ["Terms of Use", "/terms"]]],
  ];
  return (
    <footer className="border-t border-line bg-surface/50">
      <div className="mx-auto grid max-w-[1200px] gap-12 px-5 py-14 sm:px-8 md:grid-cols-2 lg:grid-cols-[1.3fr_0.7fr_0.7fr_1.3fr]">
        <div>
          <Logo size={28} />
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted">Explainable financial planning: forecasts, a health index and recommendations that show their reasoning.</p>
        </div>
        {cols.map(([h, links]) => (
          <div key={h}>
            <p className="text-xs font-semibold uppercase tracking-[0.1em] text-subtle">{h}</p>
            <ul className="mt-4 space-y-2.5 text-sm">
              {links.map(([l, href]) => (
                <li key={l}>{href.startsWith("/")
                  ? <Link href={href} className="focus-ring rounded text-muted transition-colors hover:text-fg">{l}</Link>
                  : <a href={href} className="focus-ring rounded text-muted transition-colors hover:text-fg">{l}</a>}</li>
              ))}
            </ul>
          </div>
        ))}
        <div id="about" className="rounded-2xl border border-line bg-canvas/60 p-5">
          <p className="text-xs font-semibold uppercase tracking-[0.1em] text-subtle">About the project</p>
          <p className="mt-2 text-sm font-medium text-fg">Personalized Financial Planning Platform</p>
          <dl className="mt-3 divide-y divide-line text-xs">
            {PROJECT.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 py-2"><dt className="text-subtle">{k}</dt><dd className="text-right text-fg">{v}</dd></div>
            ))}
          </dl>
        </div>
      </div>
      <div className="border-t border-line">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-2 px-5 py-5 text-xs text-subtle sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p>© {new Date().getFullYear()} finVerse AI · Academic project, KL University.</p>
          <p>finVerse gives educational guidance, not SEBI-registered investment advice. Verify before acting.</p>
        </div>
      </div>
    </footer>
  );
}
