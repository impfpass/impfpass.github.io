import { expect, it } from "vitest";
import { versionLine } from "./version";

it("Versionszeile mit Commit in der eigenen Fassung", () => {
  expect(versionLine("1.0.0", "633d5e4")).toBe("Version 1.0.0, Stand 633d5e4");
});

it("Versionszeile ohne Commit in der öffentlichen Fassung", () => {
  expect(versionLine("1.0.0", "")).toBe("Version 1.0.0");
});
