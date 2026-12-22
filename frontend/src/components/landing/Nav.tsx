"use client";
import { InstallButton } from "@/components/pwa/pwa";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Menu, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ThemeToggle } from "@/components/audience/AudienceSwitcher";
import { Logo } from "@/components/layout/Logo";
import { cn } from "@/lib/format";
import { useScrolled } from "./Motion";

export const NAV_LINKS = [
  ["#product", "Product"],
  ["#features", "Features"],
  ["#forecasting", "Forecasting"],
  ["#insights", "Insights"],
] as const;

export function LandingNav() {
  const scrolled = useScrolled();
  const [open, setOpen] = useState(false);

  // close the menu first, then scroll: a native anchor jump is cancelled while the menu collapses
  const go = (e: React.MouseEvent<HTMLAnchorElement>, hash: string) => {
    e.preventDefault();
    setOpen(false);
    requestAnimationFrame(() => {
      document.querySelector(hash)?.scrollIntoView({ behavior: "smooth", block: "start" });
      history.replaceState(null, "", hash);
    });
  };

  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const r = () => window.innerWidth >= 768 && setOpen(false);
    window.addEventListener("keydown", k);
    window.addEventListener("resize", r);
    return () => { window.removeEventListener("keydown", k); window.removeEventListener("resize", r); };
  }, [open]);

  return (
    <header className={cn("fixed inset-x-0 top-0 z-50 transition-[background-color,border-color,box-shadow,backdrop-filter] duration-300",
      scrolled || open ? "lv-nav-solid border-b border-line" : "border-b border-transparent bg-transparent")}>
      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-4 px-5 sm:px-8">
        <Link href="/" aria-label="finVerse AI home" className="focus-ring rounded-md"><Logo /></Link>
        <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
          {NAV_LINKS.map(([h, l]) => (
            <a key={h} href={h} className="focus-ring rounded-md px-3 py-1.5 text-sm font-medium text-muted transition-colors hover:text-fg">{l}</a>
          ))}
        </nav>
        <div className="flex items-center gap-1.5 sm:gap-2">
          <ThemeToggle className="hidden h-8 w-8 border-transparent sm:grid" />
          <InstallButton className="focus-ring hidden items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium text-muted transition-colors hover:text-fg md:inline-flex" />
          <Link href="/login" className="focus-ring hidden rounded-md px-3 py-1.5 text-sm font-medium text-muted transition-colors hover:text-fg sm:block">Sign In</Link>
          <Link href="/register" className="lv-btn-primary focus-ring h-9 px-3 text-sm sm:px-4">Get Started <ArrowRight className="h-3.5 w-3.5" aria-hidden /></Link>
          <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="mobile-menu" aria-label={open ? "Close menu" : "Open menu"}
            className="focus-ring grid h-9 w-9 place-items-center rounded-lg border border-line text-fg md:hidden">
            {open ? <X className="h-4 w-4" aria-hidden /> : <Menu className="h-4 w-4" aria-hidden />}
          </button>
        </div>
      </div>
      <AnimatePresence>
        {open && (
          <motion.div id="mobile-menu" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.25, ease: [0.2, 0, 0, 1] }}
            className="overflow-hidden border-t border-line bg-canvas/95 md:hidden">
            <nav aria-label="Mobile" className="flex flex-col px-5 py-3">
              {NAV_LINKS.map(([h, l]) => (
                <a key={h} href={h} onClick={(e) => go(e, h)} className="focus-ring rounded-md py-3 text-md font-medium text-fg">{l}</a>
              ))}
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-line pt-4">
                <InstallButton className="focus-ring inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-line-strong text-sm font-medium text-fg" label="Install the app" />
                <Link href="/login" className="focus-ring inline-flex h-11 items-center justify-center rounded-lg border border-line-strong text-sm font-medium text-fg">Sign In</Link>
                <Link href="/register" className="lv-btn-primary focus-ring h-11 text-sm">Get Started</Link>
              </div>
              <div className="mt-3 flex items-center justify-between py-2 text-sm text-muted">Theme<ThemeToggle className="h-9 w-9" /></div>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
