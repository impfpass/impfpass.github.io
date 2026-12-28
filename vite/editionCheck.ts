import type { Plugin } from "vite";
import type { Edition } from "./edition.ts";

/** Was nur die eigene Fassung braucht und im öffentlichen Bundle fehlen soll. */
const PERSONAL_ONLY = [
  // Sichtbares „GTD“: groß und als eigenes Wort, nicht `gtdUrl` oder
  // `GtdBanner`.
  /\bGTD\b/,
  // Namen der Datenbanken der eigenen Fassung.
  /impfpass(?:-import)?-personal/,
  // Versionszeile mit Commit, „Version 1.0.0, Stand 957c2e3“.
  /, Stand /,
  // Code der Übergabe an die GTD-App: Brief, Verbindungscode, Schlüssel und
  // Anfrage.
  /IMPFPASS-BRIEF/,
  /IMPFPASS-VERBINDUNG/,
  /impfpass-letter/,
  /\bBearer\b/,
];
/** Dateien, die Text der App tragen können. */
const CHECKED_ASSET = /\.(html|js|webmanifest)$/;

/** Dateinamen, deren Inhalt etwas nur aus der eigenen Fassung enthält. */
export function findPersonalMentions(
  files: { fileName: string; content: string }[],
): string[] {
  return files
    .filter((f) => PERSONAL_ONLY.some((pattern) => pattern.test(f.content)))
    .map((f) => f.fileName);
}

/**
 * Bricht den öffentlichen Build ab, sobald darin GTD, ein Datenbankname, die
 * Versionszeile der eigenen Fassung oder Code der Übergabe vorkommt. Läuft als
 * letzter generateBundle-Hook, damit auch HTML und Manifest schon da sind.
 * Die eigene Fassung prüft es nicht.
 */
export function editionCheckPlugin(edition: Edition): Plugin {
  const plugin: Plugin = { name: "impfpass-edition-check", enforce: "post" };
  if (edition !== "public") return plugin;
  plugin.generateBundle = {
    order: "post",
    handler(_options, bundle) {
      const files = Object.values(bundle).flatMap((out) => {
        if (out.type === "chunk")
          return [{ fileName: out.fileName, content: out.code }];
        if (!CHECKED_ASSET.test(out.fileName)) return [];
        const content =
          typeof out.source === "string"
            ? out.source
            : new TextDecoder().decode(out.source);
        return [{ fileName: out.fileName, content }];
      });
      const found = findPersonalMentions(files);
      if (found.length > 0) {
        this.error(
          `Die öffentliche Fassung enthält Teile der eigenen Fassung in: ${found.join(", ")}`,
        );
      }
    },
  };
  return plugin;
}
