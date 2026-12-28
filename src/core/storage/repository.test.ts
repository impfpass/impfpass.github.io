import { IDBFactory } from "fake-indexeddb";
import { openDB } from "idb";
import type {
  CalendarState,
  Decision,
  GtdConnection,
  GtdSent,
  GtdState,
  ListSort,
  Person,
  RuleState,
  Settings,
  Vaccination,
} from "../model";
import { DEFAULT_ANSWERS } from "../model";
import { DB_VERSION, dbName, openDatabase } from "./db";
import {
  openRepository,
  requestPersistence,
  StorageUnavailableError,
  type BackupData,
  type Repository,
} from "./repository";

const person = (id: string, name = id): Person => ({
  id,
  name,
  birthDate: "1967-03-01",
  answers: DEFAULT_ANSWERS,
  createdAt: "2026-11-26T10:00:00.000Z",
});

const vaccination = (id: string, personId: string): Vaccination => ({
  id,
  personId,
  date: "2020-05-04",
  datePrecision: "day",
  productId: "boostrix-polio",
  label: "Boostrix Polio",
  diseases: ["tetanus", "diphtheria", "pertussis", "polio"],
  source: "manual",
  createdAt: "2026-11-26T10:00:00.000Z",
  updatedAt: "2026-11-26T10:00:00.000Z",
});

let repo: Repository;

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory();
  repo = await openRepository();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

it("speichert und liest Personen und Impfungen getrennt nach Person", async () => {
  await repo.savePerson(person("p1"));
  await repo.savePerson(person("p2"));
  await repo.saveVaccination(vaccination("v1", "p1"));
  await repo.saveVaccination(vaccination("v2", "p2"));

  expect((await repo.getPersons()).map((p) => p.id).sort()).toEqual([
    "p1",
    "p2",
  ]);
  expect((await repo.getVaccinations("p1")).map((v) => v.id)).toEqual(["v1"]);
  expect((await repo.getVaccinations("p2")).map((v) => v.id)).toEqual(["v2"]);
});

it("überschreibt eine Impfung mit gleicher ID", async () => {
  await repo.saveVaccination(vaccination("v1", "p1"));
  await repo.saveVaccination({ ...vaccination("v1", "p1"), note: "neu" });
  const list = await repo.getVaccinations("p1");
  expect(list).toHaveLength(1);
  expect(list[0].note).toBe("neu");
});

it("löscht eine Impfung", async () => {
  await repo.saveVaccination(vaccination("v1", "p1"));
  await repo.deleteVaccination("v1");
  expect(await repo.getVaccinations("p1")).toEqual([]);
});

it("liefert Voreinstellungen ohne gespeicherte Einstellungen", async () => {
  expect(await repo.getSettings()).toEqual({
    leadMonths: 6,
    seasonDay: "09-01",
    listSort: "date-desc",
  });
});

it("speichert Einstellungen", async () => {
  const s: Settings = {
    leadMonths: 3,
    seasonDay: "09-15",
    listSort: "disease-desc",
    lastBackupAt: "2026-11-26T10:00:00.000Z",
  };
  await repo.saveSettings(s);
  expect(await repo.getSettings()).toEqual(s);
});

it("liest gespeicherte Sortierung älterer Versionen als A bis Z", async () => {
  // Bis Commit 7c5fd42 hieß die Sortierung "product" bzw. "disease".
  await repo.saveSettings({
    leadMonths: 6,
    seasonDay: "09-01",
    listSort: "disease" as string as ListSort,
  });
  expect((await repo.getSettings()).listSort).toBe("disease-asc");
});

it("replaceAll ersetzt alles, exportAll liefert es zurück", async () => {
  await repo.savePerson(person("alt"));
  await repo.saveVaccination(vaccination("v-alt", "alt"));
  await repo.saveSettings({
    leadMonths: 1,
    seasonDay: "10-01",
    listSort: "product-asc",
  });

  const data: BackupData = {
    persons: [person("neu", "Christa")],
    vaccinations: [vaccination("v-neu", "neu")],
    decisions: [
      {
        personId: "neu",
        recommendationId: "zoster",
        kind: "declined",
        at: "2026-11-26T10:00:00.000Z",
      },
    ],
    settings: { leadMonths: 6, seasonDay: "09-01", listSort: "date-asc" },
  };
  await repo.replaceAll(data);

  expect(await repo.exportAll()).toEqual(data);
  expect(await repo.getVaccinations("alt")).toEqual([]);
});

it("Daten überstehen das erneute Öffnen", async () => {
  await repo.savePerson(person("p1"));
  const again = await openRepository();
  expect((await again.getPersons()).map((p) => p.id)).toEqual(["p1"]);
});

it("openRepository wirft StorageUnavailableError, wenn IndexedDB fehlt", async () => {
  vi.stubGlobal("indexedDB", undefined);
  await expect(openRepository()).rejects.toBeInstanceOf(
    StorageUnavailableError,
  );
});

it("openRepository wirft StorageUnavailableError, wenn das Öffnen scheitert", async () => {
  vi.stubGlobal("indexedDB", {
    open: () => {
      throw new DOMException("blockiert", "SecurityError");
    },
  });
  await expect(openRepository()).rejects.toBeInstanceOf(
    StorageUnavailableError,
  );
});

it("requestPersistence fragt den Browser, wenn er es kann", async () => {
  const persist = vi.fn().mockResolvedValue(true);
  vi.stubGlobal("navigator", { storage: { persist } });
  expect(await requestPersistence()).toBe(true);
  expect(persist).toHaveBeenCalled();
});

it("requestPersistence liefert false, wenn der Browser es nicht kann", async () => {
  vi.stubGlobal("navigator", {});
  expect(await requestPersistence()).toBe(false);
});

it("replaceAll lässt die alten Daten stehen, wenn ein Eintrag nicht gespeichert werden kann", async () => {
  await repo.savePerson(person("alt"));
  const broken = {
    persons: [{ ...person("neu"), id: undefined }],
    vaccinations: [],
    decisions: [],
    settings: { leadMonths: 6, seasonDay: "09-01", listSort: "date-desc" },
  } as unknown as BackupData;

  await expect(repo.replaceAll(broken)).rejects.toThrow();
  expect((await repo.getPersons()).map((p) => p.id)).toEqual(["alt"]);
});

const decision = (
  personId: string,
  recommendationId: string,
  kind: Decision["kind"] = "declined",
): Decision => ({
  personId,
  recommendationId,
  kind,
  at: "2026-11-27T10:00:00.000Z",
});

it("speichert, liest und löscht Entscheidungen je Person", async () => {
  await repo.saveDecisions([decision("p1", "zoster")]);
  await repo.saveDecisions([decision("p1", "td", "not_needed")]);
  await repo.saveDecisions([decision("p2", "td")]);
  // Gleicher Schlüssel überschreibt.
  await repo.saveDecisions([
    {
      ...decision("p1", "td", "not_needed"),
      reason: "In einem anderen Impfpass belegt",
    },
  ]);

  const byId = (a: Decision, b: Decision) =>
    a.recommendationId.localeCompare(b.recommendationId);
  expect((await repo.getDecisions("p1")).sort(byId)).toEqual([
    {
      ...decision("p1", "td", "not_needed"),
      reason: "In einem anderen Impfpass belegt",
    },
    decision("p1", "zoster"),
  ]);

  await repo.deleteDecisions("p1", ["td"]);
  expect(await repo.getDecisions("p1")).toEqual([decision("p1", "zoster")]);
  expect(await repo.getDecisions("p2")).toEqual([decision("p2", "td")]);
});

describe("updateVaccinations", () => {
  const note = (v: Vaccination, text: string) => ({
    ...v,
    note: (v.note ?? "") + text,
  });

  it("ändert nur, was die Funktion zurückgibt, und liefert es", async () => {
    await repo.addVaccinations([
      vaccination("v1", "p1"),
      vaccination("v2", "p1"),
      vaccination("v3", "p2"),
    ]);
    const seen: string[] = [];
    const changed = await repo.updateVaccinations("p1", (vs) => {
      seen.push(...vs.map((v) => v.id));
      return vs.filter((v) => v.id === "v2").map((v) => note(v, "a"));
    });
    expect(seen).toEqual(["v1", "v2"]);
    expect(changed).toEqual([note(vaccination("v2", "p1"), "a")]);
    expect(await repo.getVaccinations("p1")).toEqual([
      vaccination("v1", "p1"),
      ...changed,
    ]);
    expect(await repo.getVaccinations("p2")).toEqual([vaccination("v3", "p2")]);
  });

  it("ein zweiter Aufruf sieht schon, was der erste schreibt", async () => {
    await repo.saveVaccination(vaccination("v1", "p1"));
    await Promise.all(
      ["a", "b"].map((text) =>
        repo.updateVaccinations("p1", (vs) => vs.map((v) => note(v, text))),
      ),
    );
    expect((await repo.getVaccinations("p1"))[0].note).toBe("ab");
  });

  it("schreibt keine, wenn eine scheitert", async () => {
    await repo.addVaccinations([
      vaccination("v1", "p1"),
      vaccination("v2", "p1"),
    ]);
    const before = await repo.getVaccinations("p1");
    await expect(
      repo.updateVaccinations("p1", ([first, second]) => [
        note(first, "a"),
        {
          ...second,
          note: () => "nicht speicherbar",
        } as unknown as Vaccination,
      ]),
    ).rejects.toThrow();
    expect(await repo.getVaccinations("p1")).toEqual(before);
  });
});

describe("mehrere Entscheidungen auf einmal", () => {
  const byId = (a: Decision, b: Decision) =>
    a.recommendationId.localeCompare(b.recommendationId);

  it("saveDecisions schreibt alle und ersetzt vorhandene", async () => {
    await repo.saveDecisions([decision("p1", "td", "not_needed")]);
    await repo.saveDecisions([decision("p1", "td"), decision("p1", "polio")]);
    expect((await repo.getDecisions("p1")).sort(byId)).toEqual([
      decision("p1", "polio"),
      decision("p1", "td"),
    ]);
  });

  it("saveDecisions schreibt keine, wenn eine scheitert", async () => {
    const broken = {
      ...decision("p1", "polio"),
      reason: () => "nicht speicherbar",
    } as unknown as Decision;
    await expect(
      repo.saveDecisions([decision("p1", "td"), broken]),
    ).rejects.toThrow();
    expect(await repo.getDecisions("p1")).toEqual([]);
  });

  it("deleteDecisions löscht genau die genannten dieser Person", async () => {
    await repo.saveDecisions([
      decision("p1", "td"),
      decision("p1", "polio"),
      decision("p1", "zoster"),
      decision("p2", "td"),
    ]);
    await repo.deleteDecisions("p1", ["td", "polio"]);
    expect(await repo.getDecisions("p1")).toEqual([decision("p1", "zoster")]);
    expect(await repo.getDecisions("p2")).toEqual([decision("p2", "td")]);
  });

  it("deleteDecisions löscht keine, wenn eine scheitert", async () => {
    await repo.saveDecisions([decision("p1", "td")]);
    const noKey = {} as unknown as string;
    await expect(repo.deleteDecisions("p1", ["td", noKey])).rejects.toThrow();
    expect(await repo.getDecisions("p1")).toEqual([decision("p1", "td")]);
  });
});

it("Regel-Stand: Hin- und Rückweg", async () => {
  const state: RuleState = {
    personId: "p1",
    seenVersion: "2026-11-27.1",
    snapshot: [
      { id: "td", dueDate: "2030-05-04", dose: null, season: false },
      { id: "influenza", dueDate: "2027-09-01", dose: null, season: true },
      { id: "zoster", dueDate: null, dose: 1, season: false },
    ],
    notices: [
      {
        kind: "new",
        recommendationId: "zoster",
        text: "Die STIKO empfiehlt …",
        validSince: "2026-11-27",
      },
      {
        kind: "dropped",
        recommendationId: "mmr",
        text: null,
        validSince: null,
      },
    ],
  };
  await repo.saveRuleState(state);
  expect(await repo.getRuleState("p1")).toEqual(state);
  expect(await repo.getRuleState("p2")).toBeNull();
});

it("unlesbarer Regel-Stand ergibt null", async () => {
  const raw = await openDB(dbName(), DB_VERSION);
  await raw.put("ruleStates", { personId: "p1", foo: 1 });
  raw.close();
  expect(await repo.getRuleState("p1")).toBeNull();
});

const gtdState: GtdState = {
  personId: "p1",
  handedOver: [
    {
      ref: "ip-0123456789abcdef",
      contentHash: "fedcba9876543210",
      at: "2026-11-28T12:00:00.000Z",
    },
  ],
};

it("speichert und liest den GTD-Stand je Person", async () => {
  await repo.saveGtdState(gtdState);
  expect(await repo.getGtdState("p1")).toEqual(gtdState);
  expect(await repo.getGtdState("p2")).toBeNull();
});

it("Review Focus 5: unlesbarer GTD-Stand ergibt null", async () => {
  const raw = await openDB(dbName(), DB_VERSION);
  await raw.put("gtdStates", { personId: "p1", handedOver: "kaputt" });
  raw.close();
  expect(await repo.getGtdState("p1")).toBeNull();
});

it("replaceAll behält die GTD-Stände, auch von Personen, die die Sicherung nicht kennt", async () => {
  // Der GTD-Stand beschreibt, was im GTD steht (Spec Familienprofile).
  const other: GtdState = { ...gtdState, personId: "p9" };
  await repo.saveGtdState(gtdState);
  await repo.saveGtdState(other);
  await repo.replaceAll({
    persons: [person("p1")],
    vaccinations: [],
    decisions: [],
    settings: { leadMonths: 6, seasonDay: "09-01", listSort: "date-desc" },
  });
  const byPerson = (a: GtdState, b: GtdState) =>
    a.personId.localeCompare(b.personId);
  expect((await repo.getAllGtdStates()).sort(byPerson)).toEqual([
    gtdState,
    other,
  ]);
});

it("getAllGtdStates liefert alle lesbaren Stände", async () => {
  await repo.saveGtdState(gtdState);
  const raw = await openDB(dbName(), DB_VERSION);
  await raw.put("gtdStates", { personId: "p2", handedOver: "kaputt" });
  raw.close();
  expect(await repo.getAllGtdStates()).toEqual([gtdState]);
});

it("updateGtdStates speichert und entfernt in einem Zug", async () => {
  await repo.saveGtdState(gtdState);
  const next: GtdState = { personId: "p2", handedOver: gtdState.handedOver };
  await repo.updateGtdStates(() => ({
    put: [next],
    remove: ["p1"],
    sent: [],
  }));
  expect(await repo.getAllGtdStates()).toEqual([next]);
});

it("addVaccinations speichert alle Einträge", async () => {
  await repo.addVaccinations([vaccination("a", "p1"), vaccination("b", "p1")]);
  expect((await repo.getVaccinations("p1")).map((v) => v.id).sort()).toEqual([
    "a",
    "b",
  ]);
});

it("addVaccinations ersetzt eine Impfung mit vorhandener ID", async () => {
  await repo.saveVaccination({ ...vaccination("a", "p1"), label: "alt" });
  await repo.addVaccinations([
    { ...vaccination("a", "p1"), label: "neu" },
    vaccination("b", "p1"),
  ]);
  const stored = await repo.getVaccinations("p1");
  expect(stored.map((v) => [v.id, v.label]).sort()).toEqual([
    ["a", "neu"],
    ["b", vaccination("b", "p1").label],
  ]);
});

it("addVaccinations mit leerer Liste ändert nichts", async () => {
  await repo.addVaccinations([]);
  expect(await repo.getVaccinations("p1")).toEqual([]);
});

it("addVaccinations speichert nichts, wenn ein Eintrag scheitert", async () => {
  const broken = {
    ...vaccination("b", "p1"),
    note: () => "nicht speicherbar",
  } as unknown as Vaccination;

  await expect(
    repo.addVaccinations([vaccination("a", "p1"), broken]),
  ).rejects.toThrow();
  expect(await repo.getVaccinations("p1")).toEqual([]);
});

it("deletePerson löscht Person, Impfungen, Entscheidungen und Regel-Stand, nicht den GTD-Stand", async () => {
  for (const id of ["p1", "p2"]) {
    await repo.savePerson(person(id));
    await repo.saveVaccination(vaccination(`v-${id}`, id));
    await repo.saveDecisions([decision(id, "td")]);
    await repo.saveRuleState({
      personId: id,
      seenVersion: "2026-11-27.1",
      snapshot: [],
      notices: [],
    });
  }
  await repo.saveGtdState(gtdState);

  await repo.deletePerson("p1");

  expect((await repo.getPersons()).map((p) => p.id)).toEqual(["p2"]);
  expect(await repo.getVaccinations("p1")).toEqual([]);
  expect(await repo.getVaccinations("p2")).toHaveLength(1);
  expect(await repo.getDecisions("p1")).toEqual([]);
  expect(await repo.getDecisions("p2")).toHaveLength(1);
  expect(await repo.getRuleState("p1")).toBeNull();
  expect(await repo.getRuleState("p2")).not.toBeNull();
  expect(await repo.getGtdState("p1")).toEqual(gtdState);
});

it("applyProfileWrites schreibt alles in einer Transaktion", async () => {
  await repo.saveVaccination(vaccination("alt", "p1"));
  await repo.applyProfileWrites(() => ({
    persons: [person("p1"), person("p2")],
    vaccinations: [vaccination("a", "p1"), vaccination("b", "p2")],
    deleteVaccinationIds: ["alt"],
    decisions: [decision("p2", "td")],
  }));
  expect((await repo.getPersons()).map((p) => p.id).sort()).toEqual([
    "p1",
    "p2",
  ]);
  expect((await repo.getVaccinations("p1")).map((v) => v.id)).toEqual(["a"]);
  expect((await repo.getVaccinations("p2")).map((v) => v.id)).toEqual(["b"]);
  expect(await repo.getDecisions("p2")).toEqual([decision("p2", "td")]);
});

it("applyProfileWrites plant mit dem, was gerade gespeichert ist; wirft der Plan, bleibt alles", async () => {
  await repo.savePerson(person("p1"));
  await repo.saveDecisions([decision("p1", "td")]);
  // Beide zugleich: Der zweite Plan sieht schon, was der erste schreibt.
  const add = (id: string) =>
    repo.applyProfileWrites(({ persons, vaccinations, decisions }) => {
      expect(persons).toEqual([person("p1")]);
      expect(decisions).toEqual([decision("p1", "td")]);
      return {
        persons: [],
        vaccinations: [
          { ...vaccination(id, "p1"), note: `${vaccinations.length} davor` },
        ],
        deleteVaccinationIds: [],
        decisions: [],
      };
    });
  await Promise.all([add("a"), add("b")]);
  const both = await repo.getVaccinations("p1");
  expect(both.map((v) => [v.id, v.note])).toEqual([
    ["a", "0 davor"],
    ["b", "1 davor"],
  ]);

  await expect(
    repo.applyProfileWrites(() => {
      throw new Error("veraltet");
    }),
  ).rejects.toThrow("veraltet");
  expect(await repo.getVaccinations("p1")).toEqual(both);
});

it("applyProfileWrites schreibt nichts, wenn ein Eintrag scheitert", async () => {
  await repo.savePerson({ ...person("p1"), name: "vorher" });
  const broken = {
    ...vaccination("b", "p1"),
    note: () => "nicht speicherbar",
  } as unknown as Vaccination;
  await expect(
    repo.applyProfileWrites(() => ({
      persons: [{ ...person("p1"), name: "nachher" }],
      vaccinations: [vaccination("a", "p1"), broken],
      deleteVaccinationIds: [],
      decisions: [decision("p1", "td")],
    })),
  ).rejects.toThrow();
  expect((await repo.getPersons()).map((p) => p.name)).toEqual(["vorher"]);
  expect(await repo.getVaccinations("p1")).toEqual([]);
  expect(await repo.getDecisions("p1")).toEqual([]);
});

const calendarState: CalendarState = {
  personId: "p1",
  exported: [
    {
      uid: "0123456789abcdef01234567",
      title: "Anna: Impfung gegen Grippe, Termin beim Arzt ausmachen",
      date: "2027-09-01",
      at: "2026-12-13T19:00:00.000Z",
    },
  ],
};

it("getAllCalendarStates liefert alle lesbaren Stände", async () => {
  await repo.updateCalendarStates([calendarState], []);
  const raw = await openDB(dbName(), DB_VERSION);
  await raw.put("calendarStates", { personId: "p2", exported: "kaputt" });
  raw.close();
  expect(await repo.getAllCalendarStates()).toEqual([calendarState]);
});

it("updateCalendarStates speichert und entfernt in einem Zug", async () => {
  await repo.updateCalendarStates([calendarState], []);
  const next: CalendarState = { ...calendarState, personId: "p2" };
  await repo.updateCalendarStates([next], ["p1"]);
  expect(await repo.getAllCalendarStates()).toEqual([next]);
});

it("replaceAll behält die Kalender-Stände, auch von Personen, die die Sicherung nicht kennt", async () => {
  const other: CalendarState = { ...calendarState, personId: "p9" };
  await repo.updateCalendarStates([calendarState, other], []);
  await repo.replaceAll({
    persons: [person("p1")],
    vaccinations: [],
    decisions: [],
    settings: { leadMonths: 6, seasonDay: "09-01", listSort: "date-asc" },
  });
  expect(await repo.getAllCalendarStates()).toEqual([calendarState, other]);
});

it("deletePerson behält den Kalender-Stand der Person", async () => {
  await repo.savePerson(person("p1"));
  await repo.updateCalendarStates([calendarState], []);
  await repo.deletePerson("p1");
  expect(await repo.getPersons()).toEqual([]);
  expect(await repo.getAllCalendarStates()).toEqual([calendarState]);
});

it("exportAll enthält die Kalender-Stände nicht", async () => {
  await repo.savePerson(person("p1"));
  await repo.updateCalendarStates([calendarState], []);
  const data = await repo.exportAll();
  expect(Object.keys(data).sort()).toEqual([
    "decisions",
    "persons",
    "settings",
    "vaccinations",
  ]);
  expect(JSON.stringify(data)).not.toContain(calendarState.exported[0].uid);
});

describe("Verbindung und Kennungen", () => {
  const connection: GtdConnection = {
    url: "https://gtd.example/api/impfpass",
    token: "Zugangswort-nur-im-Test",
    key: "Schluessel-nur-im-Test",
    connectedAt: "2026-12-28T10:00:00.000Z",
    revoked: false,
  };
  const sent: GtdSent[] = [
    { ref: "ip-0123456789abcdef", state: "sent" },
    { ref: "ip-fedcba9876543210", state: "unconfirmed" },
  ];
  const stored = async () => ({
    connection: await repo.getGtdConnection(),
    sent: await repo.getGtdSent(),
  });

  beforeEach(async () => {
    await repo.saveGtdConnection(connection);
    await repo.saveGtdSent(sent);
  });

  it("speichert beide, ersetzt eine Kennung und trennt wieder", async () => {
    expect(await stored()).toEqual({ connection, sent });

    await repo.saveGtdSent([{ ref: sent[1].ref, state: "withdrawn" }]);
    expect(await repo.getGtdSent()).toEqual([
      sent[0],
      { ref: sent[1].ref, state: "withdrawn" },
    ]);

    await repo.saveGtdConnection(null);
    expect(await repo.getGtdConnection()).toBeNull();
    expect(await repo.getGtdSent()).toHaveLength(2);
  });

  it("eine Sicherung enthält weder Verbindung noch Kennungen", async () => {
    const json = JSON.stringify(await repo.exportAll());
    for (const secret of [
      connection.url,
      connection.token,
      connection.key,
      ...sent.map((s) => s.ref),
    ]) {
      expect(json).not.toContain(secret);
    }
  });

  it("Wiederherstellen und Löschen eines Profils lassen Verbindung und Kennungen stehen", async () => {
    await repo.savePerson(person("p1"));
    await repo.deletePerson("p1");
    expect(await stored()).toEqual({ connection, sent });

    const data = await repo.exportAll();
    await repo.replaceAll({ ...data, persons: [person("p2")] });
    expect(await stored()).toEqual({ connection, sent });

    await repo.applyProfileWrites(() => ({
      persons: [person("p3")],
      vaccinations: [],
      deleteVaccinationIds: [],
      decisions: [],
    }));
    expect(await stored()).toEqual({ connection, sent });
  });

  it("eine unlesbare Verbindung gilt als keine", async () => {
    const db = await openDatabase();
    const broken = { ...connection, token: "" };
    await db.put("gtdConnection", broken, "connection");

    expect(await repo.getGtdConnection()).toBeNull();
    // Lesen löscht nichts.
    expect(await db.get("gtdConnection", "connection")).toEqual(broken);
    db.close();
  });

  it("eine unlesbare Kennung fällt weg, die anderen bleiben", async () => {
    const db = await openDatabase();
    await db.put("gtdSent", {
      ref: "ip-aaaaaaaaaaaaaaaa",
      state: "weg",
    } as unknown as GtdSent);
    db.close();

    expect(await repo.getGtdSent()).toEqual(sent);
  });

  it("updateGtdStates schreibt Stände und Kennungen ganz oder gar nicht", async () => {
    const before: GtdState = { personId: "p1", handedOver: [] };
    await repo.saveGtdState(before);
    // Eine Funktion lässt sich nicht speichern und wirft sofort.
    const broken = {
      ref: "ip-aaaaaaaaaaaaaaaa",
      state: () => "sent",
    } as unknown as GtdSent;

    await expect(
      repo.updateGtdStates(() => ({
        put: [{ personId: "p2", handedOver: [] }],
        remove: ["p1"],
        sent: [{ ref: sent[1].ref, state: "sent" }, broken],
      })),
    ).rejects.toThrow();
    expect(await repo.getAllGtdStates()).toEqual([before]);
    expect(await repo.getGtdSent()).toEqual(sent);
  });

  it("saveGtdSent speichert alle oder keine", async () => {
    // Eine Funktion lässt sich nicht speichern und wirft sofort.
    const broken = {
      ref: "ip-aaaaaaaaaaaaaaaa",
      state: () => "sent",
    } as unknown as GtdSent;

    await expect(
      repo.saveGtdSent([{ ref: sent[1].ref, state: "sent" }, broken]),
    ).rejects.toThrow();
    expect(await repo.getGtdSent()).toEqual(sent);
  });

  it("saveGtdConnection schreibt Einstellungen und Verbindung ganz oder gar nicht", async () => {
    const before = await repo.getSettings();
    const settings: Settings = { ...before, reminderTarget: "gtd" };
    const newer = { ...connection, token: "neues-Zugangswort" };

    await expect(
      repo.saveGtdConnection(
        { ...newer, key: (() => "") as unknown as string },
        settings,
      ),
    ).rejects.toThrow();
    await expect(
      repo.saveGtdConnection(newer, {
        ...settings,
        gtdUrl: (() => "") as unknown as string,
      }),
    ).rejects.toThrow();
    expect(await repo.getSettings()).toEqual(before);
    expect(await repo.getGtdConnection()).toEqual(connection);

    await repo.saveGtdConnection(newer, settings);
    expect(await repo.getSettings()).toEqual(settings);
    expect(await repo.getGtdConnection()).toEqual(newer);
  });
});
