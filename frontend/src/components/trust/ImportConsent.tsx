"use client";
import { FileLock2, MonitorSmartphone, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useCallback, useRef, useState } from "react";
import { Button, Modal } from "@/components/ui/primitives";
import { api } from "@/lib/api";

/**
 * Asks a (non-demo) user once, before their first bank-statement import, to confirm how the file is handled.
 * `guard(run)` runs immediately when consent was already given, otherwise after the user confirms.
 */
export function useImportConsent() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef<(() => void) | null>(null);

  const guard = useCallback((run: () => void) => {
    if (api.hasImportConsent()) return run();
    pending.current = run;
    setOpen(true);
  }, []);

  const close = useCallback(() => { pending.current = null; setOpen(false); }, []);
  const confirm = async () => {
    setBusy(true);
    await api.grantImportConsent();
    setBusy(false);
    setOpen(false);
    const run = pending.current; pending.current = null;
    // let the dialog close before the file picker opens
    if (run) setTimeout(run, 60);
  };

  const modal = (
    <Modal open={open} onClose={close} title="Before you import a statement">
      <ul className="space-y-3 text-sm text-muted">
        <li className="flex gap-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand/10 text-brand ring-1 ring-inset ring-brand/20"><MonitorSmartphone className="h-4 w-4" aria-hidden /></span><span><b className="font-medium text-fg">Read in your browser.</b> The statement file is parsed on this device. The file itself, and any PDF password, are never uploaded.</span></li>
        <li className="flex gap-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand/10 text-brand ring-1 ring-inset ring-brand/20"><FileLock2 className="h-4 w-4" aria-hidden /></span><span><b className="font-medium text-fg">Only transactions are saved.</b> The extracted dates, amounts, merchants and categories are added to your account and synced to our data store in India.</span></li>
        <li className="flex gap-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand/10 text-brand ring-1 ring-inset ring-brand/20"><ShieldCheck className="h-4 w-4" aria-hidden /></span><span><b className="font-medium text-fg">You stay in control.</b> Delete transactions any time, export everything, or delete your account from Settings.</span></li>
      </ul>
      <p className="mt-4 text-xs leading-relaxed text-subtle">By continuing you consent to finVerse processing these transactions to provide the service, as described in our <Link href="/privacy" className="link" target="_blank">Privacy Policy</Link>. We&apos;ll only ask once.</p>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="ghost" onClick={close}>Cancel</Button>
        <Button onClick={confirm} loading={busy} icon={<ShieldCheck className="h-4 w-4" />}>I agree, choose file</Button>
      </div>
    </Modal>
  );

  return { guard, modal };
}
