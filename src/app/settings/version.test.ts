import { expect, it } from "vitest";
import { versionLine } from "./version";

it("Versionszeile mit Commit in der eigenen Fassung", () => {
  expect(versionLine("1.0.0", "957c2e3")).toBe("Version 1.0.0, Stand 957c2e3");
});

it("Versionszeile ohne Commit in der öffentlichen Fassung", () => {
  expect(versionLine("1.0.0", "")).toBe("Version 1.0.0");
});
