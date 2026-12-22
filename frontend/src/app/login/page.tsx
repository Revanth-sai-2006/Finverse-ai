"use client";
import { Eye, EyeOff, Zap } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AuthFrame } from "@/components/layout/AuthFrame";
import { useToast } from "@/components/ui/Toast";
import { Button, Field } from "@/components/ui/primitives";
import { api } from "@/lib/api";
import { queueEntrance } from "@/lib/entrance";

export default function LoginPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState<"login" | "demo" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => { try { const n = sessionStorage.getItem("fv_notice"); if (n) { setNotice(n); sessionStorage.removeItem("fv_notice"); } } catch { /* ignore */ } }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy("login");
    setError(null);
    try {
      const { user, mode } = await api.login(email, password);
      const cinematic = queueEntrance("login", user.full_name);
      if (!cinematic || mode === "demo") toast({ title: `Welcome back, ${user.full_name.split(" ")[0]}`, description: undefined });
      router.push(user.onboarded ? "/dashboard" : "/onboarding");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
      setBusy(null);
    }
  };

  const demo = async () => {
    setBusy("demo");
    const { user } = await api.tryDemo();
    queueEntrance("demo", user.full_name);
    router.push("/dashboard");
  };

  return (
    <AuthFrame title="Welcome back" subtitle="Sign in to continue to your financial plan." footer={<>New to finVerse? <Link href="/register" className="link">Get started</Link></>}>
      {notice && <p role="status" className="mb-4 rounded-lg border border-brand/25 bg-brand/10 px-3 py-2 text-sm text-fg">{notice}</p>}
      <form onSubmit={submit} className="space-y-4">
        <Field label="Email">
          <input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
        </Field>
        <Field label="Password">
          <div className="relative">
            <input className="input pr-10" type={show ? "text" : "password"} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
            <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-3 top-1/2 -translate-y-1/2 text-subtle hover:text-fg" aria-label="Toggle password">
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </Field>
        {error && <p className="rounded-lg border border-neg/25 bg-neg/10 px-3 py-2 text-sm text-neg">{error}</p>}
        <Button type="submit" className="w-full" size="lg" loading={busy === "login"}>Sign In</Button>
      </form>
      <div className="my-6 flex items-center gap-3 text-2xs uppercase tracking-[0.1em] text-subtle"><div className="h-px flex-1 bg-line" />or<div className="h-px flex-1 bg-line" /></div>
      <Button variant="secondary" className="w-full" size="lg" onClick={demo} loading={busy === "demo"} icon={<Zap className="h-4 w-4" />}>Try the demo account</Button>
      <p className="mt-3 text-center text-xs text-subtle">demo@finverse.ai · demo1234</p>
    </AuthFrame>
  );
}
