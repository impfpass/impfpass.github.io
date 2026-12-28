import { expect, it } from "vitest";
import { cspFor, cspPlugin } from "./csp";

it("wirkt nur beim Build", () => {
  expect(cspPlugin("public").apply).toBe("build");
  expect(cspPlugin("personal").apply).toBe("build");
});

it.each(["public", "personal"] as const)(
  "setzt die Content-Security-Policy als erstes Element in den Kopf (%s)",
  (edition) => {
    // Der Hook braucht keinen Plugin-Kontext und keine Argumente.
    const hook = cspPlugin(edition)
      .transformIndexHtml as unknown as () => unknown;
    expect(hook()).toEqual([
      {
        tag: "meta",
        attrs: {
          "http-equiv": "Content-Security-Policy",
          content: cspFor(edition),
        },
        injectTo: "head-prepend",
      },
    ]);
  },
);

it("erlaubt nur eigene Quellen und keine Inline-Skripte", () => {
  expect(cspFor("public")).toBe(
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'",
  );
});

it("lässt die eigene Fassung zusätzlich nur verschlüsselt zu anderen Adressen", () => {
  expect(cspFor("personal")).toBe(
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' https:; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'",
  );
});
