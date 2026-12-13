// Live runs of the real agent and gateway for the talk. Each run is kept for the rest of the talk, so going
// back to a scene shows the same result instead of running it again (press "Run it again" for a fresh run).
import { createContext, useCallback, useContext, useEffect, useReducer, useRef, useState } from "react";
import { runAgent, type RunResult } from "../api";

export interface RunBody { config: string; task: string; doc_id?: string; text?: string; name?: string }
export interface RunState { status: "idle" | "running" | "done" | "error"; result?: RunResult; error?: string; done?: Promise<void> }
export type Run = RunState & { rerun: () => void };

/** What one stage window remembers while the talk runs: live runs, and what a scene must keep when the speaker
 * moves away and comes back. */
export const Memory = createContext<Map<string, unknown> | null>(null);
const IDLE: RunState = { status: "idle" };

/** Runs body on the server the first time key is seen (body null: not yet), then keeps the result. */
export function useRun(key: string, body: RunBody | null): Run {
  const memory = useContext(Memory)!;
  const [, bump] = useReducer((n: number) => n + 1, 0);
  const bodyRef = useRef(body);
  bodyRef.current = body;
  const id = `run:${key}`;

  const start = useCallback(() => {
    const b = bodyRef.current;
    if (!b) return;
    const entry: RunState = { status: "running" };
    // A run that was replaced by "Run it again" while it was still going must not overwrite the newer one.
    const settle = (next: RunState) => { if (memory.get(id) === entry) memory.set(id, next); };
    entry.done = runAgent(b).then((result) => settle({ status: "done", result }), (e: Error) => settle({ status: "error", error: e.message }));
    memory.set(id, entry);
    bump();
    entry.done.then(bump);
  }, [id, memory]);

  useEffect(() => {
    const known = memory.get(id) as RunState | undefined;
    if (!known) start();
    else known.done?.then(bump); // still running from an earlier visit to this scene
  }, [id, memory, start]);

  return { ...((memory.get(id) as RunState | undefined) ?? IDLE), rerun: start };
}

/** Like useState, but the value outlives the scene, so coming back to it shows what was there. */
export function useKept<T>(key: string, initial: T): [T, (v: T) => void] {
  const memory = useContext(Memory)!;
  const id = `kept:${key}`;
  const [value, setValue] = useState<T>(() => (memory.has(id) ? (memory.get(id) as T) : initial));
  const set = useCallback((v: T) => { memory.set(id, v); setValue(v); }, [id, memory]);
  return [value, set];
}
