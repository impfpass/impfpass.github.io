import { describe, expect, it } from "vitest";
import type { ISODate, PracticeAnswer, Vaccination } from "@/core/model";
import { freeShot, person, run, shot } from "@/test/rules";
import { hpvRule } from "./hpv";

// Geburtstage: 9. am 14.01.2036, 15. am 14.01.2042, 18. am 14.01.2045
const kid = person("2027-01-14");
// 15. Geburtstag am 10.03.2020, 18. am 10.03.2023
const adult = person("2005-03-10");

/** Ein Datum steht für eine taggenaue Dosis Gardasil 9. */
type Entry = ISODate | Vaccination;

const gardasil = (date: ISODate) => shot(date, "gardasil-9");
const year = (y: string) => shot(`${y}-01-01`, "gardasil-9", "year");
const month = (m: string) => shot(`${m}-01`, "gardasil-9", "month");
const answered = (date: ISODate, hpv: PracticeAnswer): Vaccination => ({
  ...gardasil(date),
  practice: { hpv },
});

const hpv = (
  entries: Entry[],
  today: ISODate,
  who = kid,
  leadMonths?: number,
) =>
  run(hpvRule, {
    person: who,
    vaccinations: entries.map((e) => (typeof e === "string" ? gardasil(e) : e)),
    today,
    leadMonths,
  });

const GARDASIL_9 = {
  edition: "Fachinformation Gardasil 9",
  date: "2026-06-01",
  section: "Abschnitt 4.2",
  page: null,
  url: "https://www.fachinfo.de/fi/detail/020720/gardasil-r-9",
};

const complete = {
  status: "protected",
  dueDate: null,
  latestDate: null,
  dose: null,
  timing: "normal",
  reason: { kind: "complete" },
};

const notApplicable = {
  status: "not_applicable",
  dueDate: null,
  latestDate: null,
  dose: null,
  timing: "normal",
  reason: { kind: "none" },
};

/** Weitere Dosis bei einem Kind. */
const next = (
  number: number,
  of: number,
  dueDate: ISODate,
  overdueFrom: ISODate,
) => ({
  dueDate,
  latestDate: null,
  overdueFrom,
  dose: { number, of },
  timing: "follow_up",
  reason: { kind: "hpv", adult: false },
  source: GARDASIL_9,
});

const unclear = (answerFor: string) => ({
  status: "discuss",
  dueDate: null,
  latestDate: null,
  dose: null,
  timing: "normal",
  reason: {
    kind: "discuss",
    topic: "unclear",
    cause: { kind: "last_gap", months: 3 },
    answerFor,
    normalAge: null,
  },
  source: GARDASIL_9,
});

const imprecise = { kind: "imprecise" };
const notCounted = (count: number) => ({ kind: "not_counted", count });

describe("hpvRule bei Kindern (S. 8 Tab. 1B Anm. g, S. 25, 26, 67; FI Gardasil 9, 4.2)", () => {
  it("gehört zu HPV und nennt die Fundstelle (S. 8 Tab. 1B)", () => {
    expect(hpvRule).toMatchObject({
      id: "hpv",
      diseases: ["hpv"],
      source: { edition: "Epid Bull 4/2026", page: 8, section: "Tab. 1B" },
    });
  });

  it.each<[ISODate, string, number]>([
    ["2027-01-14", "future", 2],
    ["2035-07-13", "future", 2],
    ["2035-07-14", "soon", 2],
    ["2036-01-13", "soon", 2],
    ["2036-01-14", "due", 2],
    ["2042-01-13", "due", 2],
    // Ab 15 Jahren sind es drei Dosen.
    ["2042-01-14", "overdue", 3],
    ["2045-01-13", "overdue", 3],
  ])(
    "1. Dosis fällig ab 9, überfällig ab 15 Jahren (S. 25): %s → %s",
    (today, status, of) => {
      expect(hpv([], today)).toEqual({
        status,
        dueDate: "2036-01-14",
        latestDate: null,
        overdueFrom: "2042-01-14",
        recommendedUntilAge: 15,
        dose: { number: 1, of },
        timing: "normal",
        reason: { kind: "hpv", adult: false },
      });
    },
  );

  describe("Beginn mit 9 bis 14 Jahren: 2 Dosen (S. 8 Anm. g; FI: 5 bis 13 Monate)", () => {
    it.each<[ISODate, string]>([
      ["2036-03-01", "soon"],
      ["2036-07-31", "soon"],
      ["2036-08-01", "due"],
      ["2037-03-31", "due"],
      ["2037-04-01", "overdue"],
    ])("2. Dosis nach 5 bis 13 Monaten: heute %s → %s", (today, status) => {
      expect(hpv(["2036-03-01"], today)).toEqual({
        status,
        ...next(2, 2, "2036-08-01", "2037-04-01"),
      });
    });

    it("mit 5 Monaten Abstand vollständig, auch Jahre später", () => {
      const doses = ["2036-03-01", "2036-08-01"];
      expect(hpv(doses, "2036-08-01")).toEqual(complete);
      expect(hpv(doses, "2045-01-13")).toEqual(complete);
    });

    it("einen Tag früher folgt eine 3. Dosis (S. 8 Anm. g)", () => {
      expect(hpv(["2036-03-01", "2036-07-31"], "2036-08-01")).toEqual({
        status: "soon",
        ...next(3, 3, "2036-10-31", "2037-01-31"),
      });
    });

    it.each<[ISODate, string]>([
      ["2036-08-31", "soon"],
      ["2036-09-01", "due"],
      ["2036-11-30", "due"],
      ["2036-12-01", "overdue"],
    ])(
      "3. Dosis frühestens 6 Monate nach der 1. und 3 nach der 2. (FI): heute %s → %s",
      (today, status) => {
        expect(hpv(["2036-03-01", "2036-05-01"], today)).toEqual({
          status,
          ...next(3, 3, "2036-09-01", "2036-12-01"),
        });
      },
    );

    it("die 3. Dosis schließt mit 3 Monaten Abstand zur 2. ab, vorher ist es unklar (FI)", () => {
      expect(
        hpv(["2036-03-01", "2036-05-01", "2036-08-01"], "2036-08-01"),
      ).toEqual(complete);
      const third = gardasil("2036-07-31");
      expect(hpv(["2036-03-01", "2036-05-01", third], "2036-08-01")).toEqual(
        unclear(third.id),
      );
    });

    it("eine 2. Dosis zählt ab 28 Tagen, davor nicht; gerechnet wird ab der letzten (S. 61)", () => {
      expect(hpv(["2036-03-01", "2036-03-28"], "2036-04-01")).toEqual({
        status: "soon",
        ...next(2, 2, "2036-08-28", "2037-04-01"),
        notes: [notCounted(1)],
      });
      expect(hpv(["2036-03-01", "2036-03-29"], "2036-04-01")).toEqual({
        status: "soon",
        ...next(3, 3, "2036-09-01", "2036-12-01"),
      });
    });

    it("der Abstand vor der letzten Dosis gilt auch zu einer, die nicht zählt (S. 40)", () => {
      expect(
        hpv(["2036-03-01", "2036-03-28", "2036-08-28"], "2036-08-28"),
      ).toEqual({ ...complete, notes: [notCounted(1)] });
      expect(
        hpv(["2036-03-01", "2036-03-28", "2036-08-27"], "2036-08-28"),
      ).toEqual({
        status: "soon",
        ...next(3, 3, "2036-11-27", "2037-02-27"),
        notes: [notCounted(1)],
      });
    });

    it("die 13 Monate zählen ab der 1. Dosis, auch nach einer, die nicht zählt (FI)", () => {
      const doses = ["2036-03-01", "2036-03-28"];
      expect(hpv(doses, "2037-03-31").status).toBe("due");
      expect(hpv(doses, "2037-04-01").status).toBe("overdue");
    });

    it("der Impfstoff ist egal (S. 26: jede HPV-Dosis zählt)", () => {
      expect(
        hpv(
          [shot("2036-03-01", "cervarix"), freeShot("2036-08-01", ["hpv"])],
          "2036-08-01",
        ),
      ).toEqual(complete);
    });
  });

  describe("Beginn ab 15 Jahren: 3 Dosen (S. 25, S. 67 Tab. 11D; FI: 0, 2, 6 Monate)", () => {
    it("es zählt das Alter bei der 1. Dosis: am Tag vor dem 15. Geburtstag noch zwei", () => {
      expect(hpv(["2042-01-13"], "2042-02-01")).toEqual({
        status: "soon",
        ...next(2, 2, "2042-06-13", "2043-02-13"),
      });
      expect(hpv(["2042-01-14"], "2042-02-01")).toEqual({
        status: "soon",
        ...next(2, 3, "2042-03-14", "2042-06-14"),
      });
      expect(hpv(["2042-01-13", "2042-06-13"], "2042-06-13")).toEqual(complete);
      expect(hpv(["2042-01-14", "2042-06-14"], "2042-06-14")).toEqual({
        status: "soon",
        ...next(3, 3, "2042-09-14", "2042-12-14"),
      });
    });

    it.each<[ISODate, string]>([
      ["2042-04-30", "soon"],
      ["2042-05-01", "due"],
      ["2042-07-31", "due"],
      ["2042-08-01", "overdue"],
    ])("2. Dosis nach 2 Monaten: heute %s → %s", (today, status) => {
      expect(hpv(["2042-03-01"], today)).toEqual({
        status,
        ...next(2, 3, "2042-05-01", "2042-08-01"),
      });
    });

    it("die 2. zählt ab 28 Tagen (FI: 1 Monat)", () => {
      expect(hpv(["2042-03-01", "2042-03-28"], "2042-04-01")).toEqual({
        status: "soon",
        ...next(2, 3, "2042-05-28", "2042-08-28"),
        notes: [notCounted(1)],
      });
      expect(hpv(["2042-03-01", "2042-03-29"], "2042-04-01")).toEqual({
        status: "soon",
        ...next(3, 3, "2042-09-01", "2042-12-01"),
      });
    });

    it.each<[ISODate, string]>([
      ["2042-08-31", "soon"],
      ["2042-09-01", "due"],
      ["2042-11-30", "due"],
      ["2042-12-01", "overdue"],
    ])("3. Dosis 6 Monate nach der 1.: heute %s → %s", (today, status) => {
      expect(hpv(["2042-03-01", "2042-05-01"], today)).toEqual({
        status,
        ...next(3, 3, "2042-09-01", "2042-12-01"),
      });
    });

    it("kam die 2. spät, folgt die 3. erst 3 Monate danach (FI)", () => {
      expect(hpv(["2042-03-01", "2042-08-01"], "2042-08-01")).toEqual({
        status: "soon",
        ...next(3, 3, "2042-11-01", "2043-02-01"),
      });
    });

    it("die 3. schließt mit 3 Monaten Abstand ab, einen Tag früher ist es unklar", () => {
      expect(
        hpv(["2042-03-01", "2042-05-01", "2042-08-01"], "2042-08-01"),
      ).toEqual(complete);
      const third = gardasil("2042-07-31");
      expect(hpv(["2042-03-01", "2042-05-01", third], "2042-08-01")).toEqual(
        unclear(third.id),
      );
    });

    it("eine 3. Dosis nach 27 Tagen zählt nicht, sie macht nichts unklar (S. 61)", () => {
      expect(
        hpv(["2042-03-01", "2042-05-01", "2042-05-28"], "2042-06-01"),
      ).toEqual({
        status: "soon",
        ...next(3, 3, "2042-09-01", "2042-12-01"),
        notes: [notCounted(1)],
      });
    });
  });

  describe("Antwort der Praxis auf eine unklare Serie (S. 40)", () => {
    const start = ["2042-03-01", "2042-05-01"];

    it("„Keine weitere Dosis nötig“: vollständig", () => {
      expect(
        hpv([...start, answered("2042-07-31", "complete")], "2042-08-01"),
      ).toEqual(complete);
    });

    it("steht sie nur an einem von zwei Einträgen des Tages, gilt sie in jeder Folge, mit 17 wie mit 18", () => {
      const day = [gardasil("2042-07-31"), answered("2042-07-31", "complete")];
      for (const list of [day, day.toReversed()]) {
        expect(hpv([...start, ...list], "2045-01-13")).toEqual(complete);
        expect(hpv([...start, ...list], "2045-01-14")).toEqual(notApplicable);
      }
    });

    it.each<[ISODate, string]>([
      ["2042-10-30", "soon"],
      ["2042-10-31", "due"],
      ["2043-01-30", "due"],
      ["2043-01-31", "overdue"],
    ])(
      "„Noch eine Dosis nötig“: 3 Monate nach der letzten, heute %s → %s",
      (today, status) => {
        expect(
          hpv([...start, answered("2042-07-31", "another")], today),
        ).toEqual({ status, ...next(4, 4, "2042-10-31", "2043-01-31") });
      },
    );

    it("die nächste Dosis schließt nach den normalen Regeln ab", () => {
      const doses = [...start, answered("2042-07-31", "another")];
      expect(hpv([...doses, "2042-10-31"], "2042-10-31")).toEqual(complete);
      const early = gardasil("2042-10-30");
      expect(hpv([...doses, early], "2042-10-31")).toEqual(unclear(early.id));
    });

    it("nach „Noch eine Dosis nötig“ gilt die eingetragene Reihenfolge", () => {
      // Ohne die Antwort könnte „2042“ die letzte Dosis gewesen sein.
      const doses = (a: Vaccination) => [year("2042"), "2042-03-01", a];
      expect(hpv(doses(gardasil("2042-04-15")), "2043-01-10").status).toBe(
        "protected",
      );
      expect(
        hpv(doses(answered("2042-04-15", "another")), "2043-01-10"),
      ).toMatchObject({
        status: "overdue",
        ...next(4, 4, "2042-07-15", "2042-10-15"),
      });
    });

    describe("eine nach der Antwort eingetragene Dosis „2042“ kam nach der beantworteten (FI)", () => {
      const doses = [...start, answered("2042-07-31", "another")];
      const later = (createdAt: string) => ({ ...year("2042"), createdAt });

      it("mit genug Abstand schließt sie die Serie ab, auch nach dem 18. Geburtstag", () => {
        const second = later("2043-01-05T10:00:00.000Z");
        for (const list of [
          [...doses, second],
          [second, ...doses],
        ]) {
          expect(hpv(list, "2043-01-10")).toMatchObject(complete);
          expect(hpv(list, "2045-01-14")).toEqual(notApplicable);
        }
      });

      it("ohne genug Abstand fragt die App nach ihr, nicht noch einmal nach der beantworteten", () => {
        const early = later("2042-10-20T10:00:00.000Z");
        expect(hpv([...doses, early], "2043-01-10")).toMatchObject(
          unclear(early.id),
        );
      });
    });
  });

  describe("Dosis vor dem 9. Geburtstag (S. 25, S. 69: ab 9 Jahren)", () => {
    it("zählt, die nächste ist aber nicht vor dem 9. Geburtstag fällig", () => {
      expect(hpv(["2035-07-14"], "2035-08-01")).toEqual({
        status: "soon",
        ...next(2, 2, "2036-01-14", "2036-08-14"),
      });
      expect(hpv(["2035-03-01", "2035-08-01"], "2035-08-01")).toEqual(complete);
    });

    it("sie wird nicht am selben Tag fällig und überfällig", () => {
      expect(hpv(["2034-03-01"], "2036-01-14")).toEqual({
        status: "due",
        ...next(2, 2, "2036-01-14", "2036-04-14"),
      });
    });
  });

  describe("ungenaues Datum (Entwurf, Gemeinsame Begriffe)", () => {
    it("gerechnet wird ab dem frühesten möglichen Tag", () => {
      expect(hpv([year("2036")], "2036-05-31")).toEqual({
        status: "soon",
        ...next(2, 2, "2036-06-01", "2037-02-01"),
        notes: [imprecise],
      });
      expect(hpv([month("2036-03")], "2036-08-01")).toEqual({
        status: "due",
        ...next(2, 2, "2036-08-01", "2037-04-01"),
        notes: [imprecise],
      });
    });

    it("„2036“ bei einem Kind, das erst im Oktober 9 wird: kein Termin davor", () => {
      expect(hpv([year("2036")], "2036-10-13", person("2027-10-14"))).toEqual({
        status: "soon",
        ...next(2, 2, "2036-10-14", "2037-02-01"),
        notes: [imprecise],
      });
    });

    it("der früheste mögliche Tag entscheidet, ob zwei Dosen genügen", () => {
      for (const first of [year("2042"), month("2042-01")])
        expect(hpv([first], "2042-03-01")).toMatchObject(
          next(2, 2, "2042-06-01", "2043-02-01"),
        );
      expect(hpv([month("2042-02")], "2042-03-01")).toMatchObject(
        next(2, 3, "2042-04-01", "2042-07-01"),
      );
    });

    it("zwei Dosen im selben Jahr genügen, sobald 5 Monate dazwischen liegen können", () => {
      const doses = [year("2036"), year("2036")];
      expect(hpv(doses, "2036-06-01")).toEqual({
        ...complete,
        notes: [imprecise],
      });
      expect(hpv(doses, "2036-05-31")).toEqual({
        status: "soon",
        ...next(3, 3, "2036-07-01", "2036-10-01"),
        notes: [imprecise],
      });
    });

    it("Monat und genauer Tag: die Grenze von 5 Monaten", () => {
      const after = (day: ISODate) =>
        hpv([month("2036-03"), day], "2037-01-01");
      expect(after("2036-08-01").status).toBe("protected");
      expect(after("2036-07-31")).toMatchObject(
        next(3, 3, "2036-10-31", "2037-01-31"),
      );
      const before = (m: string) => hpv(["2036-03-01", month(m)], "2037-01-01");
      expect(before("2036-08").status).toBe("protected");
      expect(before("2036-07")).toMatchObject(
        next(3, 3, "2036-10-01", "2037-01-01"),
      );
    });

    it("ein Eintrag „2036“ kann auch die spätere Dosis sein", () => {
      expect(hpv([year("2036"), "2036-02-10"], "2036-07-10").status).toBe(
        "protected",
      );
      expect(hpv([year("2036"), "2036-02-10"], "2036-07-09")).toMatchObject(
        next(3, 3, "2036-07-01", "2036-10-01"),
      );
    });

    it("liegt die genaue Dosis nach dem 15. Geburtstag, gilt das auch für diese Reihenfolge", () => {
      // „2042“ zuerst: höchstens 2 Monate Abstand. „2042“ zuletzt: Beginn mit 15.
      expect(hpv([year("2042"), "2042-03-01"], "2043-01-10")).toMatchObject({
        status: "overdue",
        dose: { number: 3, of: 3 },
      });
    });

    it("zählt eine Dosis nur an einem späten Tag, gilt der auch für den Abstand danach", () => {
      // Damit „03/2042“ zählt, war sie frühestens am 29.03.; bis 10.06. fehlen dann 3 Monate.
      const last = gardasil("2042-06-10");
      expect(hpv(["2042-03-01", month("2042-03"), last], "2042-06-10")).toEqual(
        { ...unclear(last.id), notes: [imprecise] },
      );
      expect(
        hpv(["2042-03-01", month("2042-03"), "2042-06-28"], "2042-07-01")
          .status,
      ).toBe("discuss");
      expect(
        hpv(["2042-03-01", month("2042-03"), "2042-06-29"], "2042-07-01")
          .status,
      ).toBe("protected");
    });

    it("auch die nächste ungenaue Dosis liegt nicht vor diesem Tag", () => {
      const last = gardasil("2042-06-10");
      expect(
        hpv(
          ["2042-03-01", month("2042-03"), month("2042-03"), last],
          "2042-06-10",
        ),
      ).toMatchObject(unclear(last.id));
    });

    it("eine ungenaue Dosis liegt nicht nach der genauen, die ihr folgt", () => {
      // Nach dem 10.06. wäre „06/2036“ die 3. Dosis, zu dicht nach der vom 05.06.
      expect(
        hpv(["2036-01-10", month("2036-06"), "2036-06-05"], "2036-07-01"),
      ).toMatchObject({
        ...next(3, 3, "2036-09-05", "2036-12-05"),
        notes: [notCounted(1), imprecise],
      });
    });

    it("eine Dosis, die zu früh gekommen sein kann, verlängert den Abstand nicht", () => {
      // „05/2042“ kann am 10.05. gewesen sein: zählt nicht, danach passen 3 Monate.
      const doses = ["2042-03-01", "2042-05-01", month("2042-05")];
      expect(hpv([...doses, "2042-08-10"], "2042-08-10")).toMatchObject({
        ...complete,
        notes: [notCounted(1), imprecise],
      });
      const last = gardasil("2042-07-31");
      expect(hpv([...doses, last], "2042-08-10")).toMatchObject(
        unclear(last.id),
      );
    });

    it("eine ungenaue Dosis kann zwischen zwei genauen gelegen haben (S. 8 Anm. g; FI)", () => {
      // „2043“ am 07.02., 28 Tage nach dem 10.01.; 3 Monate später ist der 07.05.
      const at = (last: ISODate) =>
        hpv([year("2043"), "2043-01-10", last], "2043-06-01");
      expect(at("2043-05-07")).toMatchObject({
        ...complete,
        notes: [imprecise],
      });
      expect(at("2043-05-06").status).toBe("discuss");
    });

    it("liegt der ganze Zeitraum nach heute, bricht nichts ab und nichts schließt ab (FI)", () => {
      // Die Uhr des Geräts geht falsch.
      const at = (today: ISODate) => hpv(["2037-02-01", year("2038")], today);
      expect(at("2037-08-01")).toMatchObject({ dose: { number: 2, of: 2 } });
      expect(at("2037-12-31")).toMatchObject({ dose: { number: 2, of: 2 } });
      expect(at("2038-01-01")).toMatchObject(complete);
      // Beginn erst nach dem 18. Geburtstag, heute ist das Kind noch 17.
      expect(hpv([year("2046")], "2045-01-10")).toMatchObject({
        dose: { number: 2, of: 3 },
        dueDate: "2046-03-01",
      });
    });

    it("Daten vor der Geburt stören die Rechnung nicht", () => {
      // „2027“ heißt ab der Geburt; mit keinem Tag bis heute zählen alle drei.
      expect(
        hpv([year("2027"), "2027-01-05", "2026-12-01"], "2027-02-01"),
      ).toMatchObject({
        status: "future",
        dueDate: "2036-01-14",
        dose: { number: 3, of: 3 },
        notes: [notCounted(1), imprecise],
      });
    });
  });
});

describe("hpvRule bei Erwachsenen (S. 61: begonnene Serie auch nach 18 vervollständigen)", () => {
  const TODAY = "2026-12-22";
  const adultNext = (
    number: number,
    of: number,
    dueDate: ISODate,
    latestDate: ISODate | null = null,
  ) => ({
    dueDate,
    latestDate,
    dose: { number, of },
    timing: "follow_up",
    reason: { kind: "hpv", adult: true },
    source: expect.objectContaining({
      edition: "Epid Bull 4/2026",
      page: 61,
      section: "Kap. 6.3 Teilgeimpfte Personen",
    }) as unknown,
  });

  it("ohne Impfung oder mit Beginn ab 18 trifft sie nicht zu", () => {
    expect(hpv([], TODAY, adult)).toEqual(notApplicable);
    expect(hpv(["2024-01-10"], TODAY, adult)).toEqual(notApplicable);
    expect(hpv(["2023-03-10"], TODAY, adult)).toEqual(notApplicable);
    expect(hpv(["2023-03-09"], TODAY, adult).status).toBe("due");
  });

  it("Beginn mit 15: die 2. von drei Dosen fehlt, ohne spätesten Termin", () => {
    // toEqual: weder overdueFrom noch recommendedUntilAge
    expect(hpv(["2020-05-01"], TODAY, adult)).toEqual({
      status: "due",
      ...adultNext(2, 3, "2020-07-01"),
    });
    expect(hpv(["2020-05-01"], TODAY, adult)).not.toHaveProperty("overdueFrom");
  });

  it("Beginn mit 14: 2. Dosis spätestens 13 Monate nach der 1. (FI), überfällig", () => {
    expect(hpv(["2019-05-01"], TODAY, adult)).toEqual({
      status: "overdue",
      ...adultNext(2, 2, "2019-10-01", "2020-06-01"),
    });
  });

  it("die Grenze ist der 15. Geburtstag (S. 25)", () => {
    expect(hpv(["2020-03-09"], TODAY, adult).dose).toEqual({
      number: 2,
      of: 2,
    });
    expect(hpv(["2020-03-10"], TODAY, adult).dose).toEqual({
      number: 2,
      of: 3,
    });
  });

  it("3. Dosis nach zwei zu dichten oder nach Beginn ab 15", () => {
    expect(hpv(["2019-05-01", "2019-07-01"], TODAY, adult)).toEqual({
      status: "due",
      ...adultNext(3, 3, "2019-11-01"),
    });
    expect(hpv(["2020-05-01", "2020-07-01"], TODAY, adult)).toEqual({
      status: "due",
      ...adultNext(3, 3, "2020-11-01"),
    });
  });

  it("vollständig: trifft nicht zu, die Impfungen stehen unter „Weitere Impfungen“", () => {
    expect(hpv(["2019-05-01", "2019-10-01"], TODAY, adult)).toEqual(
      notApplicable,
    );
    expect(
      hpv(["2020-05-01", "2020-07-01", "2020-10-01"], TODAY, adult),
    ).toEqual(notApplicable);
  });

  it("eine zu frühe 3. Dosis gilt als vollständig, außer die Praxis verlangt noch eine", () => {
    const start = ["2020-05-01", "2020-07-01"];
    expect(hpv([...start, "2020-09-30"], TODAY, adult)).toEqual(notApplicable);
    expect(
      hpv([...start, answered("2020-09-30", "complete")], TODAY, adult),
    ).toEqual(notApplicable);
    expect(
      hpv([...start, answered("2020-09-30", "another")], TODAY, adult),
    ).toEqual({ status: "due", ...adultNext(4, 4, "2020-12-30") });
  });

  it("am 18. Geburtstag wechselt nur die Darstellung, der Termin bleibt", () => {
    const doses = ["2022-12-15"];
    expect(hpv(doses, "2023-03-09", adult)).toEqual({
      status: "due",
      ...next(2, 3, "2023-02-15", "2023-05-15"),
    });
    expect(hpv(doses, "2023-03-10", adult)).toEqual({
      status: "due",
      ...adultNext(2, 3, "2023-02-15"),
    });
  });

  it("vor dem Termin gilt der eingestellte Vorlauf", () => {
    const at = (today: ISODate) => hpv(["2023-03-09"], today, adult, 1).status;
    expect(at("2023-04-08")).toBe("future");
    expect(at("2023-04-09")).toBe("soon");
    expect(at("2023-05-08")).toBe("soon");
    expect(at("2023-05-09")).toBe("due");
  });

  it("nur das Jahr bekannt: Der früheste mögliche Tag entscheidet", () => {
    // 2023 kann vor dem 18. Geburtstag gewesen sein, 2024 nicht.
    expect(hpv([year("2023")], TODAY, adult)).toEqual({
      status: "due",
      ...adultNext(2, 3, "2023-03-01"),
      notes: [imprecise],
    });
    expect(hpv([year("2024")], TODAY, adult)).toEqual(notApplicable);
  });

  it("wird die Serie weitergeführt, gilt die Reihenfolge mit Beginn vor dem 18. Geburtstag", () => {
    // 18 am 15.01.2023: „2023“ muss davor gewesen sein, dann kam die genaue Dosis zu früh.
    const doses = [year("2023"), "2023-01-20"];
    expect(hpv(doses, "2023-03-20", person("2005-01-15"))).toMatchObject({
      dose: { number: 2, of: 3 },
      dueDate: "2023-03-20",
      notes: [notCounted(1), imprecise],
    });
  });

  it("eine Dosis, die nicht zählt, steht auch hier im Hinweis", () => {
    expect(hpv(["2020-05-01", "2020-05-20"], TODAY, adult)).toEqual({
      status: "due",
      ...adultNext(2, 3, "2020-07-20"),
      notes: [notCounted(1)],
    });
  });
});
