import { describe, expect, it } from "vitest";
import type { ISODate, Vaccination } from "@/core/model";
import { person, run, shot } from "@/test/rules";
import { childPertussisRule } from "./pertussis";

const kid = person("2027-01-14");

const hexa = (...dates: ISODate[]) =>
  dates.map((date) => shot(date, "infanrix-hexa"));
const boostrix = (date: ISODate) => shot(date, "boostrix");

const pertussis = (vaccinations: Vaccination[], today: ISODate) =>
  run(childPertussisRule, { person: kid, vaccinations, today });

describe("childPertussisRule", () => {
  it("heißt wie die Regel für Erwachsene", () => {
    expect(childPertussisRule).toMatchObject({
      id: "pertussis",
      diseases: ["pertussis"],
    });
  });

  it("Grundimmunisierung mit 2, 4 und 11 Monaten (S. 8 Tab. 1A)", () => {
    expect(pertussis(hexa("2027-03-14"), "2027-05-01")).toMatchObject({
      status: "soon",
      dueDate: "2027-05-14",
      overdueFrom: "2027-06-14",
      dose: { number: 2, of: 3 },
      timing: "follow_up",
      reason: { kind: "schedule", ages: [2, 4, 11], given: 1, preterm: false },
    });
  });

  it("ab dem 11. Geburtstag fehlt nur eine Dosis (S. 67 Tab. 11D)", () => {
    expect(pertussis([], "2038-01-13").dose).toEqual({ number: 1, of: 3 });
    for (const today of ["2038-01-14", "2038-02-01"]) {
      expect(pertussis([], today)).toMatchObject({
        status: "overdue",
        dose: { number: 1, of: 1 },
        dueDate: "2027-03-14",
        timing: "normal",
        reason: { kind: "catch_up", given: 0, total: 1 },
        source: { page: 67, section: "Tab. 11D" },
      });
    }
  });

  it("eine einzige Dosis schließt ab dem 11. Geburtstag ab, am Tag davor nicht (S. 67 Tab. 11D)", () => {
    expect(pertussis([boostrix("2038-01-14")], "2038-02-01")).toMatchObject({
      status: "protected",
      dueDate: "2043-01-14",
      overdueFrom: "2048-01-14",
      dose: null,
      reason: { kind: "booster_range", lastDate: "2038-01-14" },
    });
    expect(pertussis([boostrix("2038-01-13")], "2038-02-01")).toMatchObject({
      status: "soon",
      dueDate: "2038-02-13",
      dose: { number: 2, of: 2 },
      reason: { kind: "catch_up", given: 1, total: 2 },
    });
  });

  it("fehlt nach einer Dosis als Baby nur noch eine, begründet das Tab. 11D (S. 67)", () => {
    const one = hexa("2027-03-14");
    expect(pertussis(one, "2038-01-13")).toMatchObject({
      dose: { number: 2, of: 3 },
      reason: { kind: "schedule", given: 1 },
      source: { page: 8, section: "Tab. 1A" },
    });
    expect(pertussis(one, "2038-01-14")).toMatchObject({
      status: "overdue",
      dose: { number: 2, of: 2 },
      reason: { kind: "catch_up", given: 1, total: 2 },
      source: { page: 67, section: "Tab. 11D" },
    });
  });

  it.each<[boosters: ISODate[], today: ISODate, expected: object]>([
    [
      ["2031-02-01"],
      "2031-03-01",
      { dueDate: "2036-02-01", overdueFrom: "2044-01-14" },
    ],
    [["2032-02-10", "2036-06-01"], "2036-07-01", { dueDate: "2046-06-01" }],
  ])(
    "eine 3. Dosis „2027“ schließt ab, nicht erst die Auffrischung (S. 8 Tab. 1B): %j, heute %s → %j",
    (boosters, today, expected) => {
      const year = () => shot("2027-01-01", "infanrix-hexa", "year");
      const repevax = boosters.map((date) => shot(date, "repevax"));
      for (const series of [
        [...hexa("2027-03-14", "2027-05-14"), year()],
        [year(), year(), year()],
        hexa("2027-03-14", "2027-05-14", "2027-12-14"),
      ])
        expect(pertussis([...series, ...repevax], today)).toMatchObject({
          status: "protected",
          ...expected,
        });
    },
  );

  it("schließt auch eine Serie ab, die sonst unklar bliebe (S. 67 Tab. 11D)", () => {
    const unclearSeries = hexa("2027-03-14", "2027-05-14", "2027-07-14");
    expect(pertussis(unclearSeries, "2037-12-01")).toMatchObject({
      status: "discuss",
      reason: { topic: "unclear" },
    });
    expect(
      pertussis([...unclearSeries, boostrix("2038-01-14")], "2038-02-01"),
    ).toMatchObject({ status: "protected", dueDate: "2043-01-14" });
  });

  it("Auffrischungen wie bei Tetanus und Diphtherie (S. 8 Tab. 1B)", () => {
    const primary = hexa("2027-03-14", "2027-05-14", "2027-12-14");
    const at = (today: ISODate) => pertussis(primary, today).status;
    expect(pertussis(primary, "2032-01-14")).toMatchObject({
      status: "due",
      dueDate: "2032-01-14",
      overdueFrom: "2034-01-14",
      recommendedUntilAge: 7,
      reason: { kind: "booster_age", from: 5, to: 6 },
    });
    expect(at("2032-01-13")).toBe("soon");
    expect(at("2034-01-13")).toBe("due");
    expect(at("2034-01-14")).toBe("overdue");
    // Td ohne Keuchhusten ersetzt die Auffrischung nicht.
    expect(
      pertussis([...primary, shot("2032-02-10", "td-immun")], "2032-03-01"),
    ).toMatchObject({ status: "due", dueDate: "2032-01-14" });
    expect(
      pertussis([...primary, boostrix("2032-02-10")], "2032-03-01"),
    ).toMatchObject({ status: "protected", dueDate: "2037-02-10" });
  });
});
