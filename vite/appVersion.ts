import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { Edition } from "./edition.ts";

/** Kurzer Commit: in der CI aus GITHUB_SHA, sonst von git, notfalls leer. */
function shortCommit(): string {
  const sha = process.env.GITHUB_SHA;
  if (sha) return sha.slice(0, 7);
  try {
    return execFileSync("git", ["rev-parse", "--short=7", "HEAD"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "";
  }
}

/**
 * Version aus package.json für `import.meta.env.VITE_APP_VERSION` und der
 * Commit für `import.meta.env.VITE_APP_COMMIT`. Nur die eigene Fassung zeigt
 * den Commit, die öffentliche bekommt einen leeren Wert.
 */
export function versionDefine(edition: Edition): Record<string, string> {
  const pkg = JSON.parse(
    readFileSync(path.join(import.meta.dirname, "..", "package.json"), "utf8"),
  ) as { version: string };
  return {
    "import.meta.env.VITE_APP_VERSION": JSON.stringify(pkg.version),
    "import.meta.env.VITE_APP_COMMIT": JSON.stringify(
      edition === "personal" ? shortCommit() : "",
    ),
  };
}
