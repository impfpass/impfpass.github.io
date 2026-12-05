import type { Plugin } from "vite";
import type { Edition } from "./edition.ts";

/** Sichtbares „GTD“: groß und als eigenes Wort, nicht `gtdUrl` oder `GtdBanner`. */
const GTD = /\bGTD\b/;
/** Dateien, die Text der App tragen können. */
const CHECKED_ASSET = /\.(html|js|webmanifest)$/;

/** Dateinamen, deren Inhalt GTD nennt. */
export function findGtdMentions(
  files: { fileName: string; content: string }[],
): string[] {
  return files.filter((f) => GTD.test(f.content)).map((f) => f.fileName);
}

/**
 * Bricht den öffentlichen Build ab, sobald GTD darin vorkommt. Läuft als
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
      const found = findGtdMentions(files);
      if (found.length > 0) {
        this.error(`Die öffentliche Fassung nennt GTD in: ${found.join(", ")}`);
      }
    },
  };
  return plugin;
}
