"use client";
import { AnimatePresence, motion } from "framer-motion";
import { Car, GraduationCap, HeartHandshake, Home, Palmtree, Pencil, Plus, ShieldPlus, Target, Trash2, Umbrella } from "lucide-react";
import { useState } from "react";
import { Explain } from "@/components/audience/Explain";
import { LightBadge, ViewNote } from "@/components/audience/bits";
import { DataTable } from "@/components/ui/DataTable";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { useToast } from "@/components/ui/Toast";
import { AnimatedNumber, ProgressRing, useChartPalette } from "@/components/ui/data-viz";
import { Badge, Button, Card, CardHeader, EmptyState, ErrorState, Field, Modal, Page, PageHeader, Skeleton } from "@/components/ui/primitives";
import { api } from "@/lib/api";
import { useAudience } from "@/lib/audience/context";
import { PAGE } from "@/lib/audience/copy";
import { lightProb } from "@/lib/audience/narrative";
import { cn, dateLabel, inr, inrCompact, inrWords } from "@/lib/format";
import { useAsync } from "@/lib/hooks";
import type { Goal, GoalInput } from "@/lib/types";

const ICONS: Record<string, typeof Home> = { Home, Car, Education: GraduationCap, Wedding: HeartHandshake, Travel: Palmtree, Retirement: ShieldPlus, Emergency: Umbrella };
const plusYears = (y: number) => { const d = new Date(); d.setFullYear(d.getFullYear() + y); return d.toISOString().slice(0, 10); };
const blank = (): GoalInput => ({ name: "", category: "Home", target_amount: 1000000, current_amount: 0, monthly_contribution: 10000, target_date: plusYears(3), priority: "medium" });
const simpleChance = (p: number) => (p >= 0.85 ? "Very likely" : p >= 0.7 ? "Likely" : p >= 0.4 ? "Maybe" : "Unlikely right now");

export default function GoalsPage() {
  const a = useAudience();
  const { data, loading, error, reload } = useAsync(() => api.goals(), []);
  const { toast } = useToast();
  const [edit, setEdit] = useState<{ id?: number; g: GoalInput } | null>(null);
  const [saving, setSaving] = useState(false);
  const [tried, setTried] = useState(false);
  const [confirmDel, setConfirmDel] = useState<Goal | null>(null);
  const today = new Date().toISOString().slice(0, 10);
  const errs = edit ? {
    name: !edit.g.name.trim() ? "Give the goal a name" : null,
    target: !(edit.g.target_amount > 0) ? "Enter an amount above ₹0" : null,
    saved: edit.g.current_amount < 0 ? "Can't be negative" : edit.g.current_amount > edit.g.target_amount ? "More than the target. Lower it or raise the target" : null,
    date: !edit.g.target_date || edit.g.target_date <= today ? "Pick a date in the future" : null,
    monthly: edit.g.monthly_contribution < 0 ? "Can't be negative" : null,
  } : {};
  const invalid = Object.values(errs).some(Boolean);
  const show = (k: keyof typeof errs) => (tried ? errs[k] : null);
  const openNew = () => { setTried(false); setEdit({ g: blank() }); };

  const save = async () => {
    if (!edit) return;
    setTried(true);
    if (invalid) return toast({ type: "warning", title: "Check the highlighted fields" });
    setSaving(true);
    try {
      if (edit.id) await api.updateGoal(edit.id, edit.g);
      else await api.createGoal(edit.g);
      toast({ title: edit.id ? "Goal updated" : "Goal created", description: a === "simple" ? "We've worked out your chances again." : "Feasibility recomputed (Monte Carlo)." });
      setEdit(null);
      reload();
    } catch (e) { toast({ type: "error", title: "Could not save", description: String(e) }); } finally { setSaving(false); }
  };
  const del = async (id: number) => { await api.deleteGoal(id); toast({ title: "Goal removed" }); reload(); };
  const openEdit = (g: Goal) => { setTried(false); setEdit({ id: g.id, g: { name: g.name, category: g.category, target_amount: g.target_amount, current_amount: g.current_amount, monthly_contribution: g.monthly_contribution, target_date: g.target_date, priority: g.priority } }); };

  if (error) return <ErrorState message={error} onRetry={reload} />;
  const total = data?.reduce((s, g) => s + g.target_amount, 0) ?? 0;
  const saved = data?.reduce((s, g) => s + g.current_amount, 0) ?? 0;
  const avgP = data?.length ? data.reduce((s, g) => s + g.feasibility, 0) / data.length : 0;
  const shortfall = data?.reduce((s, g) => s + Math.max(g.required_monthly - g.monthly_contribution, 0), 0) ?? 0;
  const fmt = a === "simple" ? inrWords : inrCompact;

  return (
    <Page>
      <PageHeader copy={PAGE.goals} actions={<Button icon={<Plus className="h-4 w-4" />} onClick={openNew}>{a === "simple" ? "Add a goal" : "New goal"}</Button>} />
      {loading && !data ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-64 rounded-xl" />)}</div>
      ) : !data?.length ? (
        <Card><EmptyState icon={<Target className="h-5 w-5" />} title={a === "simple" ? "No goals yet" : "No objectives defined"} text={a === "simple" ? "Add something you're saving for, like a home, car or wedding, and we'll tell you if you're on track." : "Add an objective to compute its funding probability."} action={<Button icon={<Plus className="h-4 w-4" />} onClick={openNew}>Create your first goal</Button>} /></Card>
      ) : (
        <>
          <div data-tour="hero" className="mb-4 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <Card className="p-4 sm:p-5"><p className="label">{a === "simple" ? "All your goals add up to" : "Total targets"}</p><p className="fig-kpi mt-2 text-fg"><AnimatedNumber value={total} format={fmt} /></p></Card>
            <Card className="p-4 sm:p-5"><p className="label">{a === "simple" ? "Saved so far" : "Funded"}</p><p className="fig-kpi mt-2 text-fg"><AnimatedNumber value={saved} format={fmt} /></p><p className="num mt-1 text-xs text-subtle">{((saved / Math.max(total, 1)) * 100).toFixed(0)}% of target</p></Card>
            <Card className="p-4 sm:p-5"><div className="flex items-start justify-between gap-1"><p className="label">{a === "simple" ? "Average chance" : "Avg success probability"}</p><Explain term="success_probability" compact /></div><p className="fig-kpi mt-2 text-fg"><AnimatedNumber value={avgP * 100} format={(n) => `${n.toFixed(0)}%`} /></p></Card>
            <Card className="p-4 sm:p-5"><div className="flex items-start justify-between gap-1"><p className="label">{a === "simple" ? "Extra needed each month" : "Monthly shortfall"}</p><Explain term="required_monthly" compact /></div><p className={cn("fig-kpi mt-2", shortfall > 0 ? "text-warn" : "text-pos")}>{shortfall > 0 ? fmt(shortfall) : a === "simple" ? "Nothing" : "₹0"}</p></Card>
          </div>
          {a === "analyst" ? (
            <Card>
              <CardHeader title="Goals" subtitle="Monte Carlo (2,000 paths) · horizon-based asset mix" />
              <DataTable rows={data} rowKey={(g) => g.id} exportName="finverse-goals.csv" caption="Goals" initialSort={{ key: "feasibility", dir: "asc" }} onRowClick={openEdit}
                columns={[
                  { key: "name", label: "Goal", value: (g) => g.name, render: (g) => <span className="font-medium text-fg">{g.name}</span> },
                  { key: "date", label: "Target date", value: (g) => g.target_date, render: (g) => <span className="text-muted">{dateLabel(g.target_date)}</span>, hideOnMobile: true },
                  { key: "target", label: "Target", align: "right", value: (g) => g.target_amount, render: (g) => inrCompact(g.target_amount) },
                  { key: "progress", label: "Funded", align: "right", value: (g) => +(g.progress * 100).toFixed(1), render: (g) => `${(g.progress * 100).toFixed(0)}%` },
                  { key: "contrib", label: "Contrib./mo", align: "right", value: (g) => g.monthly_contribution, render: (g) => inr(g.monthly_contribution), hideOnMobile: true },
                  { key: "req", label: "Required/mo", align: "right", value: (g) => g.required_monthly, render: (g) => <span className={g.required_monthly > g.monthly_contribution ? "text-warn" : "text-pos"}>{inr(g.required_monthly)}</span> },
                  { key: "projected", label: "P50 projected", align: "right", value: (g) => g.projected_amount, render: (g) => inrCompact(g.projected_amount), hideOnMobile: true },
                  { key: "feasibility", label: "P(success)", align: "right", value: (g) => +(g.feasibility * 100).toFixed(1), render: (g) => <Badge tone={g.feasibility >= 0.7 ? "pos" : g.feasibility >= 0.4 ? "warn" : "neg"}>{(g.feasibility * 100).toFixed(0)}%</Badge> },
                ]} />
            </Card>
          ) : (
            <motion.div layout className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              <AnimatePresence>{data.map((g) => <GoalCard key={g.id} g={g} onEdit={() => openEdit(g)} onDelete={() => setConfirmDel(g)} />)}</AnimatePresence>
            </motion.div>
          )}
          {a === "simple" && <ViewNote>“Chance” means: if we play out hundreds of possible futures for the stock market, this is how often you reach the goal on time.</ViewNote>}
        </>
      )}

      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? "Edit goal" : "New goal"}>
        {edit && (
          <div className="space-y-4">
            <Field label={a === "simple" ? "What are you saving for?" : "Goal name"} error={show("name")}><input className="input" aria-invalid={!!show("name") || undefined} autoFocus value={edit.g.name} onChange={(e) => setEdit({ ...edit, g: { ...edit.g, name: e.target.value } })} placeholder="e.g. Home down payment" /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Category"><select className="input" value={edit.g.category} onChange={(e) => setEdit({ ...edit, g: { ...edit.g, category: e.target.value } })}>{["Home", "Car", "Education", "Wedding", "Travel", "Retirement", "Emergency", "Other"].map((c) => <option key={c}>{c}</option>)}</select></Field>
              <Field label={a === "simple" ? "When do you need it?" : "Target date"} error={show("date")}><input type="date" min={today} aria-invalid={!!show("date") || undefined} className="input" value={edit.g.target_date} onChange={(e) => setEdit({ ...edit, g: { ...edit.g, target_date: e.target.value } })} /></Field>
              <Field label={a === "simple" ? "How much do you need?" : "Target amount"} error={show("target")}><MoneyInput invalid={!!show("target")} value={edit.g.target_amount} onChange={(v) => setEdit({ ...edit, g: { ...edit.g, target_amount: v } })} /></Field>
              <Field label="Already saved" error={show("saved")}><MoneyInput invalid={!!show("saved")} value={edit.g.current_amount} onChange={(v) => setEdit({ ...edit, g: { ...edit.g, current_amount: v } })} /></Field>
              <Field label={a === "simple" ? "You'll put aside each month" : "Monthly contribution"} error={show("monthly")}><MoneyInput value={edit.g.monthly_contribution} onChange={(v) => setEdit({ ...edit, g: { ...edit.g, monthly_contribution: v } })} /></Field>
              <Field label="Priority"><select className="input" value={edit.g.priority} onChange={(e) => setEdit({ ...edit, g: { ...edit.g, priority: e.target.value } })}>{["high", "medium", "low"].map((c) => <option key={c}>{c}</option>)}</select></Field>
            </div>
            <div className="flex items-center justify-between gap-2 pt-2">
              {edit.id ? <Button variant="danger" size="sm" icon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => { const g = data?.find((x) => x.id === edit.id); setEdit(null); if (g) setConfirmDel(g); }}>Delete</Button> : <span />}
              <div className="flex gap-2"><Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button><Button onClick={save} loading={saving}>{edit.id ? "Save" : "Create goal"}</Button></div>
            </div>
          </div>
        )}
      </Modal>
      <Modal open={!!confirmDel} onClose={() => setConfirmDel(null)} title="Delete this goal?">
        <p className="text-sm text-muted"><b className="text-fg">{confirmDel?.name}</b> and its projections will be removed. Transactions aren&apos;t affected.</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirmDel(null)}>Cancel</Button>
          <Button variant="danger" icon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => { if (confirmDel) del(confirmDel.id); setConfirmDel(null); }}>Delete goal</Button>
        </div>
      </Modal>
    </Page>
  );
}

function GoalCard({ g, onEdit, onDelete }: { g: Goal; onEdit: () => void; onDelete: () => void }) {
  const a = useAudience();
  const p = useChartPalette();
  const Icon = ICONS[g.category] ?? Target;
  const light = lightProb(g.feasibility);
  const color = { good: p.pos, watch: p.warn, act: p.neg }[light];
  const gap = g.required_monthly - g.monthly_contribution;
  const simple = a === "simple";
  return (
    <motion.div layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, scale: 0.98 }} transition={{ duration: 0.2 }}>
      <Card reveal={false} fx className="flex h-full flex-col p-5">
        <div className="flex items-start justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-line bg-sunken"><Icon className="h-4 w-4 text-muted" aria-hidden /></div>
            <div className="min-w-0">
              <p className="truncate text-md font-semibold text-fg">{g.name}</p>
              <p className="text-xs text-subtle">{simple ? `by ${dateLabel(g.target_date)} · ${Math.round(g.months_left / 12) >= 1 ? `${(g.months_left / 12).toFixed(1)} years left` : `${g.months_left} months left`}` : `${dateLabel(g.target_date)} · ${g.months_left} mo`}</p>
            </div>
          </div>
          <div className="flex gap-0.5">
            <button onClick={onEdit} className="rounded-md p-1.5 text-subtle hover:bg-fg/5 hover:text-fg" aria-label={`Edit ${g.name}`}><Pencil className="h-3.5 w-3.5" /></button>
            <button onClick={onDelete} className="rounded-md p-1.5 text-subtle hover:bg-neg/10 hover:text-neg" aria-label={`Delete ${g.name}`}><Trash2 className="h-3.5 w-3.5" /></button>
          </div>
        </div>
        <div className="mt-5 flex items-center gap-5">
          <ProgressRing value={g.progress} size={84} stroke={6} color={color} label={`${(g.progress * 100).toFixed(0)}% saved`}>
            <div className="text-center"><p className="num text-md font-semibold text-fg">{(g.progress * 100).toFixed(0)}%</p><p className="text-[9px] uppercase tracking-[0.08em] text-subtle">{simple ? "saved" : "funded"}</p></div>
          </ProgressRing>
          <div className="min-w-0 flex-1 space-y-2">
            <p className="num text-sm text-muted"><span className="font-semibold text-fg">{simple ? inrWords(g.current_amount) : inrCompact(g.current_amount)}</span> of {simple ? inrWords(g.target_amount) : inrCompact(g.target_amount)}</p>
            <div><span className="block text-xs text-subtle">{simple ? "Chance you'll make it" : "Success probability"}</span><LightBadge className="mt-1" light={light} label={simple ? simpleChance(g.feasibility) : `${(g.feasibility * 100).toFixed(0)}%`} /></div>
            <div className="h-1.5 overflow-hidden rounded-full bg-fg/[0.07]"><motion.div className="h-full origin-left rounded-full" style={{ background: color }} initial={{ scaleX: 0 }} whileInView={{ scaleX: g.feasibility }} viewport={{ once: true }} transition={{ duration: 0.6, ease: [0.2, 0, 0, 1] }} /></div>
          </div>
        </div>
        <div className="mt-auto pt-4 text-sm"><div className="border-t border-line pt-3">
          {simple ? (
            gap > 0
              ? <p className="text-muted">Put aside <b className="num text-fg">{inrWords(g.required_monthly)}</b> a month (that&apos;s <b className="num text-fg">{inrWords(gap)}</b> more than now) to be fairly sure you make it.</p>
              : <p className="text-muted">You&apos;re saving enough. Keep putting aside <b className="num text-fg">{inrWords(g.monthly_contribution)}</b> a month.</p>
          ) : (
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div><p className="text-subtle">Contributing</p><p className="num font-semibold text-fg">{inrCompact(g.monthly_contribution)}/mo</p></div>
              <div><p className="text-subtle">Required</p><p className={cn("num font-semibold", gap > 0 ? "text-warn" : "text-pos")}>{inrCompact(g.required_monthly)}/mo</p></div>
            </div>
          )}
        </div></div>
      </Card>
    </motion.div>
  );
}
