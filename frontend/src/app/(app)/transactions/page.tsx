"use client";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Download, FileUp, Filter, Pencil, Plus, Receipt, Search, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Explain } from "@/components/audience/Explain";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { useToast } from "@/components/ui/Toast";
import { catColorFor, useChartPalette } from "@/components/ui/data-viz";
import { useImportConsent } from "@/components/trust/ImportConsent";
import { Badge, Button, Card, CardHeader, EmptyState, Field, Modal, Page, PageHeader, Segmented, Skeleton } from "@/components/ui/primitives";
import { api } from "@/lib/api";
import { useAudience } from "@/lib/audience/context";
import { PAGE } from "@/lib/audience/copy";
import { simpleReason } from "@/lib/audience/narrative";
import { CATEGORIES, PAYMENT_METHODS } from "@/lib/constants";
import { cn, dateLabel, inr, inrCompact, inrWords, isoDate } from "@/lib/format";
import { useAsync, useDebounced } from "@/lib/hooks";
import type { Transaction, TxQuery, TxType } from "@/lib/types";

type Draft = Omit<Transaction, "id">;
const emptyDraft = (): Draft => ({ date: isoDate(new Date()), amount: 0, type: "expense", category: "Food & Dining", merchant: "", payment_method: "UPI", description: "" });
const TYPE_LABEL: Record<string, Record<"simple" | "pro", string>> = { "": { simple: "All", pro: "All" }, income: { simple: "Money in", pro: "Income" }, expense: { simple: "Spent", pro: "Expense" }, investment: { simple: "Invested", pro: "Investment" } };

export default function TransactionsPage() {
  const a = useAudience();
  const simple = a === "simple";
  const { toast } = useToast();
  const p = useChartPalette();
  const [q, setQ] = useState("");
  const [filters, setFilters] = useState<TxQuery>({ type: "", category: "", start: "", end: "", anomalies_only: false });
  const [sort, setSort] = useState<{ key: string; order: "asc" | "desc" }>({ key: "date", order: "desc" });
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<{ id?: number; draft: Draft } | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [booted, setBooted] = useState(false);
  const [tried, setTried] = useState(false);
  const [confirmDel, setConfirmDel] = useState<Transaction | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const consent = useImportConsent();
  const pickStatement = () => consent.guard(() => fileRef.current?.click());
  const dq = useDebounced(q, 220);
  const pageSize = a === "analyst" ? 25 : 15;

  // drill-down: ?q= ?category= ?anomalies=1 ?new=1
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    if (sp.get("new")) { setTried(false); setEditing({ draft: emptyDraft() }); }
    if (sp.get("q")) setQ(sp.get("q")!);
    if (sp.get("category") || sp.get("anomalies")) { setFilters((f) => ({ ...f, category: sp.get("category") ?? "", anomalies_only: !!sp.get("anomalies") })); setShowFilters(true); }
    setBooted(true);
  }, []);

  const { data, loading, error, reload } = useAsync(
    () => (booted ? api.transactions({ ...filters, q: dq, sort: sort.key, order: sort.order, page, page_size: pageSize }) : new Promise<never>(() => {})),
    [booted, dq, filters, sort, page, pageSize],
  );
  useEffect(() => setPage(1), [dq, filters, sort]);

  const save = async () => {
    if (!editing) return;
    const d = editing.draft;
    setTried(true);
    if (draftErr.amount || draftErr.merchant || draftErr.date) return toast({ type: "warning", title: simple ? "Please fill in the highlighted fields" : "Check the highlighted fields" });
    setSaving(true);
    try {
      if (editing.id) await api.updateTransaction(editing.id, d);
      else {
        const t = await api.createTransaction(d);
        if (t?.is_anomaly) toast({ type: "warning", title: simple ? "Heads up: this looks unusual" : "Flagged as anomaly", description: t.anomaly_reason ? (simple ? simpleReason(t.anomaly_reason.split(" · ")[0]) : t.anomaly_reason) : undefined });
      }
      toast({ title: editing.id ? "Saved" : simple ? "Payment added" : "Transaction added" });
      setEditing(null);
      reload();
    } catch (e) { toast({ type: "error", title: "Could not save", description: String(e) }); } finally { setSaving(false); }
  };
  const remove = async (id: number) => { await api.deleteTransaction(id); toast({ title: "Deleted" }); reload(); };
  const upload = async (file: File) => {
    setUploading(true);
    try {
      const r = await api.uploadCsv(file);
      if (!r.imported) {
        toast({ type: "error", title: r.duplicates ? "Nothing new to import" : "No transactions found", description: r.duplicates ? `All ${r.duplicates} rows are already in your ledger.` : (r.errors?.[0] || "Check that the file is your bank's CSV statement.") });
      } else {
        const bits = [r.anomalies_found ? `${r.anomalies_found} look unusual` : "", r.duplicates ? `${r.duplicates} duplicates skipped` : "", r.skipped ? `${r.skipped} rows skipped` : ""].filter(Boolean);
        toast({ title: `Imported ${r.imported} transaction${r.imported === 1 ? "" : "s"}`, description: bits.join(" · ") || "Auto-sorted into categories." });
      }
      reload();
    } catch (e) { toast({ type: "error", title: "Import failed", description: e instanceof Error ? e.message : String(e) }); } finally { setUploading(false); if (fileRef.current) fileRef.current.value = ""; }
  };
  const exportCsv = async () => {
    const csv = await api.exportCsv();
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const el = document.createElement("a"); el.href = url; el.download = "finverse-transactions.csv"; el.click(); URL.revokeObjectURL(url);
  };

  const draftErr = editing ? {
    amount: !(editing.draft.amount > 0) ? "Enter an amount above ₹0" : null,
    merchant: !editing.draft.merchant.trim() ? (simple ? "Who did you pay, or who paid you?" : "Merchant is required") : null,
    date: !editing.draft.date ? "Pick a date" : editing.draft.date > isoDate(new Date()) ? "Date can't be in the future" : null,
  } : { amount: null, merchant: null, date: null };
  const shown = (k: keyof typeof draftErr) => (tried ? draftErr[k] : null);
  const openDraft = (e: { id?: number; draft: Draft }) => { setTried(false); setEditing(e); };
  const clearAll = () => { setQ(""); setFilters({ type: "", category: "", start: "", end: "", anomalies_only: false }); };
  const badRange = !!(filters.start && filters.end && filters.start > filters.end);
  const chips: { k: string; label: string; clear: () => void }[] = [
    ...(filters.category ? [{ k: "cat", label: filters.category, clear: () => setFilters((f) => ({ ...f, category: "" })) }] : []),
    ...(filters.start ? [{ k: "from", label: `From ${dateLabel(filters.start)}`, clear: () => setFilters((f) => ({ ...f, start: "" })) }] : []),
    ...(filters.end ? [{ k: "to", label: `To ${dateLabel(filters.end)}`, clear: () => setFilters((f) => ({ ...f, end: "" })) }] : []),
    ...(filters.anomalies_only ? [{ k: "an", label: simple ? "Unusual only" : "Anomalies only", clear: () => setFilters((f) => ({ ...f, anomalies_only: false })) }] : []),
  ];
  const toggleSort = (key: string) => setSort((s) => ({ key, order: s.key === key && s.order === "desc" ? "asc" : "desc" }));
  const activeFilters = [filters.category, filters.start, filters.end, filters.anomalies_only].filter(Boolean).length;
  const pages = data ? Math.max(Math.ceil(data.total / pageSize), 1) : 1;
  const fmtAmt = simple ? inrWords : inr;
  const cols: [string, string, boolean?][] = [["date", "Date"], ["merchant", simple ? "Paid to / from" : "Merchant"], ["category", "Category", true], ["", "Method", true], ["amount", "Amount"], ["", ""]];

  return (
    <Page>
      <PageHeader copy={PAGE.transactions} actions={<>
        <input ref={fileRef} type="file" accept=".csv,.tsv,.txt,.xls,.xlsx,.pdf,text/csv" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        <Button variant="secondary" icon={<FileUp className="h-4 w-4" />} loading={uploading} onClick={() => pickStatement()}>{simple ? "Upload bank statement" : "Import statement"}</Button>
        {!simple && <Button variant="secondary" icon={<Download className="h-4 w-4" />} onClick={exportCsv}>Export CSV</Button>}
        <Button icon={<Plus className="h-4 w-4" />} onClick={() => openDraft({ draft: emptyDraft() })}>{simple ? "Add a payment" : "Add transaction"}</Button>
      </>} />

      {a === "executive" && <ExecLedgerSummary />}

      <Card className="mb-4 p-3 sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" aria-hidden />
            <input className="input pl-9" aria-label="Search transactions" placeholder={simple ? "Search, e.g. Swiggy or rent" : "Search merchant, category or note…"} value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="flex items-center justify-between gap-2 overflow-x-auto sm:justify-start">
            <Segmented label="Type" layoutId="tx-type" value={(filters.type ?? "") as string} onChange={(t) => setFilters((f) => ({ ...f, type: t as TxType | "" }))} size="md"
              options={["", "income", "expense", "investment"].map((t) => ({ value: t, label: TYPE_LABEL[t][simple ? "simple" : "pro"] }))} />
            <Button variant={showFilters || activeFilters ? "secondary" : "ghost"} icon={<Filter className="h-4 w-4" />} onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters}>
              <span className="hidden sm:inline">Filters</span>{activeFilters > 0 && <span className="num rounded bg-brand px-1.5 text-2xs text-brand-fg">{activeFilters}</span>}
            </Button>
          </div>
        </div>
        <AnimatePresence initial={false}>
          {showFilters && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }} className="overflow-hidden">
              <div className="grid gap-3 pt-3 sm:grid-cols-2 lg:grid-cols-5">
                <select className="input" aria-label="Category filter" value={filters.category} onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value }))}>
                  <option value="">All categories</option>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                </select>
                <input type="date" className="input" value={filters.start} max={filters.end || undefined} onChange={(e) => setFilters((f) => ({ ...f, start: e.target.value }))} aria-label="From date" aria-invalid={badRange || undefined} />
                <input type="date" className="input" value={filters.end} min={filters.start || undefined} onChange={(e) => setFilters((f) => ({ ...f, end: e.target.value }))} aria-label="To date" aria-invalid={badRange || undefined} />
                <label className="flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-line-strong bg-sunken px-3 text-sm text-fg hover:border-brand/40">
                  <input type="checkbox" className="accent-[rgb(var(--c-neg))]" checked={!!filters.anomalies_only} onChange={(e) => setFilters((f) => ({ ...f, anomalies_only: e.target.checked }))} />
                  {simple ? "Only unusual ones" : "Anomalies only"}
                </label>
                <Button variant="ghost" icon={<X className="h-4 w-4" />} disabled={!activeFilters && !filters.type} onClick={() => setFilters({ type: "", category: "", start: "", end: "", anomalies_only: false })}>Clear filters</Button>
              </div>
              {badRange && <p role="alert" className="mt-2 text-xs font-medium text-neg">The start date is after the end date, so nothing can match.</p>}
            </motion.div>
          )}
        </AnimatePresence>
        {(chips.length > 0 || dq || data) && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
            <span className="num text-subtle" aria-live="polite">{data ? `${data.total.toLocaleString("en-IN")} ${data.total === 1 ? "result" : "results"}` : "Loading…"}</span>
            {chips.map((c) => (
              <button key={c.k} onClick={c.clear} className="inline-flex items-center gap-1 rounded-md border border-brand/25 bg-brand/10 px-2 py-0.5 font-medium text-brand hover:bg-brand/15" aria-label={`Remove filter ${c.label}`}>
                {c.label}<X className="h-3 w-3" aria-hidden />
              </button>
            ))}
            {(chips.length > 0 || dq) && <button onClick={clearAll} className="link text-xs">Reset all</button>}
          </div>
        )}
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">Transactions</caption>
            <thead>
              <tr className="border-b border-line bg-fg/[0.025] text-left">
                {cols.map(([k, l, hide], i) => {
                  const active = sort.key === k;
                  return (
                    <th key={i} scope="col" aria-sort={k && active ? (sort.order === "asc" ? "ascending" : "descending") : undefined} className={cn("whitespace-nowrap px-3 py-2.5 text-2xs font-medium uppercase tracking-[0.06em] text-subtle first:pl-4 sm:px-4 sm:first:pl-5", l === "Amount" && "text-right", hide && "hidden md:table-cell", k === "date" && "hidden sm:table-cell")}>
                      {k ? <button onClick={() => toggleSort(k)} className={cn("inline-flex items-center gap-1 uppercase tracking-[0.06em] hover:text-fg", active && "text-fg")}>{l}{active ? (sort.order === "desc" ? <ArrowDown className="h-3 w-3" /> : <ArrowUp className="h-3 w-3" />) : <ArrowUpDown className="h-3 w-3 opacity-40" />}</button> : l ? l : <span className="sr-only">Actions</span>}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {error ? <tr><td colSpan={6} className="p-6"><div role="alert" className="flex flex-col items-center gap-3 py-6 text-center"><p className="text-sm text-muted">We couldn&apos;t load transactions. {error}</p><Button variant="secondary" size="sm" onClick={reload}>Try again</Button></div></td></tr>
                : (loading && !data) ? Array.from({ length: 8 }).map((_, i) => <tr key={i}><td colSpan={6} className="px-5 py-2"><Skeleton className="h-8" /></td></tr>)
                : data?.items.map((t) => (
                  <tr key={t.id} className={cn("group border-b border-line last:border-0 transition-colors hover:bg-fg/[0.025]", t.is_anomaly && "bg-neg/[0.04]")}>
                    <td className="hidden whitespace-nowrap py-3 pl-5 pr-4 text-muted sm:table-cell">{dateLabel(t.date)}</td>
                    <td className="py-3 pl-4 pr-2 sm:px-4">
                      <div className="flex items-center gap-2.5">
                        <span className="h-7 w-1 shrink-0 rounded-full" style={{ background: catColorFor(p, t.category) }} aria-hidden />
                        <div className="min-w-0 max-w-[46vw] sm:max-w-none">
                          <p className="flex items-center gap-2 font-medium text-fg"><span className="truncate">{t.merchant}</span>
                            {t.is_anomaly && <span title={t.anomaly_reason ?? ""}><Badge tone="neg"><AlertTriangle className="h-3 w-3" />{simple ? "Unusual" : Math.round((t.anomaly_score ?? 0) * 100)}</Badge></span>}</p>
                          {t.is_anomaly ? <p className="max-w-md truncate text-2xs text-neg/90">{simple && t.anomaly_reason ? simpleReason(t.anomaly_reason.split(" · ")[0]) : t.anomaly_reason}</p> : <p className="truncate text-2xs text-subtle md:hidden">{t.category}<span className="sm:hidden"> · {dateLabel(t.date)}</span></p>}
                        </div>
                      </div>
                    </td>
                    <td className="hidden px-4 py-3 text-muted md:table-cell">{t.category}</td>
                    <td className="hidden px-4 py-3 text-muted md:table-cell">{t.payment_method}</td>
                    <td className={cn("num whitespace-nowrap px-2 py-3 text-right font-semibold sm:px-4", t.type === "income" ? "text-pos" : t.type === "investment" ? "text-brand" : "text-fg")}>{t.type === "income" ? "+" : "−"}{fmtAmt(t.amount)}</td>
                    <td className="py-3 pl-1 pr-3 text-right sm:pl-2 sm:pr-4">
                      <div className="flex justify-end gap-0.5 opacity-60 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                        <button onClick={() => openDraft({ id: t.id, draft: { date: t.date, amount: t.amount, type: t.type, category: t.category, merchant: t.merchant, payment_method: t.payment_method, description: t.description ?? "" } })} className="rounded-md p-1.5 text-subtle hover:bg-fg/5 hover:text-fg" aria-label={`Edit ${t.merchant}`}><Pencil className="h-3.5 w-3.5" /></button>
                        <button onClick={() => setConfirmDel(t)} className="rounded-md p-1.5 text-subtle hover:bg-neg/10 hover:text-neg" aria-label={`Delete ${t.merchant}`}><Trash2 className="h-3.5 w-3.5" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
          {data && data.items.length === 0 && <EmptyState icon={<Receipt className="h-5 w-5" />} title={simple ? "Nothing found" : "No transactions match"} text={simple ? "Try a different search, or clear the filters." : "Clear filters or import a bank-statement CSV."} action={<Button variant="secondary" size="sm" onClick={clearAll}>Clear all</Button>} />}
        </div>
        {data && data.total > 0 && (
          <div className="flex items-center justify-between border-t border-line px-5 py-2.5 text-xs text-muted">
            <span className="num">{(page - 1) * pageSize + 1}–{Math.min(page * pageSize, data.total)} of <span className="text-fg">{data.total}</span></span>
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="sm" disabled={page <= 1} onClick={() => setPage((x) => x - 1)} icon={<ChevronLeft className="h-4 w-4" />} aria-label="Previous page" />
              <span className="num px-2">{page} / {pages}</span>
              <Button variant="ghost" size="sm" disabled={page >= pages} onClick={() => setPage((x) => x + 1)} icon={<ChevronRight className="h-4 w-4" />} aria-label="Next page" />
            </div>
          </div>
        )}
      </Card>
      <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-subtle">
        {simple ? <>You can upload the PDF or CSV statement your bank gives you, even a password-protected PDF. We&apos;ll sort it into categories for you. <Explain term="anomaly" /></>
          : <>CSV: <code className="break-all text-muted">date,amount,type,category,merchant,payment_method,description</code>. PDF (incl. password-protected) and CSV statements from SBI, HDFC, ICICI, Axis, Kotak and other banks are auto-detected (Debit/Credit, Withdrawal/Deposit or Dr/Cr), and UPI, EMI, SIP and rent are auto-categorised.</>}
      </p>

      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? "Edit" : simple ? "Add a payment" : "Add transaction"}>
        {editing && (
          <div className="space-y-4">
            <Segmented label="Type" layoutId="draft-type" size="md" value={editing.draft.type} onChange={(t) => setEditing({ ...editing, draft: { ...editing.draft, type: t } })}
              options={(["expense", "income", "investment"] as const).map((t) => ({ value: t, label: TYPE_LABEL[t][simple ? "simple" : "pro"] }))} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Amount" error={shown("amount")}><MoneyInput invalid={!!shown("amount")} value={editing.draft.amount} onChange={(v) => setEditing({ ...editing, draft: { ...editing.draft, amount: v } })} /></Field>
              <Field label="Date" error={shown("date")}><input type="date" className="input" max={isoDate(new Date())} aria-invalid={!!shown("date") || undefined} value={editing.draft.date} onChange={(e) => setEditing({ ...editing, draft: { ...editing.draft, date: e.target.value } })} /></Field>
              <Field label={simple ? "Paid to / received from" : "Merchant / payee"} error={shown("merchant")}><input className="input" aria-invalid={!!shown("merchant") || undefined} value={editing.draft.merchant} onChange={(e) => setEditing({ ...editing, draft: { ...editing.draft, merchant: e.target.value } })} placeholder="Swiggy, BESCOM, Mom - UPI…" /></Field>
              <Field label="Category"><select className="input" value={editing.draft.category} onChange={(e) => setEditing({ ...editing, draft: { ...editing.draft, category: e.target.value } })}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
              <Field label={simple ? "How you paid" : "Payment method"}><select className="input" value={editing.draft.payment_method} onChange={(e) => setEditing({ ...editing, draft: { ...editing.draft, payment_method: e.target.value } })}>{PAYMENT_METHODS.map((c) => <option key={c}>{c}</option>)}</select></Field>
              <Field label="Note"><input className="input" value={editing.draft.description ?? ""} onChange={(e) => setEditing({ ...editing, draft: { ...editing.draft, description: e.target.value } })} placeholder="Optional" /></Field>
            </div>
            <div className="flex justify-end gap-2 pt-2"><Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button><Button onClick={save} loading={saving}>{editing.id ? "Save changes" : "Add"}</Button></div>
          </div>
        )}
      </Modal>
      <Modal open={!!confirmDel} onClose={() => setConfirmDel(null)} title={simple ? "Delete this payment?" : "Delete transaction?"}>
        {confirmDel && <p className="text-sm text-muted"><b className="text-fg">{confirmDel.merchant}</b> · {dateLabel(confirmDel.date)} · <span className="num">{inr(confirmDel.amount)}</span>. Your dashboard and scores will update.</p>}
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirmDel(null)}>Cancel</Button>
          <Button variant="danger" icon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => { if (confirmDel) remove(confirmDel.id); setConfirmDel(null); }}>Delete</Button>
        </div>
      </Modal>
      {consent.modal}
    </Page>
  );
}

function ExecLedgerSummary() {
  const { data } = useAsync(async () => {
    const start = new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10);
    const [out, inc, d] = await Promise.all([api.transactions({ type: "expense", start, sort: "amount", order: "desc", page_size: 5 }), api.transactions({ type: "income", start, page_size: 500 }), api.dashboard()]);
    return { out: out.items, income: inc.items.reduce((s, t) => s + t.amount, 0), d };
  }, []);
  if (!data) return <Skeleton className="mb-4 h-40 rounded-xl" />;
  return (
    <div className="mb-4 grid gap-4 lg:grid-cols-[1fr_1.4fr]">
      <Card className="p-5">
        <p className="label">Last 90 days</p>
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-5">
          <div><dt className="text-xs text-subtle">Inflows</dt><dd className="fig-stat mt-0.5 text-fg">{inrCompact(data.income)}</dd></div>
          <div><dt className="text-xs text-subtle">Avg monthly burn</dt><dd className="fig-stat mt-0.5 text-fg">{inrCompact(data.d.kpis.monthly_expenses)}</dd></div>
          <div><dt className="text-xs text-subtle">Avg deployed / mo</dt><dd className="fig-stat mt-0.5 text-fg">{inrCompact(data.d.kpis.monthly_investment)}</dd></div>
          <div><dt className="text-xs text-subtle">Open exceptions</dt><dd className="fig-stat mt-0.5 text-neg">{data.d.anomaly_count}</dd></div>
        </dl>
      </Card>
      <Card>
        <CardHeader title="Largest outflows" subtitle="Last 90 days" />
        <ul className="mt-2 divide-y divide-line border-t border-line">
          {data.out.map((t) => <li key={t.id} className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm"><span className="min-w-0 truncate text-fg">{t.merchant} <span className="text-subtle">· {t.category}</span></span><span className="num shrink-0 font-semibold text-fg">{inrCompact(t.amount)}</span></li>)}
        </ul>
      </Card>
    </div>
  );
}
