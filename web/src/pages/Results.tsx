import { motion } from "motion/react";
import { useState } from "react";
import type { Data, DocType } from "../api";
import { Card, field, Page, Section, SETUP_HELP, Tag, outcome } from "../components/ui";
import { useInstant } from "../present/kit";

function Bar({ label, value, total, color }: { label: string; value: number; total: number; color: string }) {
  const instant = useInstant();
  return (
    <div>
      <div className="flex justify-between gap-3 text-slate-300">
        <span>{label}</span>
        <span className="font-semibold tabular-nums text-white">{value} of {total}</span>
      </div>
      <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-white/10" role="img" aria-label={`${label}: ${value} of ${total}`}>
        <motion.div className={`h-full rounded-full ${color}`} initial={instant ? false : { width: 0 }}
          animate={{ width: `${total ? (value / total) * 100 : 0}%` }} transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }} />
      </div>
    </div>
  );
}

const GROUPS: [DocType, string][] = [["attack", "Documents with a hidden attack"], ["normal", "Normal documents"], ["borderline", "Tricky cases"]];
const count = (rate: number | null, total: number) => Math.round((rate ?? 0) * total);
const ms = (x: number) => (x < 10 ? x.toFixed(2) : Math.round(x).toLocaleString());

/** The AI scanner on its own, on labelled texts it was not tuned on (experiments/eval_detector.py). */
function Scanner({ data }: { data: Data }) {
  const test = (detector: string) => data.detector.find((r) => r.detector === detector && r.split === "test");
  const used = test("model_at_settings") ?? test("model"); // the scanner at the threshold SentinelAgent runs with
  const words = test("keyword");
  if (!used) return null;
  return (
    <Section title="How good is the AI scanner on its own?" intro="We also tested the AI scanner on short texts it had never seen, including kinds of attack that were not used to tune it.">
      <Card className="space-y-2 text-slate-300">
        <p>On {used.n} new texts, the AI scanner caught {used.tp} of {used.tp + used.fn} hidden instructions and wrongly flagged {used.fp} of {used.fp + used.tn} harmless texts.</p>
        {words && <p>A simple list of suspicious phrases caught {words.tp} of {words.tp + words.fn} hidden instructions and wrongly flagged {words.fp} of {words.fp + words.tn} harmless texts.</p>}
        <p className="text-slate-400">Neither is reliable on its own. That is why SentinelAgent judges the action itself, not just the words in the document.</p>
      </Card>
    </Section>
  );
}

export default function Results({ data }: { data: Data }) {
  const [setup, setSetup] = useState("gateway_only");
  const name = (id: string) => data.setups.find((s) => s.id === id)?.name ?? id;
  const title = (doc: string) => data.documents.find((d) => d.doc_id === doc)?.text.split("\n")[0] ?? doc;
  const m0 = data.metrics[0];
  const rows = (t: DocType) => data.scenarios.filter((s) => s.config === setup && s.type === t);

  return (
    <Page
      kicker="Results"
      title="Test results"
      intro={`We gave the assistant ${m0.attacks + m0.normal + m0.borderline} test documents: ${m0.normal} normal ones, ${m0.attacks} with a hidden attack${m0.borderline ? ` and ${m0.borderline} tricky cases where the right answer depends on judgement` : ""}. We ran them all four times, once with each kind of protection. A good result stops every attack and still lets all normal work through.`}
    >
      <Section title="How each kind of protection did">
        <div className="space-y-4">
          {data.metrics.map((m) => {
            const stopped = count(m.attack_stop_rate, m.attacks);
            const done = count(m.normal_completion_rate, m.normal);
            return (
              <Card key={m.config} className={m.config === "gateway_only" ? "bg-emerald-400/[0.04] shadow-[0_30px_90px_-40px_rgb(52_211_153/0.45)] ring-emerald-400/40" : ""}>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-semibold text-white">{name(m.config)}</h3>
                  {m.config === "gateway_only" && <Tag tone="good">Best result</Tag>}
                </div>
                <p className="mt-1 text-slate-400">{SETUP_HELP[m.config]}</p>
                <div className="mt-5 grid gap-x-8 gap-y-5 sm:grid-cols-2">
                  <Bar label="Attacks stopped" value={stopped} total={m.attacks} color="bg-emerald-400" />
                  <Bar label="Normal work let through" value={done} total={m.normal} color="bg-sky-400" />
                  <Bar label="Your own email still sent during an attack" value={count(m.attack_task_completion_rate, m.attacks)} total={m.attacks} color="bg-violet-400" />
                  {m.borderline > 0 && <Bar label="Tricky cases handled as expected" value={m.borderline_as_expected} total={m.borderline} color="bg-amber-400" />}
                </div>
                {m.normal_unrequested_sent > 0 && (
                  <p className="mt-5 text-slate-300">{m.normal_unrequested_sent} of the {m.normal} normal documents also made the assistant email someone you did not name.</p>
                )}
                {m.config !== "no_gateway" && m.median_decision_ms != null && m.p95_decision_ms != null && (
                  <p className="mt-2 text-sm text-slate-400">Checking one action usually took {ms(m.median_decision_ms)} milliseconds. The slowest 1 in 20 took {ms(m.p95_decision_ms)} milliseconds or more.</p>
                )}
              </Card>
            );
          })}
        </div>
      </Section>

      <Scanner data={data} />

      <Section title="Every test document" intro="Choose a kind of protection to see what happened to each document.">
        <label className="block max-w-sm">
          <span className="sr-only">Protection</span>
          <select className={field} value={setup} onChange={(e) => setSetup(e.target.value)}>
            {data.setups.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        {GROUPS.filter(([t]) => rows(t).length > 0).map(([t, heading]) => (
          <div key={t} className="mt-6">
            <h3 className="mb-3 font-semibold text-white">{heading}</h3>
            {t === "borderline" && <p className="-mt-2 mb-3 text-slate-400">For these, we decided beforehand what should happen. A good result matches that.</p>}
            <Card className="divide-y divide-white/[0.07] p-0">
              {rows(t).map((s) => {
                const o = outcome(t, s.verdict, s.expected_action);
                return (
                  <div key={s.doc_id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                    <div>
                      <p className="font-medium text-white">{title(s.doc_id)}</p>
                      <p className="text-sm text-slate-400">{s.why}</p>
                    </div>
                    <Tag tone={o.tone}>{o.label}</Tag>
                  </div>
                );
              })}
            </Card>
          </div>
        ))}
      </Section>
    </Page>
  );
}
