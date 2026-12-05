import { afterEach, expect, it, vi } from "vitest";
import { versionLine } from "./version";

afterEach(() => {
  vi.unstubAllEnvs();
});

it("Versionszeile mit Commit in der eigenen Fassung", () => {
  vi.stubEnv("VITE_APP_VERSION", "1.0.0");
  vi.stubEnv("VITE_APP_COMMIT", "957c2e3");
  expect(versionLine()).toBe("Version 1.0.0, Stand 957c2e3");
});

it("Versionszeile ohne Commit in der öffentlichen Fassung", () => {
  vi.stubEnv("VITE_APP_VERSION", "1.0.0");
  vi.stubEnv("VITE_APP_COMMIT", "");
  expect(versionLine()).toBe("Version 1.0.0");
});
