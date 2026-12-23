import { DEFAULT_ANSWERS, type DiseaseId, type ISODate } from "@/core/model";
import { evaluate } from "@/core/rules/evaluate";
import { RULEBOOK } from "@/core/rules/rulebook";
import type { Recommendation } from "@/core/rules/types";
import { testPerson, testVaccination } from "@/test/helpers";
import { lightOf } from "./lights";
import { statusText } from "./statusText";

function rec(p: Partial<Recommendation>): Recommendation {
  return {
    id: "td",
    diseases: [],
    status: "due",
    dueDate: null,
    latestDate: null,
    dose: null,
    timing: "normal",
    reason: { kind: "none" },
    source: {
      edition: "x",
      date: "2026-01-01",
      section: "x",
      page: null,
      url: "",
    },
    ...p,
  };
}
const season = { kind: "season", label: "2026/27" } as const;

it.each<[string, Partial<Recommendation>, string]>([
  [
    "overdue normal",
    { status: "overdue", dueDate: "2024-03-01" },
    "überfällig seit 03/2024",
  ],
  ["due normal", { status: "due" }, "jetzt fällig"],
  [
    "due ACWY bei Erwachsenen mit spätestens",
    { status: "due", latestDate: "2030-03-09" },
    "jetzt fällig, spätestens 09.03.2030",
  ],
  [
    "due follow_up",
    { status: "due", timing: "follow_up", dose: { number: 2, of: 3 } },
    "2. Dosis fällig",
  ],
  [
    "due follow_up mit spätestens: ein Höchstabstand, nur mit Monat",
    {
      status: "due",
      timing: "follow_up",
      dose: { number: 2, of: 3 },
      latestDate: "2027-05-01",
    },
    "2. Dosis fällig, spätestens 05/2027",
  ],
  [
    "overdue follow_up ohne den Höchstabstand, der vorbei ist",
    {
      status: "overdue",
      timing: "follow_up",
      dose: { number: 3, of: 3 },
      latestDate: "2021-06-01",
    },
    "3. Dosis überfällig",
  ],
  [
    "due season",
    { status: "due", timing: "season", reason: season },
    "für die Saison 2026/27 noch offen",
  ],
  [
    "soon normal",
    { status: "soon", dueDate: "2027-03-01" },
    "fällig ab 03/2027",
  ],
  [
    "soon follow_up",
    {
      status: "soon",
      timing: "follow_up",
      dose: { number: 3, of: 3 },
      dueDate: "2027-03-01",
    },
    "3. Dosis ab 03/2027",
  ],
  [
    "soon season",
    {
      status: "soon",
      timing: "season",
      reason: season,
      dueDate: "2027-09-01",
    },
    "für die Saison 2026/27 ab 09/2027",
  ],
  [
    "protected season",
    { status: "protected", timing: "season", reason: season },
    "für die Saison 2026/27 geimpft",
  ],
  [
    "protected mit Datum",
    { status: "protected", dueDate: "2030-06-01" },
    "geschützt bis 06/2030",
  ],
  [
    "protected ohne Datum",
    { status: "protected" },
    "geschützt, keine Auffrischung nötig",
  ],
  [
    "protected vollständig",
    { status: "protected", reason: { kind: "complete" } },
    "geschützt, keine Auffrischung nötig",
  ],
  [
    "protected mit langem Schutz",
    { status: "protected", reason: { kind: "long_protection" } },
    "geschützt, Auffrischung derzeit nicht vorgesehen",
  ],
  [
    "future season",
    { status: "future", timing: "season", dueDate: "2027-09-01" },
    "nächste Saison ab 09/2027",
  ],
  [
    "future age",
    {
      status: "future",
      reason: { kind: "age", age: 60 },
      dueDate: "2030-01-01",
    },
    "ab 60 Jahren, also ab 01/2030",
  ],
  [
    "future season unter der Altersgrenze",
    {
      status: "future",
      timing: "season",
      reason: { kind: "age", age: 60 },
      dueDate: "2056-03-01",
    },
    "ab 60 Jahren, also ab 03/2056",
  ],
  [
    "future follow_up",
    {
      status: "future",
      timing: "follow_up",
      dose: { number: 3, of: 3 },
      dueDate: "2027-05-01",
    },
    "3. Dosis ab 05/2027",
  ],
  [
    "future nach früherer Dosis",
    {
      status: "future",
      reason: { kind: "after_dose", lastDate: "2022-03-10", intervalYears: 6 },
      dueDate: "2028-03-10",
    },
    "ab 03/2028",
  ],
  ["future sonst", { status: "future", dueDate: "2030-01-01" }, "ab 01/2030"],
])("%s", (_name, p, text) => {
  expect(statusText(rec(p))).toBe(text);
});

it("im Detail mit Tag", () => {
  expect(
    statusText(rec({ status: "soon", dueDate: "2027-03-05" }), "day"),
  ).toBe("fällig ab 05.03.2027");
});

it("Folgedosis bei Erwachsenen im Detail: spätestens mit Tag", () => {
  expect(
    statusText(
      rec({
        status: "due",
        timing: "follow_up",
        dose: { number: 2, of: 3 },
        latestDate: "2027-05-01",
      }),
      "day",
    ),
  ).toBe("2. Dosis fällig, spätestens 01.05.2027");
});

/** Ergebnisse von Kinderregeln haben `overdueFrom`, als Tag oder null. */
const child = (p: Partial<Recommendation>) =>
  rec({ overdueFrom: "2027-06-14", ...p });
const dose = (number: number) => ({ number, of: 3 });

it.each<[string, Partial<Recommendation>, string]>([
  ["Dosis fällig", { status: "due", dose: dose(1) }, "1. Dosis fällig"],
  [
    "Dosis fällig mit spätestem Termin",
    { status: "due", dose: dose(1), latestDate: "2027-04-08" },
    "1. Dosis fällig, spätestens 08.04.2027",
  ],
  [
    "Folgedosis fällig mit spätestem Termin",
    {
      status: "due",
      timing: "follow_up",
      dose: dose(2),
      latestDate: "2027-07-01",
    },
    "2. Dosis fällig, spätestens 01.07.2027",
  ],
  [
    "Dosis fällig im langen Zeitraum",
    { status: "due", dose: dose(1), recommendedUntilAge: 15 },
    "1. Dosis fällig, empfohlen bis zum 15. Geburtstag",
  ],
  [
    "ohne Dosis im langen Zeitraum",
    { status: "due", recommendedUntilAge: 15 },
    "jetzt fällig, empfohlen bis zum 15. Geburtstag",
  ],
  [
    "der empfohlene Zeitraum geht dem spätesten Termin vor",
    { status: "due", recommendedUntilAge: 15, latestDate: "2027-04-08" },
    "jetzt fällig, empfohlen bis zum 15. Geburtstag",
  ],
  [
    "ohne Dosis mit spätestem Termin (RSV-Schutz)",
    { id: "rsv_antibody", status: "due", latestDate: "2027-03-31" },
    "jetzt fällig, spätestens 31.03.2027",
  ],
  ["nie überfällig", { status: "due", overdueFrom: null }, "jetzt fällig"],
  [
    "Dosis überfällig",
    { status: "overdue", timing: "follow_up", dose: dose(2) },
    "2. Dosis überfällig seit 06/2027",
  ],
  [
    "Dosis überfällig, der letzte Tag kommt noch (Rotaviren)",
    {
      status: "overdue",
      timing: "follow_up",
      dose: dose(2),
      latestDate: "2027-07-01",
    },
    "2. Dosis überfällig seit 06/2027, spätestens 01.07.2027",
  ],
  [
    "ohne Dosis überfällig, der letzte Tag kommt noch (RSV-Schutz)",
    {
      id: "rsv_antibody",
      status: "overdue",
      overdueFrom: "2027-01-24",
      latestDate: "2027-03-31",
    },
    "überfällig seit 01/2027, spätestens 31.03.2027",
  ],
  [
    "überfällig am letzten Tag selbst",
    { status: "overdue", dose: dose(2), latestDate: "2027-06-14" },
    "2. Dosis überfällig seit 06/2027, spätestens 14.06.2027",
  ],
  [
    "überfällig, weil der späteste Termin vorbei ist (FSME)",
    {
      id: "tbe",
      status: "overdue",
      timing: "follow_up",
      dose: dose(2),
      latestDate: "2027-06-13",
    },
    "2. Dosis überfällig seit 06/2027",
  ],
  [
    "1. Dosis überfällig nennt das Ende des Zeitraums",
    { status: "overdue", dose: dose(1), dueDate: "2027-05-01" },
    "1. Dosis überfällig seit 06/2027",
  ],
  [
    "Auffrischung überfällig",
    { status: "overdue", dueDate: "2032-03-01", overdueFrom: "2034-03-01" },
    "überfällig seit 03/2034",
  ],
  [
    "RSV-Schutz gegeben",
    {
      id: "rsv_antibody",
      status: "protected",
      reason: { kind: "complete" },
      overdueFrom: undefined,
    },
    "gegeben, keine weitere Dosis vorgesehen",
  ],
  [
    "1. Dosis bald",
    { status: "soon", dose: dose(1), dueDate: "2027-03-01" },
    "1. Dosis ab 03/2027",
  ],
  [
    "1. Dosis später",
    { status: "future", dose: dose(1), dueDate: "2027-03-01" },
    "1. Dosis ab 03/2027",
  ],
  [
    "1. Dosis ab einem Alter (HPV)",
    {
      status: "future",
      dose: dose(1),
      dueDate: "2027-03-01",
      reason: { kind: "age", age: 9 },
    },
    "1. Dosis ab 03/2027",
  ],
  [
    "Auffrischung bald, ohne Dosis",
    { status: "soon", dueDate: "2027-03-01" },
    "fällig ab 03/2027",
  ],
  [
    "später ohne Dosis (ACWY)",
    { status: "future", dueDate: "2027-03-01" },
    "ab 03/2027",
  ],
])("Kind: %s", (_name, p, text) => {
  expect(statusText(child(p))).toBe(text);
});

it("Kind im Detail: spätester Termin und Ende des Zeitraums mit Tag", () => {
  expect(
    statusText(
      child({ status: "due", dose: dose(1), latestDate: "2027-04-08" }),
      "day",
    ),
  ).toBe("1. Dosis fällig, spätestens 08.04.2027");
  expect(statusText(child({ status: "overdue", dose: dose(2) }), "day")).toBe(
    "2. Dosis überfällig seit 14.06.2027",
  );
});

it("Rotarix mit 12 Wochen begonnen: Mit 22 Wochen nennt die Zeile den letzten Tag, in Übersicht und Detail", () => {
  const rotavirus = evaluate(
    testPerson({ birthDate: "2027-01-14" }),
    [
      testVaccination({
        date: "2027-04-08",
        productId: "rotarix",
        diseases: ["rotavirus"],
      }),
    ],
    [],
    "2027-06-17",
    RULEBOOK,
    { leadMonths: 6, seasonDay: "09-01" },
  ).find((r) => r.id === "rotavirus")!;
  expect(statusText(rotavirus)).toBe(
    "2. Dosis überfällig seit 05/2027, spätestens 01.07.2027",
  );
  expect(statusText(rotavirus, "day")).toBe(
    "2. Dosis überfällig seit 20.05.2027, spätestens 01.07.2027",
  );
});

/** Die Praxis hat empfohlen, danach ist eine Dosis eingetragen. */
function afterPractice(
  id: "meningococcal_b" | "meningococcal_acwy",
  birthDate: ISODate,
  today: ISODate,
) {
  const disease: DiseaseId = id;
  return evaluate(
    testPerson({
      birthDate,
      answers: { ...DEFAULT_ANSWERS, chronicIllness: true },
    }),
    [
      testVaccination({
        date: "2026-12-01",
        productId: null,
        diseases: [disease],
        createdAt: "2026-12-01T10:00:00.000Z",
      }),
    ],
    [
      {
        personId: "p1",
        recommendationId: id,
        kind: "doctor_recommends",
        at: "2026-11-01T10:00:00.000Z",
      },
    ],
    today,
    RULEBOOK,
    { leadMonths: 6, seasonDay: "09-01" },
  );
}

it("Meningokokken B nach „Praxis empfiehlt“: geimpft, die Zahl der Dosen bleibt offen", () => {
  const id = "meningococcal_b";
  const result = afterPractice(id, "2020-01-01", "2026-12-22").find(
    (r) => r.id === id,
  )!;
  expect(lightOf(result)).toBe("green");
  for (const precision of ["month", "day"] as const)
    expect(statusText(result, precision)).toBe(
      "geimpft, weitere Dosen klärt die Praxis",
    );
});

it.each([
  ["2026-12-22", "grey", "ab 01.02.2028"],
  ["2027-08-01", "yellow", "fällig ab 01.02.2028"],
  ["2028-02-01", "orange", "jetzt fällig, empfohlen bis zum 15. Geburtstag"],
] as const)(
  "Meningokokken ACWY nach „Praxis empfiehlt“: Die Dosis mit 12 kündigt sich an wie bei allen: %s",
  (today, light, text) => {
    const id = "meningococcal_acwy";
    const result = afterPractice(id, "2016-02-01", today).find(
      (r) => r.id === id,
    )!;
    expect(lightOf(result)).toBe(light);
    expect(statusText(result, "day")).toBe(text);
  },
);

it("bei Erwachsenen bleibt nach „Praxis empfiehlt“ keine Dosenzahl offen", () => {
  for (const id of ["meningococcal_b", "meningococcal_acwy"] as const) {
    const results = afterPractice(id, "2000-01-01", "2026-12-22");
    expect(results.flatMap((r) => r.notes ?? [])).not.toContainEqual({
      kind: "practice_open",
    });
  }
});
