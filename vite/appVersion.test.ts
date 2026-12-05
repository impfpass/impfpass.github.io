import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { versionDefine } from "./appVersion.ts";

afterEach(() => {
  vi.unstubAllEnvs();
});

it("die öffentliche Fassung bekommt keinen Commit", () => {
  vi.stubEnv("GITHUB_SHA", "0123456789abcdef");
  expect(versionDefine("public")["import.meta.env.VITE_APP_COMMIT"]).toBe('""');
});

it("die eigene Fassung nimmt in der CI die ersten 7 Zeichen von GITHUB_SHA", () => {
  vi.stubEnv("GITHUB_SHA", "0123456789abcdef");
  expect(versionDefine("personal")["import.meta.env.VITE_APP_COMMIT"]).toBe(
    '"0123456"',
  );
});

it("die Version kommt aus package.json", () => {
  const { version } = JSON.parse(readFileSync("package.json", "utf8")) as {
    version: string;
  };
  for (const edition of ["public", "personal"] as const) {
    expect(versionDefine(edition)["import.meta.env.VITE_APP_VERSION"]).toBe(
      JSON.stringify(version),
    );
  }
});
