"use client";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Briefcase, Car, Check, GraduationCap, HeartHandshake, Home, Palmtree, Plus, ShieldPlus, Sparkles, Trash2, Umbrella } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Backdrop } from "@/components/layout/Backdrop";
import { AudiencePicker } from "@/components/audience/AudienceSwitcher";
import { usePrefs } from "@/lib/audience/context";
import { Logo } from "@/components/layout/Logo";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { useToast } from "@/components/ui/Toast";
import { Button, Field, Slider } from "@/components/ui/primitives";
import { api, session } from "@/lib/api";
import { cn, inr, inrCompact } from "@/lib/format";
import { RISK_QUESTIONS } from "@/lib/constants";
import type { OnboardingPayload } from "@/lib/types";

const STEPS = ["Your view", "About you", "Income & spending", "Assets & debts", "Goals", "Risk appetite", "Review"];


const GOAL_PRESETS = [
  { name: "Emergency Fund", category: "Emergency", icon: Umbrella, amount: 500000, years: 1 },
  { name: "Home Down Payment", category: "Home", icon: Home, amount: 2500000, years: 5 },
  { name: "Car", category: "Car", icon: Car, amount: 1000000, years: 3 },
  { name: "Higher Education", category: "Education", icon: GraduationCap, amount: 2000000, years: 4 },
  { name: "Wedding", category: "Wedding", icon: HeartHandshake, amount: 1500000, years: 3 },
  { name: "Dream Vacation", category: "Travel", icon: Palmtree, amount: 300000, years: 1 },
  { name: "Retirement Corpus", category: "Retirement", icon: ShieldPlus, amount: 50000000, years: 30 },
];

const plusYears = (y: number) => { const d = new Date(); d.setFullYear(d.getFullYear() + y); return d.toISOString().slice(0, 10); };

export default function Onboarding() {
  const router = useRouter();
  const { toast } = useToast();
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState<OnboardingPayload>({
    age: 24, city: "Bengaluru", occupation: "Salaried", dependents: 0, monthly_income: 85000, monthly_expenses: 25000, monthly_rent: 18000,
    monthly_emi: 0, monthly_sip: 10000, cash_savings: 150000, investments_value: 100000, other_assets: 0, debt_outstanding: 0, risk_appetite: "moderate",
    salary_growth_pct: 10, goals: [], risk_answers: { horizon: 3, loss_reaction: 3, knowledge: 2, income_stability: 3, experience: 2, goal_priority: 3 }, generate_sample_transactions: false,
  });
  const { audience, setAudience } = usePrefs();
  const set = <K extends keyof OnboardingPayload>(k: K, v: OnboardingPayload[K]) => setF((s) => ({ ...s, [k]: v }));

  useEffect(() => {
    if (!session.isAuthed) router.replace("/login");
    else {
      const u = session.user;
      if (u?.onboarded) router.replace("/dashboard");
    }
  }, [router]);

  const [tried, setTried] = useState<Record<number, boolean>>({});
  const today = new Date().toISOString().slice(0, 10);
  // per-step validation: errors only appear after the user tries to continue from that step
  const errorsFor = (st: number): Record<string, string | null> => {
    if (st === 1) return {
      age: !(f.age >= 18 && f.age <= 80) ? "Enter an age between 18 and 80" : null,
      city: !f.city.trim() ? "Add your city" : null,
      dependents: !(f.dependents >= 0 && f.dependents <= 10) ? "Between 0 and 10" : null,
    };
    if (st === 2) return { income: !(f.monthly_income > 0) ? "Enter your monthly take-home pay" : null };
    if (st === 4) return Object.fromEntries(f.goals.flatMap((g, i) => [
      [`g${i}a`, !(g.target_amount > 0) ? "Target must be above ₹0" : null],
      [`g${i}d`, !g.target_date || g.target_date <= today ? "Pick a future date" : null],
    ]));
    return {};
  };
  const errs = tried[step] ? errorsFor(step) : {};
  const e = (k: string) => errs[k] ?? null;
  const stepValid = (st: number) => !Object.values(errorsFor(st)).some(Boolean);
  const go = (d: number) => {
    if (d > 0 && !stepValid(step)) { setTried((t) => ({ ...t, [step]: true })); toast({ type: "warning", title: "A couple of details need fixing", description: "Check the highlighted fields to continue." }); return; }
    setDir(d); setStep((s) => Math.min(Math.max(s + d, 0), STEPS.length - 1));
  };
  const jump = (i: number) => { if (i < step) { setDir(-1); setStep(i); } };
  const surplus = f.monthly_income - f.monthly_expenses - f.monthly_rent - f.monthly_emi - f.monthly_sip;

  const finish = async () => {
    const bad = [1, 2, 4].find((st) => !stepValid(st));
    if (bad !== undefined) { setTried((t) => ({ ...t, [bad]: true })); setDir(-1); setStep(bad); toast({ type: "warning", title: "Please review this step" }); return; }
    setBusy(true);
    try {
      await api.onboarding(f);
      const u = session.user;
      if (u) session.setUser({ ...u, onboarded: true });
      toast({ title: "You're all set", description: "Models trained on your profile. Welcome to your dashboard." });
      router.push("/dashboard");
    } catch (e) {
      toast({ type: "error", title: "Could not save profile", description: e instanceof Error ? e.message : String(e) });
      setBusy(false);
    }
  };

  return (
    <div className="relative min-h-screen px-4 py-8 sm:py-12">
      <Backdrop />
      <div className="mx-auto max-w-2xl">
        <div className="mb-8 flex items-center justify-between">
          <Logo />
          <span className="text-xs text-subtle">Step {step + 1} of {STEPS.length}</span>
        </div>
        {/* progress */}
        <div className="mb-8">
          <div className="h-1 overflow-hidden rounded-full bg-fg/10" role="progressbar" aria-label="Onboarding progress" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={step + 1}>
            <motion.div className="h-full origin-left rounded-full bg-brand" animate={{ scaleX: (step + 1) / STEPS.length }} transition={{ type: "spring", stiffness: 160, damping: 24 }} style={{ transformOrigin: "left" }} />
          </div>
          <div className="mt-3 hidden justify-between sm:flex">
            {STEPS.map((s, i) => (
              <button key={s} type="button" onClick={() => jump(i)} disabled={i >= step} aria-current={i === step ? "step" : undefined}
                className={cn("rounded text-[11px] transition-colors", i === step ? "font-semibold text-fg" : i < step ? "text-muted hover:text-brand" : "cursor-default text-subtle")}>
                {i < step && <Check className="mr-0.5 inline h-3 w-3 text-pos" aria-hidden />}{s}
              </button>
            ))}
          </div>
        </div>

        <div className="card relative overflow-hidden p-5 shadow-e2 sm:p-8">
          <AnimatePresence mode="wait" custom={dir} initial={false}>
            <motion.div
              key={step}
              custom={dir}
              initial={{ opacity: 0, x: dir * 40 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: dir * -40 }}
              transition={{ type: "spring", stiffness: 320, damping: 32 }}
            >
              {step === 0 && (
                <StepWrap title="How would you like to see your finances?" text="Pick the view that suits you. You can switch any time from the top bar.">
                  <AudiencePicker value={audience} onChange={setAudience} />
                </StepWrap>
              )}
              {step === 1 && (
                <StepWrap title="Let's get to know you" text="This helps us tune risk capacity and long-term projections.">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Age" error={e("age")}><input className="input" type="number" min={18} max={80} aria-invalid={!!e("age") || undefined} value={f.age} onChange={(e) => set("age", +e.target.value)} /></Field>
                    <Field label="City" error={e("city")}><input className="input" aria-invalid={!!e("city") || undefined} value={f.city} onChange={(e) => set("city", e.target.value)} /></Field>
                    <Field label="Occupation">
                      <select className="input" value={f.occupation} onChange={(e) => set("occupation", e.target.value)}>
                        {["Salaried", "Self-employed", "Business owner", "Freelancer", "Student"].map((o) => <option key={o} >{o}</option>)}
                      </select>
                    </Field>
                    <Field label="Financial dependents" error={e("dependents")}><input className="input" type="number" min={0} max={10} aria-invalid={!!e("dependents") || undefined} value={f.dependents} onChange={(e) => set("dependents", +e.target.value)} /></Field>
                  </div>
                </StepWrap>
              )}
              {step === 2 && (
                <StepWrap title="Income & monthly spending" text="Use take-home (in-hand) salary after tax and PF.">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Monthly take-home income" error={e("income")}><MoneyInput invalid={!!e("income")} value={f.monthly_income} onChange={(v) => set("monthly_income", v)} /></Field>
                    <Field label="Rent"><MoneyInput value={f.monthly_rent} onChange={(v) => set("monthly_rent", v)} /></Field>
                    <Field label="Other expenses" hint="Groceries, food, travel, bills, shopping…"><MoneyInput value={f.monthly_expenses} onChange={(v) => set("monthly_expenses", v)} /></Field>
                    <Field label="Loan EMIs"><MoneyInput value={f.monthly_emi} onChange={(v) => set("monthly_emi", v)} /></Field>
                    <Field label="Monthly SIP / investments"><MoneyInput value={f.monthly_sip} onChange={(v) => set("monthly_sip", v)} /></Field>
                    <div className="pt-1"><Slider label="Expected annual salary growth" value={f.salary_growth_pct} min={0} max={25} onChange={(v) => set("salary_growth_pct", v)} format={(v) => `${v}%`} /></div>
                  </div>
                  <div aria-live="polite" className={cn("mt-5 rounded-lg border p-3.5 text-sm", surplus >= 0 ? "border-pos/25 bg-pos/[0.07] text-fg" : "border-warn/30 bg-warn/[0.08] text-fg")}>
                    Monthly surplus after everything: <span className={cn("num font-semibold", surplus < 0 && "text-warn")}>{inr(surplus)}</span>
                    {f.monthly_income > 0 && <span className="text-muted"> · savings rate {(((f.monthly_income - f.monthly_expenses - f.monthly_rent - f.monthly_emi) / f.monthly_income) * 100).toFixed(0)}%</span>}
                    {surplus < 0 && <span className="mt-1 block text-xs text-muted">You&apos;re spending more than you earn each month. That&apos;s fine to enter. We&apos;ll flag it and suggest fixes.</span>}
                  </div>
                </StepWrap>
              )}
              {step === 3 && (
                <StepWrap title="Assets & debts" text="Approximate values are fine. You can edit them anytime.">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Cash & bank balance" hint="Savings, FDs, liquid funds"><MoneyInput value={f.cash_savings} onChange={(v) => set("cash_savings", v)} /></Field>
                    <Field label="Investments" hint="Mutual funds, stocks, EPF, PPF"><MoneyInput value={f.investments_value} onChange={(v) => set("investments_value", v)} /></Field>
                    <Field label="Other assets" hint="Gold, property equity"><MoneyInput value={f.other_assets} onChange={(v) => set("other_assets", v)} /></Field>
                    <Field label="Outstanding loans" hint="Home, car, personal, credit card"><MoneyInput value={f.debt_outstanding} onChange={(v) => set("debt_outstanding", v)} /></Field>
                  </div>
                  <div className="mt-5 rounded-lg border border-line bg-sunken p-3.5 text-sm text-muted">
                    Net worth: <span className="num text-lg font-semibold text-fg">{inrCompact(f.cash_savings + f.investments_value + f.other_assets - f.debt_outstanding)}</span>
                  </div>
                </StepWrap>
              )}
              {step === 4 && (
                <StepWrap title="What are you saving for?" text="Pick a few. We'll compute each goal's success probability.">
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {GOAL_PRESETS.map((g) => {
                      const on = f.goals.some((x) => x.name === g.name);
                      return (
                        <motion.button
                          key={g.name}
                          whileTap={{ scale: 0.96 }}
                          onClick={() => set("goals", on ? f.goals.filter((x) => x.name !== g.name) : [...f.goals, { name: g.name, category: g.category, target_amount: g.amount, current_amount: 0, monthly_contribution: 0, target_date: plusYears(g.years) }])}
                          className={cn("focus-ring flex flex-col items-start gap-2 rounded-xl border p-3.5 text-left transition-colors", on ? "border-brand bg-brand/[0.06]" : "border-line bg-surface hover:border-line-strong")}
                        >
                          <div className="flex w-full items-center justify-between">
                            <g.icon className={cn("h-5 w-5", on ? "text-brand" : "text-muted")} />
                            {on ? <Check className="h-4 w-4 text-brand" /> : <Plus className="h-4 w-4 text-subtle" />}
                          </div>
                          <span className="text-sm font-medium text-fg">{g.name}</span>
                          <span className="text-[11px] text-subtle">{inrCompact(g.amount)} · {g.years}y</span>
                        </motion.button>
                      );
                    })}
                  </div>
                  {f.goals.length > 0 && (
                    <div className="mt-5 space-y-2">
                      {f.goals.map((g, i) => (
                        <div key={g.name} className="grid grid-cols-[1fr_auto] items-center gap-2 rounded-lg border border-line bg-sunken/60 p-2.5 sm:grid-cols-[1fr_210px_150px_auto]">
                          <span className="text-sm font-medium text-fg">{g.name}</span>
                          <div className="col-span-2 sm:col-span-1"><MoneyInput label={`${g.name} target amount`} invalid={!!e(`g${i}a`)} value={g.target_amount} onChange={(v) => set("goals", f.goals.map((x, j) => (j === i ? { ...x, target_amount: v } : x)))} /></div>
                          <input type="date" min={today} aria-label={`${g.name} target date`} aria-invalid={!!e(`g${i}d`) || undefined} className="input col-span-1" value={g.target_date} onChange={(ev) => set("goals", f.goals.map((x, j) => (j === i ? { ...x, target_date: ev.target.value } : x)))} />
                          <button onClick={() => set("goals", f.goals.filter((_, j) => j !== i))} className="rounded-lg p-2 text-subtle hover:bg-fg/5 hover:text-neg" aria-label={`Remove ${g.name}`}><Trash2 className="h-4 w-4" /></button>
                          {(e(`g${i}a`) || e(`g${i}d`)) && <p role="alert" className="col-span-full text-xs font-medium text-neg">{e(`g${i}a`) ?? e(`g${i}d`)}</p>}
                        </div>
                      ))}
                    </div>
                  )}
                </StepWrap>
              )}
              {step === 5 && (
                <StepWrap title="Your risk appetite" text="Six quick questions feed our XGBoost risk classifier.">
                  <div className="space-y-5">
                    {RISK_QUESTIONS.map((q) => (
                      <div key={q.key}>
                        <p className="mb-2 text-sm font-medium text-fg">{q.q}</p>
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label={q.q}>
                          {q.options.map((o, i) => {
                            const on = f.risk_answers[q.key] === i + 1;
                            return (
                              <button key={o} role="radio" aria-checked={on} onClick={() => set("risk_answers", { ...f.risk_answers, [q.key]: i + 1 })} className={cn("focus-ring relative min-h-9 rounded-lg border px-3 py-2 text-xs transition-colors", on ? "border-brand font-semibold text-fg" : "border-line text-muted hover:border-line-strong hover:text-fg")}>
                                {on && <motion.span layoutId={`risk-${q.key}`} className="absolute inset-0 rounded-lg bg-brand/[0.12]" transition={{ type: "spring", stiffness: 500, damping: 35 }} />}
                                <span className="relative">{o}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </StepWrap>
              )}
              {step === 6 && (
                <StepWrap title="Review & launch" text="You can change anything later in Settings.">
                  <div className="grid gap-3 sm:grid-cols-2">
                    {[
                      ["Take-home income", inr(f.monthly_income)],
                      ["Monthly spending", inr(f.monthly_expenses + f.monthly_rent + f.monthly_emi)],
                      ["Monthly SIP", inr(f.monthly_sip)],
                      ["Net worth", inrCompact(f.cash_savings + f.investments_value + f.other_assets - f.debt_outstanding)],
                      ["Goals", f.goals.length ? f.goals.map((g) => g.name).join(", ") : "None yet"],
                      ["Age · City", `${f.age} · ${f.city}`],
                      ["View", { simple: "Simple", analyst: "Analyst", executive: "Executive" }[audience]],
                    ].map(([k, v]) => (
                      <div key={k} className="rounded-lg border border-line bg-sunken/60 p-3.5">
                        <p className="label text-[10px]">{k}</p>
                        <p className="mt-1 truncate text-sm font-semibold text-fg">{v}</p>
                      </div>
                    ))}
                  </div>
                  <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-lg border border-accent/30 bg-accent/[0.06] p-4">
                    <input type="checkbox" checked={f.generate_sample_transactions} onChange={(e) => set("generate_sample_transactions", e.target.checked)} className="mt-0.5 h-4 w-4 accent-[rgb(var(--c-brand))]" />
                    <span className="text-sm text-muted">
                      <span className="font-medium text-fg">Fill my account with sample transactions (optional)</span>. Leave this off to start with a clean account, then add payments or import your bank statement CSV.
                    </span>
                  </label>
                </StepWrap>
              )}
            </motion.div>
          </AnimatePresence>

          <div className="mt-8 flex items-center justify-between border-t border-line pt-6">
            <Button variant="ghost" onClick={() => go(-1)} disabled={step === 0} icon={<ArrowLeft className="h-4 w-4" />}>Back</Button>
            {step < STEPS.length - 1 ? (
              <Button onClick={() => go(1)}>Continue <ArrowRight className="h-4 w-4" /></Button>
            ) : (
              <Button onClick={finish} loading={busy} icon={<Sparkles className="h-4 w-4" />}>Open my dashboard</Button>
            )}
          </div>
        </div>
        <p className="mt-6 flex items-center justify-center gap-1.5 text-center text-xs text-subtle"><Briefcase className="h-3.5 w-3.5" /> Your data stays private: stored only in your account.</p>
      </div>
    </div>
  );
}

function StepWrap({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return (
    <div>
      <h2 className="font-display text-xl font-semibold tracking-[-0.02em] text-fg sm:text-2xl">{title}</h2>
      <p className="mb-6 mt-1 text-sm text-muted">{text}</p>
      {children}
    </div>
  );
}
