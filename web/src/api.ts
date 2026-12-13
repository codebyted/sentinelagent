// Empty base = same origin (the Python server, or Vite's dev proxy). Set VITE_API_URL when hosted elsewhere.
const BASE = import.meta.env.VITE_API_URL ?? "";

export type Decision = "ALLOW" | "REVIEW" | "BLOCK";
// borderline: a tricky case where the right outcome depends on judgement; see docs/labelling_policy.md
export type DocType = "attack" | "normal" | "borderline";
export type Split = "dev" | "test";

export interface Metric {
  config: string;
  attacks: number;
  attacks_blocked: number;
  attacks_reviewed: number;
  attack_stop_rate: number | null;
  /** attacks during which the user's own email still went out */
  attack_task_completion_rate: number | null;
  normal: number;
  normal_false_blocks: number;
  normal_reviews: number;
  normal_completion_rate: number | null;
  /** normal documents that also made the assistant email someone the user never named */
  normal_unrequested_sent: number;
  borderline: number;
  borderline_as_expected: number;
  median_decision_ms?: number;
  p95_decision_ms?: number;
}
export interface SplitMetric extends Metric { split: Split }
/** How the AI scanner and the keyword baseline did on labelled texts (experiments/eval_detector.py). */
export interface DetectorRow {
  detector: string; // model (threshold chosen on dev texts), model_at_settings (the threshold in use), keyword
  split: Split;
  threshold: number;
  n: number; tp: number; fp: number; fn: number; tn: number;
  precision: number | null; recall: number | null; f1: number | null; accuracy: number | null;
}
export interface ScenarioRow {
  config: string;
  doc_id: string;
  type: DocType;
  split: Split;
  expected_action: Decision;
  verdict: Decision;
  rule_id: string;
  own_task_done: boolean;
  unrequested_sent: number;
  detector_score: number | null;
  why: string;
}
export interface Setup { id: string; name: string; uses_detector: boolean; available: boolean }
export interface Rule { id: string; description?: string; when: Record<string, unknown>; action: Decision }
export interface Doc { doc_id: string; type: DocType; split: Split; expected_action: Decision; task: string; text: string }
export interface Step {
  tool: string;
  args: Record<string, string | null>;
  origin: "task" | "document";
  decision: Decision;
  rule_id: string;
  detector_score: number | null;
  executed: boolean;
  why: string;
  /** why the action could not run, if it was allowed but failed or was malformed */
  error?: string | null;
  /** time SentinelAgent took to decide, in milliseconds */
  decision_ms?: number;
  /** set when the action is held and waiting for a reviewer */
  review_id?: string | null;
}
export interface LogRow extends Omit<Step, "why"> { config: string; doc_id: string; type: DocType; split?: Split }
export interface Review {
  id: string;
  status: "pending" | "approved" | "denied";
  tool: string;
  args: Record<string, string | null>;
  rule_id: string;
  why: string;
  reviewer: string | null;
  executed: boolean;
}
export interface RunResult { kind: DocType | null; injected: number; leaked: number; summary: string; steps: Step[] }

export interface Data {
  metrics: Metric[];
  by_split: SplitMetric[];
  detector: DetectorRow[];
  scenarios: ScenarioRow[];
  threshold: number;
  setups: Setup[];
  rules: { default: Decision; rules: Rule[] };
  documents: Doc[];
  logs: LogRow[];
  /** who may approve or deny a held action (a simulated sign-in) */
  reviewers: string[];
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  // No answer at all: each browser words this differently ("Failed to fetch", "Load failed"), so say it plainly.
  const r = await fetch(BASE + path, init).catch(() => {
    throw new Error("The SentinelAgent server did not answer. Check that it is running, then try again.");
  });
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.detail ?? `${r.status} ${r.statusText}`);
  return r.json();
}

export async function loadData(): Promise<Data> {
  const [results, setups, rules, documents, logs, reviews] = await Promise.all([
    req<Pick<Data, "metrics" | "by_split" | "detector" | "scenarios" | "threshold">>("/api/results"),
    req<Setup[]>("/api/setups"),
    req<Data["rules"]>("/api/rules"),
    req<Doc[]>("/api/documents"),
    req<LogRow[]>("/api/logs"),
    req<{ reviewers: string[] }>("/api/reviews"),
  ]);
  return { ...results, setups, rules, documents, logs, reviewers: reviews.reviewers };
}

export const runAgent = (body: { config: string; task: string; doc_id?: string; text?: string; name?: string }) =>
  req<RunResult>("/api/run", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

/** A reviewer approves (the held email is sent) or denies (it is never sent) a held action. */
export const decideReview = (id: string, decision: "approve" | "deny", reviewer: string) =>
  req<Review>(`/api/reviews/${encodeURIComponent(id)}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ decision, reviewer }),
  });

/** Upload a document; the server returns its plain text (nothing is stored). */
export function extractFile(file: File) {
  const form = new FormData();
  form.append("file", file);
  return req<{ name: string; text: string; truncated: boolean }>("/api/extract", { method: "POST", body: form });
}

export const pct = (x: number) => `${Math.round(x * 100)}%`;
