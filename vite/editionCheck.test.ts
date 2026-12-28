import { expect, it, vi } from "vitest";
import { editionCheckPlugin, findPersonalMentions } from "./editionCheck.ts";

it("meldet sichtbares GTD", () => {
  expect(
    findPersonalMentions([
      { fileName: "a.js", content: 'x="Ins GTD übernehmen"' },
    ]),
  ).toEqual(["a.js"]);
  expect(
    findPersonalMentions([{ fileName: "b.js", content: '"IMPFPASS-GTD:1:"' }]),
  ).toEqual(["b.js"]);
});

it("lässt Bezeichner aus dem Datenschema durch", () => {
  expect(
    findPersonalMentions([
      { fileName: "c.js", content: "s.gtdUrl;db.gtdStates;GtdBanner" },
    ]),
  ).toEqual([]);
});

it("meldet Datenbanknamen und die Versionszeile der eigenen Fassung", () => {
  expect(
    findPersonalMentions([
      { fileName: "d.js", content: 'n="impfpass-personal"' },
      { fileName: "e.js", content: 'n="impfpass-import-personal"' },
      { fileName: "f.js", content: "(e,t)=>`Version ${e}, Stand ${t}`" },
      // Namen und Texte der öffentlichen Fassung bleiben erlaubt.
      {
        fileName: "g.js",
        content: 'a="impfpass";b="impfpass-import";c=e=>`STIKO-Stand: ${e}`',
      },
    ]),
  ).toEqual(["d.js", "e.js", "f.js"]);
});

it.each(["IMPFPASS-BRIEF", "IMPFPASS-VERBINDUNG", "impfpass-letter", "Bearer"])(
  "meldet Code der Übergabe: %s",
  (word) => {
    expect(
      findPersonalMentions([{ fileName: "h.js", content: `x="${word} 1"` }]),
    ).toEqual(["h.js"]);
  },
);

it("lässt die Speicher der Übergabe durch, die beide Fassungen anlegen", () => {
  expect(
    findPersonalMentions([
      {
        fileName: "i.js",
        content: 'createObjectStore("gtdSent");get("gtdConnection")',
      },
    ]),
  ).toEqual([]);
});

it("die eigene Fassung wird nicht geprüft", () => {
  expect(editionCheckPlugin("personal").generateBundle).toBeUndefined();
});

/** Ruft den generateBundle-Hook der öffentlichen Fassung mit einem Bundle auf. */
function runCheck(bundle: Record<string, object>) {
  const hook = editionCheckPlugin("public").generateBundle as {
    order: string;
    handler: (this: unknown, options: unknown, bundle: unknown) => void;
  };
  const error = vi.fn((message: string) => {
    throw new Error(message);
  });
  hook.handler.call({ error }, {}, bundle);
  return { hook, error };
}

it("die öffentliche Fassung prüft zuletzt Chunks, HTML, JS und Manifest", () => {
  const clean = {
    "assets/main.js": { type: "chunk", fileName: "assets/main.js", code: "ok" },
    "index.html": {
      type: "asset",
      fileName: "index.html",
      source: "<p>ok</p>",
    },
  };
  const { hook, error } = runCheck(clean);
  expect(hook.order).toBe("post");
  expect(error).not.toHaveBeenCalled();

  const dirty = {
    "assets/main.js": {
      type: "chunk",
      fileName: "assets/main.js",
      code: '"Ins GTD übernehmen"',
    },
    "index.html": { type: "asset", fileName: "index.html", source: "GTD" },
    "manifest.webmanifest": {
      type: "asset",
      fileName: "manifest.webmanifest",
      source: new TextEncoder().encode('{"name":"GTD"}'),
    },
    // Andere Dateien, etwa Lizenztexte, prüft es nicht.
    "licenses.txt": { type: "asset", fileName: "licenses.txt", source: "GTD" },
  };
  expect(() => runCheck(dirty)).toThrow(
    /eigenen Fassung.*assets\/main\.js, index\.html, manifest\.webmanifest$/s,
  );
});
