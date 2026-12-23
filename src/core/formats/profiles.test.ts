import { DEFAULT_ANSWERS, DEFAULT_SETTINGS } from "../model";
import type { Decision, Person, Settings, Vaccination } from "../model";
import type { BackupData } from "../storage/repository";
import { T } from "@/texts";
import { createBackup, serializeBackup } from "./backup";
import {
  createProfileFile,
  parseProfileSource,
  PROFILES_FORMAT,
  profileFileName,
  ProfileFileError,
  serializeProfileFile,
} from "./profiles";

const NOW = new Date("2026-12-07T10:00:00Z");

const person = (id: string): Person => ({
  id,
  name: id === "p1" ? "Anna" : "Ben",
  birthDate: "1970-01-01",
  answers: DEFAULT_ANSWERS,
  createdAt: "2026-12-01T10:00:00.000Z",
});

const vaccination = (id: string, personId: string): Vaccination => ({
  id,
  personId,
  date: "2020-05-04",
  datePrecision: "day",
  productId: null,
  label: "Grippe",
  diseases: ["influenza"],
  source: "manual",
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
});

const decision = (personId: string): Decision => ({
  personId,
  recommendationId: "td",
  kind: "not_needed",
  at: "2026-12-01T10:00:00.000Z",
});

function dataWith(settings: Partial<Settings> = {}): BackupData {
  return {
    persons: [person("p1"), person("p2")],
    vaccinations: [vaccination("v1", "p1"), vaccination("v2", "p2")],
    decisions: [decision("p1"), decision("p2")],
    settings: { ...DEFAULT_SETTINGS, ...settings },
  };
}

it("die Datei enthält nur die gewählten Profile mit ihren Impfungen und Entscheidungen", () => {
  const f = createProfileFile(dataWith(), ["p2"], NOW);
  expect(f.format).toBe(PROFILES_FORMAT);
  expect(f.version).toBe(1);
  expect(f.createdAt).toBe(NOW.toISOString());
  expect(f.persons.map((p) => p.id)).toEqual(["p2"]);
  expect(f.vaccinations.map((v) => v.id)).toEqual(["v2"]);
  expect(f.decisions).toEqual([decision("p2")]);
});

it("die Datei enthält keine Einstellungen", () => {
  const f = createProfileFile(
    dataWith({ gtdUrl: "https://gtd.example/x", activePersonId: "p1" }),
    ["p1"],
    NOW,
  );
  const text = serializeProfileFile(f);
  expect(text).not.toContain("gtd.example");
  expect(text).not.toContain("activePersonId");
  expect(f).not.toHaveProperty("settings");
});

it("liest eine Profil-Datei wieder ein", () => {
  const f = createProfileFile(dataWith(), ["p1", "p2"], NOW);
  expect(parseProfileSource(serializeProfileFile(f))).toEqual({
    persons: f.persons,
    vaccinations: f.vaccinations,
    decisions: f.decisions,
  });
});

it("liest auch eine Sicherung, ohne deren Einstellungen", () => {
  const backup = createBackup(
    dataWith({ gtdUrl: "https://gtd.example/x" }),
    NOW,
  );
  const result = parseProfileSource(serializeBackup(backup));
  expect(result).toEqual({
    persons: backup.persons,
    vaccinations: backup.vaccinations,
    decisions: backup.decisions,
  });
  expect(result).not.toHaveProperty("settings");
});

it("lässt Impfungen und Entscheidungen ohne Person weg", () => {
  const f = createProfileFile(dataWith(), ["p1"], NOW);
  const text = JSON.stringify({
    ...f,
    vaccinations: [...f.vaccinations, vaccination("v9", "p9")],
    decisions: [...f.decisions, decision("p9")],
  });
  const result = parseProfileSource(text);
  expect(result.vaccinations.map((v) => v.id)).toEqual(["v1"]);
  expect(result.decisions).toEqual([decision("p1")]);
});

function codeOf(text: string): string | undefined {
  try {
    parseProfileSource(text);
  } catch (error) {
    if (error instanceof ProfileFileError) return error.code;
    throw error;
  }
  return undefined;
}

it("meldet notProfiles für fremdes JSON und für Text, der kein JSON ist", () => {
  expect(codeOf('{"format":"etwas-anderes"}')).toBe("notProfiles");
  expect(codeOf("kein JSON")).toBe("notProfiles");
  expect(() => parseProfileSource("kein JSON")).toThrow(
    T.profiles.errors.notProfiles,
  );
});

it("meldet Version 3 als zu neu, ebenso unbekannte Krankheiten", () => {
  const f = createProfileFile(dataWith(), ["p1"], NOW);
  expect(codeOf(JSON.stringify({ ...f, version: 3 }))).toBe("tooNew");
  expect(
    codeOf(
      JSON.stringify({
        ...f,
        vaccinations: [{ ...f.vaccinations[0], diseases: ["neu-erfunden"] }],
      }),
    ),
  ).toBe("tooNew");
});

it("meldet corrupt, wenn ein Pflichtfeld fehlt", () => {
  const f = createProfileFile(dataWith(), ["p1"], NOW);
  const broken: Record<string, unknown> = { ...f.persons[0] };
  delete broken.birthDate;
  expect(codeOf(JSON.stringify({ ...f, persons: [broken] }))).toBe("corrupt");
});

it("der Dateiname nennt das lokale Datum", () => {
  expect(profileFileName(new Date("2026-12-07T23:30:00Z"))).toBe(
    "impfpass-profile-2026-12-08.json",
  );
});

const withPreterm = (preterm: boolean): BackupData => {
  const data = dataWith();
  data.persons[0] = {
    ...data.persons[0],
    answers: { ...DEFAULT_ANSWERS, preterm },
  };
  return data;
};

const withPractice = (practice: Vaccination["practice"]): BackupData => {
  const data = dataWith();
  data.vaccinations[0] = { ...data.vaccinations[0], practice };
  return data;
};

const versionOf = (data: BackupData, ids = ["p1"]) =>
  createProfileFile(data, ids, NOW).version;

it("bleibt ohne Frühgeburt und Antwort der Praxis bei Version 1", () => {
  expect(versionOf(dataWith())).toBe(1);
  expect(versionOf(withPreterm(false))).toBe(1);
  expect(versionOf(withPractice({}))).toBe(1);
  // Was nur ein nicht gewähltes Profil betrifft, zählt nicht.
  expect(versionOf(withPreterm(true), ["p2"])).toBe(1);
  expect(versionOf(withPractice({ polio: "another" }), ["p2"])).toBe(1);
});

it("schreibt Version 2 bei Frühgeburt", () => {
  expect(versionOf(withPreterm(true))).toBe(2);
});

it("schreibt Version 2 bei einer Antwort der Praxis", () => {
  expect(versionOf(withPractice({ polio: "another" }))).toBe(2);
});

it("liest Version 1 und 2, beide Felder bleiben erhalten", () => {
  const data = withPreterm(true);
  data.vaccinations[0] = {
    ...data.vaccinations[0],
    practice: { polio: "another" },
  };
  const file = createProfileFile(data, ["p1"], NOW);
  expect(file.version).toBe(2);
  const back = parseProfileSource(serializeProfileFile(file));
  expect(back.persons[0].answers.preterm).toBe(true);
  expect(back.vaccinations[0].practice).toEqual({ polio: "another" });
  // Eine zurückgenommene Antwort bleibt in Version 1 erkennbar.
  const none = createProfileFile(withPractice({}), ["p1"], NOW);
  expect(none.version).toBe(1);
  expect(
    parseProfileSource(serializeProfileFile(none)).vaccinations[0].practice,
  ).toEqual({});
  const old = createProfileFile(dataWith(), ["p1"], NOW);
  expect(parseProfileSource(serializeProfileFile(old)).persons).toEqual(
    old.persons,
  );
});
