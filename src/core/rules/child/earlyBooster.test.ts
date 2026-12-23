import { describe, expect, it } from "vitest";
import type { ISODate, Vaccination } from "@/core/model";
import { freeShot, person, run, shot } from "@/test/rules";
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

  it("zählt sie für keine der beiden, bleibt der Hinweis", () => {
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
