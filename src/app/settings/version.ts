import { T, TP } from "@/texts";

/**
 * Versionszeile der Info-Seite; nur die eigene Fassung hat einen Commit.
 * Die Bedingung steht direkt an den Werten, die Vite fest einsetzt. So
 * erkennt der öffentliche Build den Zweig mit Commit als tot und lässt den
 * Text aus TP weg (`vite/editionCheck.ts`).
 */
export function versionLine(): string {
  return import.meta.env.VITE_APP_COMMIT
    ? TP.versionWithCommit(
        import.meta.env.VITE_APP_VERSION,
        import.meta.env.VITE_APP_COMMIT,
      )
    : T.info.version(import.meta.env.VITE_APP_VERSION);
}
