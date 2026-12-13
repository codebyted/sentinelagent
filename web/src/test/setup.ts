import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

// jsdom has no layout, so it lacks scrollIntoView (the chat scrolls to its newest message).
Element.prototype.scrollIntoView = () => {};
