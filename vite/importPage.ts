import type { Plugin } from "vite";

/** Pfad des Manifests der PC-App unter der Basis der Fassung. */
export function importManifestPath(base: string): string {
  return `${base}import/manifest.webmanifest`;
}

/**
 * Manifest der PC-App. Es entsteht beim Build, weil Kennung, Bereich und
 * Symbole von der Basis der Fassung abhängen (/ oder /mein/).
 */
export function importManifest(base: string): Record<string, unknown> {
  const scope = `${base}import/`;
  return {
    id: scope,
    name: "ImpfPass am PC",
    short_name: "ImpfPass PC",
    description: "Alte Impfungen aus dem Papier-Impfpass übernehmen",
    lang: "de",
    start_url: scope,
    scope,
    display: "standalone",
    theme_color: "#ffffff",
    background_color: "#ffffff",
    icons: [
      { src: `${base}pwa-192x192.png`, sizes: "192x192", type: "image/png" },
      { src: `${base}pwa-512x512.png`, sizes: "512x512", type: "image/png" },
      {
        src: `${base}maskable-icon-512x512.png`,
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}

// Jedes <link> mit rel="manifest", egal in welcher Reihenfolge die Attribute
// stehen, mit welchen Anführungszeichen und mit welchen weiteren Attributen.
const MANIFEST_LINK =
  /\s*<link\b[^>]*\srel\s*=\s*(["']?)manifest\1(?=[\s/>])[^>]*>/gi;

/**
 * Ersetzt in der Seite der PC-App alle Manifest-Links durch genau einen auf
 * ihr eigenes Manifest. vite-plugin-pwa hängt an jede Seite den Link auf das
 * Manifest der Handy-App; mit ihm ließe sich die PC-App nicht getrennt
 * installieren.
 */
export function importPageHtml(html: string, base: string): string {
  const link = `<link rel="manifest" href="${importManifestPath(base)}" />`;
  return html.replace(MANIFEST_LINK, "").replace("</head>", `${link}\n</head>`);
}

/** Manifest und Manifest-Link der PC-App unter `<Basis>import/`. */
export function importPagePlugin(base: string): Plugin {
  return {
    name: "impfpass-import-page",
    // Beides ist nötig, geprüft mit `npm run build`: vite-plugin-pwa fügt den
    // Link mit order "post" ein. Ohne enforce "post" oder ohne order "post"
    // läuft dieser Hook davor, und der Link der Handy-App bleibt stehen.
    enforce: "post",
    transformIndexHtml: {
      order: "post",
      handler(html: string, ctx) {
        if (!ctx.path.startsWith("/import/")) return html;
        return importPageHtml(html, base);
      },
    },
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "import/manifest.webmanifest",
        source: `${JSON.stringify(importManifest(base), null, 2)}\n`,
      });
    },
  };
}
