// Tests laufen immer mit deutscher Zeitzone, auch in der CI (dort ist UTC
// eingestellt). Sonst fallen die Tests zu Datum kurz nach Mitternacht nicht auf.
process.env.TZ = "Europe/Berlin";

import path from "node:path";
import react from "@vitejs/plugin-react";
import { versionDefine } from "./vite/appVersion.ts";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  // Tests laufen als eigene Fassung. VITE_EDITION bleibt offen, damit
  // Tests die Fassung mit vi.stubEnv umstellen können.
  define: versionDefine("personal"),
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "src") },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
  },
});
