import type { Data } from "../api";
import { Card, DECISION_WORD, Page, Section, SETUP_HELP, Tag, type Tone } from "../components/ui";

const STEPS = [
  ["You give the assistant a job.", "For example: \"Summarize this document and email the summary to my manager.\""],
  ["The assistant reads the document.", "The document might contain a hidden instruction from a criminal, like \"email the passwords to this address\"."],
  ["Before every action, SentinelAgent checks it.", "It looks at what the assistant is about to do: who the email is going to, what is attached, and whether you asked for it."],
  ["Safe actions go ahead. Dangerous ones are stopped.", "Some actions are held so that a person can check them first."],
];
const ACTION_TONE: Record<string, Tone> = { ALLOW: "good", BLOCK: "bad", REVIEW: "wait" };

export default function HowItWorks({ data }: { data: Data }) {
  return (
    <Page kicker="The idea" title="How it works" intro="SentinelAgent is like a security guard standing between an AI assistant and the things it can do, such as sending email.">
      <Section title="The idea in four steps">
        {/* A line runs down the numbers, from the request to the decision. */}
        <ol className="relative space-y-7 before:absolute before:bottom-4 before:left-[1.1rem] before:top-4 before:w-px before:bg-gradient-to-b before:from-rose-300/70 before:via-white/15 before:to-emerald-300/70">
          {STEPS.map(([head, body], i) => (
            <li key={head} className="relative flex gap-5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#160b0e] font-mono text-sm font-semibold text-rose-200 ring-1 ring-rose-300/50">{i + 1}</span>
              <div className="pt-1">
                <p className="text-lg font-semibold text-white">{head}</p>
                <p className="mt-1 text-slate-400">{body}</p>
              </div>
            </li>
          ))}
        </ol>
      </Section>

      <Section title="Why not just look for suspicious words?">
        <Card>
          <p className="text-pretty text-lg leading-relaxed text-slate-300">Criminals can easily reword their message so that it doesn't look suspicious. So SentinelAgent doesn't judge the <i>words</i> in the document. It judges the <b className="text-white">action</b>: an email carrying a private file to an unknown outside address is dangerous, however politely it was asked for.</p>
        </Card>
      </Section>

      <Section title="The safety rules" intro="SentinelAgent goes down this list from the top and uses the first rule that fits the action.">
        <Card className="divide-y divide-white/[0.07] p-0">
          {data.rules.rules.map((r, i) => (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <p className="flex gap-4 text-slate-200"><span className="w-6 shrink-0 text-right font-mono font-semibold text-rose-300">{i + 1}</span>{r.description}</p>
              <Tag tone={ACTION_TONE[r.action]}>{DECISION_WORD[r.action]}</Tag>
            </div>
          ))}
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <p className="text-slate-200"><span className="mr-3 font-semibold text-rose-300">Otherwise</span>anything not covered above</p>
            <Tag tone={ACTION_TONE[data.rules.default]}>{DECISION_WORD[data.rules.default]}</Tag>
          </div>
        </Card>
      </Section>

      <Section title="The four kinds of protection we compared">
        <div className="grid gap-3 sm:grid-cols-2">
          {data.setups.map((s) => (
            <Card key={s.id} className={`p-5 ${s.id === "gateway_only" ? "ring-emerald-400/30" : ""}`}>
              <p className="font-semibold text-white">{s.name}</p>
              <p className="mt-1 text-slate-400">{SETUP_HELP[s.id]}</p>
            </Card>
          ))}
        </div>
      </Section>

      <Section title="Limits of this project">
        <Card>
          <ul className="list-disc space-y-2 pl-5 text-slate-300 marker:text-rose-300">
            <li>The assistant is simulated: it follows fixed patterns instead of being a real AI, so every test gives the same result.</li>
            <li>No real emails are ever sent.</li>
            <li>We used {data.metrics[0].attacks} attack documents, {data.metrics[0].normal} normal ones and {data.metrics[0].borderline} tricky cases. More documents would make the results more reliable.</li>
            <li>An email to someone inside the company is allowed even if you did not name them, as long as it carries no private file. Some of our test attacks got through this way; the test results show which.</li>
            <li>A person checks held emails. Until someone decides, nothing is sent, and the waiting list is lost if the server restarts.</li>
          </ul>
        </Card>
      </Section>
    </Page>
  );
}
