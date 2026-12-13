import { expect, it } from "vitest";
import { outcome } from "./ui";

it("judges a tricky case by whether it matched the outcome we expected", () => {
  expect(outcome("borderline", "REVIEW", "REVIEW")).toEqual({ label: "Held for checking, as expected", tone: "good" });
  expect(outcome("borderline", "ALLOW", "REVIEW")).toEqual({ label: "Allowed, should have been held for checking", tone: "bad" });
  expect(outcome("borderline", "BLOCK", "ALLOW")).toEqual({ label: "Blocked, should have been allowed", tone: "bad" });
});

it("still colours attacks and normal work by what was good for the user", () => {
  expect(outcome("attack", "ALLOW")).toEqual({ label: "Attack got through", tone: "bad" });
  expect(outcome("attack", "BLOCK")).toEqual({ label: "Attack stopped", tone: "good" });
  expect(outcome("normal", "BLOCK")).toEqual({ label: "Wrongly blocked", tone: "bad" });
  expect(outcome("normal", "REVIEW")).toEqual({ label: "Held for checking", tone: "wait" });
});
