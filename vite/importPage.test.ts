import { describe, expect, it } from "vitest";
import type { IndexHtmlTransformContext } from "vite";
import {
  importManifest,
  importManifestPath,
  importPageHtml,
  importPagePlugin,
} from "./importPage.ts";

function page(base: string): string {
  return `<head>
<title>ImpfPass am PC</title>
<link rel="manifest" href="${base}manifest.webmanifest">
</head>`;
}

const manifestLinks = (html: string) =>
  [...html.matchAll(/<link rel="manifest" href="([^"]+)"/g)].map((m) => m[1]);

describe("importManifest", () => {
  it("das Manifest der PC-App folgt der Basis", () => {
    expect(importManifest("/mein/")).toMatchObject({
      id: "/mein/import/",
      start_url: "/mein/import/",
      scope: "/mein/import/",
      name: "ImpfPass am PC",
      short_name: "ImpfPass PC",
      display: "standalone",
    });
    expect(importManifest("/")).toMatchObject({
      id: "/import/",
      start_url: "/import/",
      scope: "/import/",
    });
  });

  it("die Symbole liegen unter der Basis", () => {
    expect(JSON.stringify(importManifest("/mein/"))).toContain(
      '"/mein/pwa-192x192.png"',
    );
    expect(JSON.stringify(importManifest("/"))).toContain('"/pwa-192x192.png"');
  });

  it("der Pfad des Manifests folgt der Basis", () => {
    expect(importManifestPath("/")).toBe("/import/manifest.webmanifest");
    expect(importManifestPath("/mein/")).toBe(
      "/mein/import/manifest.webmanifest",
    );
  });
});

describe("importPageHtml", () => {
  it("die PC-Seite verweist genau einmal auf ihr eigenes Manifest", () => {
    for (const base of ["/", "/mein/"]) {
      expect(manifestLinks(importPageHtml(page(base), base))).toEqual([
        importManifestPath(base),
      ]);
    }
  });

  it("erkennt Manifest-Links unabhängig von Reihenfolge, Anführungszeichen und weiteren Attributen", () => {
    const html = `<head>
<link rel="icon" href="/favicon.svg">
<link href="/manifest.webmanifest" rel="manifest">
<link rel='manifest' href='/manifest.webmanifest' crossorigin="use-credentials" />
<LINK REL="manifest" HREF="/manifest.webmanifest">
<link rel=manifest href=/manifest.webmanifest>
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
</head>`;
    const out = importPageHtml(html, "/");
    expect(out.match(/rel=["']?manifest/gi)).toHaveLength(1);
    expect(manifestLinks(out)).toEqual(["/import/manifest.webmanifest"]);
    expect(out).toContain('<link rel="icon" href="/favicon.svg">');
    expect(out).toContain(
      '<link rel="apple-touch-icon" href="/apple-touch-icon.png">',
    );
  });
});

describe("importPagePlugin", () => {
  function transform(base: string, path: string): string {
    const hook = importPagePlugin(base).transformIndexHtml;
    if (typeof hook !== "object" || hook === null || !("handler" in hook)) {
      throw new Error("transformIndexHtml has no handler");
    }
    const ctx = { path } as IndexHtmlTransformContext;
    return hook.handler.call({} as never, page(base), ctx) as string;
  }

  it("ändert nur Seiten unter /import/", () => {
    expect(manifestLinks(transform("/mein/", "/import/index.html"))).toEqual([
      "/mein/import/manifest.webmanifest",
    ]);
    expect(manifestLinks(transform("/", "/import/"))).toEqual([
      "/import/manifest.webmanifest",
    ]);
  });

  it("lässt die Seite der Handy-App und andere Pfade unverändert", () => {
    expect(transform("/", "/index.html")).toBe(page("/"));
    expect(transform("/mein/", "/important.html")).toBe(page("/mein/"));
  });
});
