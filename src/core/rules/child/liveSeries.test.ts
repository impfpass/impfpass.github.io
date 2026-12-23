import { describe, expect, it } from "vitest";
import type { ISODate, Vaccination } from "@/core/model";
import { person, run, shot } from "@/test/rules";
import type { Rule, RuleResult } from "../types";
import { childMmrRule } from "./mmr";
import { childVaricellaRule } from "./varicella";

const kid = person("2027-01-14");

const complete = {
  status: "protected",
  dueDate: null,
  latestDate: null,
  dose: null,
  reason: { kind: "complete" },
};

const tooSoon = (count: number) => ({ kind: "not_counted", count });
const tooYoung = (count: number) => ({
  kind: "not_counted",
  count,
  because: "age",
});

/** Der Grund hängt vom genauen Tag ab, die Detailseite sagt dann nichts. */
const unknownReason = (count: number) => ({
  kind: "not_counted",
  count,
  because: "unknown",
});

const notCounted = (result: RuleResult) =>
  result.notes?.filter((note) => note.kind === "not_counted");

/** Was für beide Impfungen gleich ist, jede für sich eingetragen. */
describe.each<[string, Rule, string]>([
  ["Masern/Mumps/Röteln", childMmrRule, "priorix"],
  ["Windpocken", childVaricellaRule, "varivax"],
])("%s: gemeinsame Rechnung", (_, rule, product) => {
  const shots = (...dates: ISODate[]) => dates.map((d) => shot(d, product));
  const year = (y: string) => shot(`${y}-01-01`, product, "year");
  const month = (m: string) => shot(`${m}-01`, product, "month");
  const at = (vaccinations: Vaccination[], today: ISODate, who = kid) =>
    run(rule, { person: who, vaccinations, today });

  describe("nach Kalender (S. 8 Tab. 1A)", () => {
    it.each([
      ["2027-11-15", "future"],
      ["2027-11-16", "soon"],
      ["2027-12-13", "soon"],
      ["2027-12-14", "due"],
      ["2028-01-13", "due"],
    ])("1. Dosis mit 11 Monaten: heute %s → %s", (today, status) => {
      expect(at([], today)).toMatchObject({
        status,
        dueDate: "2027-12-14",
        latestDate: null,
        overdueFrom: "2028-01-14",
        dose: { number: 1, of: 2 },
        timing: "normal",
        reason: { kind: "schedule", ages: [11, 15], given: 0, preterm: false },
        source: { page: 8, section: "Tab. 1A" },
      });
    });

    it.each([
      ["2028-03-16", "future"],
      ["2028-03-17", "soon"],
      ["2028-04-13", "soon"],
      ["2028-04-14", "due"],
      ["2028-05-13", "due"],
      ["2028-05-14", "overdue"],
    ])("2. Dosis mit 15 Monaten: heute %s → %s", (today, status) => {
      expect(at(shots("2027-12-14"), today)).toMatchObject({
        status,
        dueDate: "2028-04-14",
        latestDate: null,
        overdueFrom: "2028-05-14",
        dose: { number: 2, of: 2 },
        timing: "follow_up",
        reason: { kind: "schedule", ages: [11, 15], given: 1, preterm: false },
        source: { page: 8, section: "Tab. 1A" },
      });
    });

    it("vollständig mit zwei Dosen, ohne Auffrischung", () => {
      const doses = shots("2027-12-14", "2028-04-14");
      for (const today of ["2028-04-14", "2033-01-14", "2044-12-31"])
        expect(at(doses, today)).toMatchObject(complete);
    });

    it("am 29. Februar geboren: der Zeitraum dauert den ganzen Monat", () => {
      const leapKid = person("2028-02-29");
      expect(at([], "2029-01-29", leapKid)).toMatchObject({
        status: "due",
        dueDate: "2029-01-29",
        overdueFrom: "2029-02-28",
      });
      expect(at(shots("2029-01-28"), "2029-02-28", leapKid)).toMatchObject({
        status: "due",
        dueDate: "2029-02-28",
        overdueFrom: "2029-03-29",
      });
    });
  });

  describe("Nachholen (S. 65 bis 67, Tab. 11B bis 11D)", () => {
    it.each<[ISODate, number, string]>([
      ["2028-01-14", 65, "Tab. 11B"],
      ["2032-01-13", 65, "Tab. 11B"],
      ["2032-01-14", 66, "Tab. 11C"],
      ["2038-01-13", 66, "Tab. 11C"],
      ["2038-01-14", 67, "Tab. 11D"],
    ])("ohne Dosis: heute %s → S. %i", (today, page, section) => {
      expect(at([], today)).toMatchObject({
        status: "overdue",
        dueDate: "2027-12-14",
        overdueFrom: "2028-01-14",
        dose: { number: 1, of: 2 },
        reason: { kind: "catch_up", given: 0, total: 2 },
        source: { page, section },
      });
    });

    it.each([
      ["2030-05-01", "soon"],
      ["2030-05-28", "soon"],
      ["2030-05-29", "due"],
      ["2030-06-11", "due"],
      ["2030-06-12", "overdue"],
    ])(
      "2. Dosis 4 bis 6 Wochen nach der 1. (S. 65): heute %s → %s",
      (today, status) => {
        expect(at(shots("2030-05-01"), today)).toMatchObject({
          status,
          dueDate: "2030-05-29",
          overdueFrom: "2030-06-12",
          dose: { number: 2, of: 2 },
          timing: "follow_up",
          reason: { kind: "catch_up", given: 1, total: 2 },
          source: { page: 65, section: "Tab. 11B" },
        });
      },
    );

    it("Beginn vor dem 1. Geburtstag folgt dem Kalender, danach wird nachgeholt (S. 65)", () => {
      const reason = (date: ISODate) => at(shots(date), "2028-02-01").reason;
      expect(reason("2028-01-13").kind).toBe("schedule");
      expect(reason("2028-01-14").kind).toBe("catch_up");
    });

    it.each<[ISODate, ISODate, ISODate]>([
      ["2028-03-17", "2028-04-14", "2028-05-14"],
      ["2028-03-18", "2028-04-15", "2028-05-14"],
      ["2028-04-02", "2028-04-30", "2028-05-14"],
      ["2028-04-03", "2028-05-01", "2028-05-15"],
    ])(
      "15 und 16 Monate oder 4 und 6 Wochen, das Spätere gilt (S. 65): 1. Dosis %s",
      (date, dueDate, overdueFrom) => {
        expect(at(shots(date), "2028-04-05")).toMatchObject({
          dueDate,
          overdueFrom,
        });
      },
    );
  });

  describe("vor dem Alter von 9 Monaten zählt eine Dosis nicht (S. 15, S. 27)", () => {
    it("am Tag vor 9 Monaten: danach folgen zwei weitere", () => {
      const result = at(shots("2027-10-13"), "2027-11-01");
      expect(result).toMatchObject({
        dueDate: "2027-12-14",
        overdueFrom: "2028-01-14",
        dose: { number: 1, of: 2 },
        timing: "normal",
        reason: { kind: "schedule", given: 0 },
      });
      expect(notCounted(result)).toEqual([tooYoung(1)]);
    });

    it("mit 9 Monaten zählt sie", () => {
      const result = at(shots("2027-10-14"), "2027-11-01");
      expect(result).toMatchObject({
        dueDate: "2028-01-14",
        overdueFrom: "2028-02-14",
        dose: { number: 2, of: 2 },
        reason: { given: 1 },
      });
      expect(notCounted(result)).toEqual([]);
    });

    it("Priorix-Tetra mit 7 Monaten: zwei weitere Dosen mit 11 und 15 Monaten", () => {
      const tetra = (date: ISODate) => shot(date, "priorix-tetra");
      const doses = [tetra("2027-08-14"), tetra("2027-12-14")];
      const open = at(doses, "2028-01-01");
      expect(open).toMatchObject({
        dueDate: "2028-04-14",
        dose: { number: 2, of: 2 },
      });
      expect(notCounted(open)).toEqual([tooYoung(1)]);
      const closed = at([...doses, tetra("2028-04-14")], "2028-05-01");
      expect(closed).toMatchObject(complete);
      expect(notCounted(closed)).toEqual([tooYoung(1)]);
    });

    it("dazu eine Dosis mit zu kurzem Abstand: zwei Hinweise, erst der Abstand", () => {
      const doses = shots("2027-09-01", "2027-12-14", "2028-01-05");
      const open = at(doses, "2028-02-01");
      expect(notCounted(open)).toEqual([tooSoon(1), tooYoung(1)]);
      const closed = at([...doses, ...shots("2028-04-14")], "2028-05-01");
      expect(closed).toMatchObject(complete);
      expect(notCounted(closed)).toEqual([tooSoon(1), tooYoung(1)]);
    });

    it("ungenaues Datum: Es zählt, wenn das Kind 9 Monate alt gewesen sein kann", () => {
      expect(at([month("2027-09")], "2027-11-01").dose?.number).toBe(1);
      expect(at([month("2027-10")], "2027-11-01").dose?.number).toBe(2);
    });
  });

  describe("1. Dosis mit 9 oder 10 Monaten (S. 15, S. 27)", () => {
    it.each<[ISODate]>([["2027-10-20"], ["2027-12-13"]])(
      "1. Dosis %s → 2. Dosis ab dem 1. Geburtstag",
      (date) => {
        for (const [today, status] of [
          ["2028-01-13", "soon"],
          ["2028-01-14", "due"],
          ["2028-02-13", "due"],
          ["2028-02-14", "overdue"],
        ])
          expect(at(shots(date), today)).toMatchObject({
            status,
            dueDate: "2028-01-14",
            overdueFrom: "2028-02-14",
            dose: { number: 2, of: 2 },
            reason: { kind: "schedule", ages: [11, 15], given: 1 },
            source: { page: 15, section: "Tab. 2, Masern" },
          });
      },
    );

    it("eine 2. Dosis zählt ab dem 1. Geburtstag, am Tag davor nicht", () => {
      const early = "2027-12-13";
      expect(at(shots(early, "2028-01-14"), "2028-01-20")).toMatchObject(
        complete,
      );
      const result = at(shots(early, "2028-01-13"), "2028-01-20");
      // 4 Wochen nach der letzten eingetragenen Dosis, dann ein Monat Zeit.
      expect(result).toMatchObject({
        dueDate: "2028-02-10",
        overdueFrom: "2028-03-10",
        dose: { number: 2, of: 2 },
        reason: { given: 1 },
      });
      expect(notCounted(result)).toEqual([tooYoung(1)]);
    });

    it("nach einer 1. Dosis mit 11 Monaten genügen 4 Wochen, auch vor dem 1. Geburtstag", () => {
      expect(at(shots("2027-12-14", "2028-01-11"), "2028-01-12")).toMatchObject(
        complete,
      );
      expect(at(shots("2027-12-14", "2028-01-10"), "2028-01-12").dose).toEqual({
        number: 2,
        of: 2,
      });
    });
  });

  describe("Mindestabstand von 4 Wochen (S. 27, S. 35)", () => {
    it("27 Tage nach der 1. zählt eine Dosis nicht, 28 Tage danach schon", () => {
      const result = at(shots("2030-05-01", "2030-05-28"), "2030-06-01");
      expect(result).toMatchObject({
        dueDate: "2030-06-25",
        overdueFrom: "2030-07-09",
        dose: { number: 2, of: 2 },
        reason: { kind: "catch_up", given: 1, total: 2 },
      });
      expect(notCounted(result)).toEqual([tooSoon(1)]);
      const closed = at(shots("2030-05-01", "2030-05-29"), "2030-06-01");
      expect(closed).toMatchObject(complete);
      expect(notCounted(closed)).toEqual([]);
    });

    it("gerechnet wird ab der letzten zählenden Dosis (S. 61)", () => {
      const doses = shots("2030-05-01", "2030-05-20", "2030-05-29");
      const result = at(doses, "2030-06-01");
      expect(result).toMatchObject(complete);
      expect(notCounted(result)).toEqual([tooSoon(1)]);
    });

    it("Dosen nach dem Abschluss ändern nichts (S. 62)", () => {
      const doses = shots("2027-12-14", "2028-04-14", "2028-04-20");
      const result = at(doses, "2028-05-01");
      expect(result).toMatchObject(complete);
      expect(notCounted(result)).toEqual([]);
    });
  });

  describe("warum eine Dosis nicht zählt (S. 27, S. 61)", () => {
    it.each<[string, ISODate[], object[]]>([
      ["27 Tage nach der 1.", ["2027-12-14", "2028-01-10"], [tooSoon(1)]],
      [
        "beides trifft zu: der Abstand geht vor",
        ["2027-12-13", "2028-01-09"],
        [tooSoon(1)],
      ],
      [
        "28 Tage nach der 1., aber vor dem 1. Geburtstag",
        ["2027-12-13", "2028-01-10"],
        [tooYoung(1)],
      ],
      [
        "von jedem eine",
        ["2027-11-20", "2027-12-01", "2028-01-10"],
        [tooSoon(1), tooYoung(1)],
      ],
      [
        "jeder Grund mit eigener Zahl, auch nach dem Abschluss",
        ["2027-11-20", "2027-12-01", "2027-12-20", "2028-01-10", "2028-01-14"],
        [tooSoon(1), tooYoung(2)],
      ],
    ])("%s", (_name, dates, expected) => {
      expect(notCounted(at(shots(...dates), "2028-02-01"))).toEqual(expected);
    });

    it("ungenaues Datum, Serie offen: Kann es am Alter oder am Abstand liegen, bleibt der Grund offen", () => {
      // „2027“ kann auch 4 Wochen nach dem 12. Januar gewesen sein, aber nicht
      // nach dem 1. Geburtstag am 10. April. Direkt danach wäre es der Abstand.
      const result = at(
        [year("2027"), ...shots("2027-01-12")],
        "2027-03-05",
        person("2026-04-10"),
      );
      expect(result.dose).toEqual({ number: 2, of: 2 });
      expect(notCounted(result)).toEqual([unknownReason(1)]);
    });

    it.each<[string, ISODate[]]>([
      // „2028“ kann davor gewesen sein, danach oder Monate später.
      ["mit 10 Monaten", ["2028-01-20", "2028-06-20"]],
      // Der 13. März ist der Tag vor dem 1. Geburtstag. Er schließt nur ab, wenn
      // die 1. Dosis am 14. Februar war, mit 11 Monaten.
      ["mit 11 Monaten", ["2028-02-20", "2028-03-13"]],
    ])(
      "ungenaues Datum, Serie vollständig: Eine Dosis zu viel %s, der Grund bleibt offen",
      (_name, dates) => {
        const result = at(
          [year("2028"), ...shots(...dates)],
          "2029-02-01",
          person("2027-03-14"),
        );
        expect(result).toMatchObject(complete);
        expect(notCounted(result)).toEqual([unknownReason(1)]);
      },
    );

    it("ungenaues Datum: Nach Beginn ab 11 Monaten bleibt nur der Abstand", () => {
      // Vom 01.02. bis zum 28.02. sind es in jeder Reihenfolge höchstens 27 Tage.
      const doses = [
        month("2029-02"),
        month("2029-02"),
        ...shots("2029-02-20"),
      ];
      // Das zweite Kind ist am 1. Februar 2029 genau 11 Monate alt.
      for (const who of [kid, person("2028-03-01")]) {
        const open = at(doses, "2029-06-01", who);
        expect(open.dose).toEqual({ number: 2, of: 2 });
        expect(notCounted(open)).toEqual([tooSoon(2)]);
        const closed = at(
          [...doses, ...shots("2029-05-01")],
          "2029-06-01",
          who,
        );
        expect(closed).toMatchObject(complete);
        expect(notCounted(closed)).toEqual([tooSoon(2)]);
      }
    });
  });

  describe("ungenaues Datum (Entwurf, „Ungenaues Datum“)", () => {
    it("ein Eintrag „2027“ zählt, der früheste Tag entscheidet über den Termin", () => {
      const result = at([year("2027")], "2028-01-14");
      expect(result).toMatchObject({
        status: "due",
        dueDate: "2028-01-14",
        overdueFrom: "2028-02-14",
        dose: { number: 2, of: 2 },
      });
      expect(result.notes).toContainEqual({ kind: "imprecise" });
    });

    it.each<[string, () => Vaccination[]]>([
      ["2027 und 2028", () => [year("2027"), year("2028")]],
      ["zweimal 2028", () => [year("2028"), year("2028")]],
      ["04/2028 und 05/2028", () => [month("2028-04"), month("2028-05")]],
      ["2028 vor einem Tag", () => [year("2028"), ...shots("2028-12-20")]],
      ["2028 nach einem Tag", () => [year("2028"), ...shots("2028-01-20")]],
      [
        "ab dem 1. Geburtstag möglich",
        () => [...shots("2027-12-13"), month("2028-01")],
      ],
      [
        "mit 11 Monaten möglich, dann genügen 4 Wochen",
        () => [month("2027-12"), ...shots("2028-01-11")],
      ],
    ])("vollständig, wenn es sein kann: %s", (_name, doses) => {
      const result = at(doses(), "2029-02-01");
      expect(result).toMatchObject(complete);
      expect(result.notes).toContainEqual({ kind: "imprecise" });
    });

    it("eine genaue Dosis kann zwischen zwei ungenauen gelegen haben (S. 27)", () => {
      // 01.03., 10.03., 29.03. In einem Februar mit 28 Tagen passen keine 4 Wochen.
      const doses = (m: string) => [month(m), month(m), ...shots(`${m}-10`)];
      expect(at(doses("2028-03"), "2028-05-01")).toMatchObject(complete);
      expect(at(doses("2029-02"), "2029-05-01").dose).toEqual({
        number: 2,
        of: 2,
      });
    });

    it("kann die ungenaue Dosis vor dem Alter von 9 Monaten gewesen sein, darf die nächste die 1. sein (S. 15, S. 27)", () => {
      // 9 Monate am 14.10., 11 Monate am 14.12.: Danach genügen 4 Wochen. Zählt
      // „10/2027“ als frühe 1. Dosis, muss die 2. bis zum 1. Geburtstag warten.
      const doses = (m: string, last: ISODate) => [
        month(m),
        ...shots("2027-12-14", last),
      ];
      expect(at(doses("2027-10", "2028-01-11"), "2028-02-01")).toMatchObject(
        complete,
      );
      const open = { dose: { number: 2, of: 2 } };
      expect(at(doses("2027-10", "2028-01-10"), "2028-02-01")).toMatchObject(
        open,
      );
      expect(at(doses("2027-11", "2028-01-11"), "2028-02-01")).toMatchObject(
        open,
      );
    });

    it("kann eine von mehreren ungenauen Dosen davor gewesen sein, zählen die anderen (S. 27)", () => {
      // 9 Monate am 01.11.2020, 12 Monate am 01.02.2021: „2020“ gehört vor den
      // November, dann reichen 01.01. und 29.01. mit 11 Monaten.
      const who = person("2020-02-01");
      const doses = [year("2020"), ...shots("2021-01-01"), month("2021-01")];
      expect(at(doses, "2021-03-01", who)).toMatchObject(complete);
    });

    it("liegt ein Tag am Anfang des Monats, war die genaue Dosis die erste (S. 40)", () => {
      // 20 Tage nach der anderen Lebendimpfung; „03/2028“ kommt erst danach.
      const other = product === "priorix" ? "varivax" : "priorix";
      const doses = [
        shot("2028-02-10", other),
        month("2028-03"),
        ...shots("2028-03-01"),
      ];
      expect(at(doses, "2028-03-20").notes).toContainEqual(
        expect.objectContaining({ kind: "too_close" }),
      );
    });

    it("widersprechen sich zwei Einträge, bleibt die Serie der anderen vollständig (S. 27)", () => {
      // Beide am 1. Mai als „05/2028“ eingetragen: Für die zweite gibt es keinen Tag.
      const may = () => ({
        ...month("2028-05"),
        createdAt: "2028-05-01T08:00:00.000Z",
      });
      const doses = [...shots("2027-12-14", "2028-04-14"), may(), may()];
      expect(at(doses, "2028-06-01")).toMatchObject(complete);
    });

    it("liegt der ganze Zeitraum nach heute, bricht nichts ab und nichts schließt ab (S. 27)", () => {
      // Die Uhr des Geräts geht falsch. „2028“ gilt dann als 1. Dosis …
      expect(at([year("2028")], "2027-11-20")).toMatchObject({
        dose: { number: 2, of: 2 },
        dueDate: "2028-04-14",
      });
      // … aber keine solche Dosis als 2.
      const second = (today: ISODate) =>
        at([...shots("2028-02-01"), year("2029")], today);
      expect(second("2028-06-01").dose).toEqual({ number: 2, of: 2 });
      expect(second("2028-12-31").dose).toEqual({ number: 2, of: 2 });
      expect(second("2029-01-01")).toMatchObject(complete);
    });

    // Einen Grund nennt der Hinweis nur, wenn er an jedem möglichen Tag stimmt.
    it.each<[string, () => Vaccination[], object[]]>([
      // Mit 11 Monaten am 14.12. begonnen, wäre der 11.01. der erste Tag.
      ["zweimal 2027", () => [year("2027"), year("2027")], [unknownReason(1)]],
      [
        "ein Tag und derselbe Monat",
        () => [month("2028-01"), ...shots("2028-01-20")],
        [tooSoon(1)],
      ],
      // „2027“ liegt vor dem 10.12. oder danach, begonnen wurde in jedem Fall mit
      // 10 Monaten oder früher. Vom 10.12. bis zum 12.01. sind es 33 Tage.
      [
        "2027 und ein Tag mit 10 Monaten, dann vor dem 1. Geburtstag",
        () => [...shots("2027-12-10"), year("2027"), ...shots("2028-01-12")],
        [tooYoung(1), unknownReason(1)],
      ],
      [
        "zweimal 02/2030",
        () => [month("2030-02"), month("2030-02")],
        [tooSoon(1)],
      ],
      // Am 01.12. wären es 40 Tage und das Alter der Grund, am 20.12. der Abstand.
      [
        "mit 10 oder 11 Monaten begonnen, dann vor dem 1. Geburtstag",
        () => [month("2027-12"), ...shots("2028-01-10")],
        [unknownReason(1)],
      ],
      [
        "ein Tag und derselbe Monat mit 10 Monaten",
        () => [month("2027-11"), ...shots("2027-11-20")],
        [tooSoon(1)],
      ],
      [
        "mit 9 Monaten begonnen, dann vor dem 1. Geburtstag",
        () => [month("2027-11"), ...shots("2028-01-10")],
        [tooYoung(1)],
      ],
      // Am 14.10. war das Kind 9 Monate alt: Davor war eine von beiden zu früh.
      [
        "ein Tag und derselbe Monat mit 8 oder 9 Monaten",
        () => [month("2027-10"), ...shots("2027-10-20")],
        [unknownReason(1)],
      ],
      [
        "sicher vor dem Alter von 9 Monaten",
        () => [month("2027-09"), ...shots("2027-11-20")],
        [tooYoung(1)],
      ],
    ])("offen, wenn es nicht sein kann: %s", (_name, doses, expected) => {
      const result = at(doses(), "2030-04-01");
      expect(result.dose).toEqual({ number: 2, of: 2 });
      expect(notCounted(result)).toEqual(expected);
    });
  });
});
