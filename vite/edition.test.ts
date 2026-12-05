import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import {
  basePath,
  editionAliases,
  editionDefine,
  editionFromMode,
  outDir,
  PERSONAL_BASE,
} from "./edition.ts";

it("nur der Modus public wählt die öffentliche Fassung", () => {
  expect(editionFromMode("public")).toBe("public");
  for (const mode of ["personal", "development", "production", ""]) {
    expect(editionFromMode(mode)).toBe("personal");
  }
});

it("nur der Build der eigenen Fassung liegt unter /mein/", () => {
  expect(PERSONAL_BASE).toBe("/mein/");
  expect(basePath("public", "build")).toBe("/");
  expect(basePath("personal", "build")).toBe("/mein/");
  expect(basePath("personal", "serve")).toBe("/");
  expect(basePath("public", "serve")).toBe("/");
});

it("die eigene Fassung landet in dist/mein", () => {
  expect(outDir("public")).toBe("dist");
  expect(outDir("personal")).toBe("dist/mein");
});

it("die Fassung steht im Code als import.meta.env.VITE_EDITION", () => {
  expect(editionDefine("public")).toEqual({
    "import.meta.env.VITE_EDITION": '"public"',
  });
  expect(editionDefine("personal")).toEqual({
    "import.meta.env.VITE_EDITION": '"personal"',
  });
});

it("nur im öffentlichen Build zeigt @/app/gtd/feature auf den Stummel", () => {
  const src = "/repo/src";
  const [stub, at] = editionAliases("public", src);
  expect(stub.replacement).toBe("/repo/src/app/gtd/feature.public.ts");
  expect(stub.find).toBeInstanceOf(RegExp);
  const find = stub.find as RegExp;
  expect(find.test("@/app/gtd/feature")).toBe(true);
  for (const other of [
    "@/app/gtd/featureTypes",
    "@/app/gtd/feature.public",
    "./gtd/feature",
    "x@/app/gtd/feature",
  ])
    expect(find.test(other)).toBe(false);
  // Der Stummel steht vor dem allgemeinen @-Alias, sonst griffe der zuerst.
  expect(at).toEqual({ find: "@", replacement: src });
  expect(editionAliases("personal", src)).toEqual([
    { find: "@", replacement: src },
  ]);
});

it("npm run preview zeigt beide Fassungen unter ihren Adressen", () => {
  // Ohne --mode public liefe die Vorschau als eigene Fassung: dist/mein an der
  // Wurzel, deren HTML aber auf /mein/assets/ zeigt. Mit der öffentlichen
  // Fassung liegt dist/ an der Wurzel und dist/mein/ unter /mein/.
  const { scripts } = JSON.parse(readFileSync("package.json", "utf8")) as {
    scripts: Record<string, string>;
  };
  expect(scripts.preview).toBe("vite preview --mode public");
});
