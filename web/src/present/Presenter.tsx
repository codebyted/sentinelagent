// The presenter view: open it on the laptop while the projector shows the stage. It shows the speaker notes, what the
// next click brings, who speaks next and the time, and it steers the stage. A clicker pointed at the laptop works here.
import { ChevronLeft, ChevronRight, EyeOff, MonitorPlay, Pause, Play, RotateCcw, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import type { Data } from "../api";
import { CHANNEL, clamp, first, keyAction, last, next, prev, toHash, type Position } from "./deck";
import { BEATS, SCENES } from "./scenes";

/** 65 000 ms -> "1:05"; an hour or more -> "1:02:05". */
export function clock(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const two = (n: number) => String(n).padStart(2, "0");
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}:${two(m)}:${two(r)}` : `${m}:${two(r)}`;
}

const MINUTE = 60_000;
const PLANNED_BEFORE = SCENES.map((_, i) => SCENES.slice(0, i).reduce((t, s) => t + s.minutes, 0) * MINUTE);
const PLANNED_TOTAL = SCENES.reduce((t, s) => t + s.minutes, 0) * MINUTE;

interface Timer { since: number | null; banked: number }

export default function Presenter({ data }: { data: Data }) {
  const [pos, setPos] = useState<Position>({ scene: 0, beat: 0 });
  const [blank, setBlank] = useState(false);
  const [connected, setConnected] = useState(false);
  const [timer, setTimer] = useState<Timer>({ since: null, banked: 0 });
  const [now, setNow] = useState(() => Date.now());
  const [sceneSince, setSceneSince] = useState(() => Date.now());
  const channel = useRef<BroadcastChannel | null>(null);
  const current = useRef({ pos, blank });
  current.current = { pos, blank };
  // Where the stage last said it was, kept as each message arrives (not at the next render, so a repeated answer
  // compares with the first): a new place is the talk moving on.
  const stageAt = useRef<Position | null>(null);
  // The clock starts with the first move, whichever window the clicker is driving.
  const startClock = useCallback(() => setTimer((t) => (t.since == null && t.banked === 0 ? { since: Date.now(), banked: 0 } : t)), []);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  useEffect(() => { setSceneSince(Date.now()); }, [pos.scene]);

  // The stage is the source of truth: ask where it is, then follow every move it reports.
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const ch = new BroadcastChannel(CHANNEL);
    channel.current = ch;
    ch.addEventListener("message", (e: MessageEvent) => {
      const m = e.data;
      if (m?.type === "state") {
        setConnected(true);
        const p = clamp({ scene: Number(m.scene), beat: Number(m.beat) }, BEATS);
        const before = stageAt.current;
        if (before && (before.scene !== p.scene || before.beat !== p.beat)) startClock();
        stageAt.current = p;
        setPos((was) => (was.scene === p.scene && was.beat === p.beat ? was : p));
        setBlank(!!m.blank);
      } else if (m?.type === "bye") {
        stageAt.current = null; // a reopened stage first reports where it is again
        setConnected(false);
      }
    });
    ch.postMessage({ type: "hello" });
    return () => { ch.close(); channel.current = null; };
  }, [startClock]);

  const go = useCallback((p: Position) => {
    setPos(p);
    channel.current?.postMessage({ type: "goto", scene: p.scene, beat: p.beat });
    startClock();
  }, [startClock]);
  const toggleBlank = useCallback(() => {
    const on = !current.current.blank;
    setBlank(on);
    channel.current?.postMessage({ type: "blank", on });
  }, []);
  /** Next and previous wake a blanked screen first, without moving, as they do on the stage: no click happens unseen. */
  const step = useCallback((to: typeof next) => {
    if (current.current.blank) return toggleBlank();
    go(to(current.current.pos, BEATS));
  }, [go, toggleBlank]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const a = keyAction(e.key, e.target);
      if (!a) return;
      e.preventDefault(); // F5 included: the laptop never reloads mid-talk
      if (a === "next") step(next);
      else if (a === "prev") step(prev);
      else if (a === "first") go(first());
      else if (a === "last") go(last(BEATS));
      else if (a === "black") toggleBlank();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [go, step, toggleBlank]);

  // A clicked button lets go of the focus, so a clicker's next press moves the talk instead of pressing it again.
  const release = (e: MouseEvent) => {
    const b = (e.target as HTMLElement).closest("button");
    if (b) setTimeout(() => { if (document.activeElement === b) b.blur(); });
  };

  const openStage = () => window.open(`${location.pathname}${location.search}${toHash(pos)}`, "sentinelagent-stage");
  const elapsed = timer.banked + (timer.since != null ? now - timer.since : 0);
  const running = timer.since != null;
  const pauseOrPlay = () => setTimer((t) => (t.since == null ? { since: Date.now(), banked: t.banked } : { since: null, banked: t.banked + Date.now() - t.since }));

  const scene = SCENES[pos.scene];
  const after = next(pos, BEATS);
  const atEnd = after === pos;
  const upcoming = SCENES[after.scene];
  const intoScene = elapsed - PLANNED_BEFORE[pos.scene];
  const pace = intoScene < 0 ? { text: `${clock(-intoScene)} ahead of plan`, tone: "text-emerald-300" }
    : intoScene > scene.minutes * MINUTE ? { text: `${clock(intoScene - scene.minutes * MINUTE)} behind plan`, tone: "text-amber-300" }
    : { text: "On plan", tone: "text-emerald-300" };
  const button = "flex items-center justify-center gap-2 rounded-xl px-4 py-3 font-semibold ring-1 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300";

  return (
    <div onClick={release} className="flex min-h-screen flex-col bg-[#0b0507] text-slate-100">
      <header className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-white/10 px-6 py-3">
        <p className="flex items-center gap-2 font-semibold"><ShieldCheck className="size-6 text-rose-300" aria-hidden /> SentinelAgent <span className="font-normal text-slate-400">· Presenter view</span></p>
        <span className={`flex items-center gap-2 text-sm ${connected ? "text-emerald-300" : "text-amber-300"}`}>
          <span className={`size-2 rounded-full ${connected ? "bg-emerald-400" : "bg-amber-400"}`} aria-hidden />
          {connected ? "Stage window connected" : "No stage window open"}
        </span>
        {!connected && (
          <button type="button" onClick={openStage} className="flex items-center gap-2 rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-slate-950 hover:bg-rose-100">
            <MonitorPlay className="size-4" aria-hidden /> Open stage window
          </button>
        )}
        <div className="ml-auto flex items-center gap-2">
          <span className="font-mono text-3xl tabular-nums text-white" aria-label="Time since the talk started">{clock(elapsed)}</span>
          <button type="button" onClick={pauseOrPlay} aria-label={running ? "Pause the timer" : "Start the timer"} className="rounded-lg p-2 text-slate-300 hover:bg-white/10">
            {running ? <Pause className="size-5" /> : <Play className="size-5" />}
          </button>
          <button type="button" onClick={() => setTimer({ since: null, banked: 0 })} aria-label="Reset the timer" className="rounded-lg p-2 text-slate-300 hover:bg-white/10">
            <RotateCcw className="size-5" />
          </button>
          <span className="ml-3 font-mono text-slate-400">{new Date(now).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
        </div>
      </header>

      <main className="grid flex-1 gap-6 p-6 lg:grid-cols-[1fr_380px]">
        <section aria-label="Now showing" className="min-w-0">
          <p className="font-mono text-sm uppercase tracking-[0.2em] text-rose-300">Scene {pos.scene + 1} of {SCENES.length} · {scene.speaker}</p>
          <h1 className="mt-2 text-4xl font-bold tracking-tight text-white">{scene.title}</h1>
          <p className="mt-3 flex flex-wrap items-center gap-3 text-lg text-slate-400">
            <span className="rounded-full bg-white/10 px-3 py-0.5 text-base font-semibold text-slate-200">Build {pos.beat + 1} of {scene.cues.length}</span>
            <span>{scene.cues[pos.beat]}</span>
          </p>
          <ul aria-label="Speaker notes" className="mt-7 max-w-4xl space-y-4 text-[22px] leading-relaxed text-slate-200">
            {scene.notes(data).map((n, i) => (
              <li key={i} className={n.startsWith("Click:") ? "text-cyan-200" : n.startsWith("Hand over") ? "font-semibold text-amber-200" : ""}>{n}</li>
            ))}
          </ul>
        </section>

        <aside className="space-y-5">
          <section aria-label="Coming next" className="rounded-2xl bg-white/[0.04] p-5 ring-1 ring-white/10">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">Coming next</p>
            {atEnd ? <p className="mt-2 text-lg text-slate-300">End of the talk</p>
              : after.scene === pos.scene ? <p className="mt-2 text-xl text-cyan-200">Click: {scene.cues[after.beat]}</p>
              : (
                <>
                  <p className="mt-2 text-xl font-semibold text-white">{upcoming.title}</p>
                  <p className="mt-1 text-slate-400">{upcoming.speaker}</p>
                  {upcoming.speaker !== scene.speaker && <p className="mt-3 rounded-lg bg-amber-400/15 px-3 py-2 font-semibold text-amber-200">Hand over to {upcoming.speaker}</p>}
                </>
              )}
          </section>

          <section aria-label="Timing" className="rounded-2xl bg-white/[0.04] p-5 ring-1 ring-white/10">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">Timing</p>
            <dl className="mt-3 grid grid-cols-[1fr_auto] gap-y-2 font-mono text-lg tabular-nums">
              <dt className="font-sans text-slate-400">This scene</dt><dd>{clock(now - sceneSince)} / {scene.minutes ? clock(scene.minutes * MINUTE) : "open"}</dd>
              <dt className="font-sans text-slate-400">Whole talk</dt><dd>{clock(elapsed)} / {clock(PLANNED_TOTAL)}</dd>
            </dl>
            {(running || elapsed > 0) && <p className={`mt-3 font-semibold ${pace.tone}`}>{pace.text}</p>}
          </section>

          <div className="grid grid-cols-2 gap-3">
            <button type="button" onClick={() => step(prev)} className={`${button} bg-white/[0.04] text-slate-200 ring-white/15 hover:bg-white/10`}>
              <ChevronLeft className="size-5" aria-hidden />Previous
            </button>
            <button type="button" onClick={() => step(next)} className={`${button} bg-white text-slate-950 ring-white hover:bg-rose-100`}>
              Next<ChevronRight className="size-5" aria-hidden />
            </button>
          </div>
          <button type="button" onClick={toggleBlank} className={`${button} w-full ${blank ? "bg-amber-300 text-slate-950 ring-amber-300" : "bg-white/[0.04] text-slate-200 ring-white/15 hover:bg-white/10"}`}>
            <EyeOff className="size-5" aria-hidden />{blank ? "Show the screen again" : "Blank the screen"}
          </button>
          <p className="text-sm leading-relaxed text-slate-400">Keys: Page Down, Right or Space for the next click; Page Up or Left to go back; B to blank the screen.</p>
        </aside>
      </main>

      <nav aria-label="All scenes" className="grid grid-cols-4 gap-2 border-t border-white/10 px-6 py-3 sm:grid-cols-6 lg:grid-cols-12">
        {SCENES.map((s, i) => (
          <button key={s.title} type="button" aria-label={`Go to scene ${i + 1}: ${s.title}`} aria-current={i === pos.scene ? "step" : undefined}
            onClick={() => go({ scene: i, beat: 0 })}
            className={`min-w-0 rounded-lg px-2.5 py-1.5 text-left ring-1 transition ${i === pos.scene ? "bg-rose-500/15 ring-rose-300/50" : "ring-white/10 hover:bg-white/5"}`}>
            <span className="block font-mono text-xs text-slate-400">{i + 1} · {s.speaker}</span>
            <span className="block truncate text-sm text-slate-200">{s.title}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
