import { posix } from "node:path";

// Pfade sind relativ zu src/core/. Der Kern ist für Handy- und PC-App
// gemeinsam und hängt nicht an der Oberfläche.
const coreSources = import.meta.glob<string>(["./**/*.ts", "!./**/*.test.ts"], {
  query: "?raw",
  import: "default",
  eager: true,
});
// PC-App (src/import) und Handy-App (src/app) kennen einander nicht.
const importSources = import.meta.glob<string>(
  ["../import/**/*.{ts,tsx}", "!../import/**/*.test.{ts,tsx}"],
  { query: "?raw", import: "default", eager: true },
);
const appSources = import.meta.glob<string>(
  ["../app/**/*.{ts,tsx}", "!../app/**/*.test.{ts,tsx}"],
  { query: "?raw", import: "default", eager: true },
);
const componentSources = import.meta.glob<string>(
  ["../components/**/*.{ts,tsx}", "!../components/**/*.test.{ts,tsx}"],
  { query: "?raw", import: "default", eager: true },
);

// Erfasst `from "x"`, `import "x"` und `import("x")`.
const SPECIFIER = /(?:\bfrom\s+|\bimport\s*\(?\s*)["']([^"']+)["']/g;

/** Alle Importziele einer Datei, als Pfad relativ zu src/core/ (`@/` = src/). */
function targets(file: string, code: string): string[] {
  return [...code.matchAll(SPECIFIER)].map(([, spec]) => {
    if (spec.startsWith("@/")) return posix.join("..", spec.slice(2));
    if (spec.startsWith(".")) return posix.join(posix.dirname(file), spec);
    return spec; // Paket
  });
}

const startsWithDir = (target: string, dir: string) =>
  target === dir || target.startsWith(`${dir}/`);

function offenders(
  sources: Record<string, string>,
  forbidden: (target: string) => boolean,
) {
  return Object.entries(sources)
    .filter(([file, code]) => targets(file, code).some(forbidden))
    .map(([file]) => file);
}

it("die Handy-App scrollt nur über pageScroll.ts: In ihrem Rahmen rollt der Inhalt, nicht das Fenster", () => {
  const direct =
    /\bscroll(?:To|By)?\(|\b(?:scrollY|pageYOffset|scrollTop)\b|["']scroll["']/;
  // Kommentare dürfen davon sprechen.
  const code = (source: string) =>
    source.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
  expect(
    Object.entries({ ...appSources, ...componentSources })
      .filter(([, source]) => direct.test(code(source)))
      .map(([file]) => file),
  ).toEqual(["../app/pageScroll.ts"]);
});

it("die Suche findet statische und dynamische Importe, aber keine Aufrufe von from", () => {
  const code = `
    import { a } from "./a";
    import "./side";
    export * from '../b';
    const m = await import("@/c");
    const n = import( './d' );
    const text = Array.from("nicht-ein-import");
  `;
  expect(targets("./x/y.ts", code)).toEqual([
    "x/a",
    "x/side",
    "b",
    "../c",
    "x/d",
  ]);
});

it("der Kern importiert nichts aus src/app, src/import, src/components, react oder react-dom", () => {
  expect(Object.keys(coreSources).length).toBeGreaterThan(5);
  expect(
    offenders(
      coreSources,
      (t) =>
        startsWithDir(t, "../app") ||
        startsWithDir(t, "../import") ||
        startsWithDir(t, "../components") ||
        startsWithDir(t, "react") ||
        startsWithDir(t, "react-dom"),
    ),
  ).toEqual([]);
});

it("die PC-App (src/import) importiert nichts aus src/app", () => {
  expect(Object.keys(importSources)).toEqual(
    expect.arrayContaining(["../import/main.tsx", "../import/ImportApp.tsx"]),
  );
  expect(offenders(importSources, (t) => startsWithDir(t, "../app"))).toEqual(
    [],
  );
});

it("die Handy-App (src/app) importiert nichts aus src/import", () => {
  expect(Object.keys(appSources).length).toBeGreaterThan(5);
  expect(offenders(appSources, (t) => startsWithDir(t, "../import"))).toEqual(
    [],
  );
});

it("nur die Handy-App übergibt ans GTD: src/import nutzt weder src/core/gtd noch das GTD-Format", () => {
  const gtd = (t: string) =>
    startsWithDir(t, "../core/gtd") || t === "../core/formats/gtd";
  // Gegenprobe: ein solcher Import würde gefunden.
  expect(
    offenders(
      {
        "../import/x.tsx":
          'import { remindersFor } from "@/core/gtd/reminders";',
        "../import/y.tsx": 'import { gtdText } from "../core/formats/gtd";',
      },
      gtd,
    ),
  ).toEqual(["../import/x.tsx", "../import/y.tsx"]);
  expect(offenders(importSources, gtd)).toEqual([]);
  // Auch die neutrale Berechnung und der Kalender gehören nur zur Handy-App.
  const reminders = (t: string) =>
    startsWithDir(t, "../core/reminders") ||
    startsWithDir(t, "../core/calendar");
  expect(
    offenders(
      {
        "../import/x.tsx":
          'import { remindersFor } from "@/core/reminders/reminders";',
        "../import/y.tsx": 'import { buildIcs } from "../core/calendar/ics";',
      },
      reminders,
    ),
  ).toEqual(["../import/x.tsx", "../import/y.tsx"]);
  expect(offenders(importSources, reminders)).toEqual([]);
});

// GTD-Grenze: Im öffentlichen Build ersetzt ein Alias genau den Bezeichner
// "@/app/gtd/feature" durch einen Stummel. Wer GTD anders einbindet, zieht
// es in die öffentliche Fassung.
const FEATURE = "@/app/gtd/feature";
// Gemeinsame Bausteine und der Einstieg der Handy-App.
const otherSources = import.meta.glob<string>(
  [
    "../components/**/*.{ts,tsx}",
    "../lib/**/*.{ts,tsx}",
    "../main.tsx",
    "!../**/*.test.{ts,tsx}",
  ],
  { query: "?raw", import: "default", eager: true },
);
/** Pfad relativ zu src/core/, Kern-Dateien ohne "./" und "../core/". */
const norm = (p: string) => posix.normalize(p).replace(/^\.\.\/core\//, "");
const insideGtd = (file: string) =>
  startsWithDir(norm(file), "../app/gtd") ||
  startsWithDir(norm(file), "gtd") ||
  norm(file) === "formats/gtd.ts";
// Reine Typ-Importe und -Exporte verschwinden beim Bauen. Genau eine
// Anweisung: `import type X|{…}|* as X from` und `export type {…}|* from`,
// keine Typ-Deklaration wie `export type X = …`.
const TYPE_ONLY =
  /(?:^|\n)\s*(?:import\s+type\s+(?:\{[^}]*\}|\*\s+as\s+\w+|\w+)|export\s+type\s+(?:\{[^}]*\}|\*(?:\s+as\s+\w+)?))\s+from\s+["'][^"']+["'];?/g;

/** Dateien außerhalb der Grenze, die GTD nicht über FEATURE einbinden. */
function gtdOffenders(sources: Record<string, string>) {
  return Object.entries(sources)
    .filter(([file]) => !insideGtd(file))
    .filter(([file, code]) => {
      const valueCode = code.replace(TYPE_ONLY, "\n");
      // Die Texte der Übergabe stehen in TG und gehören hinter die Grenze.
      if (/\bTG\b/.test(valueCode)) return true;
      return [...valueCode.matchAll(SPECIFIER)].some(([, spec]) => {
        const target = norm(targets(file, `from "${spec}"`)[0]);
        if (startsWithDir(target, "../app/gtd")) return spec !== FEATURE;
        return (
          startsWithDir(target, "gtd") ||
          target.replace(/\.ts$/, "") === "formats/gtd"
        );
      });
    })
    .map(([file]) => file);
}

it("außerhalb der GTD-Grenze bindet die Handy-App GTD nur über @/app/gtd/feature ein", () => {
  // Gegenprobe: Diese Importe würden gefunden, Typ-Importe und Dateien
  // innerhalb der Grenze nicht.
  expect(
    gtdOffenders({
      "../app/a.tsx": 'import { GtdBanner } from "./gtd/GtdBanner";',
      "../app/b.tsx": 'import { gtdFeature } from "./gtd/feature";',
      "../app/c.tsx": 'import { remindersFor } from "@/core/gtd/reminders";',
      "../app/d.tsx": 'import { gtdAddress } from "@/core/formats/gtd";',
      "../app/e.tsx": 'import { T, TG } from "@/texts";',
      "./storage/f.ts": 'import { pendingChanges } from "../gtd/handover";',
      // Eine Typ-Deklaration davor verdeckt den Wert-Import nicht.
      "../app/g.tsx":
        'export type Foo = string;\nimport { remindersFor } from "@/core/gtd/reminders";',
      "../app/h.tsx":
        'export type Foo = string;\nexport { TG } from "@/texts";',
      "../components/i.tsx":
        'import { gtdText } from "../core/formats/gtd.ts";',
      "../app/ok1.tsx": 'import { gtdFeature } from "@/app/gtd/feature";',
      "../app/ok2.tsx":
        'import type {\n  GtdChanges,\n} from "@/core/gtd/handover";\nimport { T } from "@/texts";',
      "../app/gtd/ok3.tsx": 'import { TG } from "@/texts";',
      "./gtd/ok4.ts": 'import { TG } from "@/texts";',
      "./formats/gtd.ts": 'import { deflateSync } from "fflate";',
      "../app/ok5.tsx":
        'export type { GtdChanges } from "@/core/gtd/handover";\nimport type * as H from "@/core/gtd/handover";',
    }),
  ).toEqual([
    "../app/a.tsx",
    "../app/b.tsx",
    "../app/c.tsx",
    "../app/d.tsx",
    "../app/e.tsx",
    "./storage/f.ts",
    "../app/g.tsx",
    "../app/h.tsx",
    "../components/i.tsx",
  ]);
  // Alles außer src/texts.ts, wo TG steht. Die PC-App darf ohnehin nichts
  // aus src/app importieren (Test oben), hier zählt, dass sie weder den Kern
  // der Übergabe noch TG nutzt.
  expect(Object.keys(otherSources)).toEqual(
    expect.arrayContaining(["../main.tsx", "../components/QrCode.tsx"]),
  );
  expect(
    gtdOffenders({
      ...appSources,
      ...coreSources,
      ...importSources,
      ...otherSources,
    }),
  ).toEqual([]);
});
