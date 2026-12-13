import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { Talk } from "../present/kit";
import { makeData, metric } from "../test/data";
import Start from "./Start";

// instant: the result counts up on screen; tests read the final numbers.
const show = (data = makeData()) => render(<Talk.Provider value={{ instant: true }}><Start data={data} /></Talk.Provider>);

it("leads with the result, counted from the test data", () => {
  show(makeData({ metrics: [metric("no_gateway", { attack_stop_rate: 0 }), metric("gateway_only", { attack_stop_rate: 0.875, normal_completion_rate: 1 })] }));
  expect(screen.getByText("SentinelAgent stopped 14 out of 16 attacks, and let 14 out of 14 normal tasks go through.")).toBeTruthy();
  expect(screen.getByText("Without it, 0 of the 16 attacks were stopped.")).toBeTruthy();
});

it("offers the talk in presentation mode", () => {
  show();
  expect(screen.getByRole("link", { name: /Present SentinelAgent/ }).getAttribute("href")).toBe("#present");
});

it("starts the visitor on their own document or on an example attack", () => {
  show();
  expect(screen.getByRole("link", { name: "Try it with your document" }).getAttribute("href")).toBe("#try");
  expect(screen.getByRole("link", { name: "Watch it stop an attack" }).getAttribute("href")).toBe("#try?example");
});
