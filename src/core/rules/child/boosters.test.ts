import { describe, expect, it } from "vitest";
import type { ISODate, Vaccination } from "@/core/model";
import { person, shot } from "@/test/rules";
import { evaluate } from "../evaluate";
import { RULEBOOK } from "../rulebook";
import type { RuleContext } from "../types";
import { polioBooster, tdBoosterCount, tdBoosters } from "./boosters";
import { childDoses, type Dose } from "./doses";

const kid = person("2027-01-14");

/** Taggenau, oder nur das Jahr bei einem Eintrag wie „2031“. */
const repevax = (date: string): Vaccination =>
  date.length === 4
    ? shot(`${date}-01-01`, "repevax", "year")
    : shot(date, "repevax");

/** Abschluss am letzten der ersten drei Einträge, wenn nichts anderes gilt. */
function setup(
  series: string[],
  boosters: string[],
  today: ISODate,
  closing?: { index: number; from: ISODate; to: ISODate },
) {
  const vaccinations = [...series, ...boosters].map(repevax);
  const ctx: RuleContext = {
    person: kid,
    vaccinations,
    decision: undefined,
    today,
    leadMonths: 6,
    seasonDay: "09-01",
  };
  const last = series.length - 1;
  const closingDose: Dose = {
    v: vaccinations[closing?.index ?? last],
    from: closing?.from ?? series[last],
    to: closing?.to ?? series[last],
  };
  return [childDoses(ctx, "tetanus"), closingDose, ctx] as const;
}

const PRIMARY = ["2027-03-14", "2027-05-14", "2027-12-14"];
const LATE = ["2030-10-01", "2030-12-01", "2031-06-01"];

describe("tdBoosterCount (S. 8 Tab. 1B, S. 65 bis 67)", () => {
  it.each<[boosters: string[], count: number]>([
    [[], 0],
    [["2030-06-01"], 0],
    [["2032-02-10"], 1],
    // Fehlt die 1., gilt eine Dosis ab dem 9. Geburtstag als 2.
    [["2036-01-14"], 2],
    [["2032-02-10", "2036-01-14"], 2],
    [["2032-02-10", "2036-01-14", "2041-01-14"], 2],
  ])("nach Abschluss vor dem 5. Geburtstag: %j → %i", (boosters, count) => {
    expect(tdBoosterCount(...setup(PRIMARY, boosters, "2042-01-01"))).toBe(
      count,
    );
  });
});

describe("tdBoosters mit ungenauem Datum (Entwurf, „Ungenaues Datum“)", () => {
  it.each<[boosters: string[], due: ISODate, reason: object]>([
    // „2030“ endet vor dem 4. Geburtstag, „2031“ kann danach liegen.
    [["2030"], "2032-01-14", { kind: "booster_age", from: 5, to: 6 }],
    [["2031"], "2036-01-14", { kind: "booster_age", from: 9, to: 16 }],
    [["2032"], "2037-01-01", { kind: "booster_age", from: 9, to: 16 }],
    // „2035“ endet vor dem 9. Geburtstag, „2036“ kann danach liegen.
    [["2035"], "2040-01-01", { kind: "booster_age", from: 9, to: 16 }],
    [
      ["2036"],
      "2046-01-14",
      { kind: "booster", lastDate: "2036-01-14", intervalYears: 10 },
    ],
    // zwei Jahre nach der 1., wenn man „2034“ früh genug ansetzt
    [
      ["2034", "2036-02-01"],
      "2046-02-01",
      { kind: "booster", lastDate: "2036-02-01", intervalYears: 10 },
    ],
  ])(
    "Altersgrenzen gelten, wenn sie es können (S. 8 Tab. 1B): %j → %s, %j",
    (boosters, dueDate, reason) => {
      expect(
        tdBoosters(...setup(PRIMARY, boosters, "2037-01-20")),
      ).toMatchObject({ dueDate, reason });
    },
  );

  it.each<[boosters: string[], due: ISODate]>([
    // „2033“ zählt ab dem 01.06.2033, geplant wird von diesem Tag.
    [["2033"], "2038-06-01"],
    [["2033-05-31"], "2035-05-31"],
  ])(
    "2 Jahre nach dem Abschluss am 01.06.2031 (S. 65 Text zu Tab. 11B): %j → %s",
    (boosters, dueDate) => {
      expect(tdBoosters(...setup(LATE, boosters, "2034-01-01"))).toMatchObject({
        dueDate,
      });
    },
  );

  it("nach spätem Abschluss zählt „2039“ ab 5 Jahren (S. 67 Tab. 11D)", () => {
    const series = ["2033-09-01", "2033-10-01", "2034-05-01"];
    expect(tdBoosters(...setup(series, ["2039"], "2040-01-01"))).toMatchObject({
      dueDate: "2044-05-01",
      overdueFrom: "2049-05-01",
      reason: { kind: "booster_range", lastDate: "2039-05-01" },
    });
    expect(tdBoosters(...setup(series, ["2038"], "2040-01-01"))).toMatchObject({
      dueDate: "2043-01-01",
      reason: { kind: "booster_range", lastDate: "2038-01-01" },
    });
  });

  it("rechnet vom möglichen Tag des Abschlusses, auch wenn er zuerst eingetragen ist (S. 66)", () => {
    // „2032“ schließt die Serie frühestens 6 Monate nach dem 01.04. ab.
    const closing = { index: 0, from: "2032-10-01", to: "2032-12-31" };
    expect(
      tdBoosters(
        ...setup(
          ["2032", "2032-02-01", "2032-04-01"],
          [],
          "2033-01-01",
          closing,
        ),
      ),
    ).toMatchObject({
      dueDate: "2037-10-01",
      overdueFrom: "2042-10-01",
      reason: { kind: "booster_range", lastDate: "2032-10-01" },
    });
  });
});

describe("Genauigkeit des Eintrags hinter lastDate", () => {
  const SERIES = ["2033-09-01", "2033-10-01", "2034-05-01"];

  it.each<
    [series: string[], boosters: string[], today: ISODate, reason: object]
  >([
    // Geplant wird vom möglichen Tag, eingetragen ist nur „2039“.
    [
      SERIES,
      ["2039"],
      "2040-01-01",
      {
        kind: "booster_range",
        lastDate: "2039-05-01",
        lastPrecision: "year",
      },
    ],
    [
      PRIMARY,
      ["2036"],
      "2037-01-20",
      {
        kind: "booster",
        lastDate: "2036-01-14",
        intervalYears: 10,
        lastPrecision: "year",
      },
    ],
    // „2038“ zählt nicht, gerechnet wird trotzdem ab diesem Eintrag.
    [
      SERIES,
      ["2038"],
      "2040-01-01",
      { kind: "booster_range", lastDate: "2038-01-01", lastPrecision: "year" },
    ],
    // Die letzte Dosis ist genau, die davor nicht.
    [
      PRIMARY,
      ["2034", "2036-02-01"],
      "2037-01-20",
      { kind: "booster", lastDate: "2036-02-01", intervalYears: 10 },
    ],
    [
      SERIES,
      [],
      "2035-01-01",
      { kind: "booster_range", lastDate: "2034-05-01" },
    ],
  ])(
    "Tetanus/Diphtherie: %j und %j, heute %s → %j",
    (series, boosters, today, reason) => {
      expect(tdBoosters(...setup(series, boosters, today)).reason).toEqual(
        reason,
      );
    },
  );

  it("Polio: der Abschluss ist nur mit Jahr eingetragen", () => {
    const closing = { index: 2, from: "2034-06-10", to: "2034-12-31" };
    const series = ["2033-09-01", "2033-12-10", "2034"];
    expect(
      polioBooster(...setup(series, [], "2035-01-01", closing)).reason,
    ).toEqual({
      kind: "booster_range",
      lastDate: "2034-06-10",
      lastPrecision: "year",
    });
  });
});

describe("polioBooster mit ungenauem Datum (S. 18)", () => {
  it.each<[series: string[], boosters: string[], due: ISODate | null]>([
    [PRIMARY, ["2030"], "2036-01-14"],
    [PRIMARY, ["2031"], null],
    [LATE, ["2032"], "2037-01-01"],
    [LATE, ["2033"], null],
  ])(
    "zählt, wenn 4. Geburtstag und 2 Jahre passen können: Serie %j, dazu %j → %s",
    (series, boosters, dueDate) => {
      expect(
        polioBooster(...setup(series, boosters, "2034-01-01")),
      ).toMatchObject({
        status: "protected",
        dueDate,
        reason: { kind: dueDate === null ? "complete" : "booster_age" },
      });
    },
  );
});

// K25 aus der Gegenprüfung: 2, 3, 4 und 11 Monate war bis 2020 der normale Plan.
describe("„zählt nicht mit“, wenn nur noch eine Auffrischung offen ist (S. 8, Tab. 1B; Plan bis Epid. Bull. 26/2020)", () => {
  const OLD_PLAN = ["2010-10-08", "2010-11-08", "2010-12-08", "2011-09-01"];
  const at = (doses: Vaccination[]) =>
    evaluate(person("2010-08-08"), doses, [], "2026-12-23", RULEBOOK, {
      leadMonths: 6,
      seasonDay: "09-01",
    }).filter((r) => ["td", "pertussis", "polio"].includes(r.id));
  const notCounted = (doses: Vaccination[]) =>
    at(doses).map((r) => [
      r.id,
      !!r.notes?.some((n) => n.kind === "not_counted"),
    ]);

  it("Grundimmunisierung vollständig: kein Hinweis, die Auffrischung bleibt offen", () => {
    const doses = [
      ...OLD_PLAN.map((date) => shot(date, "infanrix-hexa")),
      shot("2016-01-15", "boostrix"),
    ];
    expect(notCounted(doses)).toEqual([
      ["td", false],
      ["pertussis", false],
      ["polio", false],
    ]);
    expect(at(doses).map((r) => r.status)).not.toContain("protected");
  });

  it("Grundimmunisierung offen: der Hinweis bleibt", () => {
    const doses = ["2010-10-08", "2010-10-20"].map((date) =>
      shot(date, "infanrix-hexa"),
    );
    expect(notCounted(doses)).toEqual([
      ["td", true],
      ["pertussis", true],
      ["polio", true],
    ]);
  });
});
