/**
 * Prüfung der Wiki-Quelle in `docs/wiki/` (läuft als Test im Gate).
 * Jede deutsche Seite hat eine englische, Links zeigen auf vorhandene Seiten
 * und Bilder, und das Wiki beschreibt nur die öffentliche Fassung.
 */

/** Deutsche Seite und ihr englisches Gegenstück, Namen ohne `.md`. */
export const WIKI_PAIRS: readonly (readonly [de: string, en: string])[] = [
  ["Zweck", "Purpose"],
  ["Bedienung", "Using-ImpfPass"],
  ["So-funktioniert-ImpfPass", "How-ImpfPass-works"],
];

/** Seiten, die GitHub selbst kennt und die keine Sprache haben. */
const SPECIAL_PAGES = new Set(["Home", "_Sidebar", "_Footer"]);

const LINK = /!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
/** Bilder als HTML, damit sie im Wiki eine feste Breite bekommen. */
const IMG = /<img\b[^>]*\ssrc="([^"]+)"/g;

/**
 * Befunde zum Wiki, leer, wenn alles passt. `pages`: Seitenname ohne `.md`
 * → Inhalt. `assets`: übrige Dateien relativ zu `docs/wiki/`, etwa
 * `images/handy-uebersicht.png`.
 */
export function findWikiProblems(
  pages: Map<string, string>,
  assets: Set<string>,
): string[] {
  const problems: string[] = [];
  const paired = new Set(WIKI_PAIRS.flat());

  for (const name of WIKI_PAIRS.flat()) {
    if (!pages.has(name)) problems.push(`Fehlende Seite: ${name}`);
  }
  for (const name of pages.keys()) {
    if (!SPECIAL_PAGES.has(name) && !paired.has(name)) {
      problems.push(`Seite ohne Gegenstück: ${name}`);
    }
  }

  for (const [name, content] of pages) {
    const targets = [...content.matchAll(LINK), ...content.matchAll(IMG)];
    for (const [, target] of targets) {
      // Nur Ziele im Wiki selbst: keine Adressen mit Schema, keine Anker.
      if (/^[a-z][a-z0-9+.-]*:/i.test(target) || /^[#/]/.test(target)) {
        continue;
      }
      const path = target.split("#")[0];
      const exists = /\.[a-z0-9]+$/i.test(path)
        ? assets.has(path)
        : pages.has(path);
      if (!exists) problems.push(`Link ins Leere in ${name}: ${target}`);
    }
    if (/\bGTD\b/.test(content)) problems.push(`${name} nennt GTD`);
    if (content.includes("/mein/")) problems.push(`${name} nennt /mein/`);
  }
  return problems;
}
