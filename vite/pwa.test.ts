import { describe, expect, it } from "vitest";
import { pwaOptions } from "./pwa";

const pub = pwaOptions("public", "/");
const own = pwaOptions("personal", "/mein/");

function denied(options: typeof pub) {
  const denylist = options.workbox?.navigateFallbackDenylist ?? [];
  return (path: string) => denylist.some((re) => re.test(path));
}

describe.each([
  ["öffentlich", pub],
  ["eigen", own],
])("%s", (_name, options) => {
  it("neue Versionen übernehmen sofort, ohne dass alle Fenster geschlossen werden", () => {
    // Mit injectRegister "script" setzt vite-plugin-pwa skipWaiting und
    // clientsClaim nicht von selbst; ohne sie wartet ein Update unbegrenzt.
    expect(options.injectRegister).toBe("script");
    expect(options.workbox?.skipWaiting).toBe(true);
    expect(options.workbox?.clientsClaim).toBe(true);
  });

  it("die Lizenztexte (txt) stehen im Vorab-Cache und sind offline da", () => {
    const patterns = options.workbox?.globPatterns ?? [];
    expect(patterns.some((p) => /\{[^}]*\btxt\b[^}]*\}/.test(p))).toBe(true);
  });

  it("die Lizenzübersicht (json) steht im Vorab-Cache und ist offline da", () => {
    const patterns = options.workbox?.globPatterns ?? [];
    expect(patterns.some((p) => /\{[^}]*\bjson\b[^}]*\}/.test(p))).toBe(true);
  });

  it("das Manifest öffnet die App im eigenen Fenster auf Deutsch", () => {
    expect(options.manifest).toMatchObject({
      display: "standalone",
      lang: "de",
    });
  });
});

it("Manifest der öffentlichen Fassung startet an der Wurzel", () => {
  expect(pub.manifest).toMatchObject({
    id: "/",
    start_url: "/#/",
    scope: "/",
    name: "ImpfPass",
    short_name: "ImpfPass",
  });
});

it("Manifest der eigenen Fassung liegt unter /mein/ und trägt ihren Namen", () => {
  expect(own.manifest).toMatchObject({
    id: "/mein/",
    start_url: "/mein/#/",
    scope: "/mein/",
    name: "ImpfPass (eigene Fassung)",
    short_name: "ImpfPass",
  });
});

it("der Service Worker an der Wurzel bedient weder /import/ noch /mein/", () => {
  // Spec: PC-App unter /import/, eigene Fassung unter /mein/. Ohne Ausnahme
  // liefert der Service Worker dort die index.html der öffentlichen Fassung.
  for (const path of [
    "/import/",
    "/import/index.html",
    "/mein/",
    "/mein/index.html",
    "/mein/import/",
    // Ohne Schrägstrich am Ende leitet GitHub Pages erst auf /mein/ um; das
    // geht nur übers Netz. Workbox prüft Pfad und Suche.
    "/import",
    "/mein",
    "/mein?x=1",
  ]) {
    expect(denied(pub)(path)).toBe(true);
  }
  expect(denied(pub)("/")).toBe(false);
  expect(denied(pub)("/impfungen")).toBe(false);
  expect(denied(pub)("/meinung")).toBe(false);
});

it("der Service Worker der eigenen Fassung lässt nur ihre PC-App aus", () => {
  expect(denied(own)("/mein/import/")).toBe(true);
  expect(denied(own)("/mein/import/index.html")).toBe(true);
  expect(denied(own)("/mein/import")).toBe(true);
  expect(denied(own)("/mein/")).toBe(false);
  expect(denied(own)("/mein/importe")).toBe(false);
});

it("die öffentliche Fassung löscht den Precache der eigenen nicht", () => {
  // Workbox löscht mit cleanupOutdatedCaches jeden Precache, dessen Name den
  // eigenen Bereich enthält; https://impfpass.github.io/ steckt in .../mein/.
  expect(pub.workbox?.cleanupOutdatedCaches).toBe(false);
  expect(own.workbox?.cleanupOutdatedCaches).toBe(true);
});
