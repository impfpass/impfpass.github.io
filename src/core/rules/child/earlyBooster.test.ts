import { describe, expect, it } from "vitest";
import type { ISODate, Vaccination } from "@/core/model";
import { freeShot, person, run, shot } from "@/test/rules";
import type { RuleResult } from "../types";
import { onlyCertainEarlyBooster } from "./certainBooster";
import { childPertussisRule } from "./pertussis";
import { childPolioRule } from "./polio";
import { childTdRule } from "./td";

const kid = person("2027-01-14");
const EARLY = { kind: "early_booster" };

const hexa = (...dates: ISODate[]) =>
  dates.map((date) => shot(date, "infanrix-hexa"));
const repevax = (...dates: ISODate[]) =>
  dates.map((date) => shot(date, "repevax"));

/** Vollständig am 14.12.2027, mit 11 Monaten. */
const primary = () => hexa("2027-03-14", "2027-05-14", "2027-12-14");
/** Vollständig am 01.05.2034, nach dem 5. Geburtstag. */
const late = () => hexa("2033-09-01", "2033-10-01", "2034-05-01");

const evaluated = (
  rule: typeof childTdRule,
  vaccinations: Vaccination[],
  today: ISODate,
) => run(rule, { person: kid, vaccinations, today });

describe.each([
  ["Tetanus und Diphtherie", childTdRule],
  ["Keuchhusten", childPertussisRule],
])("eine zu frühe Auffrischung: %s (S. 8 Tab. 1B, S. 65 bis 67)", (_, rule) => {
  const at = (vaccinations: Vaccination[], today: ISODate) =>
    evaluated(rule, vaccinations, today);

  it("mit 3½ Jahren verschiebt sie die Auffrischung ab 5 um ein halbes Jahr", () => {
    expect(at(primary(), "2030-08-01")).toMatchObject({
      dueDate: "2032-01-14",
    });
    const shots = [...primary(), ...repevax("2030-07-14")];
    // Bis zum neuen Termin „geschützt“, gerade dann steht er schon da.
    expect(at(shots, "2030-08-01")).toMatchObject({
      status: "protected",
      dueDate: "2032-07-14",
      notes: [EARLY],
    });
    expect(at(shots, "2034-02-01")).toMatchObject({
      status: "overdue",
      notes: [EARLY],
    });
  });

  it("bis zum 3. Geburtstag verschiebt sie nichts", () => {
    const withDose = (date: ISODate) =>
      at([...primary(), ...repevax(date)], "2030-08-01");
    expect(withDose("2030-01-14")).toMatchObject({ dueDate: "2032-01-14" });
    expect(withDose("2030-01-14")).not.toHaveProperty("notes");
    expect(withDose("2030-01-15")).toMatchObject({
      dueDate: "2032-01-15",
      notes: [EARLY],
    });
  });

  it("eine Dosis mehr nach dem älteren Schema bleibt still", () => {
    const four = hexa("2027-03-14", "2027-04-14", "2027-05-14", "2027-12-14");
    for (const shots of [four, [...four, ...repevax("2029-06-01")]]) {
      expect(at(shots, "2030-01-01")).toMatchObject({ dueDate: "2032-01-14" });
      expect(at(shots, "2030-01-01")).not.toHaveProperty("notes");
    }
  });

  it("die 2. Auffrischung mit 6 statt ab 9 Jahren verschiebt die nächste", () => {
    const first = [...primary(), ...repevax("2032-02-10")];
    expect(at(first, "2033-03-01")).toMatchObject({ dueDate: "2037-02-10" });
    expect(at(first, "2033-03-01")).not.toHaveProperty("notes");
    expect(
      at([...first, ...repevax("2033-02-10")], "2033-03-01"),
    ).toMatchObject({ dueDate: "2038-02-10", notes: [EARLY] });
  });

  it("Abschluss nach dem 5. Geburtstag: 2 Jahre danach ist zu früh", () => {
    expect(at(late(), "2036-06-01")).toMatchObject({ dueDate: "2039-05-01" });
    expect(at(late(), "2036-06-01")).not.toHaveProperty("notes");
    expect(
      at([...late(), ...repevax("2036-05-01")], "2036-06-01"),
    ).toMatchObject({ dueDate: "2041-05-01", notes: [EARLY] });
  });

  it("nie nach zwei zählenden Auffrischungen, dann zählt sie als nächste", () => {
    const shots = repevax("2032-02-10", "2036-06-01", "2039-01-10");
    const result = at([...primary(), ...shots], "2039-02-01");
    expect(result).toMatchObject({
      dueDate: "2049-01-10",
      reason: { kind: "booster", lastDate: "2039-01-10" },
    });
    expect(result).not.toHaveProperty("notes");
  });

  it("steht vor dem Hinweis auf ein ungenaues Datum", () => {
    const month = shot("2030-07-01", "repevax", "month");
    expect(at([...primary(), month], "2030-08-01")).toMatchObject({
      dueDate: "2032-07-01",
      notes: [EARLY, { kind: "imprecise" }],
    });
  });
});

describe("eine zu frühe Auffrischung nur gegen eine der beiden Krankheiten (S. 16)", () => {
  it.each([["tetanus"], ["diphtheria"]] as const)(
    "zuvor gab es eine nur gegen %s: Für die andere zählt die letzte Dosis, also kein Hinweis",
    (disease) => {
      const result = evaluated(
        childTdRule,
        [
          ...primary(),
          freeShot("2032-02-10", [disease]),
          ...repevax("2032-08-10"),
        ],
        "2032-09-01",
      );
      expect(result).toMatchObject({
        status: "protected",
        dueDate: "2037-08-10",
        reason: { kind: "booster_age", from: 9, to: 16 },
      });
      expect(result).not.toHaveProperty("notes");
    },
  );

  const tetanol = (date: ISODate) => shot(date, "tetanol");
  const born = (
    birthDate: ISODate,
    vaccinations: Vaccination[],
    today: ISODate,
  ) => run(childTdRule, { person: person(birthDate), vaccinations, today });

  it.each<
    [
      name: string,
      birthDate: ISODate,
      vaccinations: Vaccination[],
      today: ISODate,
      dueDate: ISODate,
    ]
  >([
    [
      "Repevax mit 3½, dann Tetanol mit 4½ Jahren: Der neueste Eintrag zählt gegen Tetanus",
      "2021-01-14",
      [
        ...hexa("2021-03-14", "2021-05-14", "2021-12-14"),
        ...repevax("2024-07-14"),
        tetanol("2025-07-14"),
      ],
      "2025-08-01",
      "2026-07-14",
    ],
    [
      "2. Repevax mit 6, dann Tetanol mit 9 Jahren: ebenso",
      "2015-01-14",
      [
        ...hexa("2015-03-14", "2015-05-14", "2015-12-14"),
        ...repevax("2020-02-01", "2021-02-10"),
        tetanol("2024-07-14"),
      ],
      "2024-08-01",
      "2026-02-10",
    ],
    [
      "Repevax mit 9 Jahren, 2 Jahre nach Tetanol: Es zählt gegen Diphtherie",
      "2018-08-11",
      [
        ...hexa("2018-10-10", "2018-12-09", "2019-07-07"),
        ...repevax("2022-02-27"),
        tetanol("2025-12-11"),
        ...repevax("2027-11-16"),
      ],
      "2027-12-01",
      "2032-11-16",
    ],
    [
      "Repevax mit 3½ Jahren schließt gegen Diphtherie erst ab",
      "2027-01-14",
      [
        ...hexa("2027-03-14", "2027-05-14"),
        tetanol("2027-12-14"),
        ...repevax("2030-07-14"),
      ],
      "2030-08-01",
      "2032-07-14",
    ],
  ])("%s, kein Hinweis", (_name, birthDate, vaccinations, today, dueDate) => {
    const result = born(birthDate, vaccinations, today);
    expect(result).toMatchObject({ status: "protected", dueDate });
    expect(result).not.toHaveProperty("notes");
  });

  it("zählt der neueste Eintrag für keine der beiden, bleibt der Hinweis, auch mit Tetanol davor", () => {
    const first = [...primary(), ...repevax("2032-02-10")];
    const at = (...rest: Vaccination[]) =>
      evaluated(childTdRule, [...first, ...rest], "2034-08-01");
    expect(at(...repevax("2034-07-14"))).toMatchObject({
      dueDate: "2039-07-14",
      notes: [EARLY],
    });
    expect(at(tetanol("2033-05-01"), ...repevax("2034-07-14"))).toMatchObject({
      dueDate: "2039-07-14",
      notes: [EARLY],
    });
    // Am selben Tag einzeln gegen beide
    expect(
      at(tetanol("2034-07-14"), freeShot("2034-07-14", ["diphtheria"])),
    ).toMatchObject({ dueDate: "2039-07-14", notes: [EARLY] });
  });

  it("bei Keuchhusten und Polio zählt nur der letzte Eintrag gegen sie", () => {
    const shots = [
      ...hexa("2030-10-01", "2030-12-01", "2031-06-01"),
      ...repevax("2033-05-31"),
      tetanol("2034-06-01"),
    ];
    for (const rule of [childPertussisRule, childPolioRule])
      expect(evaluated(rule, shots, "2034-07-01")).toMatchObject({
        notes: [EARLY],
      });
    expect(evaluated(childTdRule, shots, "2034-07-01")).not.toHaveProperty(
      "notes",
    );
  });

  it("gibt es den Eintrag nur gegen eine und zählt er nicht, bleibt der Hinweis", () => {
    const early = freeShot("2030-07-14", ["tetanus"]);
    expect(
      evaluated(childTdRule, [...primary(), early], "2030-08-01"),
    ).toMatchObject({ dueDate: "2032-07-14", notes: [EARLY] });
  });
});

describe("eine zu frühe Auffrischung: Kinderlähmung (S. 8 Tab. 1B, S. 18, S. 67)", () => {
  const polio = (vaccinations: Vaccination[], today: ISODate) =>
    evaluated(childPolioRule, vaccinations, today);

  it("mit 3½ Jahren verschiebt sie nichts, die nächste kommt ohnehin erst ab 9", () => {
    const result = polio(
      [...primary(), ...repevax("2030-07-14")],
      "2030-08-01",
    );
    expect(result).toMatchObject({
      status: "protected",
      dueDate: "2036-01-14",
    });
    expect(result).not.toHaveProperty("notes");
  });

  it("weniger als 2 Jahre nach einem Abschluss mit 4 Jahren verschiebt sie", () => {
    const closed = hexa("2030-10-01", "2030-12-01", "2031-06-01");
    expect(polio(closed, "2033-07-01")).toMatchObject({
      dueDate: "2036-06-01",
    });
    expect(polio(closed, "2033-07-01")).not.toHaveProperty("notes");
    expect(
      polio([...closed, ...repevax("2033-05-31")], "2033-07-01"),
    ).toMatchObject({ dueDate: "2038-05-31", notes: [EARLY] });
  });

  it("Abschluss nach dem 5. Geburtstag: 1 Jahr danach zu früh, nach 2 Jahren zählt sie", () => {
    expect(polio(late(), "2035-06-01")).toMatchObject({
      dueDate: "2039-05-01",
    });
    expect(
      polio([...late(), ...repevax("2035-05-01")], "2035-06-01"),
    ).toMatchObject({
      dueDate: "2040-05-01",
      reason: { kind: "booster_range", lastDate: "2035-05-01" },
      notes: [EARLY],
    });
    const counts = polio([...late(), ...repevax("2036-05-01")], "2036-06-01");
    expect(counts).toMatchObject({ reason: { kind: "complete" } });
    expect(counts).not.toHaveProperty("notes");
  });
});

describe("eine zu frühe Auffrischung bei ungenauem Datum: Der Hinweis steht nur da, wenn er sicher stimmt (S. 8 Tab. 1B, S. 65)", () => {
  const IMPRECISE = { kind: "imprecise" };
  const inYear = (v: Vaccination): Vaccination => ({
    ...v,
    datePrecision: "year",
  });
  const tetanol = (date: ISODate) => shot(date, "tetanol");
  const diphtheria = (date: ISODate) => freeShot(date, ["diphtheria"]);
  /** Mit 3½ Jahren, wie oben zu früh für die Auffrischung. */
  const [last] = repevax("2030-07-14");

  it.each([
    ["Tetanus und Diphtherie", childTdRule],
    ["Keuchhusten", childPertussisRule],
  ])(
    "%s: „2027“ kann so spät gewesen sein, dass erst die letzte Dosis abschließt",
    (_name, rule) => {
      // Lag „2027“ im November, kam die Dosis vom 14.12. keine 6 Monate danach.
      const [first, year, third] = hexa(
        "2027-03-01",
        "2027-01-01",
        "2027-12-14",
      );
      const result = evaluated(
        rule,
        [first, inYear(year), third, last],
        "2030-08-01",
      );
      expect(result).toMatchObject({
        status: "protected",
        dueDate: "2032-07-14",
      });
      expect(result.notes).toEqual([IMPRECISE]);

      const month = shot("2027-05-01", "infanrix-hexa", "month");
      expect(
        evaluated(rule, [first, month, third, last], "2030-08-01").notes,
      ).toEqual([EARLY, IMPRECISE]);
    },
  );

  it("Kinderlähmung: ebenso mit „2030“ vor dem Abschluss", () => {
    const [first, year, third] = hexa("2030-10-01", "2030-01-01", "2031-06-01");
    const shots = [first, inYear(year), third, ...repevax("2033-05-31")];
    const result = evaluated(childPolioRule, shots, "2033-07-01");
    expect(result).toMatchObject({ dueDate: "2038-05-31" });
    expect(result.notes).toEqual([IMPRECISE]);
  });

  it("er fehlt auch, wenn nur die Tage 4 Wochen nach der 1. Dosis dagegen sprechen, bei Beginn ab 1 Jahr (S. 65)", () => {
    // Zählt „2022“ schon am 11.08., kann „2023“ am 11.02. abschließen. Dann ist die
    // Impfung vom Februar 2025 zwei Jahre später die Auffrischung.
    const at = (vaccinations: Vaccination[]) =>
      run(childTdRule, {
        person: person("2020-03-10"),
        vaccinations,
        today: "2025-09-14",
      });
    const exact = hexa(
      "2022-07-14",
      "2022-08-11",
      "2023-02-11",
      "2025-01-19",
      "2025-02-11",
    );
    expect(at(exact)).not.toHaveProperty("notes");
    const [first, , , fourth] = exact;
    const imprecise = [
      first,
      shot("2022-01-01", "infanrix-hexa", "year"),
      shot("2023-01-01", "infanrix-hexa", "year"),
      fourth,
      shot("2025-02-01", "infanrix-hexa", "month"),
    ];
    expect(at(imprecise).notes).toEqual([IMPRECISE]);
  });

  it("er fehlt auch, wenn nur wenige Tage dagegen sprechen, 8 Wochen nach der vorigen Dosis (S. 65)", () => {
    // Vom 10.04. bis 04.05. zählt „2011“, und der 04.11. schließt 6 Monate danach
    // ab. Dann ist die letzte die Auffrischung, sonst schließt erst „2014“ ab.
    const result = run(childPertussisRule, {
      person: person("2010-12-17"),
      vaccinations: [
        shot("2011-02-13", "infanrix-hexa"),
        shot("2011-01-01", "infanrix-hexa", "year"),
        shot("2011-11-04", "infanrix-hexa"),
        shot("2014-01-01", "infanrix-hexa", "year"),
        shot("2015-10-31", "infanrix-hexa"),
      ],
      today: "2015-11-10",
    });
    expect(result.notes).toEqual([{ kind: "imprecise" }]);
  });

  it("nur die Impfung gegen Diphtherie ist ungenau: Dann entscheidet auch sie mit (S. 16)", () => {
    const [first, third] = hexa("2027-03-14", "2027-12-14");
    const withDiphtheria = (v: Vaccination) =>
      evaluated(
        childTdRule,
        [first, tetanol("2027-05-14"), v, third, last],
        "2030-08-01",
      ).notes ?? [];
    expect(withDiphtheria(diphtheria("2027-05-14"))).toContainEqual(EARLY);
    expect(withDiphtheria(inYear(diphtheria("2027-01-01")))).not.toContainEqual(
      EARLY,
    );
  });

  it("einzeln gegen beide am selben Tag ist ein Termin", () => {
    const [first] = hexa("2027-03-14");
    const singles = (date: ISODate) => [tetanol(date), diphtheria(date)];
    const month = shot("2027-12-01", "infanrix-hexa", "month");
    expect(
      evaluated(
        childTdRule,
        [first, ...singles("2027-05-14"), month, last],
        "2030-08-01",
      ).notes,
    ).toEqual([EARLY, IMPRECISE]);
    const year = inYear(hexa("2027-01-01")[0]);
    expect(
      evaluated(
        childTdRule,
        [first, year, ...singles("2027-12-14"), last],
        "2030-08-01",
      ).notes,
    ).toEqual([IMPRECISE]);
  });
});

it("Kinderlähmung: Eine Antwort zu Hib oder eine zurückgenommene ändert den Hinweis nicht (S. 8 Tab. 1B)", () => {
  // Die Serie schließt am 01. oder 02.01.2028 ab. Alle Dosen „2028“ danach liegen
  // vor dem 9. Geburtstag und keine 2 Jahre später, also zu früh.
  const entry = (
    date: ISODate,
    enteredOn: ISODate,
    precision: Vaccination["datePrecision"] = "day",
  ): Vaccination => ({
    ...shot(date, "infanrix-hexa", precision),
    createdAt: `${enteredOn}T10:00:00.000Z`,
    updatedAt: `${enteredOn}T10:00:00.000Z`,
  });
  const notes = (practice?: Vaccination["practice"]) =>
    run(childPolioRule, {
      person: person("2023-05-06"),
      vaccinations: [
        entry("2023-05-13", "2023-05-13"),
        entry("2027-05-15", "2027-05-15"),
        { ...entry("2028-01-02", "2028-01-02"), ...(practice && { practice }) },
        entry("2028-01-01", "2028-05-20", "year"),
        entry("2028-01-01", "2028-12-15", "year"),
        entry("2028-01-01", "2029-05-05", "year"),
      ],
      today: "2029-05-05",
    }).notes;
  expect(notes()).toContainEqual(EARLY);
  expect(notes({ hib: "complete" })).toEqual(notes());
  expect(notes({})).toEqual(notes());
});

describe("viele ungenaue Einträge", () => {
  const hexa = Array.from({ length: 12 }, (_, i) =>
    shot(`${2027 + (i % 9)}-01-01`, "infanrix-hexa", "year"),
  );
  const who = person("2027-01-14");
  const today = "2035-12-30";
  // Drei Einträge „2035“ vom 2. Januar 2035: Für drei Dosen fehlt ein Tag.
  const inTwoDays = [1, 2, 3].map(() => ({
    ...shot("2035-01-01", "infanrix-hexa", "year"),
    createdAt: "2035-01-02T10:00:00.000Z",
  }));

  it.each<[string, Vaccination[], number]>([
    ["mögliche Tage", hexa, 600],
    ["zu wenige Tage für drei davon", [...hexa.slice(0, 8), ...inTwoDays], 0],
  ])(
    "die Prüfung baut nur die Fälle, die sie sich ansieht, nicht alle Kombinationen der Tage: %s",
    (_name, entries, cases) => {
      // Jeder Fall übernimmt jeden Eintrag einmal. Hier zählt das Kopieren mit.
      let copied = 0;
      const counting = entries.map((v) =>
        Object.defineProperty({ ...v }, "label", {
          enumerable: true,
          get: () => {
            copied += 1;
            return v.label;
          },
        }),
      );
      let checked = 0;
      const early: RuleResult = {
        ...run(childPolioRule, { person: who, today }),
        notes: [{ kind: "early_booster" }],
      };
      const result = onlyCertainEarlyBooster(
        {
          ...childPolioRule,
          evaluate: () => {
            checked += 1;
            return early;
          },
        },
        {
          person: who,
          vaccinations: counting,
          decision: undefined,
          today,
          leadMonths: 6,
          seasonDay: "09-01",
        },
        early,
      );
      // Nicht alle geprüft heißt nicht sicher, dann fehlt der Hinweis.
      expect(result).not.toHaveProperty("notes");
      expect(checked).toBe(cases);
      expect(copied).toBeLessThanOrEqual((cases + 1) * entries.length);
    },
  );

  it("auch mit zwölf steht ein Ergebnis da: Offen ist nur die Auffrischung ab 9 Jahren (S. 8 Tab. 1B)", () => {
    for (const rule of [childTdRule, childPertussisRule])
      expect(
        run(rule, { person: who, vaccinations: hexa, today }),
      ).toMatchObject({ dose: null, reason: { kind: "booster_age" } });
  });
});
