import { describe, expect, it } from "vitest";
import type {
  DiseaseId,
  ISODate,
  PracticeAnswer,
  Vaccination,
} from "@/core/model";
import { freeShot, person, run, shot } from "@/test/rules";
import type { Rule } from "../types";
import { childMmrRule } from "./mmr";
import { childTdRule } from "./td";

/** Ein Eintrag „2017“, „12/2016“ oder „28.05.2017“, hier als ISO-Datum. */
function entry(date: string, ...diseases: DiseaseId[]): Vaccination {
  const [year, month = "01", day] = date.split("-");
  return {
    ...freeShot(`${year}-${month}-${day ?? "01"}`, diseases),
    datePrecision: day ? "day" : date.length > 4 ? "month" : "year",
  };
}

/** Eingetragen am genannten Tag, das begrenzt ein ungenaues Datum. */
const enteredOn = (day: ISODate, v: Vaccination): Vaccination => ({
  ...v,
  createdAt: `${day}T12:00:00.000Z`,
});

const at = (
  rule: Rule,
  birthDate: ISODate,
  vaccinations: Vaccination[],
  today: ISODate,
) => run(rule, { person: person(birthDate), vaccinations, today });

describe("einzeln geimpft und eine gemeinsame Impfung mit ungenauem Datum: Vollständig ist es nur, wenn ein Tag für alle Krankheiten passt (S. 16; Entwurf, „Ungenaues Datum“)", () => {
  describe("Tetanus und Diphtherie (S. 40)", () => {
    // Gegen Diphtherie schließt „2017“ ab dem 28.10. ab, 5 Monate nach dem 28.05.
    // Gegen Tetanus muss es 5 Monate vor der letzten gewesen sein.
    const td = (last: ISODate) => [
      entry("2016-12", "diphtheria"),
      entry("2017-05-22", "tetanus"),
      entry("2017-05-28", "tetanus", "diphtheria"),
      entry(last, "tetanus"),
      entry("2017", "tetanus", "diphtheria"),
    ];
    const state = (vaccinations: Vaccination[], today: ISODate) =>
      at(childTdRule, "2011-12-05", vaccinations, today);

    it("passt keiner, entscheidet die Praxis", () => {
      for (const last of ["2017-11-28", "2018-03-27"]) {
        const result = state(td(last), "2018-04-13");
        expect(result).toMatchObject({
          status: "discuss",
          reason: { topic: "unclear", cause: { kind: "last_gap" } },
        });
        expect(result.notes).toContainEqual({ kind: "imprecise" });
      }
    });

    it("passt genau der 28.10.2017, ist sie vollständig", () => {
      expect(state(td("2018-03-28"), "2018-04-13")).toMatchObject({
        status: "protected",
        dose: null,
      });
    });

    it.each<[PracticeAnswer, object]>([
      ["complete", { status: "protected", dose: null }],
      ["another", { dose: { number: 4, of: 4 } }],
    ])(
      "nach der Antwort „%s“ kommt die Frage nicht noch einmal",
      (answer, expected) => {
        const vaccinations = td("2017-11-28");
        const { reason } = state(vaccinations, "2018-04-13");
        const answered = vaccinations.map((v) =>
          "answerFor" in reason && v.id === reason.answerFor
            ? { ...v, practice: { td: answer } }
            : v,
        );
        expect(answered).not.toEqual(vaccinations);
        expect(state(answered, "2018-04-13")).toMatchObject(expected);
      },
    );

    it("im 1. Lebensjahr zählt die gemeinsame 8 Wochen nach der 1. Dosis, das kann für beide passen", () => {
      // „2020“ zählt ab dem 17.01. Gegen Diphtherie schließt der 29.08. nur ab,
      // wenn sie bis zum 29.02. war, 6 Monate davor. Gegen Tetanus reicht das auch.
      expect(
        at(
          childTdRule,
          "2019-08-30",
          [
            entry("2019-11-22", "tetanus", "diphtheria"),
            entry("2020", "tetanus", "diphtheria"),
            entry("2020-08-29", "diphtheria"),
            entry("2021-01-29", "tetanus"),
          ],
          "2021-03-30",
        ),
      ).toMatchObject({ status: "protected", dose: null });
    });

    it("eine Antwort an der einzelnen Impfung gilt nicht für die gemeinsame am selben Tag", () => {
      // „07/2015“ kann am 24.07. gewesen sein, 8 Wochen nach der 1. Dosis. 6 Monate
      // danach schließt gegen Diphtherie der 30.01. ab, gegen Tetanus der 09.03.
      const result = at(
        childTdRule,
        "2014-07-29",
        [
          entry("2015-05-29", "tetanus", "diphtheria"),
          entry("2015-07", "tetanus", "diphtheria"),
          entry("2016-01-30", "diphtheria"),
          entry("2016-03-09", "tetanus", "diphtheria"),
          {
            ...entry("2016-03-09", "diphtheria"),
            practice: { td: "another" },
          },
        ],
        "2017-01-28",
      );
      expect(result).toMatchObject({ status: "protected", dose: null });
    });
  });

  // Jeder dieser Fälle passt nur mit einem der Tage, die die App versucht.
  describe("Vollständig ist es auch, wenn der passende Tag", () => {
    const both = ["tetanus", "diphtheria"] as const;

    it("6 Monate nach der vorigen Dosis liegt (S. 40)", () => {
      // „2013“ am 04.10.: gegen Tetanus die 3. nach dem 25.12. und 04.04., gegen
      // Diphtherie die 3. nach dem 25.11. und 04.04., der 25.12. kam zu früh.
      const result = at(
        childTdRule,
        "2012-01-15",
        [
          entry("2012-11-25", "diphtheria"),
          entry("2012-12-25", ...both),
          entry("2013-04-04", ...both),
          entry("2013", ...both),
        ].map((v) => enteredOn("2015-01-01", v)),
        "2015-02-01",
      );
      expect(result).toMatchObject({ status: "protected", dose: null });
    });

    it("der 1. Geburtstag ist (S. 40)", () => {
      // „2013“ am 15.01.: Ab 12 Monaten reichen 4 Wochen bis zum 14.02., vorher
      // wären es 8. Danach schließen der 02.09. und der 01.11. ab.
      const result = at(
        childTdRule,
        "2012-01-15",
        [
          entry("2013", ...both),
          entry("2013-02-14", ...both),
          entry("2013-09-02", "diphtheria"),
          entry("2013-11-01", ...both),
        ].map((v) => enteredOn("2015-01-01", v)),
        "2015-02-01",
      );
      expect(result).toMatchObject({ status: "protected", dose: null });
    });

    it("mit 9 Monaten ist, ab da zählt Masern (S. 27)", () => {
      // Das erste „2013“ am 17.02., mit 9 Monaten. Mumps zählt auch am 14.04.,
      // Masern und Röteln brauchen das zweite „2013“ oder den 26.10.
      const result = at(
        childMmrRule,
        "2012-05-17",
        [
          enteredOn("2013-03-26", {
            ...shot("2013-01-01", "priorix"),
            datePrecision: "year",
          }),
          enteredOn("2013-04-14", entry("2013-04-14", "mumps")),
          enteredOn("2014-11-20", {
            ...shot("2013-01-01", "priorix"),
            datePrecision: "year",
          }),
          enteredOn("2013-10-26", entry("2013-10-26", "rubella")),
        ],
        "2015-01-24",
      );
      expect(result).toMatchObject({ status: "protected", dose: null });
    });

    it("der Tag nach der vorigen Dosis ist (S. 40)", () => {
      // Zwei Einträge „08/2014“ brauchen zwei Tage, 5 oder 6 Monate vor dem
      // 11.01.2015 müssen beide am Monatsanfang liegen.
      const result = at(
        childTdRule,
        "2012-12-24",
        [
          enteredOn("2013-06-14", entry("2013-06-14", "diphtheria")),
          enteredOn("2013-12-12", entry("2013-12-12", ...both)),
          enteredOn("2014-02-10", entry("2014-02-10", "tetanus")),
          enteredOn("2014-08-13", entry("2014-08", ...both)),
          enteredOn("2014-11-22", entry("2014-08", ...both)),
          enteredOn("2015-01-11", entry("2015-01-11", ...both)),
        ],
        "2015-11-14",
      );
      expect(result).toMatchObject({ status: "protected", dose: null });
    });
  });

  it("bei zwei Einträgen „2013“ entscheidet nicht, welcher zuerst in der Liste steht", () => {
    // Kein Tag passt für beide Krankheiten, in keiner Reihenfolge.
    const list = [
      enteredOn("2013-03-11", entry("2013-03-11", "diphtheria")),
      enteredOn("2013-09-22", entry("2013", "tetanus", "diphtheria")),
      enteredOn("2014-12-16", entry("2013", "tetanus", "diphtheria")),
      enteredOn("2014-01-06", entry("2014-01-06", "tetanus")),
    ];
    const [d, first, second, t] = list;
    for (const vaccinations of [list, [d, second, first, t]])
      expect(
        at(childTdRule, "2012-12-27", vaccinations, "2015-04-28"),
      ).toMatchObject({ status: "overdue", dose: { number: 3 } });
  });

  it("auch wenn dafür mehr als 60 Fälle zu prüfen sind: Zwei gemeinsame nur mit Jahr passen hier nie (S. 40)", () => {
    // Gegen Diphtherie schließt nur eine „2011“ ab dem 26.10. ab, 4 Wochen und 6
    // Monate nach dem 29.03., oder ab dem 29.09., wenn die andere davor war. Gegen
    // Tetanus fehlen dann 6 Monate bis zum 07.10. oder danach.
    const vaccinations = [
      entry("2011", "tetanus", "diphtheria"),
      entry("2011", "tetanus", "diphtheria"),
      entry("2011-03-29", "diphtheria"),
      entry("2011-10-07", "tetanus"),
    ];
    const result = at(childTdRule, "2010-02-12", vaccinations, "2011-12-06");
    expect(result).toMatchObject({ dose: { number: 3, of: 3 } });
    expect(result.notes).toContainEqual({ kind: "imprecise" });
  });

  it("sind es zu viele Fälle für die Prüfung, fehlt eher eine Dosis, als dass Schutz dasteht", () => {
    // Kein Tag passt hier für beide Krankheiten, das zeigen erst über 1000 Fälle.
    const vaccinations = [
      shot("2029-01-01", "infanrix-hexa", "year"),
      shot("2029-01-01", "infanrix-hexa", "year"),
      entry("2029-05-17", "diphtheria"),
      entry("2029-10", "tetanus"),
      entry("2029-11", "tetanus"),
    ];
    const result = at(childTdRule, "2029-02-23", vaccinations, "2031-04-04");
    expect(result).toMatchObject({
      status: "overdue",
      dose: { number: 3, of: 3 },
    });
    expect(result.notes).toContainEqual({ kind: "imprecise" });
  });

  describe("Masern, Mumps und Röteln (S. 8, S. 27)", () => {
    // „2013“ muss gegen Mumps 4 Wochen vor der im Dezember liegen und gegen Röteln
    // 4 Wochen nach „10/2013“, das mit 11 Monaten zählt, also ab dem 08.11.
    const mmr = (mumps: ISODate) =>
      at(
        childMmrRule,
        "2012-11-11",
        [
          entry("2013-10", "rubella"),
          { ...shot("2013-01-01", "priorix"), datePrecision: "year" },
          entry(mumps, "measles", "mumps"),
          entry("2014-02-13", "measles"),
          shot("2014-03-16", "varivax"),
        ],
        "2014-05-15",
      );

    it("passt kein Tag, fehlt noch eine Dosis", () => {
      const result = mmr("2013-12-05");
      // 4 Wochen nach der letzten Lebendimpfung, hier gegen Windpocken (S. 40)
      expect(result).toMatchObject({
        dose: { number: 2, of: 2 },
        dueDate: "2014-04-13",
      });
      expect(result.notes).toContainEqual({ kind: "imprecise" });
      // Warum eine nicht zählt, hängt vom Tag ab.
      for (const note of result.notes ?? [])
        if (note.kind === "not_counted") expect(note.because).toBe("unknown");
    });

    it("passt genau der 08.11.2013, ist sie vollständig", () => {
      expect(mmr("2013-12-06").status).toBe("protected");
    });
  });
});
