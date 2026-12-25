import { DEFAULT_ANSWERS, DEFAULT_SETTINGS, type Vaccination } from "../model";
import type { BackupData } from "../storage/repository";
import {
  BackupError,
  backupFileName,
  createBackup,
  parseBackup,
  serializeBackup,
} from "./backup";
import { createProfileFile, serializeProfileFile } from "./profiles";
import { T } from "@/texts";

const now = new Date("2026-11-26T14:00:00Z");

const data: BackupData = {
  persons: [
    {
      id: "p1",
      name: "Christa",
      birthDate: "1967-03-01",
      answers: DEFAULT_ANSWERS,
      createdAt: "2026-11-26T10:00:00.000Z",
    },
  ],
  vaccinations: [
    {
      id: "v1",
      personId: "p1",
      date: "2016-12-01",
      datePrecision: "month",
      productId: "boostrix-polio",
      label: "Boostrix Polio",
      diseases: ["tetanus", "diphtheria", "pertussis", "polio"],
      batch: "AC52B123",
      doctor: "Dr. Muster",
      source: "manual",
      createdAt: "2026-11-26T10:00:00.000Z",
      updatedAt: "2026-11-26T10:00:00.000Z",
    },
    {
      id: "v2",
      personId: "p1",
      date: "1975-01-01",
      datePrecision: "year",
      productId: null,
      label: "Pocken",
      diseases: ["smallpox"],
      source: "manual",
      createdAt: "2026-11-26T10:00:00.000Z",
      updatedAt: "2026-11-26T10:00:00.000Z",
    },
  ],
  decisions: [],
  settings: { ...DEFAULT_SETTINGS, lastBackupAt: "2026-11-01T08:00:00.000Z" },
};

const validFile = () => JSON.parse(serializeBackup(createBackup(data, now)));

it("Sortierung älterer Versionen wird umgesetzt, unbekannte wird Standard", () => {
  const file = validFile();
  file.settings.listSort = "product";
  expect(parseBackup(JSON.stringify(file)).settings.listSort).toBe(
    "product-asc",
  );
  file.settings.listSort = "unbekannt";
  expect(parseBackup(JSON.stringify(file)).settings.listSort).toBe("date-desc");
});

it("Hin- und Rückweg ergibt dieselben Daten", () => {
  const backup = createBackup(data, now);
  expect(backup).toMatchObject({
    format: "impfpass-backup",
    version: 1,
    createdAt: "2026-11-26T14:00:00.000Z",
  });
  expect(parseBackup(serializeBackup(backup))).toEqual(backup);
});

it("serialisiert mit zwei Leerzeichen Einzug", () => {
  expect(serializeBackup(createBackup(data, now))).toContain(
    '\n  "format": "impfpass-backup"',
  );
});

it("lehnt fremdes JSON ab", () => {
  expect(() => parseBackup('{"foo":1}')).toThrow("keine ImpfPass-Sicherung");
});

it("lehnt Nicht-JSON ab", () => {
  expect(() => parseBackup("hallo")).toThrow("keine ImpfPass-Sicherung");
  expect(() => parseBackup("null")).toThrow("keine ImpfPass-Sicherung");
});

it("meldet Version 3 als zu neu", () => {
  const file = { ...validFile(), version: 3 };
  expect(() => parseBackup(JSON.stringify(file))).toThrow(
    expect.objectContaining({ code: "tooNew" }),
  );
  expect(() => parseBackup(JSON.stringify(file))).toThrow("neueren Version");
});

it("lehnt beschädigte Einträge ab", () => {
  const file = validFile();
  delete file.vaccinations[0].date;
  expect(() => parseBackup(JSON.stringify(file))).toThrow("beschädigt");
});

it("lehnt ungültige Daten ab", () => {
  const badDate = validFile();
  badDate.vaccinations[0].date = "2016-02-30";
  expect(() => parseBackup(JSON.stringify(badDate))).toThrow("beschädigt");

  const notAList = validFile();
  notAList.vaccinations[0].diseases = "tetanus";
  expect(() => parseBackup(JSON.stringify(notAList))).toThrow("beschädigt");
});

it("unbekannte Krankheit stammt aus einer neueren Version", () => {
  const file = validFile();
  file.vaccinations[0].diseases = ["tetanus", "neue_krankheit"];
  expect(() => parseBackup(JSON.stringify(file))).toThrow("neueren Version");
});

it("lehnt Zeitstempel ab, die kein Zeitpunkt sind", () => {
  const cases: ((f: ReturnType<typeof validFile>) => void)[] = [
    (f) => (f.createdAt = "gestern"),
    (f) => (f.persons[0].createdAt = ""),
    (f) => (f.vaccinations[0].updatedAt = "2026-13-01T10:00:00.000Z"),
    (f) => (f.settings.lastBackupAt = "bald"),
  ];
  for (const change of cases) {
    const file = validFile();
    change(file);
    expect(() => parseBackup(JSON.stringify(file))).toThrow("beschädigt");
  }
});

it("die Sicherung nennt sich selbst als letzte Sicherung", () => {
  const backup = createBackup(data, now);
  expect(backup.settings.lastBackupAt).toBe("2026-11-26T14:00:00.000Z");
  expect(data.settings.lastBackupAt).toBe("2026-11-01T08:00:00.000Z");
});

it("lehnt eine Sicherung ohne Version ab", () => {
  const file = validFile();
  delete file.version;
  expect(() => parseBackup(JSON.stringify(file))).toThrow("beschädigt");
});

it("Fehler sind BackupError", () => {
  expect(() => parseBackup("hallo")).toThrow(BackupError);
});

it("Dateiname mit lokalem Datum", () => {
  expect(backupFileName(new Date("2026-03-01T23:30:00Z"))).toBe(
    "impfpass-sicherung-2026-03-02.json",
  );
});

it("Blutgruppe, Rhesusfaktor und Rhesusformel überstehen Speichern und Lesen", () => {
  const withBlood: BackupData = {
    ...data,
    persons: [
      {
        ...data.persons[0],
        bloodGroup: "A",
        rhesus: "negative",
        rhesusFormula: "ccddee",
      },
    ],
  };
  const person = parseBackup(serializeBackup(createBackup(withBlood, now)))
    .persons[0];
  expect(person).toMatchObject({
    bloodGroup: "A",
    rhesus: "negative",
    rhesusFormula: "ccddee",
  });
});

it("eine Sicherung ohne Blutgruppe wird gelesen", () => {
  const person = parseBackup(JSON.stringify(validFile())).persons[0];
  expect(person.bloodGroup).toBeUndefined();
  expect(person.rhesus).toBeUndefined();
  expect(person.rhesusFormula).toBeUndefined();
});

it("unbekannte Blutgruppe oder unbekannter Rhesusfaktor ist beschädigt", () => {
  const group = validFile();
  group.persons[0].bloodGroup = "C";
  expect(() => parseBackup(JSON.stringify(group))).toThrow("beschädigt");
  const rhesus = validFile();
  rhesus.persons[0].rhesus = "neutral";
  expect(() => parseBackup(JSON.stringify(rhesus))).toThrow("beschädigt");
});

it("eine Sicherung behält die Tour-Einstellung", () => {
  const b = createBackup(
    { ...data, settings: { ...DEFAULT_SETTINGS, tourDismissed: true } },
    now,
  );
  expect(parseBackup(serializeBackup(b)).settings.tourDismissed).toBe(true);
});

it("eine Sicherung behält updatedAt der Person und activePersonId", () => {
  const b = createBackup(
    {
      ...data,
      persons: [{ ...data.persons[0], updatedAt: "2026-12-07T09:00:00.000Z" }],
      settings: { ...DEFAULT_SETTINGS, activePersonId: "p1" },
    },
    now,
  );
  const back = parseBackup(serializeBackup(b));
  expect(back.persons[0].updatedAt).toBe("2026-12-07T09:00:00.000Z");
  expect(back.settings.activePersonId).toBe("p1");
});

it("eine Profil-Datei ist keine Sicherung und sagt, wo sie hingehört", () => {
  const file = createProfileFile(data, ["p1"], now);
  expect(() => parseBackup(serializeProfileFile(file))).toThrow(
    T.backup.errors.profileFile,
  );
});

it("reminderTarget kommt mit in die Sicherung und wieder heraus", () => {
  const b = createBackup(
    { ...data, settings: { ...DEFAULT_SETTINGS, reminderTarget: "calendar" } },
    now,
  );
  expect(parseBackup(serializeBackup(b)).settings.reminderTarget).toBe(
    "calendar",
  );
});

it("dotScope kommt mit in die Sicherung, ohne deren Version zu erhöhen", () => {
  const b = createBackup(
    { ...data, settings: { ...DEFAULT_SETTINGS, dotScope: "shown" } },
    now,
  );
  expect(b.version).toBe(1);
  expect(parseBackup(serializeBackup(b)).settings.dotScope).toBe("shown");
});

it("eine Sicherung mit unbekanntem reminderTarget lässt sich lesen", () => {
  const file = JSON.parse(serializeBackup(createBackup(data, now)));
  file.settings.reminderTarget = "sms";
  expect(
    parseBackup(JSON.stringify(file)).settings.reminderTarget,
  ).toBeUndefined();
});

const withPreterm = (preterm: boolean): BackupData => ({
  ...data,
  persons: [{ ...data.persons[0], answers: { ...DEFAULT_ANSWERS, preterm } }],
});

const withPractice = (practice: Vaccination["practice"]): BackupData => ({
  ...data,
  vaccinations: [{ ...data.vaccinations[0], practice }],
});

it("bleibt ohne Frühgeburt und Antwort der Praxis bei Version 1", () => {
  expect(createBackup(data, now).version).toBe(1);
  expect(createBackup(withPreterm(false), now).version).toBe(1);
  expect(createBackup(withPractice({}), now).version).toBe(1);
});

it("schreibt Version 2 bei Frühgeburt", () => {
  expect(createBackup(withPreterm(true), now).version).toBe(2);
});

it("schreibt Version 2 bei einer Antwort der Praxis", () => {
  expect(createBackup(withPractice({ polio: "another" }), now).version).toBe(2);
});

it("liest Version 1 und 2, beide Felder bleiben erhalten", () => {
  expect(parseBackup(JSON.stringify(validFile())).version).toBe(1);

  const both: BackupData = {
    ...withPreterm(true),
    vaccinations: withPractice({ polio: "another", hib: "complete" })
      .vaccinations,
  };
  const back = parseBackup(serializeBackup(createBackup(both, now)));
  expect(back.version).toBe(2);
  expect(back.persons[0].answers.preterm).toBe(true);
  expect(back.vaccinations[0].practice).toEqual({
    polio: "another",
    hib: "complete",
  });
});

it("behält auch in Version 1, dass eine Antwort zurückgenommen ist", () => {
  const back = parseBackup(
    serializeBackup(createBackup(withPractice({}), now)),
  );
  expect(back.version).toBe(1);
  expect(back.vaccinations[0].practice).toEqual({});
});

it("eine unbekannte Antwort der Praxis ist beschädigt", () => {
  const file = validFile();
  file.vaccinations[0].practice = { polio: "maybe" };
  expect(() => parseBackup(JSON.stringify(file))).toThrow("beschädigt");
});
