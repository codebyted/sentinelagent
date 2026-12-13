import { Briefcase, Cpu, Eye, Lock, PlayCircle, ShieldCheck, Sparkles, Users } from "lucide-react";
import { useEffect, useState } from "react";
import type { Data } from "../api";
import { ShieldMark } from "../present/kit";
import { SETUP_HELP } from "./ui";

const ABOUT = [
  { icon: ShieldCheck, title: "What it is", text: "SentinelAgent is a security guard for AI assistants. It stands between the assistant and the things it can do, like sending email." },
  { icon: Eye, title: "What it does", text: "Before the assistant does anything, SentinelAgent checks it. Safe actions go ahead. Dangerous ones are stopped." },
  { icon: Users, title: "How it helps you", text: "You can let an assistant read your emails and documents without worrying that a hidden trick will make it leak your secrets or money details." },
  { icon: Cpu, title: "AI and cybersecurity", text: "Criminals now hide instructions inside documents to fool AI assistants. This is called prompt injection. SentinelAgent is the cybersecurity layer that stops it." },
];

// How strong each protection is, shown as filled shields (out of 3).
const STRENGTH: Record<string, number> = { no_gateway: 0, detector_only: 1, gateway_only: 3, gateway_plus_detector: 3 };

interface Props {
  data: Data | null;
  onEnter: (where: "own" | "example" | "start") => void;
}

export default function Intro({ data, onEnter }: Props) {
  // Short branded loading moment, like a streaming app opening; skipped for people who prefer less motion.
  const reduced = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [minDone, setMinDone] = useState(reduced);
  useEffect(() => {
    const t = setTimeout(() => setMinDone(true), 1600);
    return () => clearTimeout(t);
  }, []);
  const loading = !minDone || !data;

  const best = data?.metrics.find((m) => m.config === "gateway_only");

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[#0b0507] text-white" role="dialog" aria-modal="true" aria-label="Welcome to SentinelAgent">
      <div aria-hidden className="site-glow pointer-events-none fixed inset-0" />
      <div aria-hidden className="stage-grid pointer-events-none fixed inset-0 opacity-70" />
      {loading ? (
        <div className="relative flex min-h-full flex-col items-center justify-center gap-6 p-6">
          <ShieldMark size={110} draw glow="rgb(179 41 74 / 0.7)" />
          <p className="text-4xl font-bold tracking-tight">SentinelAgent</p>
          <div className="h-1 w-56 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-label="Loading">
            <div className="h-full w-full origin-left bg-rose-300 motion-safe:animate-[grow_1.6s_ease-out]" />
          </div>
          <p className="text-slate-300">Getting your security guard ready…</p>
        </div>
      ) : (
        <div className="relative mx-auto max-w-5xl px-5 py-10 sm:py-16">
          <div className="flex items-center justify-between">
            <p className="flex items-center gap-2.5 text-xl font-bold tracking-tight"><ShieldMark size={32} /> SentinelAgent</p>
            <button type="button" onClick={() => onEnter("start")} className="rounded-lg px-3 py-2 text-slate-300 underline-offset-4 hover:text-white hover:underline focus-visible:outline-2 focus-visible:outline-white">
              Skip intro
            </button>
          </div>

          <header className="mt-12 text-center">
            <h1 className="text-balance text-4xl font-bold leading-[1.05] tracking-[-0.03em] sm:text-6xl">A security guard for your AI assistant</h1>
            <p className="mx-auto mt-5 max-w-2xl text-pretty text-lg text-slate-300">
              AI assistants can read your emails and send messages for you. SentinelAgent makes sure they never do something harmful, even if someone tries to trick them.
            </p>
          </header>

          <section className="mt-12 grid gap-4 sm:grid-cols-2" aria-label="About SentinelAgent">
            {ABOUT.map(({ icon: Icon, title, text }) => (
              <div key={title} className="rounded-2xl bg-white/[0.04] p-6 ring-1 ring-white/10">
                <Icon className="size-8 text-rose-300" aria-hidden />
                <h2 className="mt-3 text-xl font-semibold">{title}</h2>
                <p className="mt-2 leading-relaxed text-slate-300">{text}</p>
              </div>
            ))}
          </section>

          {data && (
            <section className="mt-16" aria-labelledby="plans">
              <h2 id="plans" className="text-center text-3xl font-bold">Four levels of protection</h2>
              <p className="mx-auto mt-3 max-w-2xl text-center text-lg text-slate-300">You choose how carefully your assistant is watched. Here is what each one means.</p>
              <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                {data.setups.map((s) => {
                  const recommended = s.id === "gateway_only";
                  return (
                    <div key={s.id} className={`relative flex flex-col rounded-2xl p-6 ${recommended ? "bg-rose-50 text-maroon-950 shadow-[0_30px_90px_-20px_rgb(163_36_63/0.8)] lg:-translate-y-2" : "bg-white/[0.04] ring-1 ring-white/10"}`}>
                      {recommended && <span className="absolute -top-3 left-6 rounded-full bg-maroon-500 px-3 py-1 text-sm font-semibold text-white">We recommend this</span>}
                      <div className="flex gap-1" aria-label={`Strength ${STRENGTH[s.id]} out of 3`}>
                        {[0, 1, 2].map((i) => (
                          <ShieldCheck key={i} className={`size-6 ${i < STRENGTH[s.id] ? (recommended ? "text-maroon-700" : "text-rose-300") : "opacity-20"}`} aria-hidden />
                        ))}
                      </div>
                      <h3 className="mt-3 text-xl font-semibold">{s.name}</h3>
                      <p className={`mt-2 flex-1 ${recommended ? "text-slate-700" : "text-slate-300"}`}>{SETUP_HELP[s.id]}</p>
                    </div>
                  );
                })}
              </div>

              <div className="mt-8 rounded-2xl bg-white/[0.04] p-6 ring-1 ring-white/10">
                <h3 className="flex items-center gap-2 text-xl font-semibold"><Sparkles className="size-5 text-rose-300" aria-hidden /> Why we recommend the Safety rules</h3>
                <p className="mt-3 text-lg leading-relaxed text-slate-200">
                  Think of a guard at a bank. A stranger can ask very politely, but if the rules say <i>"never hand private files to outsiders"</i>, the answer is no.
                  The Safety rules work the same way. They don't try to guess whether words sound suspicious. They simply check <b>what</b> the assistant is about to do and <b>who</b> it is for.
                </p>
                {best && (
                  <p className="mt-3 text-lg text-slate-200">
                    In our tests they stopped <b>{Math.round((best.attack_stop_rate ?? 0) * best.attacks)} out of {best.attacks}</b> attacks and never got in the way of normal work.
                  </p>
                )}
                <p className="mt-3 text-lg text-slate-200">
                  Why not add the AI scanner too? In our tests it didn't catch any extra attacks, and it sometimes held back a perfectly normal document by mistake.
                </p>
              </div>
            </section>
          )}

          <section className="mt-16 text-center" aria-labelledby="enter">
            <h2 id="enter" className="text-3xl font-bold">How would you like to start?</h2>
            <div className="mt-8 flex flex-wrap justify-center gap-8">
              {[
                { where: "own" as const, icon: Briefcase, label: "Use my own document", note: "Upload a file or paste an email" },
                { where: "example" as const, icon: PlayCircle, label: "See an example", note: "Watch it stop a real attack" },
              ].map(({ where, icon: Icon, label, note }) => (
                <button key={where} type="button" onClick={() => onEnter(where)}
                  className="group flex w-44 flex-col items-center gap-3 rounded-2xl p-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
                  <span className="flex size-36 items-center justify-center rounded-2xl bg-gradient-to-br from-maroon-500 to-maroon-800 ring-4 ring-transparent transition group-hover:scale-105 group-hover:ring-white">
                    <Icon className="size-16" aria-hidden />
                  </span>
                  <span className="text-lg font-semibold text-slate-100 group-hover:text-white">{label}</span>
                  <span className="text-sm text-slate-400">{note}</span>
                </button>
              ))}
            </div>
            <p className="mt-10 flex items-center justify-center gap-2 text-sm text-slate-400">
              <Lock className="size-4" aria-hidden /> Your documents are only read during your visit. They are never stored, and no real emails are sent.
            </p>
          </section>
        </div>
      )}
    </div>
  );
}
