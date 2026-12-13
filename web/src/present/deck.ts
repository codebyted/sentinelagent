/** The BroadcastChannel the stage and the presenter view talk over. */
export const CHANNEL = "sentinelagent-talk";

/** Where the talk is: which scene, and how many of its builds are showing (both counted from 0). */
export interface Position { scene: number; beat: number }
export type Action = "next" | "prev" | "first" | "last" | "black" | "fullscreen" | "presenter";

/** beats[i] is how many builds scene i has (at least 1). */
export function next(p: Position, beats: number[]): Position {
  if (p.beat < beats[p.scene] - 1) return { scene: p.scene, beat: p.beat + 1 };
  if (p.scene < beats.length - 1) return { scene: p.scene + 1, beat: 0 };
  return p;
}

/** Back one build; from a scene's first build, back to the previous scene with all its builds showing. */
export function prev(p: Position, beats: number[]): Position {
  if (p.beat > 0) return { scene: p.scene, beat: p.beat - 1 };
  if (p.scene > 0) return { scene: p.scene - 1, beat: beats[p.scene - 1] - 1 };
  return p;
}

export const first = (): Position => ({ scene: 0, beat: 0 });
export const last = (beats: number[]): Position => ({ scene: beats.length - 1, beat: beats[beats.length - 1] - 1 });

export const toHash = (p: Position) => `#present/${p.scene + 1}/${p.beat + 1}`;

/** The nearest real position: whole numbers, inside the talk and inside the scene. */
export function clamp(p: Position, beats: number[]): Position {
  const whole = (n: number) => (Number.isInteger(n) ? n : 0);
  const scene = Math.min(Math.max(whole(p.scene), 0), beats.length - 1);
  return { scene, beat: Math.min(Math.max(whole(p.beat), 0), beats[scene] - 1) };
}

/** "#present/3/2" -> scene 3, build 2 (1-based in the address bar), clamped to what exists. */
export function parseHash(hash: string, beats: number[]): Position {
  const [, scene, beat] = hash.replace(/^#/, "").split("/");
  const whole = (s: string | undefined) => (s && /^\d+$/.test(s) ? Number(s) - 1 : 0);
  return clamp({ scene: whole(scene), beat: whole(beat) }, beats);
}

const KEYS: Record<string, Action> = {
  ArrowRight: "next", ArrowDown: "next", PageDown: "next", " ": "next", Enter: "next",
  ArrowLeft: "prev", ArrowUp: "prev", PageUp: "prev", Backspace: "prev",
  Home: "first", End: "last",
  b: "black", B: "black", ".": "black", // clickers send "." or "b" for their "blank screen" button
  f: "fullscreen", F: "fullscreen", F5: "fullscreen", // clickers send F5 to "start the slideshow"; never reload mid-talk
  p: "presenter", P: "presenter",
};

/** What a key press means for the talk. Typing in a field, or pressing a focused button, is left alone. */
export function keyAction(key: string, target: EventTarget | null): Action | null {
  if (target instanceof HTMLElement) {
    if (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return null;
    if ((key === " " || key === "Enter") && ["BUTTON", "A", "SUMMARY"].includes(target.tagName)) return null;
  }
  return KEYS[key] ?? null;
}
