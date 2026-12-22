import { describe, expect, it } from "vitest";
import type { Decision, ISODate, Vaccination } from "@/core/model";
import { person, run, shot } from "@/test/rules";
import { hepatitisBRule } from "../recommendations/hepatitisB";
import { childHepatitisBRule } from "./hepatitisB";

const kid = person("2027-01-14");
const pretermKid = person("2027-01-14", { preterm: true });
const illKid = person("2027-01-14", { chronicIllness: true });

const hexa = (...dates: ISODate[]) =>
  dates.map((date) => shot(date, "infanrix-hexa"));

const primary = () => hexa("2027-03-14", "2027-05-14", "2027-12-14");

const hepatitisB = (
  vaccinations: Vaccination[],
  today: ISODate,
  who = kid,
  decision?: Decision["kind"],
) => run(childHepatitisBRule, { person: who, vaccinations, today, decision });

const complete = {
  status: "protected",
  dueDate: null,
  dose: null,
  reason: { kind: "complete" },
};

const birthDose = (answerFor: string | null) => ({
  status: "discuss",
  dueDate: null,
  dose: null,
  reason: {
    kind: "discuss",
    topic: "unclear",
    cause: { kind: "birth_dose" },
    answerFor,
    normalAge: null,
  },
  source: { page: 24 },
});

describe("childHepatitisBRule: Serie nach Kalender (S. 8 Tab. 1A, S. 13)", () => {
  it("heißt wie die Regel für Erwachsene, mit derselben Zielgruppe", () => {
    expect(childHepatitisBRule).toMatchObject({
      id: "hepatitis_b",
      diseases: ["hepatitis_b"],
      discussTopic: "chronic",
      discussTargetGroup: hepatitisBRule.discussTargetGroup,
    });
  });

  it("1. Dosis mit 2 Monaten (S. 8 Tab. 1A)", () => {
    expect(hepatitisB([], "2027-03-14")).toMatchObject({
      status: "due",
      dueDate: "2027-03-14",
      overdueFrom: "2027-04-14",
      dose: { number: 1, of: 3 },
      reason: { kind: "schedule", ages: [2, 4, 11], given: 0 },
    });
  });

  it("nach der vollständigen Serie keine Auffrischung (S. 13, S. 24)", () => {
    for (const today of ["2027-12-14", "2044-12-31"])
      expect(hepatitisB(primary(), today)).toMatchObject(complete);
  });

  it("ab 11 Jahren 0-1-6 Monate, also 5 Monate vor der letzten (S. 67 Text zu Tab. 11D)", () => {
    const at = (third: ISODate) =>
      hepatitisB(
        ["2038-03-01", "2038-04-01", third].map((d) => shot(d, "engerix-b")),
        "2038-10-01",
      );
    expect(at("2038-08-31")).toMatchObject({
      status: "discuss",
      reason: { cause: { kind: "last_gap", months: 5 } },
    });
    expect(at("2038-09-01")).toMatchObject(complete);
  });
});

describe("childHepatitisBRule: Dosis in der ersten Lebenswoche (S. 24)", () => {
  it.each<[ISODate[]]>([[["2027-01-15"]], [["2027-01-15", "2027-02-15"]]])(
    "bis zur 2. Dosis unklar, ohne Knöpfe: %j",
    (dates) => {
      expect(hepatitisB(hexa(...dates), "2027-08-01")).toMatchObject(
        birthDose(null),
      );
    },
  );

  it.each<[ISODate[]]>([
    [["2027-01-15", "2027-02-15", "2027-07-15"]],
    // Eine Dosis zählt ab 28 Tagen.
    [["2027-01-15", "2027-02-12", "2027-07-12"]],
    [["2027-01-15", "2027-02-15", "2027-03-15", "2028-01-15"]],
  ])("vollständig mit 5 Monaten vor der letzten: %j", (dates) => {
    expect(hepatitisB(hexa(...dates), "2028-02-01")).toMatchObject(complete);
  });

  it.each<[ISODate[]]>([
    [["2027-01-15", "2027-02-15", "2027-07-14"]],
    [["2027-01-15", "2027-02-15", "2027-03-15"]],
    // Die 2. zählt mit 27 Tagen Abstand nicht, eingetragen sind trotzdem drei.
    [["2027-01-15", "2027-02-11", "2027-07-15"]],
  ])("sonst unklar, ab der 3. Dosis mit Knöpfen: %j", (dates) => {
    const doses = hexa(...dates);
    expect(hepatitisB(doses, "2027-08-01")).toMatchObject(
      birthDose(doses[2].id),
    );
  });

  it("Frühgeborene brauchen vier Dosen (S. 24)", () => {
    const three = hexa("2027-01-15", "2027-02-15", "2027-03-15");
    expect(hepatitisB(three, "2027-08-01", pretermKid)).toMatchObject(
      birthDose(three[2].id),
    );
    // Auch mit langem Abstand und nach 11 Monaten reichen drei nicht.
    const spread = hexa("2027-01-15", "2027-02-15", "2028-01-15");
    expect(hepatitisB(spread, "2028-02-01", pretermKid)).toMatchObject(
      birthDose(spread[2].id),
    );
    const withFourth = (date: ISODate) =>
      hepatitisB([...three, ...hexa(date)], "2028-02-01", pretermKid);
    expect(withFourth("2028-01-15")).toMatchObject(complete);
    expect(withFourth("2027-08-14")).toMatchObject({ status: "discuss" });
    expect(withFourth("2027-08-15")).toMatchObject(complete);
  });

  it("als erste Woche gilt ein taggenaues Datum bis 6 Tage nach der Geburt", () => {
    expect(hepatitisB(hexa("2027-01-14"), "2027-02-01")).toMatchObject(
      birthDose(null),
    );
    expect(hepatitisB(hexa("2027-01-20"), "2027-02-01")).toMatchObject(
      birthDose(null),
    );
    expect(hepatitisB(hexa("2027-01-21"), "2027-02-01")).toMatchObject({
      dose: { number: 2, of: 3 },
      dueDate: "2027-05-14",
    });
    // Vor der Geburt: Dann stimmt eines der Daten nicht.
    expect(hepatitisB(hexa("2027-01-13"), "2027-02-01")).toMatchObject({
      dose: { number: 2, of: 3 },
    });
  });

  it("ein Eintrag „2027“ ist keine Dosis der ersten Woche (S. 24)", () => {
    const year = () => shot("2027-01-01", "infanrix-hexa", "year");
    expect(hepatitisB([year()], "2027-08-01")).toMatchObject({
      dose: { number: 2, of: 3 },
      notes: [{ kind: "imprecise" }],
    });
    expect(
      hepatitisB([shot("2027-01-01", "infanrix-hexa", "month")], "2027-08-01"),
    ).toMatchObject({ dose: { number: 2, of: 3 } });
    expect(hepatitisB([year(), year(), year()], "2028-02-01")).toMatchObject(
      complete,
    );
  });

  it.each(["month", "year"] as const)(
    "auch nicht bei Geburt am 1. Januar, Genauigkeit %s (S. 24)",
    (precision) => {
      const newYearKid = person("2027-01-01");
      const at = (...args: Parameters<typeof shot>) =>
        hepatitisB([shot(...args)], "2027-08-01", newYearKid);
      expect(at("2027-01-01", "infanrix-hexa", precision)).toMatchObject({
        dose: { number: 2, of: 3 },
      });
      expect(at("2027-01-01", "infanrix-hexa")).toMatchObject(birthDose(null));
    },
  );

  it("die Antwort der Praxis entscheidet (Entwurf, „Unklare Fälle“)", () => {
    const [first, second, third] = hexa(
      "2027-01-15",
      "2027-02-15",
      "2027-07-14",
    );
    const answered = (answer: "complete" | "another") => ({
      ...third,
      practice: { hepatitis_b: answer },
    });
    expect(
      hepatitisB([first, second, answered("complete")], "2027-08-01"),
    ).toMatchObject(complete);

    const another = [first, second, answered("another")];
    expect(hepatitisB(another, "2027-08-01")).toMatchObject({
      status: "future",
      dueDate: "2028-01-14",
      overdueFrom: "2028-02-14",
      dose: { number: 4, of: 4 },
      timing: "follow_up",
      // Der Plan mit 2, 4 und 11 Monaten gilt für dieses Kind nicht.
      reason: { kind: "catch_up", given: 3, total: 4 },
      source: { page: 24 },
    });
    expect(
      hepatitisB([...another, ...hexa("2028-01-14")], "2028-02-01"),
    ).toMatchObject(complete);
  });
});

describe("childHepatitisBRule: chronische Erkrankung (S. 13)", () => {
  it("nach der vollständigen Serie eine Karte zum Besprechen", () => {
    expect(hepatitisB(primary(), "2028-02-01", illKid)).toMatchObject({
      status: "discuss",
      dueDate: null,
      reason: {
        kind: "discuss",
        topic: "chronic",
        normalAge: null,
        complete: true,
      },
      source: { page: 13, section: "Tab. 2, Hepatitis B, Nr. 1" },
    });
  });

  it("vorher läuft die Serie nach Plan", () => {
    expect(hepatitisB(hexa("2027-03-14"), "2027-05-14", illKid)).toMatchObject({
      status: "due",
      dose: { number: 2, of: 3 },
    });
  });

  it.each(["doctor_not_applicable", "doctor_recommends"] as const)(
    "nach der Entscheidung %s wie bei Erwachsenen geschützt",
    (decision) => {
      expect(
        hepatitisB(primary(), "2028-02-01", illKid, decision),
      ).toMatchObject(complete);
    },
  );
});

describe("childHepatitisBRule: Arbeit mit Patienten oder Blut (S. 13)", () => {
  const note = { kind: "hepb_job" };

  it.each([{ bloodContact: true }, { patients: true }])(
    "Hinweis ab dem 15. Geburtstag: %j",
    (job) => {
      const worker = person("2027-01-14", { job });
      expect(hepatitisB(primary(), "2042-01-14", worker)).toMatchObject({
        ...complete,
        notes: [note],
      });
      expect(hepatitisB(primary(), "2042-01-13", worker)).not.toHaveProperty(
        "notes",
      );
    },
  );

  it("kein Hinweis bei Arbeit in einer Gemeinschaftseinrichtung", () => {
    const worker = person("2027-01-14", { job: { communityFacility: true } });
    expect(hepatitisB(primary(), "2042-01-14", worker)).not.toHaveProperty(
      "notes",
    );
  });

  it("steht auch neben anderen Hinweisen und auf der Karte bei Erkrankung", () => {
    const worker = person("2027-01-14", {
      job: { bloodContact: true },
      chronicIllness: true,
    });
    const doses = hexa("2027-03-14", "2027-04-14", "2027-05-14", "2027-12-14");
    expect(hepatitisB(doses, "2042-01-14", worker)).toMatchObject({
      status: "discuss",
      notes: [{ kind: "not_counted", count: 1 }, note],
    });
  });
});
