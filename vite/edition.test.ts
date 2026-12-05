import { expect, it } from "vitest";
import {
  basePath,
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
