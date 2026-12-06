import { afterEach, vi } from "vitest";
import {
  PC_TOUR_KEY,
  readTourDismissed,
  writeTourDismissed,
} from "./tourSetting";

afterEach(() => {
  vi.restoreAllMocks();
});

it("ohne Eintrag ist die Tour an", () => {
  expect(readTourDismissed()).toBe(false);
});

it("schreibt und löscht den Eintrag", () => {
  expect(writeTourDismissed(true)).toBe(true);
  expect(localStorage.getItem("impfpass-import-tour-dismissed")).toBe("1");
  expect(readTourDismissed()).toBe(true);

  expect(writeTourDismissed(false)).toBe(true);
  expect(localStorage.getItem("impfpass-import-tour-dismissed")).toBeNull();
  expect(readTourDismissed()).toBe(false);
});

it("wirft localStorage, gilt die Tour als an und Schreiben meldet false", () => {
  const fail = () => {
    throw new Error("Speicher gesperrt");
  };
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(fail);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(fail);
  vi.spyOn(Storage.prototype, "removeItem").mockImplementation(fail);

  expect(readTourDismissed()).toBe(false);
  expect(writeTourDismissed(true)).toBe(false);
  expect(writeTourDismissed(false)).toBe(false);
});

it("der Schlüssel passt auf kein Muster der Build-Prüfung", () => {
  expect(PC_TOUR_KEY).not.toMatch(/-personal/);
});
