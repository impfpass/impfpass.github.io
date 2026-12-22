import { describe, expect, it } from "vitest";
import type { ISODate } from "@/core/model";
import { person } from "@/test/rules";
import type { RuleContext } from "../types";
import { eb4 } from "../recommendations/eb4";
import {
  childStatus,
  complete,
  earlierOf,
  expired,
  laterOf,
  NOT_APPLICABLE,
  overdueAfter,
  unclear,
} from "./status";

const kid = person("2027-01-14");

function ctx(today: ISODate): RuleContext {
  return {
    person: kid,
    vaccinations: [],
    decision: undefined,
    today,
    leadMonths: 6,
    seasonDay: "09-01",
  };
}

describe("childStatus (Entwurf, „Gemeinsame Begriffe“)", () => {
  it.each([
    ["2027-03-14", "2027-02-13", "future"],
    ["2027-03-14", "2027-02-14", "soon"],
    ["2036-01-14", "2035-07-13", "future"],
    ["2036-01-14", "2035-07-14", "soon"],
    // Am 2. Geburtstag gilt schon der Vorlauf, am Tag davor noch 28 Tage.
    ["2029-01-13", "2028-12-15", "future"],
    ["2029-01-14", "2028-07-14", "soon"],
  ])(
    "vor dem 2. Geburtstag beginnt „bald“ 28 Tage vorher, danach gilt der Vorlauf (S. 7): Termin %s, heute %s → %s",
    (due, today, status) => {
      expect(childStatus(due, null, ctx(today))).toBe(status);
    },
  );

  it.each([
    ["2027-04-14", "2027-03-13", "soon"],
    ["2027-04-14", "2027-03-14", "due"],
    ["2027-04-14", "2027-04-13", "due"],
    ["2027-04-14", "2027-04-14", "overdue"],
    [null, "2030-01-01", "due"],
  ])(
    "überfällig ist etwas ab overdueFrom, ohne overdueFrom nie (S. 7): overdueFrom %s, heute %s → %s",
    (overdueFrom, today, status) => {
      expect(childStatus("2027-03-14", overdueFrom, ctx(today))).toBe(status);
    },
  );
});

describe("overdueAfter (Entwurf, „Gemeinsame Begriffe“)", () => {
  it.each([
    ["2027-03-14", "2027-04-14", "2027-01-14"],
    ["2029-01-13", "2029-02-13", "2027-01-14"],
    ["2029-01-14", "2029-04-14", "2027-01-14"],
    // Geburt am 31. und am 29.02.: Monatsende statt Überlauf
    ["2027-03-31", "2027-04-30", "2027-01-31"],
    ["2030-02-27", "2030-03-27", "2028-02-29"],
    ["2030-02-28", "2030-05-28", "2028-02-29"],
  ])(
    "1 Monat, ab dem 2. Geburtstag 3 Monate (S. 7): %s → %s (geboren %s)",
    (due, overdue, birthDate) => {
      expect(overdueAfter(due, birthDate)).toBe(overdue);
    },
  );
});

describe("earlierOf", () => {
  it("nimmt den frühesten Tag", () => {
    expect(earlierOf("2027-03-14")).toBe("2027-03-14");
    expect(earlierOf("2028-01-01", "2027-03-14", "2027-12-31")).toBe(
      "2027-03-14",
    );
  });
});

describe("laterOf", () => {
  it("nimmt den spätesten Tag", () => {
    expect(laterOf("2027-03-14")).toBe("2027-03-14");
    expect(laterOf("2027-03-14", "2028-01-01", "2027-12-31")).toBe(
      "2028-01-01",
    );
  });
});

const empty = {
  dueDate: null,
  latestDate: null,
  dose: null,
  timing: "normal",
};

describe("Ergebnisse ohne Termin (Entwurf, „Reihenfolge“)", () => {
  it("vollständig (S. 62), mit Quelle und Ergänzungen", () => {
    expect(complete()).toStrictEqual({
      ...empty,
      status: "protected",
      reason: { kind: "complete" },
    });
    const source = eb4(8, "Tab. 1");
    expect(
      complete(source, { overdueFrom: null, dueDate: "2030-01-01" }),
    ).toStrictEqual({
      ...empty,
      status: "protected",
      reason: { kind: "complete" },
      source,
      overdueFrom: null,
      dueDate: "2030-01-01",
    });
  });

  it("trifft nicht zu (S. 7)", () => {
    expect(NOT_APPLICABLE).toStrictEqual({
      ...empty,
      status: "not_applicable",
      reason: { kind: "none" },
    });
  });

  it("nicht mehr vorgesehen (S. 7), Hinweise nur, wenn es welche gibt", () => {
    const base = {
      ...empty,
      status: "expired",
      reason: { kind: "expired", cause: "hib", given: 1 },
    };
    expect(expired("hib", 1)).toStrictEqual(base);
    expect(expired("hib", 1, [])).toStrictEqual(base);
    expect(expired("hib", 1, [{ kind: "spleen" }])).toStrictEqual({
      ...base,
      notes: [{ kind: "spleen" }],
    });
  });

  it("unklar (S. 40) ist eine Karte zum Besprechen", () => {
    expect(
      unclear({ kind: "last_gap", months: 6 }, "polio", [
        { kind: "imprecise" },
      ]),
    ).toStrictEqual({
      ...empty,
      status: "discuss",
      reason: {
        kind: "discuss",
        topic: "unclear",
        cause: { kind: "last_gap", months: 6 },
        answerFor: "polio",
        normalAge: null,
      },
      notes: [{ kind: "imprecise" }],
    });
  });
});
