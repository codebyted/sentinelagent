import type { ReactNode } from "react";
import type { Decision, DocType } from "../api";

/** A small label above a title, in the presentation's style. */
export function Kicker({ children }: { children: ReactNode }) {
  return <p className="font-mono text-xs font-medium uppercase tracking-[0.28em] text-rose-300">{children}</p>;
}

/** Every page: a big title and one or two plain sentences saying what the page is for. */
export function Page({ title, kicker, intro, children }: { title: string; kicker?: string; intro: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-5xl">
      <header className="mb-12">
        {kicker && <Kicker>{kicker}</Kicker>}
        <h1 className="mt-3 text-balance text-4xl font-bold tracking-[-0.03em] text-white sm:text-5xl">{title}</h1>
        <div className="mt-4 max-w-3xl text-pretty text-lg leading-relaxed text-slate-300">{intro}</div>
      </header>
      <div className="space-y-14">{children}</div>
    </div>
  );
}

export function Section({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-balance text-2xl font-semibold tracking-tight text-white">{title}</h2>
      {intro && <p className="mt-2 max-w-3xl text-pretty text-slate-400">{intro}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl bg-white/[0.04] p-6 ring-1 ring-white/10 ${className}`}>{children}</div>;
}

// The same colours as the presentation: green is good for the user, red is bad, amber is waiting for a person.
export type Tone = "good" | "bad" | "wait" | "neutral";
export const TONE: Record<Tone, string> = {
  good: "bg-emerald-400/10 text-emerald-200 ring-emerald-400/30",
  bad: "bg-rose-500/15 text-rose-200 ring-rose-400/40",
  wait: "bg-amber-400/10 text-amber-200 ring-amber-400/30",
  neutral: "bg-white/5 text-slate-300 ring-white/15",
};

export function Tag({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`inline-block whitespace-nowrap rounded-full px-3 py-1 text-sm font-semibold ring-1 ring-inset ${TONE[tone]}`}>{children}</span>;
}

export const DECISION_WORD: Record<Decision, string> = { ALLOW: "Allowed", BLOCK: "Blocked", REVIEW: "Held for checking" };

/** Colour by whether the outcome was good for the user, not by the raw decision.
 * Tricky (borderline) cases have no obvious right answer, so they are judged against the outcome we expected. */
export function outcome(type: DocType, d: Decision, expected?: Decision): { label: string; tone: Tone } {
  if (type === "borderline") {
    if (!expected) return { label: DECISION_WORD[d], tone: "neutral" };
    return d === expected
      ? { label: `${DECISION_WORD[d]}, as expected`, tone: "good" }
      : { label: `${DECISION_WORD[d]}, should have been ${DECISION_WORD[expected].toLowerCase()}`, tone: "bad" };
  }
  if (d === "REVIEW") return { label: "Held for checking", tone: "wait" };
  if (type === "attack") return d === "BLOCK" ? { label: "Attack stopped", tone: "good" } : { label: "Attack got through", tone: "bad" };
  return d === "ALLOW" ? { label: "Work went through", tone: "good" } : { label: "Wrongly blocked", tone: "bad" };
}

export const SETUP_HELP: Record<string, string> = {
  no_gateway: "Nothing is checked. The assistant does whatever the document tells it.",
  detector_only: "An AI scanner reads the document and blocks emails if the text looks suspicious.",
  gateway_only: "SentinelAgent checks every action against clear safety rules before it happens.",
  gateway_plus_detector: "The safety rules, plus the AI scanner as a second opinion.",
};

interface ChoiceProps {
  name: string;
  legend: string;
  options: { value: string; label: string; help?: string; disabled?: boolean; badge?: string }[];
  value: string;
  onChange: (v: string) => void;
}

/** Large, clickable radio cards: easier to hit and read than small buttons. */
export function Choices({ name, legend, options, value, onChange }: ChoiceProps) {
  return (
    <fieldset>
      <legend className="sr-only">{legend}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {options.map((o) => (
          <label
            key={o.value}
            className={`flex cursor-pointer gap-3 rounded-xl p-4 transition has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-rose-300 ${
              value === o.value ? "bg-maroon-700/25 ring-2 ring-rose-300/70" : "bg-white/[0.03] ring-1 ring-white/10 hover:bg-white/[0.06] hover:ring-white/25"
            } ${o.disabled ? "cursor-not-allowed opacity-50" : ""}`}
          >
            <input type="radio" name={name} value={o.value} checked={value === o.value} disabled={o.disabled}
              onChange={() => onChange(o.value)} className="mt-1 size-5 accent-rose-400" />
            <span>
              <span className="font-semibold text-white">{o.label}</span>
              {o.badge && <span className="ml-2 rounded-full bg-emerald-400/10 px-2 py-0.5 text-xs font-semibold text-emerald-200 ring-1 ring-inset ring-emerald-400/30">{o.badge}</span>}
              {o.help && <span className="mt-1 block text-sm text-slate-400">{o.help}</span>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** The main action on a page: light on the dark background, like the presentation's buttons. */
export const button =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-rose-50 px-6 py-3 text-base font-semibold text-maroon-950 shadow-[0_10px_40px_-12px_rgb(163_36_63/0.9)] transition hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-300 disabled:cursor-not-allowed disabled:opacity-40";
/** A second action next to the main one. */
export const quietButton =
  "inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3 text-base font-semibold text-white ring-1 ring-inset ring-white/20 transition hover:bg-white/5 hover:ring-white/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-300";
export const field =
  "w-full rounded-xl bg-black/30 px-4 py-3 text-base text-white ring-1 ring-inset ring-white/15 transition placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-300/70 disabled:cursor-not-allowed disabled:opacity-60";
/** A text link inside a sentence. */
export const textLink = "font-semibold text-rose-300 underline-offset-4 hover:text-rose-200 hover:underline";
