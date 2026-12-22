import { describe, expect, it } from "vitest";
import type { ISODate, Vaccination } from "@/core/model";
import { freeShot, person, run, shot } from "@/test/rules";
import { childRsvAntibodyRule } from "./rsvAntibody";

const at = (
  birthDate: ISODate,
  today: ISODate,
  vaccinations: Vaccination[] = [],
) =>
  run(childRsvAntibodyRule, {
    person: person(birthDate),
    vaccinations,
    today,
  });

const notes = [{ kind: "mother_vaccinated" }, { kind: "rsv_infection" }];

const complete = {
  status: "protected",
  dueDate: null,
  latestDate: null,
  dose: null,
  timing: "normal",
  reason: { kind: "complete" },
};

const expired = {
  status: "expired",
  dueDate: null,
  latestDate: null,
  dose: null,
  timing: "normal",
  reason: { kind: "expired", cause: "rsv_antibody", given: 0 },
  notes,
};

const notApplicable = {
  status: "not_applicable",
  dueDate: null,
  latestDate: null,
  dose: null,
  timing: "normal",
  reason: { kind: "none" },
};

describe("childRsvAntibodyRule (Epid Bull 37/2026, S. 3 bis 5)", () => {
  it("nennt den Beschluss vom September 2026 als Quelle", () => {
    expect(childRsvAntibodyRule).toMatchObject({
      id: "rsv_antibody",
      diseases: ["rsv_antibody"],
      source: {
        edition: "Epid Bull 37/2026",
        date: "2026-09-10",
        section: "Anmerkungen zur Umsetzung",
        page: 3,
        url: "https://www.rki.de/DE/Aktuelles/Publikationen/Epidemiologisches-Bulletin/2026/37_26.pdf?__blob=publicationFile",
      },
    });
  });

  describe("geboren in der Saison: gleich nach der Geburt, bis zum 10. Lebenstag (S. 3)", () => {
    it.each<[ISODate, string]>([
      ["2027-01-14", "due"],
      ["2027-01-23", "due"],
      ["2027-01-24", "overdue"],
      ["2027-03-31", "overdue"],
    ])("geboren 2027-01-14, heute %s → %s", (today, status) => {
      expect(at("2027-01-14", today)).toEqual({
        status,
        dueDate: "2027-01-14",
        latestDate: "2027-03-31",
        overdueFrom: "2027-01-24",
        dose: null,
        timing: "normal",
        reason: { kind: "rsv_antibody" },
        notes,
      });
    });
  });

  describe("geboren vor der Saison: im Herbst vor Beginn (S. 3)", () => {
    it.each<[ISODate, string]>([
      ["2027-05-10", "future"],
      ["2027-08-03", "future"],
      ["2027-08-04", "soon"],
      ["2027-08-31", "soon"],
      ["2027-09-01", "due"],
      ["2027-09-30", "due"],
      ["2027-10-01", "overdue"],
      ["2028-03-31", "overdue"],
    ])("geboren 2027-05-10, heute %s → %s", (today, status) => {
      expect(at("2027-05-10", today)).toEqual({
        status,
        dueDate: "2027-09-01",
        latestDate: "2028-03-31",
        overdueFrom: "2027-10-01",
        dose: null,
        timing: "normal",
        reason: { kind: "rsv_antibody" },
        notes,
      });
    });
  });

  describe("Termine nach dem Geburtstag (S. 3, S. 4 Abb. 1)", () => {
    it.each<[ISODate, ISODate, ISODate, ISODate]>([
      // Geburt, fällig, überfällig, Ende
      ["2027-03-30", "2027-03-30", "2027-04-09", "2027-03-31"],
      ["2027-03-31", "2027-03-31", "2027-04-10", "2027-03-31"],
      ["2027-04-01", "2027-09-01", "2027-10-01", "2028-03-31"],
      ["2027-08-31", "2027-09-01", "2027-10-01", "2028-03-31"],
      ["2027-09-01", "2027-09-01", "2027-10-01", "2028-03-31"],
      ["2027-09-02", "2027-09-02", "2027-10-02", "2028-03-31"],
      ["2027-09-20", "2027-09-20", "2027-10-20", "2028-03-31"],
      ["2027-09-30", "2027-09-30", "2027-10-30", "2028-03-31"],
      ["2027-10-01", "2027-10-01", "2027-10-11", "2028-03-31"],
      ["2027-12-31", "2027-12-31", "2028-01-10", "2028-03-31"],
      ["2028-01-01", "2028-01-01", "2028-01-11", "2028-03-31"],
      ["2028-02-29", "2028-02-29", "2028-03-10", "2028-03-31"],
    ])(
      "geboren %s: fällig %s, überfällig %s, spätestens %s",
      (birthDate, dueDate, overdueFrom, latestDate) => {
        expect(at(birthDate, birthDate)).toMatchObject({
          dueDate,
          overdueFrom,
          latestDate,
        });
        expect(at(birthDate, latestDate).status).not.toBe("expired");
      },
    );
  });

  describe("letzter Tag „fällig“ und erster Tag „überfällig“ (S. 3)", () => {
    it.each<[ISODate, ISODate, ISODate]>([
      ["2027-04-01", "2027-09-30", "2027-10-01"],
      ["2027-09-20", "2027-10-19", "2027-10-20"],
      ["2027-09-30", "2027-10-29", "2027-10-30"],
      ["2027-10-01", "2027-10-10", "2027-10-11"],
      ["2028-02-29", "2028-03-09", "2028-03-10"],
    ])("geboren %s: %s, %s", (birthDate, lastDue, firstOverdue) => {
      expect(at(birthDate, lastDue).status).toBe("due");
      expect(at(birthDate, firstOverdue).status).toBe("overdue");
    });

    it("geboren am 31. März: nur an diesem Tag fällig", () => {
      expect(at("2027-03-31", "2027-03-31").status).toBe("due");
      expect(at("2027-03-31", "2027-04-01").status).toBe("expired");
    });
  });

  describe("nach dem 31. März vorbei, ab dem 2. Geburtstag ohne Hinweis (S. 4: Saison von Oktober bis März)", () => {
    it.each<[ISODate, ISODate, ISODate, ISODate]>([
      // Geburt, erster Tag danach, Tag vor dem 2. Geburtstag, 2. Geburtstag
      ["2027-01-14", "2027-04-01", "2029-01-13", "2029-01-14"],
      ["2027-03-31", "2027-04-01", "2029-03-30", "2029-03-31"],
      ["2027-04-01", "2028-04-01", "2029-03-31", "2029-04-01"],
      ["2027-09-30", "2028-04-01", "2029-09-29", "2029-09-30"],
      ["2027-10-01", "2028-04-01", "2029-09-30", "2029-10-01"],
      ["2028-02-29", "2028-04-01", "2030-02-27", "2030-02-28"],
    ])("geboren %s", (birthDate, first, last, secondBirthday) => {
      expect(at(birthDate, first)).toEqual(expired);
      expect(at(birthDate, last)).toEqual(expired);
      expect(at(birthDate, secondBirthday)).toEqual(notApplicable);
    });
  });

  describe("mit Dosis: eine genügt, geschützt bis zum Ende der Saison (S. 3)", () => {
    it.each(["beyfortus", "enflonsia"])("%s", (product) => {
      const dose = [shot("2027-01-16", product)];
      for (const today of ["2027-01-16", "2027-01-24", "2027-03-31"])
        expect(at("2027-01-14", today, dose)).toEqual(complete);
      for (const today of ["2027-04-01", "2029-01-14"])
        expect(at("2027-01-14", today, dose)).toEqual(notApplicable);
    });

    it("ohne Mittel eingetragen", () => {
      expect(
        at("2027-01-14", "2027-02-01", [
          freeShot("2027-01-16", ["rsv_antibody"]),
        ]),
      ).toEqual(complete);
    });

    it("schon vor dem Herbst gegeben: geschützt bis zum nächsten 31. März", () => {
      const dose = [shot("2027-08-10", "beyfortus")];
      for (const today of ["2027-08-10", "2028-03-31"])
        expect(at("2027-05-10", today, dose)).toEqual(complete);
      expect(at("2027-05-10", "2028-04-01", dose)).toEqual(notApplicable);
    });

    it("erst nach dem 31. März gegeben, weil die Saison länger dauerte (S. 4)", () => {
      expect(
        at("2027-03-31", "2027-04-05", [shot("2027-04-05", "beyfortus")]),
      ).toEqual(notApplicable);
    });

    it("nur mit Monat oder Jahr, oder mit einem Tag vor der Geburt: gegeben ist gegeben", () => {
      for (const dose of [
        shot("2027-01-01", "beyfortus", "month"),
        shot("2027-01-01", "beyfortus", "year"),
        shot("2026-01-16", "beyfortus"),
      ]) {
        expect(at("2027-01-14", "2027-02-01", [dose])).toEqual(complete);
        expect(at("2027-01-14", "2027-04-01", [dose])).toEqual(notApplicable);
      }
    });

    it("eine RSV-Impfung wie die der Mutter ist kein Antikörper (S. 4)", () => {
      expect(
        at("2027-01-14", "2027-01-20", [shot("2027-01-16", "abrysvo")]),
      ).toMatchObject({ status: "due", notes });
    });
  });
});
