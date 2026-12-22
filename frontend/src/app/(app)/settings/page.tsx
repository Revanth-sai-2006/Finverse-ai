"use client";
import { Compass, Database, Download, Eye, FileText, LogOut, Moon, RotateCcw, Save, Scale, Server, ShieldCheck, Sun, Trash2, UserCog, Zap } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AudiencePicker } from "@/components/audience/AudienceSwitcher";
import { startTour } from "@/components/audience/GuidedTour";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { useToast } from "@/components/ui/Toast";
import { Badge, Button, Card, CardHeader, ErrorState, Field, Modal, Page, PageHeader, PageSkeleton, Segmented, Slider } from "@/components/ui/primitives";
import { API_URL, api, pingBackend, session } from "@/lib/api";
import { AUDIENCES, TOUR_KEY, usePrefs } from "@/lib/audience/context";
import { PAGE } from "@/lib/audience/copy";
import { useAsync } from "@/lib/hooks";
import { InstallButton } from "@/components/pwa/pwa";
import type { Profile } from "@/lib/types";

export default function SettingsPage() {
  const { data, loading, error, reload } = useAsync(() => api.profile(), []);
  const [p, setP] = useState<Profile | null>(null);
  const [saving, setSaving] = useState(false);
  const [backend, setBackend] = useState<boolean | null>(null);
  const { toast } = useToast();
  const router = useRouter();
  const { audience, setAudience, theme, setTheme } = usePrefs();
  const user = typeof window !== "undefined" ? session.user : null;
  const mode = typeof window !== "undefined" ? session.mode : "live";
  const simple = audience === "simple";

  useEffect(() => { if (data) setP(data); }, [data]);
  useEffect(() => { pingBackend().then(setBackend); }, []);

  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => setP((s) => (s ? { ...s, [k]: v } : s));
  const [saved, setSaved] = useState<Profile | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [delPw, setDelPw] = useState("");
  const [delBusy, setDelBusy] = useState(false);
  const [delErr, setDelErr] = useState<string | null>(null);
  const closeDelete = () => { if (delBusy) return; setConfirmDelete(false); setDelPw(""); setDelErr(null); };
  const exportData = () => {
    try {
      const data = api.exportMyData();
      const d = new Date();
      const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url; a.download = `finverse-export-${stamp}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast({ title: "Export downloaded", description: `${data.transactions.length} transaction${data.transactions.length === 1 ? "" : "s"}, ${data.goals.length} goal${data.goals.length === 1 ? "" : "s"} and your profile.` });
    } catch (e) { toast({ type: "error", title: "Could not export", description: e instanceof Error ? e.message : String(e) }); }
  };
  const deleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!delPw) return setDelErr("Enter your password to confirm");
    setDelBusy(true); setDelErr(null);
    try {
      await api.deleteAccount(delPw);
      toast({ title: "Account deleted", description: "Your account and data have been permanently removed." });
      router.replace("/");
    } catch (err) {
      setDelErr(err instanceof Error ? err.message : String(err));
      setDelBusy(false);
    }
  };
  useEffect(() => { if (data) setSaved(data); }, [data]);
  const dirty = !!p && !!saved && JSON.stringify(p) !== JSON.stringify(saved);
  const errs = p ? {
    age: !(p.age >= 18 && p.age <= 100) ? "Enter an age between 18 and 100" : null,
    dependents: !(p.dependents >= 0 && p.dependents <= 20) ? "Between 0 and 20" : null,
    income: !(p.monthly_income > 0) ? "Enter your monthly income" : null,
    city: !p.city?.trim() ? "Add your city" : null,
  } : { age: null, dependents: null, income: null, city: null };
  const invalid = Object.values(errs).some(Boolean);
  const save = async () => {
    if (!p || invalid) { if (invalid) toast({ type: "warning", title: "Check the highlighted fields" }); return; }
    setSaving(true);
    try {
      const { onboarded: _o, risk_answers: _r, preferences: _pf, ...rest } = p;
      await api.updateProfile(rest);
      setSaved(p);
      toast({ title: "Saved", description: simple ? "Your numbers are updated everywhere." : "Planning index, forecasts and simulations now use the new inputs." });
    } catch (e) { toast({ type: "error", title: "Could not save", description: e instanceof Error ? e.message : String(e) }); } finally { setSaving(false); }
  };

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading || !p) return <PageSkeleton blocks={2} />;

  return (
    <Page>
      <PageHeader copy={PAGE.settings} actions={<>
        {dirty && <span className="text-xs font-medium text-warn" aria-live="polite">Unsaved changes</span>}
        {dirty && <Button variant="ghost" onClick={() => saved && setP(saved)}>Discard</Button>}
        <Button icon={<Save className="h-4 w-4" />} onClick={save} loading={saving} disabled={!dirty || invalid}>Save changes</Button>
      </>} />

      <Card className="mb-4">
        <CardHeader title="View as" subtitle="Choose how information is explained. You can switch any time from the top bar." icon={<Eye className="h-4 w-4" />} />
        <div className="p-5 sm:p-6">
          <AudiencePicker value={audience} onChange={(a) => { setAudience(a); toast({ type: "info", title: `Viewing as ${AUDIENCES.find((x) => x.id === a)!.label}` }); }} />
          <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-line pt-5 sm:gap-4">
            <span className="text-sm font-medium text-fg">Theme</span>
            <Segmented label="Theme" layoutId="set-theme" size="md" value={theme} onChange={setTheme} options={[{ value: "dark", label: <span className="flex items-center gap-1.5"><Moon className="h-3.5 w-3.5" />Dark</span> }, { value: "light", label: <span className="flex items-center gap-1.5"><Sun className="h-3.5 w-3.5" />Light</span> }]} />
            <Button variant="secondary" size="sm" icon={<Compass className="h-3.5 w-3.5" />} onClick={() => { try { localStorage.removeItem(TOUR_KEY); } catch { /* ignore */ } router.push("/dashboard"); setTimeout(startTour, 900); }}>Replay guided tour</Button>
          </div>
        </div>
      </Card>

      <div className="grid items-start gap-4 xl:grid-cols-[1.5fr_1fr]">
        <Card>
          <CardHeader title={simple ? "Your money details" : "Financial profile"} subtitle={simple ? "Rough numbers are fine" : "Inputs for snapshot fallbacks, net worth and simulations"} icon={<UserCog className="h-4 w-4" />} />
          <div className="grid gap-4 p-5 sm:grid-cols-2 sm:p-6">
            <Field label="Age" error={errs.age}><input className="input" type="number" min={18} max={100} aria-invalid={!!errs.age || undefined} value={p.age} onChange={(e) => set("age", +e.target.value)} /></Field>
            <Field label="City" error={errs.city}><input className="input" aria-invalid={!!errs.city || undefined} value={p.city} onChange={(e) => set("city", e.target.value)} /></Field>
            <Field label="Occupation"><input className="input" value={p.occupation} onChange={(e) => set("occupation", e.target.value)} /></Field>
            <Field label={simple ? "People who depend on you" : "Dependents"} error={errs.dependents}><input className="input" type="number" min={0} max={20} aria-invalid={!!errs.dependents || undefined} value={p.dependents} onChange={(e) => set("dependents", +e.target.value)} /></Field>
            <Field label={simple ? "Salary you receive each month" : "Monthly take-home"} error={errs.income}><MoneyInput invalid={!!errs.income} value={p.monthly_income} onChange={(v) => set("monthly_income", v)} /></Field>
            <Field label="Monthly rent"><MoneyInput value={p.monthly_rent} onChange={(v) => set("monthly_rent", v)} /></Field>
            <Field label={simple ? "Loan payments each month" : "Monthly EMIs"}><MoneyInput value={p.monthly_emi} onChange={(v) => set("monthly_emi", v)} /></Field>
            <Field label={simple ? "Monthly investment" : "Monthly SIP"}><MoneyInput value={p.monthly_sip} onChange={(v) => set("monthly_sip", v)} /></Field>
            <Field label={simple ? "Money in the bank" : "Cash & bank"}><MoneyInput value={p.cash_savings} onChange={(v) => set("cash_savings", v)} /></Field>
            <Field label="Investments"><MoneyInput value={p.investments_value} onChange={(v) => set("investments_value", v)} /></Field>
            <Field label="Gold & other assets"><MoneyInput value={p.other_assets} onChange={(v) => set("other_assets", v)} /></Field>
            <Field label={simple ? "Loans you still owe" : "Outstanding loans"}><MoneyInput value={p.debt_outstanding} onChange={(v) => set("debt_outstanding", v)} /></Field>
            <div className="sm:col-span-2"><Slider label={simple ? "How much you expect your salary to grow each year" : "Expected annual salary growth"} value={p.salary_growth_pct} min={0} max={25} onChange={(v) => set("salary_growth_pct", v)} format={(v) => `${v}%`} /></div>
          </div>
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader title="Account" icon={<UserCog className="h-4 w-4" />} />
            <dl className="mt-2 divide-y divide-line border-t border-line text-sm">
              <div className="flex justify-between gap-3 px-5 py-2.5"><dt className="text-muted">Name</dt><dd className="text-fg">{user?.full_name}</dd></div>
              <div className="flex justify-between gap-3 px-5 py-2.5"><dt className="text-muted">Email</dt><dd className="truncate text-fg">{user?.email}</dd></div>
              <div className="flex justify-between px-5 py-2.5"><dt className="text-muted">Currency</dt><dd className="text-fg">INR (₹) · lakh / crore</dd></div>
            </dl>
            <div className="flex flex-wrap gap-2 border-t border-line p-4">
              <Button variant="secondary" size="sm" icon={<RotateCcw className="h-3.5 w-3.5" />} onClick={() => setConfirmReset(true)}>{user?.is_demo ? "Reset demo data" : "Clear all transactions"}</Button>
              <InstallButton className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-lg border border-line px-3 text-sm text-fg hover:bg-fg/5" label="Install app on this device" />
              <Button variant="danger" size="sm" icon={<LogOut className="h-3.5 w-3.5" />} onClick={() => { api.logout(); router.push("/"); }}>Log out</Button>
            </div>
          </Card>
          <Card>
            <CardHeader title="Data source" subtitle="Where your data and models run" icon={<Server className="h-4 w-4" />} />
            <dl className="mt-2 divide-y divide-line border-t border-line text-sm">
              <div className="flex items-center justify-between px-5 py-2.5"><dt className="text-muted">Current mode</dt><dd>{user?.is_demo ? <Badge tone="warn"><Zap className="h-3 w-3" />Sample workspace</Badge> : <Badge tone="pos">Cloud account</Badge>}</dd></div>
              <div className="flex items-center justify-between px-5 py-2.5"><dt className="text-muted">Account storage</dt><dd>{user?.is_demo ? <Badge>This browser only</Badge> : <Badge tone="pos">Zoho Catalyst · India</Badge>}</dd></div>
              <div className="flex items-center justify-between px-5 py-2.5"><dt className="text-muted">ML models</dt><dd><Badge tone="pos">LSTM · XGBoost · IsolationForest</Badge></dd></div>
              <div className="flex items-center justify-between px-5 py-2.5"><dt className="text-muted">AI analyst</dt><dd><Badge tone="pos">Gemini + live market data</Badge></dd></div>
            </dl>
            <div className="border-t border-line p-4">
              <p className="text-xs leading-relaxed text-subtle">{user?.is_demo ? "You're in the sample workspace. Nothing here is saved to an account. Create a free account to use your own data." : "Your transactions, goals and profile are saved to your account and sync across devices. Passwords are hashed with scrypt and never stored in plain text. Bank statements are read in your browser; only the extracted transactions are saved."}</p>
            </div>
          </Card>
        </div>
      </div>
      <Card className="mt-4">
        <CardHeader title="Your data" subtitle={user?.is_demo ? "The sample workspace lives only in this browser" : "See, take or erase everything finVerse holds about you"} icon={<ShieldCheck className="h-4 w-4" />} />
        <div className="grid gap-px overflow-hidden border-t border-line bg-line sm:grid-cols-3">
          <div className="flex flex-col gap-3 bg-surface p-5">
            <div><p className="flex items-center gap-2 text-sm font-medium text-fg"><Download className="h-4 w-4 text-accent" aria-hidden />Export my data</p><p className="mt-1 text-xs leading-relaxed text-subtle">Download your profile, transactions, goals and risk profile as a JSON file.</p></div>
            <Button variant="secondary" size="sm" className="mt-auto w-fit" icon={<Download className="h-3.5 w-3.5" />} onClick={exportData}>Export my data</Button>
          </div>
          <div className="flex flex-col gap-3 bg-surface p-5">
            {user?.is_demo ? <>
              <div><p className="flex items-center gap-2 text-sm font-medium text-fg"><RotateCcw className="h-4 w-4 text-accent" aria-hidden />Reset demo</p><p className="mt-1 text-xs leading-relaxed text-subtle">The sample workspace has no account to delete. Reset it to the original sample data.</p></div>
              <Button variant="secondary" size="sm" className="mt-auto w-fit" icon={<RotateCcw className="h-3.5 w-3.5" />} onClick={() => setConfirmReset(true)}>Reset demo</Button>
            </> : <>
              <div><p className="flex items-center gap-2 text-sm font-medium text-fg"><Trash2 className="h-4 w-4 text-neg" aria-hidden />Delete account</p><p className="mt-1 text-xs leading-relaxed text-subtle">Permanently erase your account, transactions, goals and profile. This can&apos;t be undone.</p></div>
              <Button variant="danger" size="sm" className="mt-auto w-fit" icon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => setConfirmDelete(true)}>Delete account</Button>
            </>}
          </div>
          <div className="flex flex-col gap-3 bg-surface p-5">
            <div><p className="flex items-center gap-2 text-sm font-medium text-fg"><Scale className="h-4 w-4 text-accent" aria-hidden />Policies</p><p className="mt-1 text-xs leading-relaxed text-subtle">How your data is used, and the terms for using finVerse.</p></div>
            <div className="mt-auto flex flex-wrap gap-2">
              <Link href="/privacy" className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-lg border border-line px-3 text-sm text-fg hover:bg-fg/5"><ShieldCheck className="h-3.5 w-3.5" aria-hidden />Privacy Policy</Link>
              <Link href="/terms" className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-lg border border-line px-3 text-sm text-fg hover:bg-fg/5"><FileText className="h-3.5 w-3.5" aria-hidden />Terms of Use</Link>
            </div>
          </div>
        </div>
      </Card>
      <Modal open={confirmDelete} onClose={closeDelete} title="Delete your account?">
        <form onSubmit={deleteAccount}>
          <p className="text-sm text-muted">This permanently deletes <b className="font-medium text-fg">{user?.email}</b> and everything in it: profile, transactions, goals and risk profile, from our servers and this browser. Export your data first if you want a copy.</p>
          <Field label="Password" className="mt-4"><input className="input" type="password" autoComplete="current-password" value={delPw} onChange={(e) => { setDelPw(e.target.value); setDelErr(null); }} placeholder="Enter your password to confirm" /></Field>
          {delErr && <p className="mt-3 rounded-lg border border-neg/25 bg-neg/10 px-3 py-2 text-sm text-neg">{delErr}</p>}
          <div className="mt-5 flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={closeDelete} disabled={delBusy}>Cancel</Button>
            <Button type="submit" variant="danger" loading={delBusy} disabled={!delPw} icon={<Trash2 className="h-3.5 w-3.5" />}>Delete permanently</Button>
          </div>
        </form>
      </Modal>
      <Modal open={confirmReset} onClose={() => setConfirmReset(false)} title={user?.is_demo ? "Reset demo data?" : "Clear all transactions?"}>
        <p className="text-sm text-muted">{user?.is_demo ? "This regenerates the demo household\u2019s transactions, goals and profile. Anything you added in this browser is replaced." : "This deletes every transaction in your account, including any sample data. Your profile and goals stay."}</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirmReset(false)}>Cancel</Button>
          <Button variant="danger" icon={<RotateCcw className="h-3.5 w-3.5" />} onClick={async () => { if (user?.is_demo) { await api.resetDemo(); toast({ title: "Demo data regenerated" }); } else { await api.clearMyData(); toast({ title: "Transactions cleared" }); } window.location.reload(); }}>{user?.is_demo ? "Reset data" : "Clear"}</Button>
        </div>
      </Modal>
    </Page>
  );
}
