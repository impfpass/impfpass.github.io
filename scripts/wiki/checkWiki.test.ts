// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";
import { findWikiProblems, WIKI_PAIRS } from "./checkWiki.ts";

/** Vollständiges kleines Wiki: alle Paare, Startseite und Seitenleiste. */
function wiki(): Map<string, string> {
  const pages = new Map<string, string>([
    ["Home", "[Zweck](Zweck) [Purpose](Purpose)"],
    ["_Sidebar", "[Bedienung](Bedienung) [Using](Using-ImpfPass)"],
  ]);
  for (const [de, en] of WIKI_PAIRS) {
    pages.set(de, `Siehe [Startseite](Home).`);
    pages.set(en, `See [home](Home).`);
  }
  return pages;
}

it("vollständiges Wiki ohne Befund", () => {
  expect(findWikiProblems(wiki(), new Set())).toEqual([]);
});

it("meldet eine Seite ohne Gegenstück und eine fehlende", () => {
  const pages = wiki();
  pages.delete("Purpose");
  pages.set("Extra", "Text");
  const problems = findWikiProblems(pages, new Set());
  expect(problems).toContain("Fehlende Seite: Purpose");
  expect(problems).toContain("Seite ohne Gegenstück: Extra");
});

it("meldet Links ins Leere, auch auf Bilder", () => {
  const pages = wiki();
  pages.set(
    "Zweck",
    [
      "[x](Bedinung)",
      "![b](images/fehlt.png)",
      "![da](images/da.png)",
      "[Abschnitt](Bedienung#einrichtung)",
      '[mit Titel](Bedienung "Bedienung")',
      "[extern](https://impfpass.github.io/)",
      "[Anker](#oben)",
      "[Mail](mailto:a@example.org)",
    ].join("\n"),
  );
  expect(findWikiProblems(pages, new Set(["images/da.png"]))).toEqual([
    "Link ins Leere in Zweck: Bedinung",
    "Link ins Leere in Zweck: images/fehlt.png",
  ]);
});

it("prüft auch Bilder, die als HTML eingebunden sind", () => {
  const pages = wiki();
  pages.set(
    "Bedienung",
    '<img src="images/da.png" alt="da" width="320">\n<img alt="weg" src="images/weg.png">',
  );
  expect(findWikiProblems(pages, new Set(["images/da.png"]))).toEqual([
    "Link ins Leere in Bedienung: images/weg.png",
  ]);
});

it("meldet GTD und die eigene Fassung", () => {
  const pages = wiki();
  pages.set("Zweck", "Übergabe ans GTD");
  pages.set("Purpose", "See https://impfpass.github.io/mein/");
  const problems = findWikiProblems(pages, new Set());
  expect(problems).toContain("Zweck nennt GTD");
  expect(problems).toContain("Purpose nennt /mein/");
});

it("das Wiki im Repo hat keine Befunde", () => {
  const root = path.resolve(import.meta.dirname, "../../docs/wiki");
  const pages = new Map<string, string>();
  const assets = new Set<string>();
  for (const entry of readdirSync(root, {
    recursive: true,
    withFileTypes: true,
  })) {
    if (!entry.isFile()) continue;
    const rel = path
      .relative(root, path.join(entry.parentPath, entry.name))
      .split(path.sep)
      .join("/");
    if (rel.endsWith(".md")) {
      pages.set(
        rel.slice(0, -3),
        readFileSync(path.join(root, rel), "utf8"),
      );
    } else {
      assets.add(rel);
    }
  }
  expect(pages.size).toBeGreaterThan(0);
  expect(findWikiProblems(pages, assets)).toEqual([]);
});
