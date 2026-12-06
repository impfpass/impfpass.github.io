import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach } from "vitest";

beforeEach(() => {
  // Jeder Test beginnt mit leerer Datenbank und auf der Startseite, und ohne
  // gespeicherte Einstellungen der PC-App. Tests mit
  // `@vitest-environment node` haben kein window.
  globalThis.indexedDB = new IDBFactory();
  if (typeof window !== "undefined") {
    window.history.replaceState(null, "", "/");
    window.localStorage.clear();
  }
});

afterEach(() => {
  cleanup();
});

// jsdom kennt ResizeObserver nicht, Radix Switch und Checkbox brauchen ihn.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
