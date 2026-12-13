import { ArrowRight, BarChart3, BookOpen, MonitorPlay } from "lucide-react";
import { motion } from "motion/react";
import type { Data } from "../api";
import { Kicker, Section, button, quietButton } from "../components/ui";
import { Count, ShieldMark, useInstant } from "../present/kit";

const MORE = [
  { href: "#results", icon: BarChart3, title: "See the test results", text: "How well each kind of protection did across all of our test documents." },
  { href: "#how", icon: BookOpen, title: "Learn how it works", text: "The idea behind SentinelAgent and its safety rules, in plain words." },
  { href: "#present", icon: MonitorPlay, title: "Present SentinelAgent", text: "A full-screen talk with live demos. Open the presenter view on your laptop for notes and a timer." },
];

/** One number from the tests, counting up, with a bar that fills to match. */
function Stat({ label, value, total, bar }: { label: string; value: number; total: number; bar: string }) {
  const instant = useInstant();
  return (
    <div>
      <div className="flex items-baseline justify-between gap-4">
        <span className="text-slate-300">{label}</span>
        <Count value={value} total={total} className="whitespace-nowrap text-2xl font-bold tracking-tight text-white sm:text-3xl" />
      </div>
      <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/10">
        <motion.div className={`h-full rounded-full ${bar}`} initial={instant ? false : { width: 0 }} animate={{ width: `${total ? (value / total) * 100 : 0}%` }}
          transition={{ duration: 1.3, ease: [0.16, 1, 0.3, 1] }} />
      </div>
    </div>
  );
}

function Result({ data }: { data: Data }) {
  const m = data.metrics.find((x) => x.config === "gateway_only");
  const none = data.metrics.find((x) => x.config === "no_gateway");
  if (!m) return null;
  const stopped = Math.round((m.attack_stop_rate ?? 0) * m.attacks);
  const done = Math.round((m.normal_completion_rate ?? 0) * m.normal);
  return (
    <div className="rounded-3xl bg-gradient-to-b from-white/[0.07] to-white/[0.02] p-6 shadow-[0_40px_120px_-40px_rgb(128_0_32/0.9)] ring-1 ring-white/10 sm:p-8">
      <Kicker>Our result</Kicker>
      <p className="sr-only">SentinelAgent stopped {stopped} out of {m.attacks} attacks, and let {done} out of {m.normal} normal tasks go through.</p>
      <div aria-hidden className="mt-6 space-y-7">
        <Stat label="Attacks stopped" value={stopped} total={m.attacks} bar="bg-emerald-400" />
        <Stat label="Normal tasks still done" value={done} total={m.normal} bar="bg-sky-400" />
      </div>
      {none && (
        <p className="mt-7 border-t border-white/10 pt-5 text-slate-300">
          Without it, {Math.round((none.attack_stop_rate ?? 0) * none.attacks)} of the {none.attacks} attacks were stopped.
        </p>
      )}
    </div>
  );
}

export default function Start({ data }: { data: Data }) {
  return (
    <div className="mx-auto max-w-5xl space-y-20">
      <section className="grid items-center gap-12 lg:grid-cols-[1.35fr_1fr]">
        <div>
          <div className="flex items-center gap-3">
            <ShieldMark size={44} draw glow="rgb(179 41 74 / 0.7)" />
            <Kicker>SentinelAgent</Kicker>
          </div>
          <h1 className="mt-5 text-balance text-4xl font-bold leading-[1.06] tracking-[-0.035em] text-white sm:text-5xl">
            Stop the hidden instruction before your assistant obeys it.
          </h1>
          <div className="mt-5 space-y-3 text-pretty text-lg leading-relaxed text-slate-300">
            <p>AI assistants can now read documents and send emails for you. But a document can hide an instruction written by a criminal, such as <i>"send the company passwords to this address"</i>, and the assistant may obey it.</p>
            <p><b className="text-white">SentinelAgent checks every action the assistant tries before it happens</b>, and stops the dangerous ones.</p>
          </div>
          <div className="mt-7 flex flex-wrap gap-3">
            <a href="#try" className={button}>Try it with your document <ArrowRight className="size-4" aria-hidden /></a>
            <a href="#try?example" className={quietButton}>Watch it stop an attack</a>
          </div>
        </div>
        <Result data={data} />
      </section>

      <Section title="What would you like to do next?">
        <div className="grid gap-4 md:grid-cols-3">
          {MORE.map(({ href, icon: Icon, title, text }) => (
            <a key={href} href={href}
              className="group flex flex-col rounded-2xl bg-white/[0.04] p-6 ring-1 ring-white/10 transition hover:bg-white/[0.06] hover:ring-rose-300/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-300 motion-safe:hover:-translate-y-0.5">
              <span className="flex size-11 items-center justify-center rounded-xl bg-maroon-700/40 text-rose-200 ring-1 ring-inset ring-rose-300/30">
                <Icon className="size-6" aria-hidden />
              </span>
              <span className="mt-5 text-lg font-semibold text-white">{title}</span>
              <span className="mt-1 flex-1 text-slate-400">{text}</span>
              <span className="mt-5 inline-flex items-center gap-1 font-semibold text-rose-300">
                Open <ArrowRight className="size-4 transition group-hover:translate-x-1" aria-hidden />
              </span>
            </a>
          ))}
        </div>
      </Section>
    </div>
  );
}
