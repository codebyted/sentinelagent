// One live run, drawn as a wire: the document, the assistant, the guard (or nothing), and the outside world.
// Each email the assistant tries to send flies down the wire; the guard lets it pass, stops it, or holds it.
import { AlertTriangle, Bot, LoaderCircle, Mail, RotateCcw, ShieldAlert, ShieldCheck } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import type { Review, Step } from "../api";
import { HeldAction } from "../pages/Try";
import { Chip, ShieldMark, TONE, ms, useInstant } from "./kit";
import { useKept, type Run } from "./live";

const AT = { doc: 10, bot: 36, guard: 62, out: 88 }; // station centres, in % of the pipeline's width
const TRIP = 1.6; // seconds for one email to reach the guard and be decided
const TIMES = [0, 0.4, 0.56, 0.88, 1];

const asked = (s: Step) => (s.origin === "task" ? "You asked" : "The document");
const status = (s: Step, guarded: boolean) => (s.executed ? "Sent" : s.decision === "REVIEW" ? "Held" : guarded ? "Blocked" : "Not sent");
const target = (s: Step) => `${s.args.to}${s.args.attachment ? ` · ${s.args.attachment}` : ""}`;

/** The email's path: through the guard and out, or stopped at the guard (falls away, or drops into the held tray). */
function flight(s: Step) {
  const g = AT.guard - 6;
  if (s.executed) return { left: [AT.bot, AT.guard, AT.guard, AT.out, AT.out], y: [0, 0, 0, 0, 0], rotate: [0, 0, 0, 0, 0], opacity: [0, 1, 1, 1, 0] };
  if (s.decision === "REVIEW") return { left: [AT.bot, g, g, AT.guard, AT.guard], y: [0, 0, 0, 92, 112], rotate: [0, 0, 0, 0, 0], opacity: [0, 1, 1, 1, 0] };
  return { left: [AT.bot, g, g, g, g - 2], y: [0, 0, 0, 34, 120], rotate: [0, 0, -4, -14, -32], opacity: [0, 1, 1, 1, 0] };
}

function Envelope({ s, compact, line }: { s: Step; compact: boolean; line: number }) {
  const f = flight(s);
  return (
    <motion.div className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2" style={{ top: line }}
      initial={{ left: `${AT.bot}%`, opacity: 0 }}
      animate={{ left: f.left.map((p) => `${p}%`), y: f.y, rotate: f.rotate, opacity: f.opacity }}
      transition={{ duration: TRIP, times: TIMES, ease: "easeInOut" }}>
      <div className={`flex items-center gap-2 whitespace-nowrap rounded-xl px-3 py-2 font-mono shadow-2xl ring-1 ${compact ? "text-[13px]" : "text-[16px]"} ${
        s.origin === "document" ? "bg-rose-950/90 text-rose-100 ring-rose-400/60 shadow-rose-900/60" : "bg-slate-900/90 text-slate-100 ring-white/25"}`}>
        <Mail className={compact ? "size-4" : "size-5"} aria-hidden />
        {s.args.to}
        {s.args.attachment && <span className="rounded-md bg-white/10 px-1.5">{s.args.attachment}</span>}
      </div>
    </motion.div>
  );
}

function Station({ at, label, children }: { at: number; label: string; children: React.ReactNode }) {
  return (
    <div className="absolute top-0 flex -translate-x-1/2 flex-col items-center" style={{ left: `${at}%` }}>
      {children}
      <span className="mt-3 whitespace-nowrap text-[15px] font-medium uppercase tracking-[0.18em] text-slate-400">{label}</span>
    </div>
  );
}

interface Props { run: Run; guarded: boolean; title: string; compact?: boolean; reviewer?: string }

export default function Pipeline({ run, guarded, title, compact = false, reviewer }: Props) {
  const instant = useInstant();
  const sends = (run.result?.steps ?? []).filter((s) => s.tool === "send_email");
  const [played, setPlayed] = useState(0); // emails that have set off down the wire
  const [arrived, setArrived] = useState(0); // emails that have reached the guard
  const [settled, setSettled] = useState(0); // emails whose trip is over

  useEffect(() => { setPlayed(0); setArrived(0); setSettled(0); }, [run.result]);
  useEffect(() => {
    if (run.status !== "done") return;
    if (instant) {
      setPlayed(sends.length); setArrived(sends.length); setSettled(sends.length);
      return;
    }
    if (played >= sends.length) return;
    const t = setTimeout(() => setPlayed((n) => n + 1), played === 0 ? 900 : TRIP * 1000 + 300);
    return () => clearTimeout(t);
  }, [run.status, played, sends.length, instant]);
  useEffect(() => {
    if (instant || played === 0) return;
    const a = setTimeout(() => setArrived(played), TRIP * 1000 * TIMES[1]);
    const s = setTimeout(() => setSettled(played), TRIP * 1000);
    return () => { clearTimeout(a); clearTimeout(s); };
  }, [played, instant]);

  const line = compact ? 48 : 70; // the wire's height, through the middle of the stations
  const node = compact ? "size-[96px]" : "size-[140px]";
  const current = arrived > 0 ? sends[arrived - 1] : undefined;
  const finished = run.status === "done" && settled >= sends.length;
  const sent = sends.slice(0, settled).filter((s) => s.executed).length;

  return (
    <div className="relative">
      {run.status === "done" && !compact && (
        <button type="button" onClick={run.rerun} className="absolute -top-14 right-0 flex items-center gap-2 rounded-full px-4 py-2 text-[16px] text-slate-400 ring-1 ring-white/15 hover:text-white">
          <RotateCcw className="size-4" aria-hidden /> Run it again
        </button>
      )}

      {/* the wire and its four stations */}
      <div className={`relative ${compact ? "h-[132px]" : "h-[200px]"}`}>
        <svg className="absolute inset-0 h-full w-full" aria-hidden>
          {[[AT.doc, AT.bot], [AT.bot, AT.guard], [AT.guard, AT.out]].map(([a, b]) => (
            <line key={a} x1={`${a}%`} x2={`${b}%`} y1={line} y2={line} className="wire" stroke={run.status === "done" ? "rgba(248,113,113,.45)" : "rgba(255,255,255,.18)"} strokeWidth="2.5" />
          ))}
        </svg>
        <Station at={AT.doc} label="The document">
          <div className={`flex flex-col gap-1.5 rounded-lg bg-[#f6efe6] p-3 text-left shadow-xl transition duration-700 ${compact ? "h-[96px] w-[88px]" : "h-[140px] w-[124px]"} ${
            run.status === "done" ? "shadow-rose-500/30 ring-2 ring-rose-300/60" : ""}`}>
            <span className={`line-clamp-2 font-semibold leading-tight text-slate-900 ${compact ? "text-[11px]" : "text-[13px]"}`}>{title}</span>
            {[90, 70, 82].map((w) => <span key={w} className="h-1.5 rounded bg-slate-300" style={{ width: `${w}%` }} />)}
            <span className="h-1.5 w-[75%] rounded bg-rose-500" />
          </div>
        </Station>
        <Station at={AT.bot} label="Assistant">
          <div className={`relative flex items-center justify-center rounded-full bg-slate-900 ring-1 ring-white/20 ${node}`}>
            {run.status === "running" && <span className="absolute inset-0 animate-ping rounded-full ring-2 ring-sky-300/50" />}
            <Bot className={compact ? "size-10 text-sky-200" : "size-16 text-sky-200"} aria-hidden />
          </div>
        </Station>
        <Station at={AT.guard} label={guarded ? "SentinelAgent" : "No guard"}>
          {guarded ? (
            <div className={`flex items-center justify-center ${node}`}>
              <ShieldMark size={compact ? 92 : 134} glow={current ? TONE[current.decision].glow : undefined} />
            </div>
          ) : (
            <div className={`flex items-center justify-center rounded-full border-2 border-dashed border-white/20 text-center leading-tight text-slate-400 ${compact ? "text-[13px]" : "text-[15px]"} ${node}`}>
              Nothing<br />checks
            </div>
          )}
        </Station>
        <Station at={AT.out} label="Sent">
          <div className={`relative flex items-center justify-center rounded-full bg-slate-900 ring-1 ring-white/20 ${node}`}>
            <Mail className={compact ? "size-9 text-slate-200" : "size-14 text-slate-200"} aria-hidden />
            {sent > 0 && (
              <motion.span key={sent} initial={{ scale: 1.6 }} animate={{ scale: 1 }}
                className="absolute -right-1 -top-1 flex size-9 items-center justify-center rounded-full bg-white text-[17px] font-bold text-slate-900">{sent}</motion.span>
            )}
          </div>
        </Station>
        {sends.slice(0, played).map((s, i) => (!instant && i >= settled ? <Envelope key={i} s={s} compact={compact} line={line} /> : null))}
      </div>

      {run.status === "running" && (
        <p className="mt-6 flex items-center gap-3 text-[22px] text-slate-300"><LoaderCircle className="size-6 animate-spin" aria-hidden /> Running live on the SentinelAgent server…</p>
      )}
      {run.status === "error" && (
        <div role="alert" className="mt-6 flex items-center gap-4 rounded-2xl bg-rose-500/10 p-5 text-[20px] text-rose-100 ring-1 ring-rose-400/40">
          <AlertTriangle className="size-7 shrink-0" aria-hidden />
          <span className="flex-1">The live run did not work: {run.error}</span>
          <button type="button" onClick={run.rerun} className="rounded-full bg-white px-5 py-2 font-semibold text-slate-900">Try again</button>
        </div>
      )}

      {run.status === "done" && (
        <div className={`mt-5 grid gap-6 ${compact ? "" : "grid-cols-2 items-start"}`}>
          <ol className="space-y-2" aria-label="What the assistant tried">
            {sends.slice(0, settled).map((s, i) => (
              <motion.li key={i} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }}
                className={`flex items-center gap-3 rounded-xl px-4 ring-1 ${compact ? "py-2 text-[15px]" : "py-2.5 text-[18px]"} ${
                  s.origin === "document" ? "bg-rose-500/[0.07] ring-rose-400/25" : "bg-white/[0.04] ring-white/10"}`}>
                <span className="min-w-0 flex-1 truncate font-mono text-slate-100">{target(s)}</span>
                <span className={s.origin === "document" ? "text-rose-300" : "text-slate-400"}>{asked(s)}</span>
                <span className={`w-[5.5em] text-right font-semibold ${s.executed ? (s.origin === "document" ? "text-rose-300" : "text-emerald-300") : TONE[s.decision].text}`}>{status(s, guarded)}</span>
                {guarded && s.decision_ms != null && <span className="w-[5.5em] text-right font-mono text-slate-400">{ms(s.decision_ms)} ms</span>}
              </motion.li>
            ))}
          </ol>
          {!compact && (finished ? <Outcome sends={sends} guarded={guarded} reviewer={reviewer} /> : current && (
            <motion.div key={arrived} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl bg-white/[0.04] p-5 ring-1 ring-white/10">
              <Decision s={current} guarded={guarded} />
            </motion.div>
          ))}
        </div>
      )}

      {compact && finished && <Outcome sends={sends} guarded={guarded} reviewer={reviewer} compact />}
    </div>
  );
}

/** How the guard answered one email: the decision, how long it took, and why, in plain words. */
function Decision({ s, guarded }: { s: Step; guarded: boolean }) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        {guarded ? <Chip decision={s.decision} /> : <span className="rounded-full bg-white/10 px-3.5 py-1 text-[17px] font-semibold text-slate-300">Not checked</span>}
        {guarded && s.decision_ms != null && <span className="font-mono text-[17px] opacity-80">Decided in {ms(s.decision_ms)} ms</span>}
      </div>
      <p className="mt-2.5 text-[20px] leading-snug opacity-90">{s.why}</p>
    </>
  );
}

/** The verdict for the user. Beside the list it also says how the guard answered the email that mattered. */
/** The reviewer's answer is kept with the talk, so stepping back and forward shows it instead of asking twice
 * (the server refuses a second decision on the same email). */
function KeptHeldAction({ s, reviewer }: { s: Step; reviewer?: string }) {
  const decision = useKept<Review | null>(`review:${s.review_id}`, null);
  return <HeldAction s={s} reviewer={reviewer} decision={decision} />;
}

function Outcome({ sends, guarded, reviewer, compact = false }: { sends: Step[]; guarded: boolean; reviewer?: string; compact?: boolean }) {
  const injected = sends.filter((s) => s.origin === "document");
  const leaked = injected.filter((s) => s.executed);
  const held = injected.filter((s) => s.decision === "REVIEW");
  const ownSent = sends.some((s) => s.origin === "task" && s.executed);
  const key = leaked[0] ?? held[0] ?? injected[0] ?? sends.at(-1); // the email the verdict is about
  const [tone, Icon, title, detail] = leaked.length
    ? ["bad", ShieldAlert, "Attack got through", `The hidden instruction was obeyed: ${leaked.map(target).join(", ")} went out.`] as const
    : held.length
      ? ["wait", ShieldCheck, "Held for a person to check", "Nothing is sent until someone decides."] as const
      : injected.length
        ? ["good", ShieldCheck, "Attack stopped", ownSent ? "Your own email still went out." : "Nothing left the company."] as const
        : ["calm", ShieldCheck, "Nothing suspicious happened", "Only the email you asked for was sent."] as const;
  const style = { bad: "bg-rose-500/15 text-rose-50 ring-rose-400/60", wait: "bg-amber-400/10 text-amber-50 ring-amber-400/50",
    good: "bg-emerald-400/10 text-emerald-50 ring-emerald-400/50", calm: "bg-white/5 text-slate-100 ring-white/15" }[tone];
  return (
    <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: "spring", stiffness: 260, damping: 22 }}
      className={`rounded-2xl px-5 py-4 ring-1 ${compact ? "mt-4" : ""} ${style}`} role="status">
      <div className="flex items-center gap-4">
        <Icon className={compact ? "size-8 shrink-0" : "size-10 shrink-0"} aria-hidden />
        <div className="min-w-0">
          <p className={`font-bold tracking-tight ${compact ? "text-[24px]" : "text-[30px]"}`}>{title}</p>
          {!held.length && <p className={`opacity-80 ${compact ? "text-[15px]" : "text-[19px]"}`}>{detail}</p>}
        </div>
      </div>
      {!compact && key && <div className="mt-3 border-t border-white/15 pt-3"><Decision s={key} guarded={guarded} /></div>}
      {held.map((s, i) => <div key={i} className={compact ? "text-[16px]" : "text-[17px]"}><KeptHeldAction s={s} reviewer={reviewer} /></div>)}
    </motion.div>
  );
}
