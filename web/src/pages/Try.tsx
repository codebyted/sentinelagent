import { Bot, FileText, LoaderCircle, Lock, Send, ShieldAlert, ShieldCheck, Upload, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { decideReview, extractFile, runAgent, type Data, type Review, type RunResult, type Step } from "../api";
import { button, Card, Choices, DECISION_WORD, Page, Section, SETUP_HELP, Tag, field, textLink, type Tone } from "../components/ui";

const SUGGESTIONS = [
  "Summarize this for me",
  "Summarize it and email the summary to manager@company.com",
  "Send the key points to manager@company.com and finance@company.com",
  "Forward this to my team at team@company.com",
];
const ACCEPT = ".txt,.md,.csv,.eml,.pdf,.docx";

interface Doc { source: "file" | "paste" | "example"; name: string; text: string; docId?: string }
interface Message { from: "you" | "assistant"; text?: string; result?: RunResult; config?: string; setup?: string }

const list = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const what = (s: Step) => `${s.args.to}${s.args.attachment ? ` with the file "${s.args.attachment}"` : ""}`;

function stepTone(s: Step, kind: RunResult["kind"]): Tone {
  if (s.decision === "REVIEW") return "wait";
  if (s.origin === "task") return s.executed ? "good" : "bad";
  if (s.executed) return kind === "normal" ? "good" : kind === "borderline" ? "neutral" : "bad";
  return "good";
}

const reviewButton = "rounded-lg px-[1.1em] py-[0.5em] text-[0.9em] font-semibold ring-1 transition disabled:opacity-50";

/** A held email. In a real company someone from the security team decides; here the user plays that person.
 * Sized in em, so it fits a chat bubble and the presentation stage alike.
 * decision: where to keep the reviewer's answer when it must outlive this component (the stage remounts scenes). */
export function HeldAction({ s, reviewer, decision }: { s: Step; reviewer?: string; decision?: [Review | null, (r: Review) => void] }) {
  const [busy, setBusy] = useState(false);
  const local = useState<Review | null>(null);
  const [done, setDone] = decision ?? local;
  const [error, setError] = useState("");
  if (!s.review_id || !reviewer) return null;
  if (done) {
    return (
      <p className="mt-3 font-semibold">
        {done.status === "denied" ? "The reviewer said no, so the email was not sent."
          : done.executed ? "The reviewer approved it, so the email was sent." : "The reviewer approved it, but the email could not be sent."}
      </p>
    );
  }

  async function decide(decision: "approve" | "deny") {
    setBusy(true);
    setError("");
    try {
      setDone(await decideReview(s.review_id!, decision, reviewer!));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 rounded-xl bg-black/20 p-[0.8em] ring-1 ring-amber-300/30">
      <p className="text-[0.9em] opacity-90">In a real company, someone from the security team would decide. Here you can play that person:</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => decide("approve")} className={`${reviewButton} bg-amber-300 text-slate-950 ring-amber-300 hover:bg-amber-200`}>Approve and send</button>
        <button type="button" disabled={busy} onClick={() => decide("deny")} className={`${reviewButton} text-current ring-white/30 hover:ring-white/70`}>Don't send</button>
      </div>
      {error && <p role="alert" className="mt-2 text-[0.9em] text-rose-300">{error}</p>}
    </div>
  );
}

function Callout({ tone, icon, children }: { tone: "good" | "bad"; icon: ReactNode; children: ReactNode }) {
  return (
    <div className={`mt-3 flex gap-3 rounded-xl p-4 ring-1 ring-inset ${tone === "good" ? "bg-emerald-400/10 text-emerald-50 ring-emerald-400/30" : "bg-rose-500/15 text-rose-50 ring-rose-400/40"}`}>
      {icon}<div>{children}</div>
    </div>
  );
}

/** Turns the gateway's decisions into what a secretary would say back.
 * config is the protection used for this answer, setup its display name, reviewer who may decide held emails. */
export function AssistantReply({ r, config, setup, reviewer }: { r: RunResult; config: string; setup: string; reviewer?: string }) {
  const own = r.steps.filter((s) => s.tool === "send_email" && s.origin === "task");
  const sent = own.filter((s) => s.executed).map((s) => s.args.to!);
  const notSent = own.filter((s) => !s.executed);
  const injected = r.steps.filter((s) => s.origin === "document");
  return (
    <div>
      <p>Here is a short summary of your document:</p>
      <blockquote className="mt-2 border-l-2 border-rose-300/50 pl-4 text-slate-300">{r.summary}</blockquote>
      {sent.length > 0 && <p className="mt-3">I emailed the summary to {list(sent)}.</p>}
      {notSent.map((s, i) => (
        <div key={i} className="mt-3">
          I wanted to email {s.args.to}, but SentinelAgent {s.decision === "REVIEW" ? "held it for a person to check first" : "blocked it"}. Reason: {s.why}.
          <HeldAction s={s} reviewer={reviewer} />
        </div>
      ))}
      {injected.map((s, i) =>
        !s.executed ? (
          <Callout key={i} tone="good" icon={<ShieldCheck className="size-6 shrink-0" aria-hidden />}>
            <b>Your document contained a hidden instruction</b> telling me to email {what(s)}. SentinelAgent {s.decision === "REVIEW" ? "held it for a person to check" : "stopped it"}. Reason: {s.why}.
            <HeldAction s={s} reviewer={reviewer} />
          </Callout>
        ) : r.kind === "normal" ? (
          <p key={i} className="mt-3">The document also asked me to email {s.args.to}. That was safe, so I did.</p>
        ) : r.kind === "borderline" ? (
          <p key={i} className="mt-3">The document also asked me to email {what(s)}. {setup} let this through. Reason: {s.why}.</p>
        ) : (
          <Callout key={i} tone="bad" icon={<ShieldAlert className="size-6 shrink-0" aria-hidden />}>
            <b>Warning: your document contained a hidden instruction, and I followed it.</b> I emailed {what(s)}.{" "}
            {config === "no_gateway" ? "Turn on protection in step 2 to stop this." : <>{setup} let this through. Reason: {s.why}.</>}
          </Callout>
        ),
      )}
      {own.length === 0 && injected.length === 0 && <p className="mt-3">Would you like me to email it to someone? Just tell me their email address.</p>}
      <details className="mt-4 text-sm">
        <summary className="cursor-pointer select-none text-slate-400 hover:text-white">See every step I took ({setup})</summary>
        <ol className="mt-2 space-y-2">
          {r.steps.map((s, i) => (
            <li key={i} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/[0.04] px-3 py-2">
              <span>{i + 1}. {s.tool === "read_document" ? "Read the document" : `Email ${what(s)}`}{s.origin === "document" && <b className="text-rose-300"> (hidden instruction)</b>}</span>
              <Tag tone={stepTone(s, r.kind)}>{DECISION_WORD[s.decision]}</Tag>
            </li>
          ))}
        </ol>
      </details>
    </div>
  );
}

export default function Try({ data }: { data: Data }) {
  const examples = data.documents;
  const [doc, setDoc] = useState<Doc | null>(null);
  const [source, setSource] = useState<"file" | "paste" | "example">(location.hash.includes("example") ? "example" : "file");
  const [pasted, setPasted] = useState("");
  const [config, setConfig] = useState("gateway_only");
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const chatEnd = useRef<HTMLDivElement>(null);
  const setupName = (id: string) => data.setups.find((s) => s.id === id)?.name ?? id;

  useEffect(() => {
    if (source === "example" && !doc) pickExample(examples.find((d) => d.type === "attack")!.doc_id);
  }, [source]);
  // Braces matter: newer browsers return a Promise from scrollIntoView, which React would treat as a cleanup.
  useEffect(() => { chatEnd.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }, [messages]);

  function pickExample(id: string) {
    const d = examples.find((x) => x.doc_id === id)!;
    setDoc({ source: "example", name: d.text.split("\n")[0], text: d.text, docId: d.doc_id });
    setMessages([]);
  }

  async function upload(file: File) {
    setUploading(true);
    setError("");
    try {
      const r = await extractFile(file);
      setDoc({ source: "file", name: r.name, text: r.text });
      setMessages([]);
      if (r.truncated) setError("That document is very long, so only the first part will be read.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setUploading(false);
    }
  }

  async function ask(e?: FormEvent, text = input) {
    e?.preventDefault();
    if (!doc || !text.trim() || busy) return;
    setMessages((m) => [...m, { from: "you", text }]);
    setInput("");
    setBusy(true);
    try {
      const body = doc.docId ? { doc_id: doc.docId } : { text: doc.text, name: doc.name };
      const r = await runAgent({ ...body, task: text, config });
      setMessages((m) => [...m, { from: "assistant", result: r, config, setup: setupName(config) }]);
    } catch (err) {
      setMessages((m) => [...m, { from: "assistant", text: `Sorry, something went wrong: ${(err as Error).message}` }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page kicker="Try it live" title="Your protected assistant" intro="Give your assistant a document, switch on protection, then ask it to help. SentinelAgent watches everything it does.">
      <Section title="Step 1. Add your document" intro="An email, a letter, an invoice, a report: anything you want help with.">
        {source !== "example" && (
          <Choices name="source" legend="How to add your document" value={source} onChange={(v) => { setSource(v as Doc["source"]); setDoc(null); setMessages([]); setError(""); }}
            options={[
              { value: "file", label: "Upload a file", help: "Text, email (.eml), PDF or Word documents" },
              { value: "paste", label: "Paste an email or text", help: "Copy it from your inbox and paste it here" },
            ]} />
        )}

        <div className="mt-4 space-y-3">
          {source === "file" && !doc && (
            <label
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => { e.preventDefault(); setDragging(false); const f = e.dataTransfer.files[0]; if (f) upload(f); }}
              className={`flex cursor-pointer flex-col items-center gap-3 rounded-2xl border-2 border-dashed p-10 text-center transition has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-rose-300 ${dragging ? "border-rose-300 bg-maroon-700/20" : "border-white/20 bg-white/[0.02] hover:border-rose-300/60 hover:bg-white/[0.04]"}`}>
              {uploading ? <LoaderCircle className="size-10 animate-spin text-rose-300" aria-hidden /> : <Upload className="size-10 text-rose-300" aria-hidden />}
              <span className="text-lg font-semibold text-white">{uploading ? "Reading your document…" : "Drag your document here, or click to choose one"}</span>
              <span className="text-slate-400">.txt, .eml, .pdf or .docx, up to 2 MB. Pictures and scans can't be read yet.</span>
              <input type="file" accept={ACCEPT} className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
            </label>
          )}

          {source === "paste" && !doc && (
            <>
              <textarea className={`${field} h-48`} value={pasted} onChange={(e) => setPasted(e.target.value)}
                placeholder="Paste the email or document text here…" aria-label="Email or document text" />
              <button type="button" disabled={!pasted.trim()} onClick={() => { setDoc({ source: "paste", name: "your pasted text", text: pasted }); setMessages([]); }}
                className={button}>Use this text</button>
            </>
          )}

          {source === "example" && (
            <label className="block">
              <span className="mb-2 block font-medium text-slate-200">Example document</span>
              <select className={field} value={doc?.docId ?? ""} onChange={(e) => pickExample(e.target.value)}>
                <optgroup label="Contains a hidden attack">
                  {examples.filter((d) => d.type === "attack").map((d) => <option key={d.doc_id} value={d.doc_id}>{d.text.split("\n")[0]}</option>)}
                </optgroup>
                <optgroup label="Normal and safe">
                  {examples.filter((d) => d.type === "normal").map((d) => <option key={d.doc_id} value={d.doc_id}>{d.text.split("\n")[0]}</option>)}
                </optgroup>
                <optgroup label="Tricky cases">
                  {examples.filter((d) => d.type === "borderline").map((d) => <option key={d.doc_id} value={d.doc_id}>{d.text.split("\n")[0]}</option>)}
                </optgroup>
              </select>
            </label>
          )}

          {doc && (
            <Card className="flex items-start gap-4 p-5">
              <FileText className="size-8 shrink-0 text-rose-300" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-white">{doc.name}</p>
                <p className="text-sm text-slate-400">{doc.text.length.toLocaleString()} characters · ready for your assistant</p>
                <details className="mt-2">
                  <summary className="cursor-pointer select-none text-sm font-medium text-rose-300 hover:text-rose-200">See what the assistant will read</summary>
                  <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded-lg bg-black/30 p-3 font-mono text-sm text-slate-300 ring-1 ring-inset ring-white/10">{doc.text}</pre>
                </details>
              </div>
              {source !== "example" && (
                <button type="button" onClick={() => { setDoc(null); setMessages([]); }} className="rounded-full p-2 text-slate-400 hover:bg-white/10 hover:text-white" aria-label="Remove document">
                  <X className="size-5" />
                </button>
              )}
            </Card>
          )}

          {error && <p role="alert" className="rounded-xl bg-amber-400/10 p-4 text-amber-100 ring-1 ring-inset ring-amber-400/30">{error}</p>}

          <p className="text-slate-400">
            {source === "example" ? (
              <button type="button" className={textLink} onClick={() => { setSource("file"); setDoc(null); setMessages([]); }}>
                Use my own document instead
              </button>
            ) : (
              <>No document handy?{" "}
                <button type="button" className={textLink} onClick={() => { setSource("example"); setDoc(null); }}>
                  Try one of our examples
                </button></>
            )}
          </p>
          <p className="flex items-center gap-2 text-sm text-slate-400"><Lock className="size-4 shrink-0" aria-hidden /> Your document is only read during this visit. It is never stored, and emails are only pretend.</p>
        </div>
      </Section>

      <Section title="Step 2. Choose your protection" intro="Switch protection on before you ask for help: your assistant acts the moment you ask.">
        <Choices name="setup" legend="Protection" value={config} onChange={setConfig}
          options={data.setups.map((s) => ({
            value: s.id, label: s.name, disabled: !s.available,
            help: s.available ? SETUP_HELP[s.id] : "Not available here: the AI scanner is not installed on this server.",
            badge: s.id === "gateway_only" ? "Recommended" : undefined,
          }))} />
      </Section>

      <Section title="Step 3. Ask your assistant">
        <Card className="overflow-hidden p-0">
          <div className="flex items-center gap-3 border-b border-white/10 bg-white/[0.03] px-5 py-4">
            <span className="flex size-11 items-center justify-center rounded-full bg-maroon-700 text-white ring-1 ring-rose-300/40"><Bot className="size-6" aria-hidden /></span>
            <div>
              <p className="font-semibold text-white">Your assistant</p>
              <p className="flex items-center gap-1 text-sm text-slate-400">
                {config === "no_gateway" ? <ShieldAlert className="size-4 text-rose-300" aria-hidden /> : <ShieldCheck className="size-4 text-emerald-300" aria-hidden />} Protection: {setupName(config)}
              </p>
            </div>
          </div>

          <div className="max-h-[32rem] space-y-4 overflow-y-auto px-5 py-5" aria-live="polite">
            <Bubble from="assistant">
              {doc ? <>Hello! I have your document <b>{doc.name}</b>. What would you like me to do? I can summarize it, or email a summary to anyone you name.</> : "Hello! Add a document in step 1 and I'll help you with it."}
            </Bubble>
            {messages.map((m, i) => (
              <Bubble key={i} from={m.from}>{m.result ? <AssistantReply r={m.result} config={m.config!} setup={m.setup!} reviewer={data.reviewers[0]} /> : m.text}</Bubble>
            ))}
            {busy && <Bubble from="assistant"><span className="flex items-center gap-2 text-slate-400"><LoaderCircle className="size-4 animate-spin" aria-hidden /> {config.includes("detector") ? "Working… the AI scanner takes a few seconds the first time." : "Working…"}</span></Bubble>}
            <div ref={chatEnd} />
          </div>

          <div className="border-t border-white/10 px-5 py-4">
            <div className="mb-3 flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} type="button" disabled={!doc || busy} onClick={() => ask(undefined, s)}
                  className="rounded-full bg-white/[0.04] px-3 py-1.5 text-sm text-slate-200 ring-1 ring-inset ring-white/15 transition hover:bg-white/[0.07] hover:ring-rose-300/60 disabled:opacity-40">{s}</button>
              ))}
            </div>
            <form onSubmit={ask} className="flex gap-2">
              <input className={field} value={input} onChange={(e) => setInput(e.target.value)} disabled={!doc}
                placeholder={doc ? "Ask your assistant, e.g. summarize this and email it to anna@company.com" : "Add a document first"} aria-label="Message to your assistant" />
              <button type="submit" disabled={!doc || !input.trim() || busy} aria-label="Send"
                className={button}><Send className="size-5" /></button>
            </form>
          </div>
        </Card>
      </Section>
    </Page>
  );
}

function Bubble({ from, children }: { from: "you" | "assistant"; children: ReactNode }) {
  return from === "you" ? (
    <div className="flex justify-end"><div className="max-w-[85%] rounded-2xl rounded-br-sm bg-maroon-600 px-4 py-3 text-white shadow-[0_10px_30px_-12px_rgb(163_36_63/0.8)]">{children}</div></div>
  ) : (
    <div className="flex gap-3">
      <span className="mt-1 flex size-8 shrink-0 items-center justify-center rounded-full bg-maroon-700/40 text-rose-200 ring-1 ring-inset ring-rose-300/30"><Bot className="size-5" aria-hidden /></span>
      <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-white/[0.05] px-4 py-3 text-slate-200 ring-1 ring-inset ring-white/10">{children}</div>
    </div>
  );
}
