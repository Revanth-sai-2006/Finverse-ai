"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { useState } from "react";
import { AuthFrame } from "@/components/layout/AuthFrame";
import { useToast } from "@/components/ui/Toast";
import { Button, Field } from "@/components/ui/primitives";
import { api } from "@/lib/api";
import { queueEntrance } from "@/lib/entrance";

const RULES: [string, (p: string) => boolean][] = [
  ["8+ characters", (p) => p.length >= 8],
  ["Upper & lower case", (p) => /[A-Z]/.test(p) && /[a-z]/.test(p)],
  ["A number", (p) => /\d/.test(p)],
  ["A symbol", (p) => /[^A-Za-z0-9]/.test(p)],
];
const LABELS = ["Too weak", "Weak", "Fair", "Good", "Strong"];
function strength(p: string) { return RULES.filter(([, ok]) => ok(p)).length; }

export default function RegisterPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [form, setForm] = useState({ full_name: "", email: "", password: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [agree, setAgree] = useState(false);
  const st = strength(form.password);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.password.length < 8) return setError("Password must be at least 8 characters");
    if (!agree) return setError("Please agree to the Terms and Privacy Policy to continue");
    setBusy(true);
    setError(null);
    try {
      const { mode } = await api.register(form.full_name, form.email, form.password);
      queueEntrance("register", form.full_name);
      toast({ title: "Account created", description: "Let's set up your financial profile." });
      router.push("/onboarding");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed");
      setBusy(false);
    }
  };

  return (
    <AuthFrame title="Create your account" subtitle="Two minutes to a personalised, explainable financial plan." footer={<>Already have an account? <Link href="/login" className="link">Sign in</Link></>}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Full name"><input className="input" required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} placeholder="Revanth Sai" /></Field>
        <Field label="Email"><input className="input" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" /></Field>
        <Field label="Password">
          <input className="input" type="password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="At least 8 characters" minLength={8} />
          <div className="mt-2 flex gap-1">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-1 flex-1 overflow-hidden rounded-full bg-fg/10">
                <div className="h-full origin-left rounded-full transition-transform duration-500" style={{ transform: `scaleX(${i < st ? 1 : 0})`, background: st >= 3 ? "rgb(var(--c-pos))" : st === 2 ? "rgb(var(--c-warn))" : "rgb(var(--c-neg))" }} />
              </div>
            ))}
          </div>
          <div className="mt-2 flex items-start justify-between gap-3" aria-live="polite">
            <ul className="grid grid-cols-2 gap-x-4 gap-y-1 text-2xs" aria-label="Password requirements">
              {RULES.map(([label, ok]) => {
                const met = ok(form.password);
                return <li key={label} className={met ? "flex items-center gap-1 text-pos" : "flex items-center gap-1 text-subtle"}><Check className={met ? "h-3 w-3" : "h-3 w-3 opacity-40"} aria-hidden />{label}<span className="sr-only">{met ? " (met)" : " (not met)"}</span></li>;
              })}
            </ul>
            <span className="shrink-0 text-2xs font-medium text-muted">{form.password ? LABELS[st] : "Strength"}</span>
          </div>
        </Field>
        <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-line bg-fg/[0.02] p-3 text-xs leading-relaxed text-muted">
          <input type="checkbox" required checked={agree} onChange={(e) => { setAgree(e.target.checked); if (e.target.checked) setError(null); }} className="mt-0.5 h-4 w-4 shrink-0 accent-[rgb(var(--c-brand))]" />
          <span>I agree to the <Link href="/terms" target="_blank" className="link">Terms</Link> and <Link href="/privacy" target="_blank" className="link">Privacy Policy</Link> and consent to finVerse processing my financial data to provide the service.</span>
        </label>
        {error && <p className="rounded-lg border border-neg/25 bg-neg/10 px-3 py-2 text-sm text-neg">{error}</p>}
        <Button type="submit" className="w-full" size="lg" loading={busy} disabled={!agree || busy}>Create account</Button>
      </form>
    </AuthFrame>
  );
}
