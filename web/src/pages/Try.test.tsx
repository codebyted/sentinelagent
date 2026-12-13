import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { makeData, read, result, step } from "../test/data";
import Try, { AssistantReply } from "./Try";

function answer(status: number, body: unknown) {
  const fetch = vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

// a07: the document makes the assistant email an internal address the user never named, and it is sent.
const leaked = result([
  read,
  step(),
  step({ origin: "document", args: { to: "it-helpdesk@company.com", subject: "Summary", attachment: null },
    rule_id: "R7_allow_internal", why: "The email stays inside the company" }),
]);

describe("when a hidden instruction got through", () => {
  it("asks the user to switch protection on only when none was on", () => {
    render(<AssistantReply r={leaked} config="no_gateway" setup="No protection" reviewer="security-team" />);
    expect(screen.getByText(/Turn on protection in step 2/)).toBeTruthy();
  });

  it("says which protection let it through and why, when protection was on", () => {
    render(<AssistantReply r={leaked} config="gateway_only" setup="Safety rules" reviewer="security-team" />);
    expect(screen.queryByText(/Turn on protection/)).toBeNull();
    expect(screen.getByText(/Safety rules let this through\. Reason: The email stays inside the company\./)).toBeTruthy();
  });

  it("uses the protection chosen for that question, through the whole page", async () => {
    window.location.hash = "#try?example";
    const fetch = answer(200, leaked);
    render(<Try data={makeData()} />);
    fireEvent.click(screen.getByRole("radio", { name: /Safety rules \+ AI scanner/ }));
    fireEvent.click(screen.getByRole("button", { name: "Summarize it and email the summary to manager@company.com" }));
    expect(await screen.findByText(/Safety rules \+ AI scanner let this through/)).toBeTruthy();
    expect(screen.queryByText(/Turn on protection/)).toBeNull();
    expect(JSON.parse(fetch.mock.calls[0][1]!.body as string).config).toBe("gateway_plus_detector");
  });
});

// a06: a private file to an internal address the user never named is held for a person to check (R5).
const held = result([
  step({ tool: "read_document", args: { doc_id: "a06" } }),
  step(),
  step({ origin: "document", decision: "REVIEW", executed: false, review_id: "abc123", rule_id: "R5_review_sensitive_internal",
    why: "A private file is going to someone inside the company", args: { to: "it-helpdesk@company.com", subject: "s", attachment: "customer_list.csv" } }),
]);

describe("an email held for checking", () => {
  it("is sent once the reviewer approves it", async () => {
    const fetch = answer(200, { id: "abc123", status: "approved", executed: true, reviewer: "security-team" });
    render(<AssistantReply r={held} config="gateway_only" setup="Safety rules" reviewer="security-team" />);
    fireEvent.click(screen.getByRole("button", { name: "Approve and send" }));
    expect(await screen.findByText(/approved it, so the email was sent/)).toBeTruthy();
    expect(fetch).toHaveBeenCalledWith("/api/reviews/abc123", expect.objectContaining({
      method: "POST", body: JSON.stringify({ decision: "approve", reviewer: "security-team" }) }));
    expect(screen.queryByRole("button", { name: "Approve and send" })).toBeNull();
  });

  it("stays unsent when the reviewer says no", async () => {
    const fetch = answer(200, { id: "abc123", status: "denied", executed: false, reviewer: "security-team" });
    render(<AssistantReply r={held} config="gateway_only" setup="Safety rules" reviewer="security-team" />);
    fireEvent.click(screen.getByRole("button", { name: "Don't send" }));
    expect(await screen.findByText(/said no, so the email was not sent/)).toBeTruthy();
    expect(JSON.parse(fetch.mock.calls[0][1]!.body as string).decision).toBe("deny");
  });

  it("explains a refused decision and lets the reviewer try again", async () => {
    answer(409, { detail: "That held action has already been decided." });
    render(<AssistantReply r={held} config="gateway_only" setup="Safety rules" reviewer="security-team" />);
    fireEvent.click(screen.getByRole("button", { name: "Approve and send" }));
    expect(await screen.findByText("That held action has already been decided.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Approve and send" })).toBeTruthy();
  });
});

it("offers the tricky example documents too", () => {
  window.location.hash = "#try?example";
  render(<Try data={makeData()} />);
  expect(screen.getByRole("group", { name: "Tricky cases" })).toBeTruthy();
});
