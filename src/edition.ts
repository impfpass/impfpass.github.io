/** Welche Fassung läuft: öffentlich ohne GTD oder die eigene des Autors. */
export type Edition = "public" | "personal";

/**
 * Liest die Fassung erst beim Aufruf. Im Build ersetzt Vite den Wert fest
 * (`vite.config.ts`), in Tests lässt er sich mit `vi.stubEnv` umstellen.
 * Ohne Angabe gilt die eigene Fassung, wie bei `npm run dev`.
 */
export function currentEdition(): Edition {
  return import.meta.env.VITE_EDITION === "public" ? "public" : "personal";
}
