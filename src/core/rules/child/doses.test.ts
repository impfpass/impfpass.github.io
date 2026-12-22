import { describe, expect, it } from "vitest";
import type { ISODate, Vaccination } from "@/core/model";
import { freeShot, person, shot } from "@/test/rules";
import type { RuleContext } from "../types";
import {
  ageReached,
  childDoses,
  countDoses,
  gapAfter,
  gapPossible,
  possibleOrders,
  type Dose,
} from "./doses";

const kid = person("2027-01-14");

function ctx(vaccinations: Vaccination[], today: ISODate): RuleContext {
  return {
    person: kid,
    vaccinations,
    decision: undefined,
    today,
    leadMonths: 6,
    seasonDay: "09-01",
  };
}

const polio = (vaccinations: Vaccination[], today: ISODate = "2028-02-01") =>
  childDoses(ctx(vaccinations, today), "polio");

const ipv = (date: ISODate, precision?: "day" | "month" | "year") =>
  shot(date, "ipv-merieux", precision);

const dates = (doses: Dose[]) => doses.map((d) => d.v.date);

describe("childDoses (Entwurf, „Ungenaues Datum“)", () => {
  it("ein Jahr steht für jeden Tag, frühestens die Geburt, spätestens heute", () => {
    expect(polio([ipv("2027-01-01", "year")], "2027-09-01")).toMatchObject([
      { from: "2027-01-14", to: "2027-09-01" },
    ]);
    expect(polio([ipv("2027-01-01", "year")], "2028-02-01")).toMatchObject([
      { from: "2027-01-14", to: "2027-12-31" },
    ]);
    expect(polio([ipv("2027-03-01", "month")], "2028-01-01")).toMatchObject([
      { from: "2027-03-01", to: "2027-03-31" },
    ]);
  });

  it("ein taggenaues Datum bleibt, auch vor der Geburt", () => {
    expect(polio([ipv("2026-12-30")])).toMatchObject([
      { from: "2026-12-30", to: "2026-12-30" },
    ]);
  });

  it("ein ungenaues Datum ganz vor der Geburt bleibt, wie es ist", () => {
    expect(polio([ipv("2025-01-01", "year")])).toMatchObject([
      { from: "2025-01-01", to: "2025-12-31" },
    ]);
  });

  it("nimmt nur die Impfungen gegen die Krankheit, aufsteigend", () => {
    const doses = polio([
      ipv("2027-05-14"),
      freeShot("2027-04-14", ["measles"]),
      ipv("2027-03-14"),
    ]);
    expect(dates(doses)).toEqual(["2027-03-14", "2027-05-14"]);
  });
});

describe("Abstände und Alter (Entwurf, „Ungenaues Datum“)", () => {
  it("Abstände gelten als eingehalten, wenn sie es sein können", () => {
    const [a, b] = polio([
      ipv("2027-01-01", "year"),
      ipv("2027-01-01", "year"),
    ]);
    expect(gapPossible(a, b, { months: 6 })).toBe(true);
    const early = polio([ipv("2027-03-14"), ipv("2027-05-08")]);
    expect(gapPossible(early[0], early[1], { days: 56 })).toBe(false);
    const onTime = polio([ipv("2027-03-14"), ipv("2027-05-09")]);
    expect(gapPossible(onTime[0], onTime[1], { days: 56 })).toBe(true);
  });

  it("ein ungenaues Datum kann auch nach dem folgenden Eintrag liegen", () => {
    const [year, day] = polio([ipv("2027-01-01", "year"), ipv("2027-02-01")]);
    expect(gapPossible(year, day, { days: 28 })).toBe(true);
  });

  it("gapAfter prüft nur in dieser Reihenfolge", () => {
    const [year, day] = polio([ipv("2027-01-01", "year"), ipv("2027-09-30")]);
    // Die Jahresdosis kann 6 Monate vor dem 30.09. liegen, aber nicht danach.
    expect(gapAfter(year, day, { months: 6 })).toBe(true);
    expect(gapAfter(day, year, { months: 6 })).toBe(false);
    expect(gapAfter(day, year, { months: 3 })).toBe(true);
  });

  it("ein Alter gilt als erreicht, wenn es erreicht sein kann", () => {
    const [before, on] = polio([ipv("2027-03-13"), ipv("2027-03-14")]);
    expect(ageReached(before, kid.birthDate, { months: 2 })).toBe(false);
    expect(ageReached(on, kid.birthDate, { months: 2 })).toBe(true);
    const [year] = polio([ipv("2028-01-01", "year")]);
    expect(ageReached(year, kid.birthDate, { months: 11 })).toBe(true);
  });
});

describe("possibleOrders (Entwurf, „Ungenaues Datum“)", () => {
  const orders = (vaccinations: Vaccination[]) =>
    possibleOrders(polio(vaccinations)).map(dates);

  it("bei genauen Daten gibt es nur die eingetragene Reihenfolge", () => {
    expect(orders([])).toEqual([[]]);
    expect(orders([ipv("2027-03-14"), ipv("2027-05-14")])).toEqual([
      ["2027-03-14", "2027-05-14"],
    ]);
  });

  it("ein ungenaues Datum kann auch hinter den genauen liegen", () => {
    expect(
      orders([ipv("2027-01-01", "year"), ipv("2027-03-14"), ipv("2027-05-14")]),
    ).toEqual([
      ["2027-01-01", "2027-03-14", "2027-05-14"],
      ["2027-03-14", "2027-05-14", "2027-01-01"],
    ]);
  });

  it("ändert das ungenaue Datum nichts, bleibt es bei einer Reihenfolge", () => {
    expect(orders([ipv("2027-01-01", "year"), ipv("2028-01-14")])).toHaveLength(
      1,
    );
    // Gleiches Ende: Die eingetragene Reihenfolge bleibt.
    expect(
      orders([ipv("2027-01-01", "year"), ipv("2027-01-01", "year")]),
    ).toHaveLength(1);
  });
});

describe("countDoses (S. 61)", () => {
  it("zählt gegen die letzte zählende Dosis", () => {
    const doses = polio([
      ipv("2027-03-14"),
      ipv("2027-04-14"),
      ipv("2027-05-14"),
    ]);
    const { counted, notCounted } = countDoses(doses, { days: 56 });
    expect(dates(counted)).toEqual(["2027-03-14", "2027-05-14"]);
    expect(dates(notCounted)).toEqual(["2027-04-14"]);
  });

  it("drei Einträge „2027“ sind drei Dosen, zwei gleiche Tage eine", () => {
    const years = polio([
      ipv("2027-01-01", "year"),
      ipv("2027-01-01", "year"),
      ipv("2027-01-01", "year"),
    ]);
    expect(countDoses(years, { days: 56 }).counted).toHaveLength(3);
    const same = polio([ipv("2027-03-14"), ipv("2027-03-14")]);
    expect(countDoses(same, { days: 56 }).counted).toHaveLength(1);
    expect(countDoses(same, { days: 56 }).notCounted).toHaveLength(0);
  });
});
