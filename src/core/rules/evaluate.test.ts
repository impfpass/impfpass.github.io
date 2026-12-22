import type { Decision, PracticeAnswer, Vaccination } from "@/core/model";
import { person, run, shot } from "@/test/rules";
import { evaluate } from "./evaluate";
import { hpvRule } from "./recommendations/hpv";
import type { Rule, Rulebook, SourceRef } from "./types";

const source: SourceRef = {
  edition: "Test 1/2026",
  date: "2026-01-01",
  section: "Test",
  page: null,
  url: "https://example.org/",
};
// Liefert immer "due"; die Zahl der berücksichtigten Impfungen steht im Grund.
const dueRule: Rule = {
  id: "td",
  diseases: ["tetanus", "diphtheria"],
  source,
  evaluate: (ctx) => ({
    status: "due",
    dueDate: null,
    latestDate: null,
    dose: null,
    timing: "normal",
    reason:
      ctx.vaccinations.length > 0
        ? { kind: "series", given: ctx.vaccinations.length, total: 9 }
        : { kind: "booster", lastDate: "2000-01-01", intervalYears: 10 },
  }),
};
const naRule: Rule = {
  id: "tbe",
  diseases: ["tbe"],
  source,
  evaluate: () => ({
    status: "not_applicable",
    dueDate: null,
    latestDate: null,
    dose: null,
    timing: "normal",
    reason: { kind: "none" },
  }),
};
const book: Rulebook = {
  version: "2026-01-01.1",
  edition: "Test",
  sources: [],
  changes: [],
  rules: [dueRule, naRule],
};
const opts = { leadMonths: 6, seasonDay: "09-01" };
const decision = (
  recommendationId: string,
  kind: Decision["kind"],
): Decision => ({
  personId: "p1",
  recommendationId,
  kind,
  at: "2026-11-01T10:00:00.000Z",
});

describe("evaluate", () => {
  it("unter 18 gibt es keine Empfehlungen, ab dem 18. Geburtstag schon", () => {
    expect(
      evaluate(person("2008-11-28"), [], [], "2026-11-27", book, opts),
    ).toEqual([]);
    expect(
      evaluate(person("2008-11-27"), [], [], "2026-11-27", book, opts),
    ).toHaveLength(2);
  });

  it("ergänzt id, diseases und source der Regel in der Reihenfolge des Regelwerks", () => {
    const result = evaluate(
      person("1980-01-01"),
      [],
      [],
      "2026-11-27",
      book,
      opts,
    );
    expect(result.map((r) => r.id)).toEqual(["td", "tbe"]);
    expect(result[0].diseases).toEqual(["tetanus", "diphtheria"]);
    expect(result[0].source).toBe(source);
  });

  it("„Möchte ich nicht“ und „Nicht nötig“ überschreiben den Status, „trifft nicht zu“ bleibt", () => {
    const p = person("1980-01-01");
    const declined = evaluate(
      p,
      [],
      [decision("td", "declined"), decision("tbe", "declined")],
      "2026-11-27",
      book,
      opts,
    );
    expect(declined.map((r) => r.status)).toEqual([
      "declined",
      "not_applicable",
    ]);
    expect(declined[0].reason).toEqual({
      kind: "booster",
      lastDate: "2000-01-01",
      intervalYears: 10,
    });
    const notNeeded = evaluate(
      p,
      [],
      [decision("td", "not_needed")],
      "2026-11-27",
      book,
      opts,
    );
    expect(notNeeded.map((r) => r.status)).toEqual([
      "not_needed",
      "not_applicable",
    ]);
  });

  it("Arzt-Entscheidungen ändern den Status nicht selbst", () => {
    const result = evaluate(
      person("1980-01-01"),
      [],
      [decision("td", "doctor_recommends")],
      "2026-11-27",
      book,
      opts,
    );
    expect(result[0].status).toBe("due");
  });

  it("Entscheidungen zu unbekannten Empfehlungen stören nicht", () => {
    const result = evaluate(
      person("1980-01-01"),
      [],
      [decision("gibtsnicht", "declined")],
      "2026-11-27",
      book,
      opts,
    );
    expect(result.map((r) => r.status)).toEqual(["due", "not_applicable"]);
  });

  it("Impfungen anderer Personen und Einträge nach heute zählen nicht", () => {
    const own = shot("2026-11-27", "td-immun");
    const other = { ...shot("2020-01-01", "td-immun"), personId: "p2" };
    const future = shot("2026-11-28", "td-immun");
    const result = evaluate(
      person("1980-01-01"),
      [own, other, future],
      [],
      "2026-11-27",
      book,
      opts,
    );
    expect(result[0].reason).toEqual({ kind: "series", given: 1, total: 9 });
  });

  describe("Antwort der Praxis", () => {
    const counting: Rulebook = {
      ...book,
      rules: [dueRule, { ...dueRule, id: "mmr", diseases: ["measles"] }],
    };
    const answered = (
      date: string,
      practice: Record<string, PracticeAnswer>,
    ): Vaccination => ({ ...shot(date, "td-immun"), practice });
    /** Wie viele Impfungen jede Regel sieht. */
    const seen = (...vaccinations: Vaccination[]) =>
      evaluate(
        person("1980-01-01"),
        vaccinations,
        [],
        "2026-12-22",
        counting,
        opts,
      ).map((r) => (r.reason.kind === "series" ? r.reason.given : 0));

    it("bei Erwachsenen zählt eine Dosis mit „Noch eine Dosis nötig“ für diese Empfehlung nicht", () => {
      const later = shot("2020-09-01", "td-immun");
      expect(seen(answered("2020-02-01", { td: "another" }), later)).toEqual([
        1, 2,
      ]);
      expect(
        seen(answered("2020-02-01", { td: "another", mmr: "another" }), later),
      ).toEqual([1, 1]);
      expect(seen(answered("2020-02-01", { mmr: "another" }))).toEqual([1, 0]);
    });

    it("eine Regel, die die Antwort selbst auswertet, bekommt jede Dosis (Fachinformation Gardasil 9)", () => {
      const p = person("2008-12-22");
      const vaccinations = [
        shot("2026-06-01", "gardasil-9"),
        shot("2026-08-01", "gardasil-9"),
        {
          ...shot("2026-10-15", "gardasil-9"),
          practice: { hpv: "another" as const },
        },
      ];
      const [result] = evaluate(
        p,
        vaccinations,
        [],
        "2026-12-22",
        { ...book, rules: [hpvRule] },
        opts,
      );
      expect(result).toMatchObject({
        ...run(hpvRule, { person: p, vaccinations, today: "2026-12-22" }),
        dueDate: "2027-01-15",
        dose: { number: 4, of: 4 },
      });
    });

    it("mit „Keine weitere Dosis nötig“ oder ohne Antwort zählt sie", () => {
      expect(
        seen(
          shot("2020-01-01", "td-immun"),
          answered("2020-02-01", { td: "complete" }),
          answered("2020-03-01", {}),
        ),
      ).toEqual([3, 3]);
    });
  });
});
