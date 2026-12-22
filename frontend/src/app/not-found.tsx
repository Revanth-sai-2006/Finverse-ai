import Link from "next/link";
import { Logo } from "@/components/layout/Logo";

export default function NotFound() {
  return (
    <div className="relative grid min-h-screen place-items-center overflow-hidden bg-canvas px-6 text-center">
      <div aria-hidden className="lv-hero-grid pointer-events-none absolute inset-0" />
      <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(50% 40% at 50% 30%, rgb(var(--c-brand) / 0.14), transparent 70%)" }} />
      <main id="main" className="relative">
        <div className="mb-10 flex justify-center"><Link href="/" className="focus-ring rounded-md" aria-label="finVerse AI home"><Logo size={30} /></Link></div>
        <div className="flex justify-center"><p className="lv-eyebrow">Error 404</p></div>
        <h1 className="mt-4 font-display text-[44px] font-semibold leading-tight tracking-[-0.04em] text-fg sm:text-6xl">
          This page is <span className="lv-grad-text">off the forecast</span>.
        </h1>
        <p className="mx-auto mt-4 max-w-md text-muted">The page you&apos;re looking for doesn&apos;t exist or has moved.</p>
        <div className="mt-9 flex flex-wrap justify-center gap-3">
          <Link href="/" className="lv-btn-primary focus-ring h-11 px-5 text-sm">Back to home</Link>
          <Link href="/login" className="lv-btn-ghost focus-ring h-11 px-5 text-sm">Sign In</Link>
        </div>
      </main>
    </div>
  );
}
