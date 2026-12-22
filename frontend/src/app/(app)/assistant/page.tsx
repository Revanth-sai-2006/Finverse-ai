"use client";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowUp, Bot, Eraser, Loader2, Paperclip, User as UserIcon } from "lucide-react";
import { Fragment, useEffect, useRef, useState } from "react";
import { AUDIENCE_ICON } from "@/components/audience/AudienceSwitcher";
import { useImportConsent } from "@/components/trust/ImportConsent";
import { Badge, Button, Page, PageHeader } from "@/components/ui/primitives";
import { api, session, type StatementSummary } from "@/lib/api";
import { AUDIENCES, useAudience } from "@/lib/audience/context";
import { PAGE } from "@/lib/audience/copy";
import { SUGGESTIONS_BY_MODE } from "@/lib/demo/assistant";
import { cn } from "@/lib/format";

interface Msg { id: number; role: "user" | "assistant"; content: string; intent?: string; engine?: string; suggestions?: string[]; links?: { title: string; url: string }[]; streaming?: boolean; mode?: string }

const TONE_NOTE = {
  simple: "Answers in plain English, with a clear yes / no and one next step.",
  analyst: "Answers include the metrics, assumptions and intent used.",
  executive: "Answers lead with the bottom line and the ₹ impact.",
};

/** Tiny, safe markdown: **bold**, *italic*, `code`, line breaks and "- " bullets. */
function Markdown({ text }: { text: string }) {
  const inline = (s: string, k: string) =>
    s.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g).map((x, i) =>
      x.startsWith("**") ? <strong key={k + i} className="font-semibold text-fg">{x.slice(2, -2)}</strong>
        : x.startsWith("`") ? <code key={k + i} className="rounded bg-fg/[0.06] px-1 font-mono text-[0.9em] text-fg">{x.slice(1, -1)}</code>
          : x.startsWith("*") && x.length > 2 ? <em key={k + i} className="text-muted">{x.slice(1, -1)}</em> : <Fragment key={k + i}>{x}</Fragment>,
    );
  const out: React.ReactNode[] = [];
  let list: string[] = [];
  const flush = (key: string) => {
    if (list.length) { out.push(<ul key={key} className="my-1.5 space-y-1 pl-1">{list.map((l, i) => <li key={i} className="flex gap-2"><span className="mt-[9px] h-1 w-1 shrink-0 rounded-full bg-accent" /><span>{inline(l, `${key}-${i}`)}</span></li>)}</ul>); list = []; }
  };
  text.split("\n").forEach((b, i) => {
    if (b.trim().startsWith("- ")) list.push(b.trim().slice(2));
    else { flush(`l${i}`); out.push(b.trim() ? <p key={i} className="my-1">{inline(b, `p${i}`)}</p> : <div key={i} className="h-1.5" />); }
  });
  flush("end");
  return <>{out}</>;
}

export default function AssistantPage() {
  const a = useAudience();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const consent = useImportConsent();
  const pickStatement = () => consent.guard(() => fileRef.current?.click());
  const [uploading, setUploading] = useState(false);
  const reduce = useReducedMotion();
  const name = typeof window !== "undefined" ? session.user?.full_name?.split(" ")[0] : "";
  const meta = AUDIENCES.find((x) => x.id === a)!;
  const ModeIcon = AUDIENCE_ICON[a];

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "end" }); }, [msgs, thinking, reduce]);

  const stream = (id: number, full: string) => new Promise<void>((resolve) => {
    if (reduce) { setMsgs((m) => m.map((x) => (x.id === id ? { ...x, content: full, streaming: false } : x))); return resolve(); }
    const tokens = full.split(/(\s+)/);
    let i = 0;
    const tick = () => {
      i = Math.min(i + 4, tokens.length);
      setMsgs((m) => m.map((x) => (x.id === id ? { ...x, content: tokens.slice(0, i).join(""), streaming: i < tokens.length } : x)));
      if (i < tokens.length) setTimeout(tick, 22); else resolve();
    };
    tick();
  });

  const send = async (text?: string, shown?: string) => {
    const q = (text ?? input).trim();
    if (!q || thinking) return;
    setInput("");
    const history = msgs.map(({ role, content }) => ({ role, content }));
    setMsgs((m) => [...m, { id: Date.now(), role: "user", content: shown ?? q }]);
    setThinking(true);
    try {
      const r = await api.chat(q, history, a);
      const id = Date.now() + 1;
      setThinking(false);
      setMsgs((m) => [...m, { id, role: "assistant", content: "", intent: r.intent, engine: r.engine, suggestions: r.suggestions, links: r.links, streaming: true, mode: a }]);
      await stream(id, r.answer);
    } catch (e) {
      setThinking(false);
      setMsgs((m) => [...m, { id: Date.now() + 2, role: "assistant", content: `Sorry, something went wrong: ${e instanceof Error ? e.message : e}` }]);
    }
    inputRef.current?.focus();
  };

  const statementPrompt = (fileName: string, s: StatementSummary) => {
    const inr = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");
    const cats = s.top_categories.map((c) => `${c.category} ${inr(c.amount)}`).join(", ") || "none";
    const flags = s.flagged.length ? s.flagged.map((f) => `${f.date} ${f.merchant} ${inr(f.amount)}`).join("; ") : "none";
    return `I just uploaded my bank statement "${fileName}". It covers ${s.from} to ${s.to}, with ${s.count} transactions. Money in: ${inr(s.income)}. Money spent: ${inr(s.spent)}. Invested: ${inr(s.invested)}. Top spending categories: ${cats}. Unusual transactions: ${flags}. Analyse this statement for me: where my money went, whether my spending looks healthy, anything unusual, and 3 specific things I should do next month.`;
  };

  const uploadStatement = async (file: File) => {
    if (uploading || thinking) return;
    setUploading(true);
    const uid = Date.now();
    setMsgs((m) => [...m, { id: uid, role: "user", content: `📎 ${file.name}` }]);
    try {
      const r = await api.uploadCsv(file);
      setUploading(false);
      if (!r.imported || !r.summary) {
        const why = r.duplicates ? `All ${r.duplicates} transactions in this statement are already in your ledger. Ask me anything about them.` : (r.errors?.[0] || "I couldn't find any transactions in that file.");
        setMsgs((m) => [...m, { id: uid + 1, role: "assistant", content: why }]);
        return;
      }
      const note = `Imported **${r.imported}** transactions${r.duplicates ? ` (${r.duplicates} duplicates skipped)` : ""} into your ledger. Analysing…`;
      setMsgs((m) => [...m.slice(0, -1), { id: uid, role: "user", content: `📎 ${file.name} · ${r.imported} transactions` }, { id: uid + 1, role: "assistant", content: note }]);
      await send(statementPrompt(file.name, r.summary), "Analyse this statement for me");
    } catch (e) {
      setUploading(false);
      setMsgs((m) => [...m, { id: uid + 2, role: "assistant", content: `I couldn't read that statement: ${e instanceof Error ? e.message : e}` }]);
    } finally { if (fileRef.current) fileRef.current.value = ""; }
  };

  return (
    <Page className="flex h-[calc(100dvh-7.5rem)] flex-col">
      <PageHeader copy={PAGE.assistant} actions={msgs.length > 0 && <Button variant="ghost" size="sm" icon={<Eraser className="h-4 w-4" />} onClick={() => setMsgs([])}>Clear chat</Button>} />
      <div className="card relative flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="flex items-center gap-2 border-b border-line px-4 py-2.5 text-xs text-muted sm:px-6">
          <ModeIcon className="h-3.5 w-3.5 text-accent" aria-hidden /><span><b className="font-medium text-fg">{meta.label} answers.</b> {TONE_NOTE[a]}</span>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8" aria-live="polite">
          {msgs.length === 0 ? (
            <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className="mx-auto flex max-w-2xl flex-col items-center pt-4 text-center sm:pt-10">
              <div className="grid h-12 w-12 place-items-center rounded-xl border border-line bg-sunken"><Bot className="h-6 w-6 text-accent" aria-hidden /></div>
              <h2 className="mt-4 text-xl font-semibold text-fg">{a === "simple" ? `Namaste${name ? `, ${name}` : ""}! What would you like to know?` : a === "executive" ? "What decision are you weighing?" : `Ask about your data${name ? `, ${name}` : ""}`}</h2>
              <p className="mt-1.5 text-base text-muted">{a === "simple" ? "Ask in your own words. I'll use your real numbers and keep it simple." : a === "executive" ? "I'll give you the bottom line, the ₹ impact and the call." : (process.env.NEXT_PUBLIC_ANALYST_URL ? "Live markets and news, connected to your own numbers." : "Every answer is grounded in your trailing-6-month metrics.")}</p>
              <button onClick={() => pickStatement()} className="focus-ring mt-6 flex items-center gap-2 rounded-lg border border-dashed border-brand/50 bg-brand/[0.06] px-4 py-2.5 text-sm font-medium text-fg transition-colors hover:bg-brand/[0.12]"><Paperclip className="h-4 w-4 text-accent" aria-hidden />Upload a bank statement (PDF or CSV) and I&apos;ll analyse it</button>
              <div className="mt-5 grid w-full gap-2 sm:grid-cols-2">
                {SUGGESTIONS_BY_MODE[a].map((s) => (
                  <button key={s} onClick={() => send(s)} className="focus-ring rounded-lg border border-line bg-surface px-3.5 py-3 text-left text-sm text-fg transition-colors hover:border-line-strong hover:bg-fg/[0.03]">{s}</button>
                ))}
              </div>
            </motion.div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-5">
              <AnimatePresence initial={false}>
                {msgs.map((m, idx) => (
                  <motion.div key={m.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }} className={cn("flex gap-3", m.role === "user" && "flex-row-reverse")}>
                    <div className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line", m.role === "user" ? "bg-sunken text-muted" : "bg-sunken text-accent")}>{m.role === "user" ? <UserIcon className="h-4 w-4" aria-hidden /> : <Bot className="h-4 w-4" aria-hidden />}</div>
                    <div className={cn("max-w-[85%] space-y-2", m.role === "user" && "text-right")}>
                      <div className={cn("rounded-xl px-4 py-3 text-left leading-relaxed", a === "simple" ? "text-md" : "text-base", m.role === "user" ? "bg-brand text-brand-fg" : "border border-line bg-sunken text-fg")}>
                        {m.role === "user" ? m.content : <Markdown text={m.content} />}
                        {m.streaming && <span className="ml-0.5 inline-block h-4 w-1.5 translate-y-0.5 animate-pulse rounded-sm bg-accent" aria-hidden />}
                      </div>
                      {m.role === "assistant" && !m.streaming && m.links?.length ? (
                        <div className="flex flex-wrap items-center gap-1.5 text-left">
                          <span className="text-2xs font-medium uppercase tracking-wider text-subtle">Sources</span>
                          {m.links.map((l, i) => <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className="focus-ring max-w-[14rem] truncate rounded-md border border-line bg-surface px-2 py-0.5 text-2xs text-muted transition hover:border-brand/40 hover:text-fg">{i + 1}. {l.title}</a>)}
                        </div>
                      ) : null}
                      {m.role === "assistant" && !m.streaming && m.intent && a === "analyst" && (
                        <div className="flex flex-wrap items-center gap-1.5"><Badge tone="brand">intent: {m.intent}</Badge><Badge>{m.engine}</Badge></div>
                      )}
                      {m.role === "assistant" && !m.streaming && idx === msgs.length - 1 && m.suggestions?.length ? (
                        <div className="flex flex-wrap gap-1.5 pt-1">{m.suggestions.map((s) => <button key={s} onClick={() => send(s)} className="focus-ring rounded-lg border border-line bg-surface px-3 py-1 text-xs text-muted transition hover:border-brand/40 hover:text-fg">{s}</button>)}</div>
                      ) : null}
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
              {thinking && (
                <div className="flex items-center gap-3" role="status" aria-label="Thinking">
                  <div className="grid h-8 w-8 place-items-center rounded-lg border border-line bg-sunken text-accent"><Bot className="h-4 w-4" aria-hidden /></div>
                  <div className="flex gap-1 rounded-xl border border-line bg-sunken px-4 py-3.5">{[0, 1, 2].map((i) => <motion.span key={i} className="h-1.5 w-1.5 rounded-full bg-subtle" animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }} />)}</div>
                </div>
              )}
              <div ref={endRef} />
            </div>
          )}
        </div>
        <div className="border-t border-line bg-sunken/50 p-3 sm:p-4">
          <form onSubmit={(e) => { e.preventDefault(); send(); }} className="mx-auto flex max-w-3xl items-end gap-2 rounded-xl border border-line-strong bg-surface p-1.5 transition-colors focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20">
            <input ref={fileRef} type="file" accept=".pdf,.csv,.tsv,.txt,.xls,.xlsx,application/pdf,text/csv" hidden onChange={(e) => e.target.files?.[0] && uploadStatement(e.target.files[0])} />
            <Button type="button" variant="ghost" size="sm" className="h-9 w-9 shrink-0 !px-0" disabled={uploading || thinking} onClick={() => pickStatement()} aria-label="Upload bank statement (PDF or CSV)" title="Upload bank statement (PDF or CSV)">{uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Paperclip className="h-4 w-4" />}</Button>
            <textarea ref={inputRef} rows={1} value={input} aria-label="Your question" onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
              placeholder={a === "simple" ? "Type your question, e.g. Am I saving enough?" : "Ask anything about your money…"} className="max-h-32 flex-1 resize-none bg-transparent px-2.5 py-2 text-base text-fg placeholder:text-subtle focus:outline-none" />
            <Button type="submit" size="sm" className="h-9 w-9 !px-0" disabled={!input.trim() || thinking} aria-label="Send"><ArrowUp className="h-4 w-4" /></Button>
          </form>
          <p className="mt-2 text-center text-2xs text-subtle">finVerse gives educational guidance, not SEBI-registered investment advice. Verify before acting.</p>
        </div>
      </div>
      {consent.modal}
    </Page>
  );
}
