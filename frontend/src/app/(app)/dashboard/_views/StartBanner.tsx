"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { FileUp, Plus } from "lucide-react";
import { api, session } from "@/lib/api";

/** Shown to real (non-demo) users until they add their first transaction. */
export function StartBanner() {
  const [show, setShow] = useState(false);
  const [sample, setSample] = useState(false);
  useEffect(() => {
    if (session.user?.is_demo) { setSample(true); return; }
    api.transactions({ page_size: 1 }).then((r) => setShow(r.total === 0)).catch(() => {});
  }, []);
  if (sample) return (
    <div className="mx-auto mb-5 w-full max-w-[1400px] px-4 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-3 rounded-xl border border-warn/30 bg-warn/[0.06] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-fg">You&apos;re looking at a sample household, not your money.</p>
          <p className="mt-0.5 text-xs text-muted">Create a free account and upload your bank statement to see your own forecast, health score and insights.</p>
        </div>
        <Link href="/register" onClick={() => api.logout()} className="focus-ring inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-brand px-3 text-sm font-medium text-brand-fg">Create free account</Link>
      </div>
    </div>
  );
  if (!show) return null;
  return (
    <div className="mx-auto mb-5 w-full max-w-[1400px] px-4 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-3 rounded-xl border border-brand/30 bg-brand/[0.06] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-fg">Your account is empty. Add your real money in &amp; out to get started.</p>
          <p className="mt-0.5 text-xs text-muted">Every score, forecast and insight updates from the transactions you add.</p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Link href="/transactions" className="focus-ring inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-sm text-fg hover:bg-fg/5"><FileUp className="h-4 w-4" />Upload bank statement</Link>
          <Link href="/transactions" className="focus-ring inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand px-3 text-sm font-medium text-brand-fg"><Plus className="h-4 w-4" />Add a payment</Link>
        </div>
      </div>
    </div>
  );
}
