import { describe, expect, it } from "vitest";
import type { DatePrecision } from "@/core/model";
import { person, run, shot } from "@/test/rules";
import type { Rule } from "../types";
import { pertussisRule } from "./pertussis";
import { tdRule } from "./td";

const p = person("1967-03-01");
const threeTd = () => [
  shot("1990-01-01", "td-pur", "year"),
  shot("1991-01-01", "td-pur", "year"),
  shot("2016-11-27", "td-rix"),
];

describe("pertussisRule", () => {
  it("Keuchhusten: mit der nächsten fälligen Td-Impfung (Epid Bull 4/2026, S. 16)", () => {
    const result = run(pertussisRule, {
      person: p,
      vaccinations: threeTd(),
      today: "2026-11-27",
    });
    expect(result).toMatchObject({
      status: "due",
      dueDate: "2026-11-27",
      latestDate: null,
      dose: null,
      reason: { kind: "with_td" },
    });
    expect(pertussisRule.id).toBe("pertussis");
    expect(pertussisRule.diseases).toEqual(["pertussis"]);
    expect(pertussisRule.source).toMatchObject({
      page: 16,
      section: "Tab. 2, Pertussis",
    });
  });

  it("Keuchhusten: Vorlauf 6 Monate vor der nächsten Td-Impfung (Epid Bull 4/2026, S. 16)", () => {
    const at = (today: string) =>
      run(pertussisRule, { person: p, vaccinations: threeTd(), today }).status;
    expect(at("2026-05-26")).toBe("future");
    expect(at("2026-05-27")).toBe("soon");
    expect(at("2026-11-26")).toBe("soon");
  });

  it("Keuchhusten: nach „Noch eine Dosis nötig“ an der letzten Td-Dosis ist die nächste 6 Monate später (Epid Bull 4/2026, S. 16, S. 40)", () => {
    const [first, second, third] = threeTd();
    expect(
      run(pertussisRule, {
        person: p,
        vaccinations: [
          first,
          second,
          { ...third, practice: { td: "another" } },
        ],
        today: "2017-01-01",
      }),
    ).toMatchObject({
      status: "soon",
      dueDate: "2017-05-27",
      reason: { kind: "with_td" },
    });
  });

  it("Keuchhusten: ohne Td-Eintrag sofort fällig (Epid Bull 4/2026, S. 16)", () => {
    expect(
      run(pertussisRule, { person: p, today: "2026-11-27" }),
    ).toMatchObject({
      status: "due",
      dueDate: null,
      reason: { kind: "with_td" },
    });
  });

  it("Keuchhusten: eine Tdap-Dosis als Erwachsener genügt, als Kind nicht (Epid Bull 4/2026, S. 16)", () => {
    expect(
      run(pertussisRule, {
        person: p,
        vaccinations: [shot("1997-03-01", "boostrix")],
        today: "2026-11-27",
      }),
    ).toMatchObject({
      status: "protected",
      dueDate: null,
      latestDate: null,
      dose: null,
      reason: { kind: "complete" },
    });
    const withChildDose = [shot("1977-03-01", "boostrix"), ...threeTd()];
    expect(
      run(pertussisRule, {
        person: p,
        vaccinations: withChildDose,
        today: "2026-11-27",
      }),
    ).toMatchObject({ status: "due", reason: { kind: "with_td" } });
  });

  it("Keuchhusten: Dosis ab dem 18. Geburtstag zählt, am Tag davor nicht (Epid Bull 4/2026, S. 8)", () => {
    const at = (date: string) =>
      run(pertussisRule, {
        person: p,
        vaccinations: [shot(date, "boostrix")],
        today: "2026-11-27",
      }).reason.kind;
    expect(at("1985-02-28")).toBe("with_td");
    expect(at("1985-03-01")).toBe("complete");
  });

  it("Keuchhusten: bei Tätigkeit in einer Gemeinschaftseinrichtung alle 10 Jahre (Epid Bull 4/2026, S. 17)", () => {
    const job = person("1967-03-01", { job: { communityFacility: true } });
    const vs = [shot("2016-11-27", "boostrix")];
    const at = (today: string) =>
      run(pertussisRule, { person: job, vaccinations: vs, today });
    expect(at("2026-05-26").status).toBe("protected");
    expect(at("2026-05-27").status).toBe("soon");
    expect(at("2026-11-26").status).toBe("soon");
    expect(at("2026-11-27")).toMatchObject({
      status: "overdue",
      dueDate: "2026-11-27",
      latestDate: null,
      dose: null,
      reason: { kind: "indication", indication: "job" },
      source: { page: 17, section: "Tab. 2, Pertussis, Kategorie B" },
    });
  });

  it("Keuchhusten: bei Tätigkeit mit Patienten ohne Dosis sofort fällig (Epid Bull 4/2026, S. 17)", () => {
    const job = person("1967-03-01", { job: { patients: true } });
    expect(
      run(pertussisRule, { person: job, today: "2026-11-27" }),
    ).toMatchObject({
      status: "due",
      dueDate: null,
      reason: { kind: "indication", indication: "job" },
      source: { page: 17 },
    });
  });

  it("Keuchhusten: Ist die letzte Dosis ungenau, sagt bei der Arbeit mit Patienten ein Hinweis, dass der Termin ungefähr ist (Epid Bull 4/2026, S. 17)", () => {
    const at = (precision: DatePrecision) =>
      run(pertussisRule, {
        person: person("1967-03-01", { job: { patients: true } }),
        vaccinations: [
          shot("2010-01-01", "boostrix", "year"),
          shot("2020-01-01", "boostrix", precision),
        ],
        today: "2026-12-23",
      });
    for (const precision of ["year", "month"] as const)
      expect(at(precision)).toMatchObject({
        dueDate: "2030-01-01",
        notes: [{ kind: "imprecise" }],
      });
    expect(at("day")).toMatchObject({ dueDate: "2030-01-01" });
    expect(at("day")).not.toHaveProperty("notes");
  });

  it("Keuchhusten: Kommt der Termin von Td, kommt der Hinweis auf das ungefähre Datum mit (Epid Bull 4/2026, S. 16, S. 68)", () => {
    const at = (before: number, precision: DatePrecision) =>
      run(pertussisRule, {
        person: p,
        vaccinations: [
          ...threeTd().slice(0, before),
          shot("2022-01-01", "td-immun", precision),
        ],
        today: "2026-12-23",
      });
    for (const [before, dueDate] of [
      [1, "2022-07-01"],
      [3, "2032-01-01"],
    ] as const) {
      expect(at(before, "year")).toMatchObject({
        dueDate,
        reason: { kind: "with_td" },
        notes: [{ kind: "imprecise" }],
      });
      expect(at(before, "day")).toMatchObject({ dueDate });
      expect(at(before, "day")).not.toHaveProperty("notes");
    }
  });

  it.each([
    [2, "2019-07-01"],
    [3, "2029-01-01"],
  ])(
    "Keuchhusten: %s Einträge „2019“ gegen Tetanus ergeben denselben Termin wie bei Td (Epid Bull 4/2026, S. 16, S. 68)",
    (count, dueDate) => {
      const vaccinations = Array.from({ length: count }, () =>
        shot("2019-01-01", "td-immun", "year"),
      );
      const at = (rule: Rule) =>
        run(rule, { person: p, vaccinations, today: "2026-12-23" });
      expect(at(tdRule).dueDate).toBe(dueDate);
      expect(at(pertussisRule)).toMatchObject({
        dueDate,
        reason: { kind: "with_td" },
      });
    },
  );
});
