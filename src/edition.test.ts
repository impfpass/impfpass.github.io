import { afterEach, expect, it, vi } from "vitest";
import { currentEdition } from "./edition";

afterEach(() => {
  vi.unstubAllEnvs();
});

it("ohne Angabe gilt die eigene Fassung", () => {
  expect(currentEdition()).toBe("personal");
});

it("VITE_EDITION=public wählt die öffentliche Fassung", () => {
  vi.stubEnv("VITE_EDITION", "public");
  expect(currentEdition()).toBe("public");
});

it("ein anderer Wert wählt die eigene Fassung", () => {
  vi.stubEnv("VITE_EDITION", "irgendwas");
  expect(currentEdition()).toBe("personal");
});
