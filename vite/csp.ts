import type { Plugin } from "vite";
import type { Edition } from "./edition.ts";

/**
 * Strikte Content-Security-Policy: nur eigene Quellen und keine
 * Inline-Skripte. Die öffentliche Fassung verbindet sich mit nichts anderem.
 * Die eigene darf zusätzlich zu jeder https-Adresse, weil sie Erinnerungen an
 * die GTD-App schickt und deren Adresse nicht in diesem öffentlichen Repo
 * stehen darf.
 */
export function cspFor(edition: Edition): string {
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    edition === "public" ? "connect-src 'self'" : "connect-src 'self' https:",
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");
}

/**
 * Setzt die CSP als meta-Tag in index.html. Nur beim Build, weil der
 * Dev-Server Inline-Skripte braucht.
 */
export function cspPlugin(edition: Edition): Plugin {
  return {
    name: "impfpass-csp",
    apply: "build",
    transformIndexHtml() {
      return [
        {
          tag: "meta",
          attrs: {
            "http-equiv": "Content-Security-Policy",
            content: cspFor(edition),
          },
          injectTo: "head-prepend",
        },
      ];
    },
  };
}
