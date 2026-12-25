import { describe, expect, it } from "vitest";
import type { DatePrecision, ISODate, Vaccination } from "@/core/model";
import { person, run, shot } from "@/test/rules";
import { tdNext, tdRule } from "./td";
import type { RuleContext } from "../types";

const p = person("1967-03-01");
const boosterShots = () => [
  shot("1990-01-01", "td-pur", "year"),
  shot("1991-01-01", "td-pur", "year"),
  shot("2016-11-27", "boostrix"),
];

describe("tdRule", () => {
  it("Td: ohne Eintrag ist die Grundimmunisierung jetzt fällig (Epid Bull 4/2026, S. 18)", () => {
    const result = run(tdRule, { person: p, today: "2026-11-27" });
    expect(result).toMatchObject({
      status: "due",
      dueDate: null,
      latestDate: null,
      dose: { number: 1, of: 3 },
      reason: { kind: "catch_up", given: 0, total: 3 },
    });
    expect(tdRule.id).toBe("td");
    expect(tdRule.diseases).toEqual(["tetanus", "diphtheria"]);
    expect(tdRule.source).toMatchObject({
      page: 18,
      section: "Tab. 2, Tetanus",
    });
  });

  it("Td: nur eine dokumentierte Dosis ergibt die 2. Dosis der Grundimmunisierung (Epid Bull 4/2026, S. 61)", () => {
    expect(
      run(tdRule, {
        person: p,
        vaccinations: [shot("2020-05-04", "td-immun")],
        today: "2026-11-27",
      }),
    ).toMatchObject({
      status: "overdue",
      dueDate: "2020-06-01",
      latestDate: "2020-06-29",
      timing: "follow_up",
      dose: { number: 2, of: 3 },
      reason: { kind: "catch_up", given: 1, total: 3 },
    });
  });

  it("Td: 2. Dosis frühestens nach 4 Wochen, spätestens nach 8 Wochen, Grenztage (Epid Bull 4/2026, S. 11)", () => {
    const vs = [shot("2026-10-01", "td-immun")];
    const at = (today: string) =>
      run(tdRule, { person: p, vaccinations: vs, today, leadMonths: 0 }).status;
    expect(at("2026-10-28")).toBe("future");
    expect(at("2026-10-29")).toBe("due");
    expect(at("2026-11-26")).toBe("due");
    expect(at("2026-11-27")).toBe("overdue");
  });

  it("Td: 3. Dosis 6 bis 12 Monate nach der 2. (Epid Bull 4/2026, S. 11)", () => {
    const vs = [shot("2026-01-10", "td-immun"), shot("2026-02-10", "td-immun")];
    expect(
      run(tdRule, { person: p, vaccinations: vs, today: "2026-11-27" }),
    ).toMatchObject({
      status: "due",
      dueDate: "2026-08-10",
      latestDate: "2027-02-10",
      dose: { number: 3, of: 3 },
      reason: { kind: "catch_up", given: 2, total: 3 },
    });
  });

  it("Td: Auffrischung genau 10 Jahre nach der letzten Dosis (Epid Bull 4/2026, S. 68)", () => {
    const vs = boosterShots();
    expect(
      run(tdRule, { person: p, vaccinations: vs, today: "2026-11-26" }).status,
    ).toBe("soon");
    expect(
      run(tdRule, { person: p, vaccinations: vs, today: "2026-11-27" }),
    ).toMatchObject({
      status: "overdue",
      dueDate: "2026-11-27",
      latestDate: null,
      dose: null,
      reason: { kind: "booster", lastDate: "2016-11-27", intervalYears: 10 },
      source: { page: 68, section: "Text zu Tab. 11E" },
    });
  });

  it("Td: Vorlauf 6 Monate, Tag vor und am Beginn (Epid Bull 4/2026, S. 68)", () => {
    const vs = boosterShots();
    expect(
      run(tdRule, { person: p, vaccinations: vs, today: "2026-05-26" }).status,
    ).toBe("protected");
    expect(
      run(tdRule, { person: p, vaccinations: vs, today: "2026-05-27" }).status,
    ).toBe("soon");
  });

  it("Td: reiner Tetanus-Impfstoff zählt als Dosis (Epid Bull 4/2026, S. 18)", () => {
    const vs = [shot("2020-05-04", "tetanol")];
    expect(
      run(tdRule, { person: p, vaccinations: vs, today: "2026-11-27" }),
    ).toMatchObject({ dose: { number: 2, of: 3 }, dueDate: "2020-06-01" });
  });

  it("Td: tdNext liefert null ohne Dosis, den Folgetermin in der Serie und den Auffrischtermin (Epid Bull 4/2026, S. 68)", () => {
    const ctx = (vs: RuleContext["vaccinations"]): RuleContext => ({
      person: p,
      vaccinations: vs,
      decision: undefined,
      today: "2026-11-27",
      leadMonths: 6,
      seasonDay: "09-01",
    });
    const next = (vs: RuleContext["vaccinations"]) => tdNext(ctx(vs)).dueDate;
    expect(next([])).toBeNull();
    expect(next([shot("2020-05-04", "td-immun")])).toBe("2020-06-01");
    expect(next(boosterShots())).toBe("2026-11-27");
  });

  it("Td: Einträge mit derselben Jahreszahl sind einzelne Dosen (Epid Bull 4/2026, S. 18, S. 68)", () => {
    const year = () => shot("2019-01-01", "td-immun", "year");
    const at = (...vaccinations: Vaccination[]) =>
      run(tdRule, { person: p, vaccinations, today: "2026-12-23" });
    expect(at(year(), year(), year())).toMatchObject({
      status: "protected",
      dueDate: "2029-01-01",
      dose: null,
      reason: { kind: "booster", lastDate: "2019-01-01", intervalYears: 10 },
    });
    expect(at(year(), year())).toMatchObject({
      dueDate: "2019-07-01",
      dose: { number: 3, of: 3 },
      reason: { kind: "catch_up", given: 2, total: 3 },
    });
  });

  it.each<[DatePrecision, ISODate, object]>([
    ["year", "2019-01-01", { lastPrecision: "year" }],
    ["month", "2019-05-01", { lastPrecision: "month" }],
    ["day", "2019-05-04", {}],
  ])(
    "Td: Der Grund nennt die Genauigkeit der letzten Dosis, ein Hinweis den ungefähren Termin (Epid Bull 4/2026, S. 68): %s",
    (precision, lastDate, last) => {
      const result = run(tdRule, {
        person: p,
        vaccinations: [
          shot("1980-01-01", "td-immun", "year"),
          shot("1981-05-04", "td-immun"),
          shot("2019-05-04", "td-immun", precision),
        ],
        today: "2026-12-23",
      });
      expect(result.reason).toEqual({
        kind: "booster",
        lastDate,
        intervalYears: 10,
        ...last,
      });
      // Eine frühere ungenaue Dosis ändert am Termin nichts.
      expect(result.notes).toEqual(
        precision === "day" ? undefined : [{ kind: "imprecise" }],
      );
    },
  );

  it("Td: Auch wenn noch eine Dosis der Serie fehlt, sagt ein Hinweis, dass der Termin ungefähr ist (Epid Bull 4/2026, S. 11)", () => {
    const at = (precision: DatePrecision) =>
      run(tdRule, {
        person: p,
        vaccinations: [
          shot("2020-01-01", "td-immun", "year"),
          shot("2026-10-01", "td-immun", precision),
        ],
        today: "2026-12-23",
      });
    expect(at("month")).toMatchObject({
      dueDate: "2027-04-01",
      notes: [{ kind: "imprecise" }],
    });
    expect(at("day")).toMatchObject({ dueDate: "2027-04-01" });
    expect(at("day")).not.toHaveProperty("notes");
  });

  it("Td: „2019“ kam nach dem 1. Januar 2019, der Termin ist also ungefähr (Epid Bull 4/2026, S. 68)", () => {
    const early = [
      shot("1980-05-04", "td-immun"),
      shot("1981-05-04", "td-immun"),
    ];
    const exact = shot("2019-01-01", "td-immun");
    const year = shot("2019-01-01", "td-immun", "year");
    for (const last of [
      [exact, year],
      [year, exact],
    ]) {
      const result = run(tdRule, {
        person: p,
        vaccinations: [...early, ...last],
        today: "2026-12-23",
      });
      expect(result.reason).toEqual({
        kind: "booster",
        lastDate: "2019-01-01",
        lastPrecision: "year",
        intervalYears: 10,
      });
      expect(result.notes).toEqual([{ kind: "imprecise" }]);
    }
  });

  it("Td: zwei genaue Einträge desselben Tages bleiben eine Dosis (Epid Bull 4/2026, S. 18)", () => {
    expect(
      run(tdRule, {
        person: p,
        vaccinations: [
          shot("2018-03-01", "td-immun"),
          shot("2019-05-04", "td-immun"),
          shot("2019-05-04", "tetanol"),
        ],
        today: "2026-12-23",
      }),
    ).toMatchObject({ reason: { kind: "catch_up", given: 2, total: 3 } });
  });
});
