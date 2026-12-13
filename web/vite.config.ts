/// <reference types="vitest/config" />
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // In dev, forward API calls to the Python backend (python -m uvicorn src.api:app --port 8000).
  server: { proxy: { "/api": "http://localhost:8000" } },
  // npm test: components render in a simulated browser (jsdom); the API is stubbed per test.
  test: { environment: "jsdom", setupFiles: ["./src/test/setup.ts"] },
});
