import type { VitePWAOptions } from "vite-plugin-pwa";
import type { Edition } from "./edition.ts";

/**
 * Einstellungen für vite-plugin-pwa: Manifest und Service Worker je Fassung.
 * Die öffentliche Fassung liegt an der Wurzel, die eigene unter `base`
 * (/mein/), beide auf demselben Ursprung.
 */
export function pwaOptions(
  edition: Edition,
  base: string,
): Partial<VitePWAOptions> {
  return {
    registerType: "autoUpdate",
    // Registrierung als eigene Datei, keine Inline-Skripte (CSP)
    injectRegister: "script",
    includeAssets: ["favicon.ico", "icon.svg", "apple-touch-icon-180x180.png"],
    manifest: {
      id: base,
      name: edition === "personal" ? "ImpfPass (eigene Fassung)" : "ImpfPass",
      short_name: "ImpfPass",
      description: "Dein Impfpass auf dem Handy",
      lang: "de",
      start_url: `${base}#/`,
      scope: base,
      display: "standalone",
      theme_color: "#ffffff",
      background_color: "#ffffff",
      icons: [
        { src: "pwa-64x64.png", sizes: "64x64", type: "image/png" },
        { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
        { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
        {
          src: "maskable-icon-512x512.png",
          sizes: "512x512",
          type: "image/png",
          purpose: "maskable",
        },
      ],
    },
    workbox: {
      globPatterns: ["**/*.{js,css,html,ico,png,svg,webmanifest,txt,json}"],
      // Workbox löscht hiermit jeden Precache, dessen Name den eigenen Bereich
      // enthält. https://impfpass.github.io/ steckt auch im Namen des Caches der
      // eigenen Fassung (…/mein/), deshalb räumt die öffentliche Fassung nicht ab.
      cleanupOutdatedCaches: edition === "personal",
      // Die PC-App liegt unter <Basis>import/ und hat eine eigene Seite. Die
      // öffentliche Fassung lässt außerdem die eigene unter /mein/ in Ruhe.
      // Auch ohne Schrägstrich am Ende: Workbox prüft Pfad und Suche, und
      // GitHub Pages leitet /mein erst übers Netz auf /mein/ um.
      navigateFallbackDenylist:
        edition === "personal"
          ? [/^\/mein\/import(?:[/?]|$)/]
          : [/^\/import(?:[/?]|$)/, /^\/mein(?:[/?]|$)/],
      // Neue Version sofort aktivieren und die offenen Seiten übernehmen. Mit
      // injectRegister "script" setzt das Plugin das nicht selbst. Beide Seiten
      // (Handy-App und PC-App unter /import/) laden ihren Code beim Start. Zur
      // Laufzeit holt nur die Handy-App die Lizenzdateien; eine noch offene alte
      // Seite kann dabei die Dateien der neuen Version bekommen. Deshalb prüft
      // src/app/settings/licenseData.ts das Format der Übersicht.
      skipWaiting: true,
      clientsClaim: true,
    },
  };
}
