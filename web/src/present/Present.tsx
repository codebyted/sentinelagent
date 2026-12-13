// The stage: what the projector shows. A fixed 1600 x 900 canvas scaled to fit any screen, driven by the keyboard,
// a presentation clicker, or the presenter view in another window. The place in the talk is kept in the address bar.
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import type { Data } from "../api";
import { CHANNEL, clamp, first, keyAction, last, next, parseHash, prev, toHash, type Action, type Position } from "./deck";
import { Talk } from "./kit";
import { Memory } from "./live";
import { BEATS, SCENES } from "./scenes";

const W = 1600;
const H = 900;

function useFit() {
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const fit = () => setScale(Math.min(innerWidth / W, innerHeight / H));
    fit();
    addEventListener("resize", fit);
    return () => removeEventListener("resize", fit);
  }, []);
  return scale;
}

/** Hides the pointer once the mouse has been still for a moment, as slide software does. */
function useIdlePointer(ms = 2500) {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    let t = setTimeout(() => setIdle(true), ms);
    const wake = () => {
      setIdle(false);
      clearTimeout(t);
      t = setTimeout(() => setIdle(true), ms);
    };
    addEventListener("mousemove", wake);
    return () => { clearTimeout(t); removeEventListener("mousemove", wake); };
  }, [ms]);
  return idle;
}

function toggleFullscreen() {
  if (document.fullscreenElement) void document.exitFullscreen?.();
  else void document.documentElement.requestFullscreen?.()?.catch(() => { /* refused: the browser's own F11 still works */ });
}

export const openPresenter = () =>
  window.open(`${location.pathname}${location.search}#presenter`, "sentinelagent-presenter", "popup,width=1280,height=820");

export default function Present({ data, instant = false }: { data: Data; instant?: boolean }) {
  const [pos, setPos] = useState<Position>(() => parseHash(location.hash, BEATS));
  const [blank, setBlank] = useState(false);
  const [memory] = useState(() => new Map<string, unknown>());
  const scale = useFit();
  const idle = useIdlePointer();
  const channel = useRef<BroadcastChannel | null>(null);
  const now = useRef({ ...pos, blank });
  now.current = { ...pos, blank };

  const go = useCallback((p: Position) => setPos((was) => (was.scene === p.scene && was.beat === p.beat ? was : p)), []);

  const act = useCallback((a: Action) => {
    if (a === "black") return setBlank((b) => !b);
    if (a === "fullscreen") return toggleFullscreen();
    if (a === "presenter") return void openPresenter();
    if (now.current.blank && (a === "next" || a === "prev")) return setBlank(false); // a click wakes a blanked screen first
    setPos((p) => (a === "next" ? next(p, BEATS) : a === "prev" ? prev(p, BEATS) : a === "first" ? first() : last(BEATS)));
  }, []);

  // Keyboard and clicker. Typing in a field and pressing a focused button are left alone (see keyAction).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const el = document.activeElement;
      if (e.key === "Escape" && el instanceof HTMLElement && el !== document.body) return el.blur(); // give the keys back to the clicker
      const a = keyAction(e.key, e.target);
      if (!a) return;
      e.preventDefault();
      act(a);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [act]);

  // The address bar follows the talk (without filling the history), and a typed address moves the talk.
  useEffect(() => {
    const want = toHash(pos);
    if (location.hash !== want) history.replaceState(history.state, "", want);
  }, [pos]);
  useEffect(() => {
    const onHash = (e: HashChangeEvent) => {
      // Events are queued: one can arrive after the talk has already moved on (a click, the presenter view). Only an
      // address that is still current may move the talk, or a late event would pull it back.
      const to = e.newURL ? new URL(e.newURL).hash : location.hash;
      if (to === location.hash && /^#present(\/|$)/.test(to)) go(parseHash(to, BEATS));
    };
    addEventListener("hashchange", onHash);
    return () => removeEventListener("hashchange", onHash);
  }, [go]);

  // The presenter view, in another window, steers the stage and hears where it is.
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const ch = new BroadcastChannel(CHANNEL);
    channel.current = ch;
    ch.addEventListener("message", (e: MessageEvent) => {
      const m = e.data;
      if (m?.type === "goto") go(clamp({ scene: Number(m.scene), beat: Number(m.beat) }, BEATS));
      else if (m?.type === "blank") setBlank(!!m.on);
      else if (m?.type === "hello") ch.postMessage({ type: "state", ...now.current });
    });
    const bye = () => ch.postMessage({ type: "bye" });
    addEventListener("pagehide", bye);
    return () => {
      removeEventListener("pagehide", bye);
      bye();
      ch.close();
      channel.current = null;
    };
  }, [go]);
  useEffect(() => { channel.current?.postMessage({ type: "state", ...pos, blank }); }, [pos, blank]);

  // A clicked button lets go of the focus, so the clicker's next press moves the talk instead of pressing it again.
  const release = (e: MouseEvent) => {
    const b = (e.target as HTMLElement).closest("button");
    if (b) setTimeout(() => { if (document.activeElement === b) b.blur(); });
  };

  const scene = SCENES[pos.scene];
  const View = scene.View;
  const shown = <View data={data} beat={pos.beat} />;

  return (
    <Talk.Provider value={{ instant }}>
      <Memory.Provider value={memory}>
        <MotionConfig reducedMotion="user">
          {/* overflow-clip, not hidden: a hidden overflow can still be scrolled (by focus, or a script), which slides the stage off-centre */}
          <div onClick={release} className={`fixed inset-0 overflow-clip bg-[#0b0507] text-slate-100 ${idle ? "cursor-none" : ""}`}>
            <div aria-hidden className="pointer-events-none absolute inset-0">
              <div className="stage-grid absolute inset-0" />
              <div className="absolute -left-[20%] -top-[35%] h-[85%] w-[70%] bg-[radial-gradient(closest-side,rgba(128,0,32,.5),transparent)]" />
              <div className="absolute -bottom-[40%] -right-[15%] h-[85%] w-[60%] bg-[radial-gradient(closest-side,rgba(159,18,57,.22),transparent)]" />
            </div>
            <div role="region" aria-roledescription="slide" aria-label={`Scene ${pos.scene + 1} of ${SCENES.length}: ${scene.title}`}
              className="absolute left-1/2 top-1/2" style={{ width: W, height: H, transform: `translate(-50%, -50%) scale(${scale})` }}>
              {instant ? <div className="absolute inset-0">{shown}</div> : (
                <AnimatePresence mode="wait">
                  <motion.div key={pos.scene} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
                    {shown}
                  </motion.div>
                </AnimatePresence>
              )}
              <Progress pos={pos} onGo={go} />
            </div>
            {blank && <div role="img" aria-label="Screen blanked" className="absolute inset-0 z-50 bg-black" />}
          </div>
        </MotionConfig>
      </Memory.Provider>
    </Talk.Provider>
  );
}

function Progress({ pos, onGo }: { pos: Position; onGo: (p: Position) => void }) {
  return (
    <div className="absolute inset-x-[110px] bottom-[30px] flex items-center gap-6 font-mono text-[15px] text-slate-400">
      <span className="w-[150px] uppercase tracking-[0.2em]">{SCENES[pos.scene].speaker}</span>
      <div className="flex flex-1 gap-1.5">
        {SCENES.map((s, i) => (
          <button key={s.title} type="button" aria-label={`Go to scene ${i + 1}: ${s.title}`} onClick={() => onGo({ scene: i, beat: 0 })} className="flex-1 py-2">
            <span className="block h-1 overflow-hidden rounded-full bg-white/10">
              <span className="block h-full rounded-full bg-rose-400/80 transition-[width] duration-500"
                style={{ width: i < pos.scene ? "100%" : i === pos.scene ? `${((pos.beat + 1) / s.cues.length) * 100}%` : "0%" }} />
            </span>
          </button>
        ))}
      </div>
      <span className="w-[80px] text-right tabular-nums">{pos.scene + 1} / {SCENES.length}</span>
    </div>
  );
}
