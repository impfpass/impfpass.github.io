import {
  calendarStateSchema,
  gtdConnectionSchema,
  gtdSentSchema,
  gtdStateSchema,
  ruleStateSchema,
} from "../formats/schemas";
import type {
  CalendarState,
  Decision,
  GtdConnection,
  GtdSent,
  GtdState,
  Person,
  RuleState,
  Settings,
  Vaccination,
} from "../model";
import { DEFAULT_SETTINGS, normalizeListSort } from "../model";
import {
  CONNECTION_KEY,
  openDatabase,
  SETTINGS_KEY,
  STORE_NAMES,
  type DatabaseEvents,
  type ImpfPassDatabase,
} from "./db";

export type { DatabaseEvents } from "./db";

/** Der Browser lässt kein Speichern zu, etwa im privaten Modus. */
export class StorageUnavailableError extends Error {
  constructor(options?: ErrorOptions) {
    super("IndexedDB ist nicht verfügbar", options);
    this.name = "StorageUnavailableError";
  }
}

export interface BackupData {
  persons: Person[];
  vaccinations: Vaccination[];
  decisions: Decision[];
  settings: Settings;
}

/** Schreibvorgänge beim Übernehmen von Profilen (src/core/profiles/merge.ts). */
export interface ProfileWrites {
  persons: Person[];
  vaccinations: Vaccination[];
  deleteVaccinationIds: string[];
  decisions: Decision[];
}

export interface Repository {
  getPersons(): Promise<Person[]>;
  savePerson(p: Person): Promise<void>;
  /**
   * Löscht in einer Transaktion die Person, ihre Impfungen, Entscheidungen
   * und ihren Regel-Stand. Der GTD-Stand bleibt, bis die Rückzüge übergeben
   * sind.
   */
  deletePerson(personId: string): Promise<void>;
  /**
   * Liest alle Profile und schreibt, was `plan` daraus macht, alles oder
   * nichts und in einer Transaktion: Dazwischen kann auch ein anderer Tab
   * nichts ändern. Wirft `plan`, bleibt alles, wie es ist.
   */
  applyProfileWrites(
    plan: (stored: Omit<BackupData, "settings">) => ProfileWrites,
  ): Promise<void>;
  getVaccinations(personId: string): Promise<Vaccination[]>;
  saveVaccination(v: Vaccination): Promise<void>;
  deleteVaccination(id: string): Promise<void>;
  /**
   * Speichert alle oder keine in einer einzigen Transaktion. Eine Impfung
   * mit vorhandener ID ersetzt die gespeicherte.
   */
  addVaccinations(vs: Vaccination[]): Promise<void>;
  /**
   * Liest die Impfungen der Person und speichert, was `change` daraus macht,
   * in einer Transaktion: Ein zweiter Aufruf sieht schon, was der erste
   * schreibt. Gibt die gespeicherten zurück.
   */
  updateVaccinations(
    personId: string,
    change: (vs: Vaccination[]) => Vaccination[],
  ): Promise<Vaccination[]>;
  getDecisions(personId: string): Promise<Decision[]>;
  /**
   * Speichert alle oder keine, in einer Transaktion. Je Person und Empfehlung
   * gibt es eine Entscheidung; eine neue ersetzt die alte.
   */
  saveDecisions(ds: Decision[]): Promise<void>;
  /** Löscht alle oder keine, in einer Transaktion. */
  deleteDecisions(personId: string, ids: string[]): Promise<void>;
  /** null, wenn nichts gespeichert ist oder der Eintrag nicht lesbar ist. */
  getRuleState(personId: string): Promise<RuleState | null>;
  /** Startet die Transaktion beim Aufruf, also in Aufrufreihenfolge. */
  saveRuleState(s: RuleState): Promise<void>;
  /** null, wenn nichts gespeichert ist oder der Eintrag nicht lesbar ist. */
  getGtdState(personId: string): Promise<GtdState | null>;
  saveGtdState(s: GtdState): Promise<void>;
  /** Alle lesbaren GTD-Stände; unlesbare fallen weg. */
  getAllGtdStates(): Promise<GtdState[]>;
  /**
   * Speichert `put`, entfernt die Stände der Personen in `remove` und schreibt
   * die Kennungen in `sent`, alles in einer Transaktion oder nichts.
   */
  updateGtdStates(
    put: GtdState[],
    remove: string[],
    sent: GtdSent[],
  ): Promise<void>;
  /** Alle lesbaren geschickten Kennungen; unlesbare fallen weg. */
  getGtdSent(): Promise<GtdSent[]>;
  /** Alle oder keine; eine Kennung ersetzt ihren alten Stand. */
  saveGtdSent(sent: GtdSent[]): Promise<void>;
  /** null, wenn nichts gespeichert ist oder der Eintrag nicht lesbar ist. */
  getGtdConnection(): Promise<GtdConnection | null>;
  /** null entfernt die Verbindung. */
  saveGtdConnection(c: GtdConnection | null): Promise<void>;
  /** Alle lesbaren Kalender-Stände; unlesbare fallen weg. */
  getAllCalendarStates(): Promise<CalendarState[]>;
  /** Speichert `put` und entfernt die Stände der Personen in `remove`, in einem Zug. */
  updateCalendarStates(put: CalendarState[], remove: string[]): Promise<void>;
  /** Voreinstellungen, wenn nichts gespeichert ist. */
  getSettings(): Promise<Settings>;
  saveSettings(s: Settings): Promise<void>;
  exportAll(): Promise<BackupData>;
  /**
   * Ersetzt alle Daten in einer einzigen Transaktion. Die GTD- und die
   * Kalender-Stände, die geschickten Kennungen und die Verbindung bleiben:
   * Sie beschreiben, was im GTD und im Kalender steht, nicht die Daten der App.
   */
  replaceAll(data: BackupData): Promise<void>;
}

export async function openRepository(
  events?: DatabaseEvents,
): Promise<Repository> {
  if (typeof indexedDB === "undefined" || indexedDB === null) {
    throw new StorageUnavailableError();
  }
  let db: ImpfPassDatabase;
  try {
    db = await openDatabase(events);
  } catch (cause) {
    throw new StorageUnavailableError({ cause });
  }
  return createRepository(db);
}

/** Was `replaceAll` stehen lässt. */
const KEPT_ON_REPLACE: ReadonlySet<(typeof STORE_NAMES)[number]> = new Set([
  "gtdStates",
  "gtdSent",
  "gtdConnection",
  "calendarStates",
]);

/**
 * Stellt für jeden Wert eine Anfrage in derselben Transaktion: Alle gelten oder
 * keine.
 */
async function allOrNone<V>(
  tx: { abort(): void; done: Promise<void> },
  values: V[],
  request: (value: V) => Promise<unknown>,
): Promise<void> {
  const requests: Promise<unknown>[] = [];
  try {
    for (const value of values) requests.push(request(value));
  } catch (error) {
    // Ein synchron geworfener Fehler (etwa DataCloneError) bricht die
    // Transaktion nicht von selbst ab; die schon gestellten Anfragen würden
    // sonst gelten.
    tx.abort();
    await Promise.allSettled([...requests, tx.done]);
    throw error;
  }
  await Promise.all([...requests, tx.done]);
}

function createRepository(db: ImpfPassDatabase): Repository {
  const getSettings = async (): Promise<Settings> => {
    const stored = await db.get("settings", SETTINGS_KEY);
    const settings = { ...DEFAULT_SETTINGS, ...stored };
    return { ...settings, listSort: normalizeListSort(settings.listSort) };
  };

  return {
    getPersons: () => db.getAll("persons"),
    savePerson: async (p) => {
      await db.put("persons", p);
    },
    deletePerson: async (personId) => {
      const tx = db.transaction(
        ["persons", "vaccinations", "decisions", "ruleStates"],
        "readwrite",
      );
      const vaccinations = tx.objectStore("vaccinations");
      const decisions = tx.objectStore("decisions");
      const [vaccinationIds, allDecisions] = await Promise.all([
        vaccinations.index("byPerson").getAllKeys(personId),
        decisions.getAll(),
      ]);
      await Promise.all([
        tx.objectStore("persons").delete(personId),
        ...vaccinationIds.map((id) => vaccinations.delete(id)),
        ...allDecisions
          .filter((d) => d.personId === personId)
          .map((d) => decisions.delete([d.personId, d.recommendationId])),
        tx.objectStore("ruleStates").delete(personId),
        tx.done,
      ]);
    },
    applyProfileWrites: async (plan) => {
      const tx = db.transaction(
        ["persons", "vaccinations", "decisions"],
        "readwrite",
      );
      const [persons, vaccinations, decisions] = await Promise.all([
        tx.objectStore("persons").getAll(),
        tx.objectStore("vaccinations").getAll(),
        tx.objectStore("decisions").getAll(),
      ]);
      const requests: Promise<unknown>[] = [];
      try {
        const w = plan({ persons, vaccinations, decisions });
        for (const p of w.persons) {
          requests.push(tx.objectStore("persons").put(p));
        }
        for (const id of w.deleteVaccinationIds) {
          requests.push(tx.objectStore("vaccinations").delete(id));
        }
        for (const v of w.vaccinations) {
          requests.push(tx.objectStore("vaccinations").put(v));
        }
        for (const d of w.decisions) {
          requests.push(tx.objectStore("decisions").put(d));
        }
      } catch (error) {
        // Wie in allOrNone: Ein synchron geworfener Fehler bricht die
        // Transaktion nicht von selbst ab.
        tx.abort();
        await Promise.allSettled([...requests, tx.done]);
        throw error;
      }
      await Promise.all([...requests, tx.done]);
    },
    getVaccinations: (personId) =>
      db.getAllFromIndex("vaccinations", "byPerson", personId),
    saveVaccination: async (v) => {
      await db.put("vaccinations", v);
    },
    deleteVaccination: (id) => db.delete("vaccinations", id),
    addVaccinations: async (vs) => {
      if (vs.length === 0) return;
      const tx = db.transaction("vaccinations", "readwrite");
      await allOrNone(tx, vs, (v) => tx.store.put(v));
    },
    updateVaccinations: async (personId, change) => {
      const tx = db.transaction("vaccinations", "readwrite");
      const changed = change(await tx.store.index("byPerson").getAll(personId));
      await allOrNone(tx, changed, (v) => tx.store.put(v));
      return changed;
    },
    // Wenige Einträge je Gerät, ein Index lohnt sich nicht.
    getDecisions: async (personId) =>
      (await db.getAll("decisions")).filter((d) => d.personId === personId),
    saveDecisions: async (ds) => {
      const tx = db.transaction("decisions", "readwrite");
      await allOrNone(tx, ds, (d) => tx.store.put(d));
    },
    deleteDecisions: async (personId, ids) => {
      const tx = db.transaction("decisions", "readwrite");
      await allOrNone(tx, ids, (id) => tx.store.delete([personId, id]));
    },
    getRuleState: async (personId) => {
      const stored: unknown = await db.get("ruleStates", personId);
      if (stored === undefined) return null;
      // Ein unlesbarer Stand wird verworfen und neu berechnet.
      const parsed = ruleStateSchema.safeParse(stored);
      return parsed.success ? parsed.data : null;
    },
    saveRuleState: async (s) => {
      await db.put("ruleStates", s);
    },
    getGtdState: async (personId) => {
      const stored: unknown = await db.get("gtdStates", personId);
      if (stored === undefined) return null;
      // Ein unlesbarer Stand wird verworfen; dann gilt alles einmal als offen.
      const parsed = gtdStateSchema.safeParse(stored);
      return parsed.success ? parsed.data : null;
    },
    saveGtdState: async (s) => {
      await db.put("gtdStates", s);
    },
    getAllGtdStates: async () => {
      const stored: unknown[] = await db.getAll("gtdStates");
      return stored.flatMap((s) => {
        const parsed = gtdStateSchema.safeParse(s);
        return parsed.success ? [parsed.data] : [];
      });
    },
    updateGtdStates: async (put, remove, sent) => {
      const tx = db.transaction(["gtdStates", "gtdSent"], "readwrite");
      const states = tx.objectStore("gtdStates");
      const writes: (() => Promise<unknown>)[] = [
        ...remove.map((personId) => () => states.delete(personId)),
        ...put.map((s) => () => states.put(s)),
        ...sent.map((s) => () => tx.objectStore("gtdSent").put(s)),
      ];
      await allOrNone(tx, writes, (write) => write());
    },
    getGtdSent: async () => {
      const stored: unknown[] = await db.getAll("gtdSent");
      return stored.flatMap((s) => {
        const parsed = gtdSentSchema.safeParse(s);
        return parsed.success ? [parsed.data] : [];
      });
    },
    saveGtdSent: async (sent) => {
      const tx = db.transaction("gtdSent", "readwrite");
      await allOrNone(tx, sent, (s) => tx.store.put(s));
    },
    getGtdConnection: async () => {
      const stored: unknown = await db.get("gtdConnection", CONNECTION_KEY);
      const parsed = gtdConnectionSchema.safeParse(stored);
      return parsed.success ? parsed.data : null;
    },
    saveGtdConnection: async (c) => {
      if (c === null) await db.delete("gtdConnection", CONNECTION_KEY);
      else await db.put("gtdConnection", c, CONNECTION_KEY);
    },
    getAllCalendarStates: async () => {
      const stored: unknown[] = await db.getAll("calendarStates");
      // Ein unlesbarer Stand wird verworfen; dann gilt für die Person alles
      // einmal als neu.
      return stored.flatMap((s) => {
        const parsed = calendarStateSchema.safeParse(s);
        return parsed.success ? [parsed.data] : [];
      });
    },
    updateCalendarStates: async (put, remove) => {
      const tx = db.transaction("calendarStates", "readwrite");
      await Promise.all([
        ...remove.map((personId) => tx.store.delete(personId)),
        ...put.map((s) => tx.store.put(s)),
        tx.done,
      ]);
    },
    getSettings,
    saveSettings: async (s) => {
      await db.put("settings", s, SETTINGS_KEY);
    },
    exportAll: async () => {
      const tx = db.transaction(
        ["persons", "vaccinations", "decisions", "settings"],
        "readonly",
      );
      const [persons, vaccinations, decisions, stored] = await Promise.all([
        tx.objectStore("persons").getAll(),
        tx.objectStore("vaccinations").getAll(),
        tx.objectStore("decisions").getAll(),
        tx.objectStore("settings").get(SETTINGS_KEY),
        tx.done,
      ]);
      return {
        persons,
        vaccinations,
        decisions,
        settings: { ...DEFAULT_SETTINGS, ...stored },
      };
    },
    replaceAll: async (data) => {
      // Auch den Regel-Stand leeren: Er gehört zu den alten Daten und wird
      // neu berechnet. Die GTD- und die Kalender-Stände, die Kennungen und die
      // Verbindung bleiben: Sie beschreiben, was im GTD und im Kalender steht. Für Personen, die die
      // Sicherung nicht kennt, ergeben sie bei der nächsten Übergabe Rückzüge
      // und im Kalender Termine zum Löschen.
      // Anfragen einer Transaktion laufen in der gestellten Reihenfolge, die
      // clear-Aufrufe also vor den put-Aufrufen.
      const tx = db.transaction(STORE_NAMES, "readwrite");
      const requests: Promise<unknown>[] = [];
      try {
        for (const name of STORE_NAMES) {
          if (KEPT_ON_REPLACE.has(name)) continue;
          requests.push(tx.objectStore(name).clear());
        }
        for (const p of data.persons) {
          requests.push(tx.objectStore("persons").put(p));
        }
        for (const v of data.vaccinations) {
          requests.push(tx.objectStore("vaccinations").put(v));
        }
        for (const d of data.decisions) {
          requests.push(tx.objectStore("decisions").put(d));
        }
        requests.push(
          tx.objectStore("settings").put(data.settings, SETTINGS_KEY),
        );
      } catch (error) {
        // Ein synchron geworfener Fehler (etwa ein Eintrag ohne ID) bricht die
        // Transaktion nicht von selbst ab. Ohne abort() blieben die Stores leer.
        tx.abort();
        await Promise.allSettled([...requests, tx.done]);
        throw error;
      }
      await Promise.all([...requests, tx.done]);
    },
  };
}

/** Bittet den Browser um dauerhaften Speicher. false, wenn er das nicht kann. */
export async function requestPersistence(): Promise<boolean> {
  try {
    if (typeof navigator === "undefined" || !navigator.storage?.persist) {
      return false;
    }
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}
