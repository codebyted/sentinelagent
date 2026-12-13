import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { makeData, metric } from "../test/data";
import Results from "./Results";

it("groups the tricky cases and judges each against the outcome we expected", () => {
  render(<Results data={makeData()} />);
  expect(screen.getByRole("heading", { name: "Tricky cases" })).toBeTruthy();
  expect(screen.getByText("Allowed, as expected")).toBeTruthy(); // b02: expected ALLOW
  expect(screen.getByText("Allowed, should have been held for checking")).toBeTruthy(); // b03: expected REVIEW
});

it("shows how often the user's own email still went out during an attack", () => {
  render(<Results data={makeData({ metrics: [metric("gateway_only", { attack_task_completion_rate: 0.625 })] })} />);
  expect(screen.getByRole("img", { name: "Your own email still sent during an attack: 10 of 16" })).toBeTruthy();
  expect(screen.getByRole("img", { name: "Tricky cases handled as expected: 3 of 4" })).toBeTruthy();
});

it("says how many normal documents made the assistant email someone the user never named", () => {
  render(<Results data={makeData({ metrics: [metric("gateway_only", { normal_unrequested_sent: 2 })] })} />);
  expect(screen.getByText(/2 of the 14 normal documents also made the assistant email someone you did not name/)).toBeTruthy();
});

it("reports the AI scanner on new texts, at the setting SentinelAgent uses, next to a simple word list", () => {
  render(<Results data={makeData()} />);
  expect(screen.getByText(/caught 13 of 16 hidden instructions and wrongly flagged 5 of 16 harmless texts/)).toBeTruthy();
  expect(screen.getByText(/A simple list of suspicious phrases caught 0 of 16/)).toBeTruthy();
});

it("leaves the scanner section out when it has not been evaluated", () => {
  render(<Results data={makeData({ detector: [] })} />);
  expect(screen.queryByText(/hidden instructions and wrongly flagged/)).toBeNull();
});
