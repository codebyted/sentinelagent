import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { makeData } from "../test/data";
import Presenter, { clock } from "./Presenter";

// Stands in for the stage window: the presenter view and the stage talk over a BroadcastChannel.
const open: BroadcastChannel[] = [];
function stage() {
  const ch = new BroadcastChannel("sentinelagent-talk");
  const heard: unknown[] = [];
  ch.addEventListener("message", (e) => heard.push((e as MessageEvent).data));
  open.push(ch);
  return { say: (m: object) => ch.postMessage(m), heard };
}
afterEach(() => { open.splice(0).forEach((c) => c.close()); });

it("asks the stage where the talk is, then shows that scene, its notes and the next click", async () => {
  const s = stage();
  render(<Presenter data={makeData()} />);
  expect(screen.getByText("No stage window open")).toBeTruthy();
  await vi.waitFor(() => expect(s.heard).toContainEqual({ type: "hello" }));
  s.say({ type: "state", scene: 3, beat: 0, blank: false });
  expect(await screen.findByRole("heading", { name: "Put a guard between the assistant and its tools" })).toBeTruthy();
  expect(screen.getByText("Stage window connected")).toBeTruthy();
  expect(screen.getByText("Build 1 of 2")).toBeTruthy();
  expect(within(screen.getByRole("list", { name: "Speaker notes" })).getAllByRole("listitem").length).toBeGreaterThan(0);
  expect(within(screen.getByRole("region", { name: "Coming next" })).getByText(/^Click:/)).toBeTruthy();
});

it("warns when the next scene belongs to another speaker", async () => {
  const s = stage();
  render(<Presenter data={makeData()} />);
  s.say({ type: "state", scene: 5, beat: 1, blank: false });
  const next = await screen.findByRole("region", { name: "Coming next" });
  await vi.waitFor(() => expect(within(next).getByText("Can an AI spot the trick?")).toBeTruthy());
  expect(within(next).getByText("Hand over to Benedict")).toBeTruthy();
});

it("moves the stage with its own buttons and with a clicker pointed at the laptop", async () => {
  const s = stage();
  render(<Presenter data={makeData()} />);
  s.say({ type: "state", scene: 3, beat: 1, blank: false });
  await screen.findByText("Build 2 of 2");
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  await vi.waitFor(() => expect(s.heard).toContainEqual({ type: "goto", scene: 4, beat: 0 }));
  act(() => { fireEvent.keyDown(window, { key: "PageUp" }); });
  await vi.waitFor(() => expect(s.heard).toContainEqual({ type: "goto", scene: 3, beat: 1 }));
  fireEvent.click(screen.getByRole("button", { name: "Blank the screen" }));
  await vi.waitFor(() => expect(s.heard).toContainEqual({ type: "blank", on: true }));
  expect(screen.getByRole("button", { name: "Show the screen again" })).toBeTruthy();
});

it("jumps straight to any scene", async () => {
  const s = stage();
  render(<Presenter data={makeData()} />);
  fireEvent.click(screen.getByRole("button", { name: "Go to scene 9: The scoreboard" }));
  await vi.waitFor(() => expect(s.heard).toContainEqual({ type: "goto", scene: 8, beat: 0 }));
});

it("shows elapsed time as minutes and seconds", () => {
  expect(clock(0)).toBe("0:00");
  expect(clock(65_000)).toBe("1:05");
  expect(clock(3_725_000)).toBe("1:02:05");
});

it("starts the clock when the talk moves on the stage itself, as when the clicker drives the stage window", async () => {
  const s = stage();
  render(<Presenter data={makeData()} />);
  await vi.waitFor(() => expect(s.heard).toContainEqual({ type: "hello" }));
  s.say({ type: "state", scene: 4, beat: 0, blank: false }); // where the stage already is: not a move
  expect(await screen.findByRole("heading", { name: "How the guard decides" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Start the timer" })).toBeTruthy();
  s.say({ type: "state", scene: 4, beat: 1, blank: false });
  expect(await screen.findByRole("button", { name: "Pause the timer" })).toBeTruthy();
});

it("wakes a blanked screen before moving on, as the stage does, so no click happens unseen", async () => {
  const s = stage();
  render(<Presenter data={makeData()} />);
  s.say({ type: "state", scene: 2, beat: 0, blank: true });
  await screen.findByRole("button", { name: "Show the screen again" });
  act(() => { fireEvent.keyDown(window, { key: "PageDown" }); }); // a clicker pointed at the laptop
  await vi.waitFor(() => expect(s.heard).toContainEqual({ type: "blank", on: false }));
  s.say({ type: "state", scene: 2, beat: 0, blank: true }); // blanked again on the stage
  await screen.findByRole("button", { name: "Show the screen again" });
  fireEvent.click(screen.getByRole("button", { name: "Previous" }));
  await vi.waitFor(() => expect(s.heard.filter((m) => (m as { type?: string }).type === "blank")).toHaveLength(2));
  expect(s.heard).not.toContainEqual(expect.objectContaining({ type: "goto" }));
});

it("keeps the clock still when the stage only repeats where it is", async () => {
  const s = stage();
  render(<Presenter data={makeData()} />);
  await vi.waitFor(() => expect(s.heard).toContainEqual({ type: "hello" }));
  // Two answers to one question, as when the page says hello twice in development: neither is the talk moving.
  s.say({ type: "state", scene: 4, beat: 0, blank: false });
  s.say({ type: "state", scene: 4, beat: 0, blank: false });
  s.say({ type: "state", scene: 4, beat: 0, blank: true }); // blanking is not moving either
  await screen.findByRole("button", { name: "Show the screen again" });
  expect(screen.getByRole("button", { name: "Start the timer" })).toBeTruthy();
});
