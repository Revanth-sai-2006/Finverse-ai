"use client";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useState } from "react";

type ToastType = "success" | "error" | "info" | "warning";
interface ToastItem { id: number; title: string; description?: string; type: ToastType }
interface Ctx { toast: (t: Omit<ToastItem, "id" | "type"> & { type?: ToastType }) => void }

const ToastCtx = createContext<Ctx>({ toast: () => {} });
export const useToast = () => useContext(ToastCtx);

const ICONS = { success: CheckCircle2, error: XCircle, info: Info, warning: AlertTriangle };
const TONES = { success: "text-pos", error: "text-neg", info: "text-brand", warning: "text-warn" };

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const toast = useCallback<Ctx["toast"]>((t) => {
    const id = Date.now() + Math.random();
    setItems((xs) => [...xs.slice(-2), { id, type: t.type ?? "success", ...t }]);
    setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), 4000);
  }, []);

  useEffect(() => {
    const h = () => toast({ type: "info", title: "Demo mode enabled", description: "The server isn't reachable, so everything now runs privately in your browser." });
    window.addEventListener("fv:demo-fallback", h);
    return () => window.removeEventListener("fv:demo-fallback", h);
  }, [toast]);

  return (
    <ToastCtx.Provider value={{ toast }}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2" role="status" aria-live="polite">
        <AnimatePresence initial={false}>
          {items.map((t) => {
            const Icon = ICONS[t.type];
            return (
              <motion.div key={t.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 16 }} transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}
                className="pointer-events-auto flex items-start gap-3 rounded-xl border border-line bg-raised p-3.5 shadow-e3">
                <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${TONES[t.type]}`} aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-fg">{t.title}</p>
                  {t.description && <p className="mt-0.5 text-xs leading-snug text-muted">{t.description}</p>}
                </div>
                <button onClick={() => setItems((xs) => xs.filter((x) => x.id !== t.id))} className="rounded p-0.5 text-subtle transition hover:text-fg" aria-label="Dismiss notification"><X className="h-3.5 w-3.5" /></button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastCtx.Provider>
  );
}
