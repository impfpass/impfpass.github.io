import { describe, expect, it } from "vitest";
import type { ISODate, Vaccination } from "@/core/model";
import { person, run, shot } from "@/test/rules";
import { childPolioRule } from "./polio";

const kid = person("2027-01-14");

const hexa = (...dates: ISODate[]) =>
  dates.map((date) => shot(date, "infanrix-hexa"));
const ipv = (...dates: ISODate[]) =>
  dates.map((date) => shot(date, "ipv-merieux"));

/** Grundimmunisierung nach Plan, vollständig am 14.12.2027. */
const primary = () => hexa("2027-03-14", "2027-05-14", "2027-12-14");

const polio = (vaccinations: Vaccination[], today: ISODate, who = kid) =>
  run(childPolioRule, { person: who, vaccinations, today });

const complete = {
  status: "protected",
  dueDate: null,
  reason: { kind: "complete" },
  source: { page: 18, section: "Tab. 2, Poliomyelitis" },
};

describe("childPolioRule", () => {
  it("heißt wie die Regel für Erwachsene", () => {
    expect(childPolioRule).toMatchObject({ id: "polio", diseases: ["polio"] });
  });

  it("Nachholen mit Beginn ab 12 Monaten (S. 65 Tab. 11B)", () => {
    expect(polio(ipv("2029-04-01"), "2029-05-15")).toMatchObject({
      status: "soon",
      dueDate: "2029-06-01",
      overdueFrom: "2029-09-01",
      dose: { number: 2, of: 3 },
      timing: "follow_up",
      reason: { kind: "catch_up", given: 1, total: 3 },
      source: { page: 65, section: "Tab. 11B" },
    });
  });

  it.each([
    ["2028-05-19", "discuss"],
    ["2028-05-20", "protected"],
  ])(
    "ein auf „2028“ geänderter Eintrag schließt nur ab, wenn er beim Ändern schon 6 Monate nach der 2. Dosis liegen konnte (S. 40): geändert %s → %s",
    (changedOn, status) => {
      const changed = {
        ...shot("2028-01-01", "infanrix-hexa", "year"),
        createdAt: "2027-12-01T10:00:00.000Z",
        updatedAt: `${changedOn}T10:00:00.000Z`,
      };
      const vaccinations = [...hexa("2027-09-14", "2027-11-20"), changed];
      expect(polio(vaccinations, "2028-12-01").status).toBe(status);
    },
  );

  it.each([
    ["2035-07-13", "protected"],
    ["2035-07-14", "soon"],
    ["2036-01-13", "soon"],
    ["2036-01-14", "due"],
    ["2044-01-13", "due"],
    ["2044-01-14", "overdue"],
  ])(
    "Auffrischung mit 9 bis 16 Jahren (S. 8 Tab. 1B): heute %s → %s",
    (today, status) => {
      expect(polio(primary(), today)).toMatchObject({
        status,
        dueDate: "2036-01-14",
        overdueFrom: "2044-01-14",
        recommendedUntilAge: 17,
        latestDate: null,
        dose: null,
        timing: "normal",
        reason: { kind: "booster_age", from: 9, to: 16 },
        source: { page: 8, section: "Tab. 1B" },
      });
    },
  );

  it("sie zählt ab dem 4. Geburtstag, danach kommt nichts mehr (S. 18)", () => {
    expect(
      polio([...primary(), ...ipv("2031-01-13")], "2031-02-01"),
    ).toMatchObject({
      status: "protected",
      dueDate: "2036-01-14",
      reason: { kind: "booster_age", from: 9, to: 16 },
    });
    for (const today of ["2031-02-01", "2044-12-31"]) {
      expect(polio([...primary(), ...ipv("2031-01-14")], today)).toMatchObject(
        complete,
      );
    }
  });

  it("sie zählt ab 2 Jahren nach dem Abschluss (S. 18)", () => {
    const late = () => hexa("2030-10-01", "2030-12-01", "2031-06-01");
    expect(
      polio([...late(), ...ipv("2033-05-31")], "2033-07-01"),
    ).toMatchObject({
      status: "protected",
      dueDate: "2038-05-31",
      overdueFrom: "2044-01-14",
    });
    expect(
      polio([...late(), ...ipv("2033-06-01")], "2033-07-01"),
    ).toMatchObject(complete);
  });

  it.each([
    ["2039-11-30", "protected"],
    ["2039-12-01", "soon"],
    ["2040-05-31", "soon"],
    ["2040-06-01", "due"],
    ["2045-05-31", "due"],
    ["2045-06-01", "overdue"],
  ])(
    "nach spätem Abschluss 5 bis 10 Jahre danach (S. 67 Tab. 11D): heute %s → %s",
    (today, status) => {
      const result = polio(
        ipv("2034-10-01", "2034-11-01", "2035-06-01"),
        today,
      );
      expect(result).toMatchObject({
        status,
        dueDate: "2040-06-01",
        overdueFrom: "2045-06-01",
        reason: { kind: "booster_range", lastDate: "2035-06-01" },
        source: { page: 67, section: "Tab. 11D" },
      });
      expect(result).not.toHaveProperty("recommendedUntilAge");
    },
  );

  it.each([
    [
      "2034-01-14",
      {
        overdueFrom: "2044-01-14",
        recommendedUntilAge: 17,
        reason: { kind: "booster_age", from: 9, to: 16 },
      },
    ],
    [
      "2034-01-15",
      {
        overdueFrom: "2044-01-15",
        reason: { kind: "booster_range", lastDate: "2034-01-15" },
      },
    ],
  ])(
    "überfällig mit 17 oder 10 Jahre nach dem Abschluss (S. 8, S. 67): Abschluss am %s → %j",
    (closing, expected) => {
      expect(
        polio(ipv("2033-06-01", "2033-07-01", closing), "2034-02-01"),
      ).toMatchObject(expected);
    },
  );

  it.each([["2031-02-01"], ["2032-02-10"]])(
    "eine 3. Dosis „2027“ schließt ab, die Dosis am %s ist die Auffrischung (S. 18)",
    (date) => {
      const year = () => shot("2027-01-01", "infanrix-hexa", "year");
      for (const series of [
        [...hexa("2027-03-14", "2027-05-14"), year()],
        [year(), year(), year()],
        primary(),
      ])
        expect(
          polio([...series, shot(date, "repevax")], "2032-03-01"),
        ).toMatchObject(complete);
    },
  );

  it("beginnt „2032“ mit dem 5. Geburtstag, ist die Dosis 5 Jahre nach der 3. die Auffrischung (S. 18, S. 66)", () => {
    const august = person("2027-08-23");
    for (const first of [
      shot("2032-01-01", "ipv-merieux", "year"),
      shot("2032-08-23", "ipv-merieux"),
    ]) {
      const series = [first, ...ipv("2032-12-07", "2033-05-08")];
      expect(polio(series, "2038-05-07", august)).toMatchObject({
        status: "soon",
        dueDate: "2038-05-08",
      });
      for (const today of ["2038-06-02", "2043-07-01"])
        expect(
          polio([...series, ...ipv("2038-06-01")], today, august),
        ).toMatchObject(complete);
      // Vor 2 Jahren nach dem Abschluss ist sie es nicht (S. 65).
      expect(
        polio([...series, ...ipv("2035-05-07")], "2035-06-01", august).dueDate,
      ).toBe("2040-05-07");
      expect(
        polio([...series, ...ipv("2035-05-08")], "2035-06-01", august),
      ).toMatchObject(complete);
    }
  });

  it("vier Dosen nach dem älteren Schema sind nur die Grundimmunisierung (S. 18)", () => {
    const result = polio(
      hexa("2027-03-14", "2027-04-14", "2027-05-14", "2027-12-14"),
      "2028-06-01",
    );
    expect(result).toMatchObject({
      status: "protected",
      dueDate: "2036-01-14",
    });
    // Kein „zählt nicht mit“, offen ist nur noch die Auffrischung.
    expect(result.notes).toBeUndefined();
  });
});
