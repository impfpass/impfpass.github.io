import { describe, expect, it } from "vitest";
import type { Decision, ISODate, Vaccination } from "@/core/model";
import { influenzaRule } from "@/core/rules/recommendations/influenza";
import type { SeasonCause } from "@/core/rules/types";
import { person, run, shot } from "@/test/rules";
import { childInfluenzaRule } from "./influenza";

// Geburtstage: 6 Monate am 14.07.2027, 10 Jahre am 14.01.2037, 15 am 14.01.2042
const BIRTH = "2027-01-14";
const withAnimals = person(BIRTH, { job: { animalContact: true } });

/** Ein Datum steht für eine taggenaue Dosis Influvac. */
type Entry = ISODate | Vaccination;

const flu = (date: ISODate) => shot(date, "influvac");
const year = (y: string) => shot(`${y}-01-01`, "influvac", "year");
const month = (m: string) => shot(`${m}-01`, "influvac", "month");

const at = (
  entries: Entry[],
  today: ISODate,
  who = withAnimals,
  decision?: Decision["kind"],
) =>
  run(childInfluenzaRule, {
    person: who,
    vaccinations: entries.map((e) => (typeof e === "string" ? flu(e) : e)),
    today,
    decision,
    seasonDay: "09-01",
  });

const notApplicable = {
  status: "not_applicable",
  dueDate: null,
  latestDate: null,
  dose: null,
  timing: "normal",
  reason: { kind: "none" },
};

/** Eine Dosis je Saison; nie überfällig. */
const season = (
  status: string,
  dueDate: ISODate,
  label: string,
  causes: SeasonCause[] = ["animals"],
) => ({
  status,
  dueDate,
  latestDate: null,
  overdueFrom: null,
  dose: null,
  timing: "season",
  reason: { kind: "season", label, causes },
});

/** Steht auf der Detailseite, solange die 2. Dosis offen ist. */
const TWO_DOSES = { kind: "influenza_two_doses" };

/** 2. Dosis in der ersten Saison, die im Herbst `y` beginnt. */
const second = (
  status: string,
  dueDate: ISODate,
  y: number,
  causes: SeasonCause[] = ["animals"],
) => ({
  status,
  dueDate,
  latestDate: `${y + 1}-03-31`,
  overdueFrom: null,
  dose: { number: 2, of: 2 },
  timing: "follow_up",
  reason: { kind: "season", label: `${y}/${(y + 1) % 100}`, causes },
  seasonFrom: `${y + 1}-09-01`,
  notes: [TWO_DOSES],
});

describe("childInfluenzaRule (S. 14 und 15, Tab. 2 Influenza)", () => {
  it("nennt die Zielgruppe wie die Regel für Erwachsene (S. 14)", () => {
    expect(childInfluenzaRule).toMatchObject({
      id: "influenza",
      diseases: ["influenza"],
      source: { page: 14, section: "Tab. 2, Influenza, Kategorie I" },
      discussTopic: "chronic",
      discussTargetGroup: influenzaRule.discussTargetGroup,
    });
    // Ein Regelalter wie bei Erwachsenen ab 60 gibt es bei Kindern nicht.
    expect(childInfluenzaRule).not.toHaveProperty("discussEarlier");
  });

  describe("Tierkontakt, ab 6 Monaten (S. 14)", () => {
    it("vor dem Alter von 6 Monaten trifft sie nicht zu", () => {
      expect(at([], "2027-07-13")).toEqual(notApplicable);
    });

    it.each<[ISODate, string, ISODate, string]>([
      ["2027-07-14", "future", "2027-09-01", "2027/28"],
      ["2027-08-31", "future", "2027-09-01", "2027/28"],
      ["2027-09-01", "due", "2027-09-01", "2027/28"],
      ["2027-10-01", "due", "2027-09-01", "2027/28"],
      ["2028-03-31", "due", "2027-09-01", "2027/28"],
      ["2028-04-01", "future", "2028-09-01", "2028/29"],
    ])("jede Saison eine Dosis: heute %s → %s", (today, status, due, label) => {
      expect(at([], today)).toEqual(season(status, due, label));
    });

    it("wird das Kind erst in der Saison 6 Monate alt, ist sie ab diesem Tag fällig", () => {
      const summerBaby = person("2027-06-14", { job: { animalContact: true } });
      expect(at([], "2027-12-13", summerBaby)).toEqual(notApplicable);
      expect(at([], "2027-12-14", summerBaby)).toEqual(
        season("due", "2027-12-14", "2027/28"),
      );
    });
  });

  describe("erste Impfung vor dem 10. Geburtstag: zwei Dosen im Abstand von 4 Wochen (S. 14)", () => {
    it.each<[ISODate, string]>([
      ["2027-10-05", "soon"],
      ["2027-11-01", "soon"],
      ["2027-11-02", "due"],
      ["2028-03-31", "due"],
    ])("2. Dosis nach 28 Tagen: heute %s → %s", (today, status) => {
      expect(at(["2027-10-05"], today)).toEqual(
        second(status, "2027-11-02", 2027),
      );
    });

    it("am 1. April gilt wieder die normale Regel für die Saison", () => {
      expect(at(["2027-10-05"], "2028-04-01")).toEqual(
        season("protected", "2028-09-01", "2027/28"),
      );
    });

    it("mit der 2. Dosis nach 28 Tagen geschützt, einen Tag früher zählt sie nicht (S. 61)", () => {
      expect(at(["2027-10-05", "2027-11-02"], "2027-11-02")).toEqual(
        season("protected", "2028-09-01", "2027/28"),
      );
      expect(at(["2027-10-05", "2027-11-01"], "2027-11-02")).toEqual({
        ...second("soon", "2027-11-29", 2027),
        notes: [TWO_DOSES, { kind: "not_counted", count: 1 }],
      });
    });

    it("in einer früheren Saison geimpft: eine Dosis", () => {
      expect(at(["2027-10-05"], "2028-10-01")).toEqual(
        season("due", "2028-09-01", "2028/29"),
      );
      expect(at(["2027-10-05", "2028-10-05"], "2028-10-05")).toEqual(
        season("protected", "2029-09-01", "2028/29"),
      );
    });

    it("das Alter bei der 1. Dosis zählt: ab dem 10. Geburtstag genügt eine (S. 14: ≤ 9 Jahre)", () => {
      expect(at(["2037-01-13"], "2037-01-20")).toEqual(
        second("soon", "2037-02-10", 2036),
      );
      expect(at(["2037-01-14"], "2037-01-20")).toEqual(
        season("protected", "2037-09-01", "2036/37"),
      );
    });

    it("die 2. Dosis muss bis zum 31. März passen", () => {
      expect(at(["2028-03-03"], "2028-03-03")).toEqual(
        second("soon", "2028-03-31", 2027),
      );
      expect(at(["2028-03-04"], "2028-03-04")).toEqual(
        season("protected", "2028-09-01", "2027/28"),
      );
    });

    it("eine Dosis im August gehört zur neuen Saison, im Juli noch zur alten", () => {
      expect(at(["2027-08-01"], "2027-10-01")).toEqual(
        second("due", "2027-08-29", 2027),
      );
      expect(at(["2027-07-31"], "2027-10-01")).toEqual(
        season("due", "2027-09-01", "2027/28"),
      );
    });

    it("der eingestellte Saison-Tag gilt auch hier", () => {
      const result = run(childInfluenzaRule, {
        person: withAnimals,
        vaccinations: [flu("2027-10-05")],
        today: "2027-11-10",
        seasonDay: "10-01",
      });
      expect(result).toEqual({
        ...second("due", "2027-11-02", 2027),
        seasonFrom: "2028-10-01",
      });
    });
  });

  describe("ungenaues Datum (Entwurf, Gemeinsame Begriffe)", () => {
    const notes = [{ kind: "imprecise" }];

    it("nur der Monat: gerechnet wird ab dem Ersten", () => {
      expect(at([month("2027-10")], "2027-10-29")).toEqual({
        ...second("due", "2027-10-29", 2027),
        notes: [TWO_DOSES, ...notes],
      });
      expect(at([month("2027-10"), "2027-10-29"], "2027-11-05")).toEqual(
        season("protected", "2028-09-01", "2027/28"),
      );
      expect(at([month("2027-10"), "2027-10-28"], "2027-11-05")).toEqual({
        ...second("soon", "2027-11-25", 2027),
        notes: [TWO_DOSES, { kind: "not_counted", count: 1 }, ...notes],
      });
    });

    it("nur das Jahr: gilt für die späteste Saison, in die es fallen kann", () => {
      // „2027“ kann seit August 2027 gewesen sein, also in der Saison 2027/28.
      expect(at([year("2027")], "2027-10-01")).toEqual({
        ...second("due", "2027-08-29", 2027),
        notes: [TWO_DOSES, ...notes],
      });
      expect(at([year("2027"), year("2027")], "2027-10-01")).toEqual(
        season("protected", "2028-09-01", "2027/28"),
      );
      // Im Juli 2027 war es dafür zu früh.
      expect(at([year("2027")], "2027-07-31")).toEqual(
        season("protected", "2027-09-01", "2026/27"),
      );
    });

    it("„2026“ und „2027“: die erste Saison ist vorbei, eine Dosis genügt", () => {
      const older = person("2024-01-14", { job: { animalContact: true } });
      expect(at([year("2026"), year("2027")], "2027-10-01", older)).toEqual(
        season("protected", "2028-09-01", "2027/28"),
      );
      expect(at([year("2026")], "2027-10-01", older)).toEqual(
        season("due", "2027-09-01", "2027/28"),
      );
    });

    it("kann das Kind bei der 1. Dosis schon 10 gewesen sein, genügt eine", () => {
      expect(at([month("2037-01")], "2037-02-20")).toEqual(
        season("protected", "2037-09-01", "2036/37"),
      );
      expect(at([month("2036-12")], "2037-02-20")).toEqual({
        ...second("due", "2036-12-29", 2036),
        notes: [TWO_DOSES, ...notes],
      });
    });

    it("war das Kind bei einer Dosis sicher 9, dann auch bei der ersten (S. 14)", () => {
      const twice = [TWO_DOSES, { kind: "not_counted", count: 1 }, ...notes];
      expect(at(["2037-01-05", month("2037-01")], "2037-02-10")).toEqual({
        ...second("due", "2037-02-02", 2036),
        notes: twice,
      });
      expect(at(["2037-01-05", year("2037")], "2037-01-25")).toEqual({
        ...second("soon", "2037-02-02", 2036),
        notes: twice,
      });
      // Am 13.01.2037 noch 9, am 14.01.2037 kann es bei beiden schon 10 sein.
      expect(at(["2037-01-13", month("2037-01")], "2037-02-10")).toEqual({
        ...second("due", "2037-02-10", 2036),
        notes: twice,
      });
      expect(at(["2037-01-14", month("2037-01")], "2037-02-10")).toEqual(
        season("protected", "2037-09-01", "2036/37"),
      );
    });

    it("die erste Saison richtet sich nach der Dosis, die sicher früher war", () => {
      // Am 10.07. lief noch die alte Saison, ab 15.07. zählt es für die neue.
      const result = run(childInfluenzaRule, {
        person: withAnimals,
        vaccinations: [flu("2036-07-10"), month("2036-07")],
        today: "2036-08-12",
        seasonDay: "08-15",
      });
      expect(result).toEqual(season("protected", "2037-08-15", "2036/37"));
    });
  });

  describe("Arbeit mit Patienten zählt ab 15 Jahren (S. 15; Entwurf)", () => {
    const patients = person(BIRTH, { job: { patients: true } });

    it("mit 14 wirkt die Angabe nicht, mit 15 schon", () => {
      expect(at([], "2042-01-13", patients)).toEqual(notApplicable);
      expect(at([], "2042-01-14", patients)).toMatchObject({
        ...season("due", "2041-09-01", "2041/42", ["job"]),
        source: { page: 15, section: "Tab. 2, Influenza, Kategorie B" },
      });
    });

    it("Blutkontakt und Gemeinschaftseinrichtung wirken nicht", () => {
      const other = person(BIRTH, {
        job: { bloodContact: true, communityFacility: true },
      });
      expect(at([], "2043-10-01", other)).toEqual(notApplicable);
    });
  });

  describe("chronische Erkrankung und Praxis (S. 14)", () => {
    const ill = person(BIRTH, { chronicIllness: true });

    it("ab 6 Monaten eine Karte, ohne Regelalter und ohne Datum", () => {
      expect(at([], "2027-07-13", ill)).toEqual(notApplicable);
      expect(at([], "2027-07-14", ill)).toEqual({
        status: "discuss",
        dueDate: null,
        latestDate: null,
        dose: null,
        timing: "normal",
        reason: { kind: "discuss", topic: "chronic", normalAge: null },
      });
      expect(at([], "2044-10-01", ill).status).toBe("discuss");
    });

    it("„Praxis empfiehlt sie“: eine je Saison, beim ersten Mal zwei", () => {
      expect(at([], "2027-10-01", ill, "doctor_recommends")).toEqual(
        season("due", "2027-09-01", "2027/28", ["doctor"]),
      );
      expect(
        at(["2027-10-05"], "2027-11-02", ill, "doctor_recommends"),
      ).toEqual(second("due", "2027-11-02", 2027, ["doctor"]));
      expect(at([], "2027-07-13", ill, "doctor_recommends")).toEqual(
        notApplicable,
      );
    });

    it("„trifft nicht zu“ und ohne Angaben: keine Empfehlung", () => {
      expect(at([], "2027-10-01", ill, "doctor_not_applicable")).toEqual(
        notApplicable,
      );
      expect(at([], "2027-10-01", person(BIRTH))).toEqual(notApplicable);
      expect(at(["2027-10-05"], "2027-11-02", person(BIRTH))).toEqual(
        notApplicable,
      );
    });
  });

  it("der Grund nennt jede Ursache, die zutrifft, den Beruf erst ab 15 Jahren (S. 14 und 15)", () => {
    const all = person(BIRTH, {
      chronicIllness: true,
      job: { patients: true, animalContact: true },
    });
    const reason = (entries: Entry[], today: ISODate) =>
      at(entries, today, all, "doctor_recommends").reason;
    expect(reason([], "2042-01-13")).toEqual({
      kind: "season",
      label: "2041/42",
      causes: ["animals", "doctor"],
    });
    expect(reason([], "2042-01-14")).toEqual({
      kind: "season",
      label: "2041/42",
      causes: ["job", "animals", "doctor"],
    });
  });
});
