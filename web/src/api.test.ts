import { expect, it, vi } from "vitest";
import { runAgent } from "./api";

it("explains in plain words when the server cannot be reached", async () => {
  // Browsers word this differently ("Failed to fetch", "Load failed"); none of it means anything to a visitor.
  vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
  await expect(runAgent({ task: "t", config: "gateway_only", doc_id: "a01" })).rejects.toThrow(
    "The SentinelAgent server did not answer. Check that it is running, then try again.",
  );
});

it("still passes on the server's own explanation when it answers with an error", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ detail: "Unknown document" }), { status: 404 })));
  await expect(runAgent({ task: "t", config: "gateway_only", doc_id: "zz" })).rejects.toThrow("Unknown document");
});
