import { describe, expect, it } from "vitest";
import type { Decision, ISODate, Vaccination } from "@/core/model";
import { covid19Rule } from "@/core/rules/recommendations/covid19";
import type { SeasonCause } from "@/core/rules/types";
import { person, run, shot } from "@/test/rules";
import { childCovid19Rule } from "./covid19";

const BIRTH = "2027-01-14";
const ill = person(BIRTH, { chronicIllness: true });

const at = (
  vaccinations: Vaccination[],
  today: ISODate,
  who = ill,
  decision?: Decision["kind"],
) => run(childCovid19Rule, { person: who, vaccinations, today, decision });

const comirnaty = (date: ISODate) => shot(date, "comirnaty");

const notApplicable = {
  status: "not_applicable",
  dueDate: null,
  latestDate: null,
  dose: null,
  timing: "normal",
  reason: { kind: "none" },
};

const season = (
  status: string,
  dueDate: ISODate,
  label: string,
  causes: SeasonCause[] = ["doctor"],
) => ({
  status,
  dueDate,
  latestDate: null,
  overdueFrom: null,
  dose: null,
  timing: "season",
  reason: { kind: "season", label, causes },
});

describe("childCovid19Rule (Epid Bull 28/2026, S. 3 bis 5)", () => {
  it("nennt die Zielgruppe wie die Regel für Erwachsene (S. 5)", () => {
    expect(childCovid19Rule).toMatchObject({
      id: "covid19",
      diseases: ["covid19"],
      source: { edition: "Epid Bull 28/2026", page: 3, section: "Beschluss" },
      discussTopic: "chronic",
      discussTargetGroup: covid19Rule.discussTargetGroup,
    });
    expect(childCovid19Rule).not.toHaveProperty("discussEarlier");
  });

  it("chronische Erkrankung: ab 6 Monaten eine Karte (S. 5)", () => {
    expect(at([], "2027-07-13")).toEqual(notApplicable);
    expect(at([], "2027-07-14")).toEqual({
      status: "discuss",
      dueDate: null,
      latestDate: null,
      dose: null,
      timing: "normal",
      reason: { kind: "discuss", topic: "chronic", normalAge: null },
    });
    expect(at([], "2027-07-14", ill, "doctor_not_applicable")).toEqual(
      notApplicable,
    );
  });

  it("ohne Angaben oder nur mit Tierkontakt trifft sie nicht zu (S. 5)", () => {
    expect(at([], "2027-10-01", person(BIRTH))).toEqual(notApplicable);
    expect(
      at([], "2043-10-01", person(BIRTH, { job: { animalContact: true } })),
    ).toEqual(notApplicable);
  });

  it("Arbeit mit Patienten zählt ab 15 Jahren (S. 5; Entwurf)", () => {
    const patients = person(BIRTH, { job: { patients: true } });
    expect(at([], "2042-01-13", patients)).toEqual(notApplicable);
    expect(at([], "2042-01-14", patients)).toMatchObject({
      ...season("due", "2041-09-01", "2041/42", ["job"]),
      source: { page: 5, section: "Auszug Tab. 2, Kategorie B" },
    });
  });

  it("„Praxis empfiehlt sie“: eine Dosis je Saison, auch beim ersten Mal", () => {
    const doctor = (doses: Vaccination[], today: ISODate) =>
      at(doses, today, ill, "doctor_recommends");
    expect(doctor([], "2027-07-13")).toEqual(notApplicable);
    expect(doctor([], "2027-08-31")).toEqual(
      season("future", "2027-09-01", "2027/28"),
    );
    expect(doctor([], "2027-09-01")).toEqual(
      season("due", "2027-09-01", "2027/28"),
    );
    expect(doctor([comirnaty("2027-10-05")], "2027-11-02")).toEqual(
      season("protected", "2028-09-01", "2027/28"),
    );
  });

  it("der Grund nennt Beruf und Praxis, nicht den Kontakt zu Tieren (S. 5)", () => {
    const both = person(BIRTH, {
      job: { patients: true, animalContact: true },
    });
    expect(
      at([], "2042-01-14", both, "doctor_recommends").reason,
    ).toMatchObject({ causes: ["job", "doctor"] });
  });

  it("möglichst 6 Monate Abstand zur letzten Impfung (S. 4)", () => {
    const doctor = (today: ISODate) =>
      at([comirnaty("2028-05-10")], today, ill, "doctor_recommends");
    expect(doctor("2028-11-09")).toEqual(
      season("soon", "2028-11-10", "2028/29"),
    );
    expect(doctor("2028-11-10")).toEqual(
      season("due", "2028-11-10", "2028/29"),
    );
  });

  it("ungenaues Datum: gilt für die späteste mögliche Saison, der Abstand ab dem frühesten Tag", () => {
    const doctor = (v: Vaccination, today: ISODate) =>
      at([v], today, ill, "doctor_recommends");
    expect(
      doctor(shot("2028-01-01", "comirnaty", "year"), "2028-10-01"),
    ).toEqual(season("protected", "2029-09-01", "2028/29"));
    expect(
      doctor(shot("2028-05-01", "comirnaty", "month"), "2028-10-01"),
    ).toEqual({
      ...season("soon", "2028-11-01", "2028/29"),
      notes: [{ kind: "imprecise" }],
    });
  });
});
