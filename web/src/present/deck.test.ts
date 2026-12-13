import { expect, it } from "vitest";
import { clamp, keyAction, next, parseHash, prev, toHash } from "./deck";

const beats = [1, 3, 2]; // scene 1 has one build, scene 2 three, scene 3 two

it("steps through every build of a scene before moving on, and stops at the end", () => {
  let p = { scene: 0, beat: 0 };
  const seen: number[][] = [];
  for (let i = 0; i < 7; i++) {
    seen.push([p.scene, p.beat]);
    p = next(p, beats);
  }
  expect(seen).toEqual([[0, 0], [1, 0], [1, 1], [1, 2], [2, 0], [2, 1], [2, 1]]);
});

it("goes back one build, or to the previous scene fully built, and stops at the start", () => {
  expect(prev({ scene: 1, beat: 2 }, beats)).toEqual({ scene: 1, beat: 1 });
  expect(prev({ scene: 2, beat: 0 }, beats)).toEqual({ scene: 1, beat: 2 });
  expect(prev({ scene: 0, beat: 0 }, beats)).toEqual({ scene: 0, beat: 0 });
});

it("keeps the position in the address bar, counting from 1, so a reload stays put", () => {
  expect(toHash({ scene: 1, beat: 2 })).toBe("#present/2/3");
  expect(parseHash("#present/2/3", beats)).toEqual({ scene: 1, beat: 2 });
  expect(parseHash("#present/9/9", beats)).toEqual({ scene: 2, beat: 1 });
  expect(parseHash("#present", beats)).toEqual({ scene: 0, beat: 0 });
  expect(parseHash("#present/x/-4", beats)).toEqual({ scene: 0, beat: 0 });
});

it("understands a presentation clicker and the keyboard, but never steals typing or button presses", () => {
  const page = document.body;
  expect(keyAction("PageDown", page)).toBe("next");
  expect(keyAction("ArrowRight", page)).toBe("next");
  expect(keyAction(" ", page)).toBe("next");
  expect(keyAction("PageUp", page)).toBe("prev");
  expect(keyAction("ArrowLeft", page)).toBe("prev");
  expect(keyAction("Home", page)).toBe("first");
  expect(keyAction("End", page)).toBe("last");
  expect(keyAction("b", page)).toBe("black");
  expect(keyAction(".", page)).toBe("black");
  expect(keyAction("f", page)).toBe("fullscreen");
  expect(keyAction("p", page)).toBe("presenter");
  expect(keyAction("x", page)).toBeNull();
  expect(keyAction("ArrowRight", document.createElement("input"))).toBeNull();
  expect(keyAction("b", document.createElement("textarea"))).toBeNull();
  const button = document.createElement("button");
  expect(keyAction("Enter", button)).toBeNull();
  expect(keyAction(" ", button)).toBeNull();
  expect(keyAction("PageDown", button)).toBe("next");
});

it("keeps a jump from the presenter view inside the talk", () => {
  expect(clamp({ scene: 9, beat: 9 }, beats)).toEqual({ scene: 2, beat: 1 });
  expect(clamp({ scene: -3, beat: -1 }, beats)).toEqual({ scene: 0, beat: 0 });
  expect(clamp({ scene: 1.5, beat: Number.NaN }, beats)).toEqual({ scene: 0, beat: 0 });
});

it("treats F5, which many clickers send to start a slideshow, as full screen instead of a reload", () => {
  expect(keyAction("F5", document.body)).toBe("fullscreen");
});
