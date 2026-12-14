import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type {
  CalendarState,
  Decision,
  GtdState,
  Person,
  RuleState,
  Settings,
  Vaccination,
} from "../model";

/**
 * Datenbank der laufenden Fassung. Die öffentliche behält den bisherigen
 * Namen, damit vorhandene Daten bleiben. Die eigene unter /mein/ liegt auf
 * demselben Ursprung und bekommt deshalb eine eigene Datenbank.
 *
 * Die Bedingung steht direkt am Wert, den Vite fest einsetzt, ohne Umweg über
 * eine Hilfsfunktion. Nur so lässt der öffentliche Build den Namen der
 * eigenen Fassung weg (`vite/editionCheck.ts`). Ohne Angabe, wie bei
 * `npm run dev`, gilt die eigene Fassung.
 */
export function dbName(): string {
  return import.meta.env.VITE_EDITION === "public"
    ? "impfpass"
    : "impfpass-personal";
}

export const DB_VERSION = 2;
export const SETTINGS_KEY = "settings";

export interface ImpfPassDB extends DBSchema {
  persons: { key: string; value: Person };
  vaccinations: {
    key: string;
    value: Vaccination;
    indexes: { byPerson: string };
  };
  decisions: { key: [string, string]; value: Decision };
  ruleStates: { key: string; value: RuleState };
  gtdStates: { key: string; value: GtdState };
  calendarStates: { key: string; value: CalendarState };
  settings: { key: string; value: Settings };
}

export type ImpfPassDatabase = IDBPDatabase<ImpfPassDB>;

export const STORE_NAMES = [
  "persons",
  "vaccinations",
  "decisions",
  "ruleStates",
  "gtdStates",
  "calendarStates",
  "settings",
] as const;

export interface DatabaseEvents {
  /**
   * Eine neuere App-Version (etwa in einem anderen Tab) will die Datenbank
   * aktualisieren. Die Verbindung ist dann schon geschlossen; die App sollte
   * neu laden, um die neue Version zu bekommen.
   */
  onVersionChange?: () => void;
  /** Der Browser hat die Verbindung abgebrochen (kommt in WebKit vor). */
  onTerminated?: () => void;
}

/**
 * Öffnet die Datenbank. Version 2 (Release 1.3) legt nur den Store
 * `calendarStates` an; vorhandene Daten bleiben, wie sie sind.
 */
export async function openDatabase(
  events: DatabaseEvents = {},
): Promise<ImpfPassDatabase> {
  const db = await openDB<ImpfPassDB>(dbName(), DB_VERSION, {
    blocking() {
      // Ohne Schließen bliebe die neuere Version hängen, bis jeder Tab mit
      // dieser Version zu ist.
      db.close();
      events.onVersionChange?.();
    },
    terminated() {
      events.onTerminated?.();
    },
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
        db.createObjectStore("persons", { keyPath: "id" });
        const vaccinations = db.createObjectStore("vaccinations", {
          keyPath: "id",
        });
        vaccinations.createIndex("byPerson", "personId");
        db.createObjectStore("decisions", {
          keyPath: ["personId", "recommendationId"],
        });
        db.createObjectStore("ruleStates", { keyPath: "personId" });
        db.createObjectStore("gtdStates", { keyPath: "personId" });
        db.createObjectStore("settings");
      }
      if (oldVersion < 2) {
        db.createObjectStore("calendarStates", { keyPath: "personId" });
      }
    },
  });
  return db;
}
