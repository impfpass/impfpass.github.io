/**
 * Fassungen des Builds (Spec docs/superpowers/specs/2026-12-05-releases-ohne-gtd-design.md).
 * Der Typ steht hier noch einmal, weil src/edition.ts `import.meta.env`
 * nutzt und die Node-Typprüfung von vite/ das nicht kennt.
 */
export type Edition = "public" | "personal";

/** Basis der eigenen Fassung auf https://impfpass.github.io/. */
export const PERSONAL_BASE = "/mein/";

/** `vite build --mode public` baut die öffentliche Fassung, alles andere die eigene. */
export function editionFromMode(mode: string): Edition {
  return mode === "public" ? "public" : "personal";
}

/** Nur der Build der eigenen Fassung liegt unter /mein/, der Dev-Server immer an der Wurzel. */
export function basePath(edition: Edition, command: "build" | "serve"): string {
  return command === "build" && edition === "personal" ? PERSONAL_BASE : "/";
}

/** Ausgabeverzeichnis: die eigene Fassung landet unter der öffentlichen. */
export function outDir(edition: Edition): string {
  return edition === "personal" ? "dist/mein" : "dist";
}

/** Setzt `import.meta.env.VITE_EDITION` fest in den Code. */
export function editionDefine(edition: Edition): Record<string, string> {
  return { "import.meta.env.VITE_EDITION": JSON.stringify(edition) };
}

export interface EditionAlias {
  find: string | RegExp;
  replacement: string;
}

/**
 * Aliase für `resolve.alias`. Im öffentlichen Build ersetzt der erste genau
 * den Bezeichner "@/app/gtd/feature" durch den Stummel, sodass kein Code der
 * GTD-Übergabe ins Bundle kommt. Er muss vor dem allgemeinen @-Alias stehen.
 */
export function editionAliases(
  edition: Edition,
  srcDir: string,
): EditionAlias[] {
  const at: EditionAlias = { find: "@", replacement: srcDir };
  if (edition !== "public") return [at];
  return [
    {
      find: /^@\/app\/gtd\/feature$/,
      replacement: `${srcDir}/app/gtd/feature.public.ts`,
    },
    at,
  ];
}
