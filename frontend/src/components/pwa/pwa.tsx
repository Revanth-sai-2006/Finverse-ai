"use client";
import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH || "";
type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

let deferred: BIPEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((f) => f());

/** Registers the service worker and captures the browser's install prompt. Mount once. */
export function PwaRegister() {
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register(`${BASE}/sw.js`, { scope: `${BASE}/` }).catch(() => {});
    }
    const onBip = (e: Event) => { e.preventDefault(); deferred = e as BIPEvent; notify(); };
    const onInstalled = () => { deferred = null; notify(); };
    window.addEventListener("beforeinstallprompt", onBip);
    window.addEventListener("appinstalled", onInstalled);
    return () => { window.removeEventListener("beforeinstallprompt", onBip); window.removeEventListener("appinstalled", onInstalled); };
  }, []);
  return null;
}

function usePwa() {
  const [, force] = useState(0);
  const [env, setEnv] = useState({ standalone: false, ios: false });
  useEffect(() => {
    const f = () => force((n) => n + 1);
    listeners.add(f);
    const ua = navigator.userAgent;
    const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
    setEnv({ standalone, ios });
    return () => { listeners.delete(f); };
  }, []);
  return { ...env, canPrompt: !!deferred };
}

/** "Install app" button: native prompt on Android/Chrome/Edge, instructions on iPhone/iPad. Hidden once installed. */
export function InstallButton({ className = "", label = "Install app" }: { className?: string; label?: string }) {
  const { standalone, ios, canPrompt } = usePwa();
  const [help, setHelp] = useState(false);
  if (standalone || (!canPrompt && !ios)) return null;
  const click = async () => {
    if (deferred) { await deferred.prompt(); await deferred.userChoice.catch(() => null); deferred = null; notify(); }
    else setHelp(true);
  };
  return (
    <>
      <button type="button" onClick={click} className={className}><Download className="h-4 w-4" aria-hidden />{label}</button>
      {help && (
        <div className="fixed inset-0 z-[300] flex items-end justify-center bg-black/60 p-4 sm:items-center" onClick={() => setHelp(false)} role="dialog" aria-modal="true" aria-label="Install finVerse on iPhone">
          <div className="w-full max-w-sm rounded-2xl border border-line bg-surface p-5 text-fg shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between">
              <p className="text-md font-semibold">Install finVerse on your iPhone</p>
              <button onClick={() => setHelp(false)} className="rounded-md p-1 text-subtle hover:text-fg" aria-label="Close"><X className="h-4 w-4" /></button>
            </div>
            <ol className="mt-3 space-y-2 text-sm text-muted">
              <li>1. Open this page in <b className="text-fg">Safari</b>.</li>
              <li className="flex items-center gap-1">2. Tap <Share className="mx-1 h-4 w-4 text-fg" aria-label="Share" /> <b className="text-fg">Share</b>.</li>
              <li>3. Choose <b className="text-fg">Add to Home Screen</b>, then <b className="text-fg">Add</b>.</li>
            </ol>
          </div>
        </div>
      )}
    </>
  );
}
