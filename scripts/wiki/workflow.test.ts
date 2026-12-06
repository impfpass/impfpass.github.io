// @vitest-environment node
import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";

const workflow = readFileSync(
  path.resolve(import.meta.dirname, "../../.github/workflows/pages.yml"),
  "utf8",
);

/** Der Schritt mit diesem Namen bis zum nächsten Schritt oder Job. */
function step(name: string): string {
  const start = workflow.indexOf(`- name: ${name}\n`);
  expect(start).toBeGreaterThan(-1);
  const rest = workflow.slice(start + 1);
  const end = rest.search(/\n\s*- (name|uses|run):|\n {2}[a-z]+:\n/);
  return end === -1 ? rest : rest.slice(0, end);
}

it("der Job wiki nimmt das Secret WIKI_TOKEN, wenn es eins gibt", () => {
  // Lehnt GitHub das Token des Workflows ab, legt der User das Secret an
  // (CLAUDE.md, „Veröffentlichen“). Der Push nutzt die Zugangsdaten, die
  // checkout hinterlegt.
  expect(step("Wiki holen")).toContain(
    "token: ${{ secrets.WIKI_TOKEN || github.token }}",
  );
});

it("der Tag-Checkout im Job wiki hinterlegt kein Token", () => {
  // Der Job hat Schreibrecht; aus release/ wird nur gelesen.
  expect(step("Wiki-Texte der Release holen")).toContain(
    "persist-credentials: false",
  );
});

it("der Job wiki schiebt in den Zweig, den checkout geholt hat", () => {
  const update = step("Wiki aktualisieren");
  expect(update).toMatch(/git push origin HEAD$/m);
  expect(update).not.toContain("HEAD:master");
});
