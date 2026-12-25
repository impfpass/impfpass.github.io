import { expect, it } from "vitest";
import { getProduct } from "@/core/catalog/products";
import type { ISODate, PracticeAnswer, Vaccination } from "@/core/model";
import { freeShot, person } from "@/test/rules";
import { evaluate } from "./evaluate";
import { RULEBOOK } from "./rulebook";
import type { Note, RecommendationId } from "./types";

// Einzelfälle mit ungenauen Daten, nachgetragenen Dosen und Antworten der Praxis,
// in denen eine einzelne Bedingung das Ergebnis entscheidet. Der erwartete Wert
// ist jeweils von Hand aus der Regel hergeleitet, die Herleitung steht dabei.

const T = "tetanus";
const D = "diphtheria";
const TD = "tetanus+diphtheria";

/** „2027“, „2027-10“ oder ein Tag, der Impfstoff und der Tag des Eintragens. */
type Entry = [
  date: string,
  vaccine: string,
  enteredOn: ISODate,
  answer?: PracticeAnswer,
  /** Tag der Antwort, wenn es nicht der des Eintragens ist. */
  answeredOn?: ISODate,
];

function vaccination(id: RecommendationId, entry: Entry): Vaccination {
  const [date, vaccine, enteredOn, answer, answeredOn = enteredOn] = entry;
  const product = getProduct(vaccine);
  return {
    ...freeShot(
      `${date}-01-01`.slice(0, 10),
      product?.diseases ?? (vaccine.split("+") as Vaccination["diseases"]),
    ),
    productId: product?.id ?? null,
    datePrecision:
      date.length === 4 ? "year" : date.length === 7 ? "month" : "day",
    createdAt: `${enteredOn}T08:00:00.000Z`,
    updatedAt: `${answer ? answeredOn : enteredOn}T12:00:00.000Z`,
    ...(answer && { practice: { [id]: answer } }),
  };
}

function result(
  id: RecommendationId,
  birthDate: ISODate,
  today: ISODate,
  entries: Entry[],
  answers: { preterm?: boolean } = {},
) {
  const rec = evaluate(
    person(birthDate, answers),
    entries.map((entry) => vaccination(id, entry)),
    [],
    today,
    RULEBOOK,
    { leadMonths: 6, seasonDay: "09-01" },
  ).find((r) => r.id === id);
  if (!rec) throw new Error(`${id} fehlt`);
  return rec;
}

const kinds = ({ notes = [] }: { notes?: Note[] }) =>
  notes.map(({ kind }) => kind);

it("Kinderlähmung: „2027“ vom März 2028 lag vor der beantworteten vom 31.12.2027, danach war kein Tag mehr (S. 40)", () => {
  // Es zählen „2027“ im Mai, 19.07., 27.09. und 31.12., je 8 Wochen Abstand.
  // Die 5. ist 6 Monate nach der letzten dran.
  expect(
    result("polio", "2027-05-10", "2028-12-26", [
      ["2027-07-19", "ipv-merieux", "2027-07-29"],
      ["2027-08-25", "ipv-merieux", "2027-08-25"],
      ["2027-09-27", "ipv-merieux", "2027-10-07"],
      ["2027-12-31", "ipv-merieux", "2028-01-01", "another"],
      ["2027", "ipv-merieux", "2028-03-01"],
    ]),
  ).toMatchObject({ dueDate: "2028-06-30", dose: { number: 5, of: 5 } });
});

it("Kinderlähmung: Die Folge zweier Dosen nach der Antwort bleibt offen (S. 40)", () => {
  // „2028“ kann nach dem 12.02. gewesen sein und schließt dann ab dem 12.08. ab.
  // Die Auffrischung folgt mit 9 Jahren (S. 8 Tab. 1B).
  expect(
    result("polio", "2027-06-28", "2028-11-28", [
      ["2027", "ipv-merieux", "2027-10-26"],
      ["2027-10", "ipv-merieux", "2027-11-05", "another", "2028-02-04"],
      ["2027", "ipv-merieux", "2028-02-04"],
      ["2028", "ipv-merieux", "2028-11-17"],
      ["2028-02-12", "ipv-merieux", "2028-11-27"],
    ]),
  ).toMatchObject({ status: "protected", dueDate: "2036-06-28", dose: null });
});

it("Tetanus und Diphtherie: Eine nach der Antwort eingetragene „2028“ kam danach, der spätere Termin gilt (S. 16, S. 40)", () => {
  // Gegen Diphtherie zählt „2028“ ab dem 27.05., 8 Wochen nach dem 01.04. Gegen
  // beide sind es vier, die 5. kommt 6 Monate nach dem 27.05.
  expect(
    result("td", "2027-01-03", "2028-08-21", [
      ["2027-09-08", TD, "2027-09-18"],
      ["2027-03-04", TD, "2027-09-18"],
      ["2028-02-13", T, "2028-02-14"],
      ["2028-04", TD, "2028-06-14", "another"],
      ["2028", D, "2028-08-20"],
    ]),
  ).toMatchObject({ dueDate: "2028-11-27", dose: { number: 5, of: 5 } });
});

it("Kinderlähmung: Passt die Folge nach Datum nicht, zählt nur die mögliche (S. 65)", () => {
  // „2029“ war am 01.01., „01/2029“ also am 02. oder 03. Beide kamen keine
  // 4 Wochen nach der 1. Dosis, die 2. ist 2 Monate nach dem 02.01. dran.
  expect(
    result("polio", "2027-12-05", "2029-03-04", [
      ["2028-12-09", "ipv-merieux", "2028-12-09"],
      ["2029", "ipv-merieux", "2029-01-01"],
      ["2029-01", "ipv-merieux", "2029-01-03"],
    ]),
  ).toMatchObject({ dueDate: "2029-03-02", dose: { number: 2, of: 3 } });
});

it("Windpocken: Ob der Abstand oder das Alter fehlte, hängt vom Tag ab, dann steht kein Grund da (S. 27, S. 35)", () => {
  // Beide vor dem 1. Geburtstag. Vom 31.05. zum 01.06. fehlen 4 Wochen, vom
  // 01.05. zum 30.06. nicht, dann war das Kind für die 2. zu jung.
  expect(
    result("varicella", "2027-07-01", "2028-07-24", [
      ["2028-05", "varivax", "2028-07-23"],
      ["2028-06", "varivax", "2028-07-23"],
    ]).notes,
  ).toContainEqual({ kind: "not_counted", count: 1, because: "unknown" });
});

it("Tetanus und Diphtherie: Nur gegen Diphtherie war es unklar, dann gilt der Termin der Krankheit mit weniger Dosen (S. 16, S. 40)", () => {
  // Gegen Tetanus sind es drei, die 4. kommt 6 Monate nach dem 01.09. Gegen
  // Diphtherie sind es vier, „09/2028“ zählte da erst ab dem 10.09.
  expect(
    result("td", "2027-05-05", "2028-09-22", [
      ["2027-07-04", TD, "2027-09-02"],
      ["2028-07-16", D, "2028-07-26"],
      ["2028-02-10", TD, "2028-07-27"],
      ["2028-09", TD, "2028-09-21", "another"],
    ]),
  ).toMatchObject({ dueDate: "2029-03-01", dose: { number: 4, of: 4 } });
});

it("Tetanus und Diphtherie: Kommt der Termin von der ungenauen Dosis gegen nur eine, steht das dabei (S. 16, S. 40)", () => {
  // Beide waren unklar und beiden fehlt eine: gegen Tetanus ab dem 02.06., gegen
  // Diphtherie 6 Monate nach „02/2028“, also ab dem 01.08. Der spätere gilt.
  const rec = result("td", "2027-04-29", "2028-12-02", [
    ["2027-06-28", TD, "2027-06-28"],
    ["2027-09-29", TD, "2027-09-29"],
    ["2027-12-02", TD, "2028-01-31", "another"],
    ["2028-02", D, "2028-02-06"],
  ]);
  expect(rec).toMatchObject({
    dueDate: "2028-08-01",
    dose: { number: 4, of: 4 },
  });
  expect(kinds(rec)).toContain("imprecise");
});

it("Tetanus und Diphtherie: Die Antwort gilt für beide mit ihrem Tag, auch „2028“ stand da schon (S. 16, S. 40)", () => {
  // Gegen Diphtherie lag „2028“ damit vor dem 13.01. und keine 8 Wochen davor.
  // Es zählen zwei, die 3. kommt 6 Monate nach dem 13.01.
  expect(
    result("td", "2027-02-17", "2029-01-21", [
      ["2027-09-02", T, "2027-09-03", "another", "2028-03-27"],
      ["2027", TD, "2027-09-13"],
      ["2027", T, "2027-11-18"],
      ["2028-01-13", D, "2028-03-13"],
      ["2028", D, "2028-03-27"],
    ]),
  ).toMatchObject({ dueDate: "2028-07-13", dose: { number: 3, of: 3 } });
});

it("Keuchhusten: Auch bei sechs Dosen, vier davon nur mit Jahr, steht da, dass die letzte zu früh kam (S. 65, S. 70)", () => {
  // Bis Ende 2028 war es vollständig, „2033“ war die Auffrischung ab 5 Jahren.
  // „2035“ kam vor dem 9. Geburtstag und keine 5 Jahre danach. Das sind mehr als
  // 60 Fälle, geprüft werden alle.
  expect(
    kinds(
      result("pertussis", "2027-04-09", "2035-11-14", [
        ["2027-06-14", "infanrix", "2027-06-14"],
        ["2027-08-15", "infanrix", "2027-08-15"],
        ["2028", "infanrix", "2028-05-30"],
        ["2028", "infanrix", "2028-09-02"],
        ["2033", "infanrix", "2033-11-14"],
        ["2035", "infanrix", "2035-09-15"],
      ]),
    ),
  ).toEqual(["early_booster", "imprecise"]);
});

it("Keuchhusten: Bei weniger Fällen steht es da (S. 65, S. 70)", () => {
  // Der 24.02.2028 schloss ab, gleich wann „2027“ und „2028“ waren. Am 22.08.2031
  // war das Kind noch keine 4 Jahre alt, das war keine Auffrischung.
  const rec = result("pertussis", "2027-10-21", "2031-10-21", [
    ["2027", "infanrix", "2027-12-30"],
    ["2028-02-24", "infanrix", "2028-03-05", "complete", "2028-08-15"],
    ["2028", "infanrix", "2028-08-15"],
    ["2031-08-22", "infanrix", "2031-08-22"],
  ]);
  expect(rec.dueDate).toBe("2033-08-22");
  expect(kinds(rec)).toEqual(["early_booster", "imprecise"]);
});

it("Tetanus und Diphtherie: Welche von zwei Dosen „2028“ gegen beide war, zählt mit (S. 16)", () => {
  // War die gegen beide im Februar und die gegen Tetanus im August, schloss 2028
  // nur Tetanus ab. Dann entscheidet Diphtherie, und deren letzte Dosis zählt.
  expect(
    kinds(
      result(
        "td",
        "2027-05-26",
        "2035-05-29",
        [
          ["2027", TD, "2027-08-02"],
          ["2027-09-22", D, "2027-09-22"],
          ["2028", T, "2028-08-06"],
          ["2028", TD, "2028-10-05"],
          ["2033-03-26", TD, "2033-03-26"],
          ["2035-03-29", T, "2035-03-29"],
        ],
        { preterm: true },
      ),
    ),
  ).toEqual(["imprecise"]);
});

it("Keuchhusten: Nach der Antwort kam „2028“ danach, die letzte war in jedem Fall zu früh (S. 8 Tab. 1B, S. 40)", () => {
  // Schloss „2028“ ab, war 2034 die 1. Auffrischung und „03/2035“ vor dem
  // 9. Geburtstag zu früh für die 2. Sonst schloss 2034 ab, ein Jahr davor.
  expect(
    kinds(
      result("pertussis", "2027-04-22", "2035-05-07", [
        ["2027", "infanrix", "2027-06-27"],
        ["2027-08", "infanrix", "2027-08-16"],
        ["2028-01-26", "infanrix", "2028-03-26", "another"],
        ["2028", "infanrix", "2028-09-10"],
        ["2034-02-15", "infanrix", "2034-02-15"],
        ["2035-03", "infanrix", "2035-03-08"],
      ]),
    ),
  ).toEqual(["early_booster", "imprecise"]);
});

it("HPV: Eine nachgetragene Dosis kann vor einer liegen, die die Praxis schon kannte (S. 25, S. 40)", () => {
  // „2037“ zwischen dem 17. und 20.02.: Dann liegen zwischen allen 4 Wochen, vier
  // zählen, und die 5. kommt 3 Monate nach dem 20.03. (FI Gardasil 9).
  expect(
    result("hpv", "2027-07-18", "2038-02-27", [
      ["2036-12-17", "gardasil-9", "2036-12-17"],
      ["2037", "gardasil-9", "2037-04-22"],
      ["2037-03-20", "gardasil-9", "2037-05-02", "another"],
      ["2037-01-20", "gardasil-9", "2037-05-03"],
    ]),
  ).toMatchObject({ dueDate: "2037-06-20", dose: { number: 5, of: 5 } });
});

it.each([
  ["mit 17", "2010-04-11"],
  ["mit 18", "2010-04-10"],
])(
  "Kinderlähmung %s: Dosen von 2010, erst nach der Antwort eingetragen, kamen davor (S. 8, S. 18)",
  (_name, birthDate) => {
    // Mit den drei Dosen von 2010 und 2011 war die Grundimmunisierung
    // vollständig, die von 2025 ist die einmalige Auffrischung.
    expect(
      result("polio", birthDate, "2028-04-10", [
        ["2025-01-10", "ipv-merieux", "2025-01-10"],
        ["2025-02-10", "ipv-merieux", "2025-02-10"],
        ["2025-03-10", "ipv-merieux", "2025-03-10", "another", "2025-03-12"],
        ["2010-06-10", "ipv-merieux", "2025-04-01"],
        ["2010-08-10", "ipv-merieux", "2025-04-01"],
        ["2011-04-10", "ipv-merieux", "2025-04-01"],
        ["2025-09-20", "ipv-merieux", "2025-09-20"],
      ]),
    ).toMatchObject({ status: "protected", dueDate: null });
  },
);
