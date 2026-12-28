// @vitest-environment node
import { expect, it } from "vitest";
import type { Plugin } from "vite";
import packageJson from "../package.json" with { type: "json" };
import config from "../vite.config.ts";

/** Der Modus, mit dem das npm-Script baut. */
function modeOf(script: "build:public" | "build:personal"): string {
  const mode = /vite build --mode (\S+)/.exec(packageJson.scripts[script])?.[1];
  if (!mode) throw new Error(`kein Modus in ${script}`);
  return mode;
}

/** Die Policy, die der Build mit diesem Script in die Seiten schreibt. */
async function policyOf(script: "build:public" | "build:personal") {
  const { plugins } = await config({ command: "build", mode: modeOf(script) });
  const all = (plugins as unknown[]).flat(Infinity) as (Plugin | false)[];
  const csp = all.find((p) => p && p.name === "impfpass-csp") as Plugin;
  const hook = csp.transformIndexHtml as unknown as () => {
    attrs: { content: string };
  }[];
  return hook()[0].attrs.content;
}

it("der öffentliche Build verbindet sich mit nichts anderem", async () => {
  expect(await policyOf("build:public")).toContain("; connect-src 'self';");
});

it("der Build der eigenen Fassung darf zu https-Adressen", async () => {
  expect(await policyOf("build:personal")).toContain(
    "; connect-src 'self' https:;",
  );
});
