import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { ThemeToggle } from "@/components/audience/AudienceSwitcher";
import { Logo } from "@/components/layout/Logo";

export const LEGAL_UPDATED = "9 November 2026";

export type LegalSection = { id: string; title: string; body: React.ReactNode };

/** Shared shell for the Privacy Policy and Terms of Use: plain-English sections with an on-page index. */
export function LegalLayout({ eyebrow, title, intro, sections, other }: { eyebrow: string; title: React.ReactNode; intro: React.ReactNode; sections: LegalSection[]; other: { href: string; label: string } }) {
  return (
    <div className="relative min-h-screen overflow-hidden bg-canvas">
      <div aria-hidden className="lv-hero-grid pointer-events-none absolute inset-x-0 top-0 h-[520px] opacity-60" />
      <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(50% 32% at 50% 0%, rgb(var(--c-brand) / 0.14), transparent 70%)" }} />
      <header className="relative mx-auto flex max-w-[1100px] items-center justify-between px-5 py-5 sm:px-8">
        <Link href="/" className="focus-ring rounded-md" aria-label="finVerse AI home"><Logo size={28} /></Link>
        <div className="flex items-center gap-2">
          <Link href={other.href} className="focus-ring hidden rounded-md px-2 text-sm text-muted transition-colors hover:text-fg sm:inline">{other.label}</Link>
          <ThemeToggle />
        </div>
      </header>
      <main id="main" className="relative mx-auto max-w-[1100px] px-5 pb-24 pt-8 sm:px-8 sm:pt-14">
        <Link href="/" className="focus-ring inline-flex items-center gap-1.5 rounded-md text-sm text-muted transition-colors hover:text-fg"><ArrowLeft className="h-4 w-4" aria-hidden />Back to home</Link>
        <div className="mt-8"><p className="lv-eyebrow">{eyebrow}</p></div>
        <h1 className="mt-4 max-w-3xl text-balance font-display text-[36px] font-semibold leading-[1.05] tracking-[-0.04em] text-fg sm:text-[52px]">{title}</h1>
        <p className="mt-4 text-sm text-subtle">Last updated {LEGAL_UPDATED}</p>
        <div className="mt-5 max-w-3xl text-md leading-relaxed text-muted">{intro}</div>

        <div className="mt-12 grid gap-10 lg:grid-cols-[220px_1fr] lg:gap-14">
          <nav aria-label="On this page" className="hidden lg:block">
            <div className="sticky top-8">
              <p className="text-xs font-semibold uppercase tracking-[0.1em] text-subtle">On this page</p>
              <ol className="mt-4 space-y-2 border-l border-line text-sm">
                {sections.map((s, i) => (
                  <li key={s.id}><a href={`#${s.id}`} className="focus-ring -ml-px block rounded-r border-l border-transparent py-0.5 pl-3 text-muted transition-colors hover:border-brand hover:text-fg">{i + 1}. {s.title}</a></li>
                ))}
              </ol>
            </div>
          </nav>
          <div className="min-w-0 space-y-4">
            {sections.map((s, i) => (
              <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`} className="card scroll-mt-6 p-6 sm:p-8">
                <h2 id={`${s.id}-h`} className="flex items-baseline gap-3 text-lg font-semibold tracking-[-0.01em] text-fg">
                  <span className="font-mono text-sm text-accent">{String(i + 1).padStart(2, "0")}</span>{s.title}
                </h2>
                <div className="mt-3 space-y-3 text-base leading-relaxed text-muted">{s.body}</div>
              </section>
            ))}
            <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface/60 p-6 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
              <p>finVerse AI is an academic project from KL University.</p>
              <div className="flex gap-4"><Link href="/privacy" className="link">Privacy Policy</Link><Link href="/terms" className="link">Terms of Use</Link></div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

/** Bulleted list styled for legal copy. */
export function Bullets({ items }: { items: React.ReactNode[] }) {
  return (
    <ul className="space-y-2">
      {items.map((x, i) => <li key={i} className="flex gap-2.5"><span className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden /><span>{x}</span></li>)}
    </ul>
  );
}

export const B = ({ children }: { children: React.ReactNode }) => <strong className="font-semibold text-fg">{children}</strong>;
