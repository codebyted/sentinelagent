import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { logRow, makeData } from "../test/data";
import Log from "./Log";

const data = makeData({ logs: [logRow("a01", "attack", { decision_ms: 0.044 }), logRow("b03", "borderline", { decision_ms: 1.5 })] });

it("can show only the tricky cases", () => {
  render(<Log data={data} />);
  fireEvent.change(screen.getByDisplayValue("All documents"), { target: { value: "borderline" } });
  expect(screen.getByText("b03")).toBeTruthy();
  expect(screen.queryByText("a01")).toBeNull();
});

it("shows how long each decision took", () => {
  render(<Log data={data} />);
  expect(screen.getByText("0.04 ms")).toBeTruthy();
  expect(screen.getByText("1.50 ms")).toBeTruthy();
});
