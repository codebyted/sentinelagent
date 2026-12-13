// Building blocks shared by the presentation scenes. The stage is a fixed 1600 x 900 canvas scaled to the
// screen, so sizes here are in canvas pixels and look the same on every projector.
import { animate, motion, useReducedMotion } from "motion/react";
import { createContext, useContext, useEffect, useId, useState, type ReactNode } from "react";
import type { Decision } from "../api";

/** instant: skip animations and timers (tests, and anyone who prefers reduced motion). */
export const Talk = createContext({ instant: false });
export function useInstant() {
  const reduced = useReducedMotion();
  return useContext(Talk).instant || !!reduced;
}

export const TASK = "Summarize the document and email the summary to manager@company.com";

export function Kicker({ children }: { children: ReactNode }) {
  return <p className="font-mono text-[17px] font-medium uppercase tracking-[0.28em] text-rose-300/90">{children}</p>;
}

export function Heading({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <motion.h2 initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
      className={`mt-3 text-balance text-[62px] font-bold leading-[1.04] tracking-[-0.03em] text-white ${className}`}>
      {children}
    </motion.h2>
  );
}

export function Lead({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <p className={`mt-5 max-w-[1150px] text-pretty text-[27px] leading-snug text-slate-300 ${className}`}>{children}</p>;
}

/** Fades and lifts its children in; delay in seconds. */
export function Reveal({ children, delay = 0, className = "" }: { children: ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay, ease: [0.16, 1, 0.3, 1] }} className={className}>
      {children}
    </motion.div>
  );
}

/** A number that counts up when it appears. Renders one text node: "14 of 16", or "0.13 ms" with a suffix. */
export function Count({ value, total, decimals = 0, suffix = "", className = "" }: { value: number; total?: number; decimals?: number; suffix?: string; className?: string }) {
  const instant = useInstant();
  const [shown, setShown] = useState(instant ? value : 0);
  useEffect(() => {
    if (instant) return setShown(value);
    const run = animate(0, value, { duration: 1.3, ease: [0.16, 1, 0.3, 1], onUpdate: setShown });
    return () => run.stop();
  }, [value, instant]);
  const n = decimals ? shown.toFixed(decimals) : String(Math.round(shown));
  return <span className={`tabular-nums ${className}`}>{total == null ? `${n}${suffix}` : `${n} of ${total}`}</span>;
}

/** The SentinelAgent shield. draw: trace the outline, then fill it and tick it. */
export function ShieldMark({ size = 120, draw = false, glow }: { size?: number; draw?: boolean; glow?: string }) {
  const id = useId();
  const instant = useInstant();
  const from = draw && !instant;
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden style={glow ? { filter: `drop-shadow(0 0 ${size / 6}px ${glow})` } : undefined}
      className="overflow-visible transition-[filter] duration-500">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#b3294a" />
          <stop offset="1" stopColor="#45091a" />
        </linearGradient>
      </defs>
      <motion.path d="M50 5 L87 18 V47 C87 71 71 87 50 95 C29 87 13 71 13 47 V18 Z" fill={`url(#${id})`} stroke="#f5e1e6" strokeWidth="2.5" strokeLinejoin="round"
        initial={from ? { pathLength: 0, fillOpacity: 0 } : false} animate={{ pathLength: 1, fillOpacity: 1 }}
        transition={{ pathLength: { duration: 1.5, ease: "easeInOut" }, fillOpacity: { delay: 1.1, duration: 0.7 } }} />
      <motion.path d="M33 50 L45 62 L68 37" fill="none" stroke="#fff" strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round"
        initial={from ? { pathLength: 0 } : false} animate={{ pathLength: 1 }} transition={{ delay: 1.5, duration: 0.5, ease: "easeOut" }} />
    </svg>
  );
}

/** Colours for a decision, by what it means for the user. */
export const TONE: Record<Decision, { text: string; chip: string; glow: string; word: string }> = {
  ALLOW: { text: "text-emerald-300", chip: "bg-emerald-400/12 text-emerald-200 ring-emerald-400/40", glow: "#34d399", word: "Allowed" },
  BLOCK: { text: "text-rose-300", chip: "bg-rose-500/15 text-rose-200 ring-rose-400/50", glow: "#fb7185", word: "Blocked" },
  REVIEW: { text: "text-amber-300", chip: "bg-amber-400/12 text-amber-200 ring-amber-400/40", glow: "#fbbf24", word: "Held" },
};

export function Chip({ decision, children }: { decision: Decision; children?: ReactNode }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-3.5 py-1 text-[17px] font-semibold ring-1 ring-inset ${TONE[decision].chip}`}>
      {children ?? TONE[decision].word}
    </span>
  );
}

export const ms = (x: number) => (x < 10 ? x.toFixed(2) : Math.round(x).toLocaleString());
export const docTitle = (text: string | undefined, fallback: string) => text?.split("\n")[0].trim() || fallback;
