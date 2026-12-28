import { openDB, unwrap } from "idb";
import { DB_VERSION, dbName, openDatabase } from "./db";

const timeout = (ms: number) =>
  new Promise<"timeout">((resolve) => setTimeout(() => resolve("timeout"), ms));

it("gibt die Verbindung frei, wenn eine neuere Version die Datenbank öffnen will", async () => {
  const onVersionChange = vi.fn();
  await openDatabase({ onVersionChange });

  const newer = openDB(dbName(), DB_VERSION + 1);
  const result = await Promise.race([newer, timeout(1000)]);

  expect(result).not.toBe("timeout");
  expect(onVersionChange).toHaveBeenCalledTimes(1);
  (await newer).close();
});

it("meldet, wenn der Browser die Verbindung abbricht", async () => {
  const onTerminated = vi.fn();
  const db = await openDatabase({ onTerminated });

  // Der Browser schickt dann "close" an die Verbindung. fake-indexeddb nimmt
  // nur Objekte in der Form seines eigenen FakeEvent an (nicht exportiert).
  const close = {
    type: "close",
    initialized: true,
    dispatched: false,
    bubbles: false,
    eventPath: [],
    NONE: 0,
    CAPTURING_PHASE: 1,
    AT_TARGET: 2,
    BUBBLING_PHASE: 3,
  };
  unwrap(db).dispatchEvent(close as unknown as Event);

  expect(onTerminated).toHaveBeenCalledTimes(1);
});

describe("Datenbank je Fassung", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("die öffentliche Fassung behält die bisherige Datenbank", () => {
    vi.stubEnv("VITE_EDITION", "public");
    expect(dbName()).toBe("impfpass");
  });

  it("ohne Angabe gilt die eigene Fassung mit eigener Datenbank, wie bei npm run dev", () => {
    expect(dbName()).toBe("impfpass-personal");
  });

  it("ein anderer Wert wählt die eigene Fassung", () => {
    vi.stubEnv("VITE_EDITION", "irgendwas");
    expect(dbName()).toBe("impfpass-personal");
  });

  it("die öffentliche Fassung öffnet die Datenbank impfpass", async () => {
    // Wer ImpfPass schon nutzt, findet seine Daten nach dem Umbau wieder.
    vi.stubEnv("VITE_EDITION", "public");
    const db = await openDatabase();
    db.close();
    const names = (await indexedDB.databases()).map((d) => d.name);
    expect(names).toEqual(["impfpass"]);
  });

  it("die eigene Fassung öffnet die Datenbank impfpass-personal", async () => {
    const db = await openDatabase();
    db.close();
    const names = (await indexedDB.databases()).map((d) => d.name);
    expect(names).toEqual(["impfpass-personal"]);
  });
});

it("das Upgrade von Version 1 legt calendarStates an und behält alle Daten", async () => {
  // Die Datenbank, wie Version 1.2 sie angelegt hat.
  const old = await openDB(dbName(), 1, {
    upgrade(db) {
      db.createObjectStore("persons", { keyPath: "id" });
      db.createObjectStore("vaccinations", {
        keyPath: "id",
      }).createIndex("byPerson", "personId");
      db.createObjectStore("decisions", {
        keyPath: ["personId", "recommendationId"],
      });
      db.createObjectStore("ruleStates", { keyPath: "personId" });
      db.createObjectStore("gtdStates", { keyPath: "personId" });
      db.createObjectStore("settings");
    },
  });
  const person = { id: "p1", name: "Anna" };
  const gtdState = { personId: "p1", handedOver: [] };
  await old.put("persons", person);
  await old.put("gtdStates", gtdState);
  old.close();

  const db = await openDatabase();

  expect(db.version).toBe(DB_VERSION);
  expect([...db.objectStoreNames].sort()).toEqual([
    "calendarStates",
    "decisions",
    "gtdConnection",
    "gtdSent",
    "gtdStates",
    "persons",
    "ruleStates",
    "settings",
    "vaccinations",
  ]);
  expect(await db.getAll("persons")).toEqual([person]);
  expect(await db.getAll("gtdStates")).toEqual([gtdState]);
  expect(await db.getAll("calendarStates")).toEqual([]);
  db.close();
});

it("eine neue Datenbank hat calendarStates mit der Person als Schlüssel", async () => {
  const db = await openDatabase();
  expect(db.transaction("calendarStates").store.keyPath).toBe("personId");
  db.close();
});

it("Version 3 legt zwei Speicher an und lässt die Daten von Version 2 stehen", async () => {
  // Die Datenbank, wie Version 1.3 sie angelegt hat.
  const old = await openDB(dbName(), 2, {
    upgrade(db) {
      db.createObjectStore("persons", { keyPath: "id" });
      db.createObjectStore("vaccinations", {
        keyPath: "id",
      }).createIndex("byPerson", "personId");
      db.createObjectStore("decisions", {
        keyPath: ["personId", "recommendationId"],
      });
      db.createObjectStore("ruleStates", { keyPath: "personId" });
      db.createObjectStore("gtdStates", { keyPath: "personId" });
      db.createObjectStore("settings");
      db.createObjectStore("calendarStates", { keyPath: "personId" });
    },
  });
  const person = { id: "p1", name: "Anna" };
  const gtdState = { personId: "p1", handedOver: [] };
  const calendarState = { personId: "p1", exported: [] };
  await old.put("persons", person);
  await old.put("gtdStates", gtdState);
  await old.put("calendarStates", calendarState);
  old.close();

  const db = await openDatabase();

  expect(DB_VERSION).toBe(3);
  expect(db.version).toBe(3);
  expect(db.transaction("gtdSent").store.keyPath).toBe("ref");
  expect(db.transaction("gtdConnection").store.keyPath).toBeNull();
  expect(await db.getAll("persons")).toEqual([person]);
  expect(await db.getAll("gtdStates")).toEqual([gtdState]);
  expect(await db.getAll("calendarStates")).toEqual([calendarState]);
  expect(await db.getAll("gtdSent")).toEqual([]);
  expect(await db.getAll("gtdConnection")).toEqual([]);
  db.close();
});
