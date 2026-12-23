import { describe, expect, it } from "vitest";
import type { ISODate, Vaccination } from "@/core/model";
import { tbeRule } from "@/core/rules/recommendations/tbe";
import type { Note } from "@/core/rules/types";
import { freeShot, person, run, shot } from "@/test/rules";
import { childTbeRule } from "./tbe";

const BIRTH = "2027-01-14";
const kid = person(BIRTH, { fsme: "yes" });

const at = (
  vaccinations: Vaccination[],
  today: ISODate,
  who = kid,
  leadMonths?: number,
) => run(childTbeRule, { person: who, vaccinations, today, leadMonths });

const fsmeImmun = (...dates: ISODate[]) =>
  dates.map((d) => shot(d, "fsme-immun"));
const year = (y: string) => shot(`${y}-01-01`, "fsme-immun", "year");
const month = (m: string) => shot(`${m}-01`, "fsme-immun", "month");
const encepur = (...dates: ISODate[]) => dates.map((d) => shot(d, "encepur"));

const JUNIOR = {
  edition: "Fachinformation FSME-IMMUN 0,25 ml Junior",
  date: "2024-10-01",
  section: "Abschnitt 4.2",
  page: null,
  url: "https://www.fachinfo.de/fi/pdf/004932/fsme-immun-0-25-ml-junior",
};
const ENCEPUR_KINDER = {
  edition: "Fachinformation Encepur Kinder",
  date: "2026-05-01",
  section: "Abschnitt 4.2",
  page: null,
  url: "https://www.fachinfo.de/fi/pdf/005372/encepur-kinder",
};
const imprecise: Note[] = [{ kind: "imprecise" }];
const ADULT_FSME_IMMUN = "Fachinformation FSME-IMMUN 0,5 ml Erwachsene";
const ADULT_ENCEPUR = "Fachinformation Encepur Erwachsene";

const notApplicable = {
  status: "not_applicable",
  dueDate: null,
  latestDate: null,
  dose: null,
  timing: "normal",
  reason: { kind: "none" },
};

const next = (number: number, dueDate: ISODate, latestDate: ISODate) => ({
  dueDate,
  latestDate,
  dose: { number, of: 3 },
  timing: "follow_up",
  reason: { kind: "indication", indication: "tbe" },
});

describe("childTbeRule (S. 11 Tab. 2, S. 22, S. 69 Tab. 12: ab 1 Jahr)", () => {
  it("nennt dieselbe Fundstelle wie die Regel für Erwachsene (S. 11)", () => {
    expect(childTbeRule).toMatchObject({
      id: "tbe",
      diseases: ["tbe"],
      source: { page: 11, section: "Tab. 2, FSME" },
    });
  });

  it("ab dem 1. Geburtstag sofort fällig, ohne Datum und nie überfällig (S. 69)", () => {
    expect(at([], "2028-01-13")).toEqual(notApplicable);
    for (const today of ["2028-01-14", "2045-01-13"])
      expect(at([], today)).toMatchObject({
        status: "due",
        dueDate: null,
        latestDate: null,
        overdueFrom: null,
        dose: { number: 1, of: 3 },
        reason: { kind: "indication", indication: "tbe" },
        source: { page: 11 },
      });
  });

  it("ohne „Ja“ trifft sie nicht zu, auch mit Impfungen (S. 11)", () => {
    for (const fsme of ["open", "no"] as const)
      expect(
        at(fsmeImmun("2031-03-01"), "2031-04-01", person(BIRTH, { fsme })),
      ).toEqual(notApplicable);
  });

  it.each<[ISODate, string]>([
    ["2031-03-31", "soon"],
    ["2031-04-01", "due"],
    ["2031-06-01", "due"],
    ["2031-06-02", "overdue"],
  ])(
    "FSME-IMMUN Junior: 2. Dosis nach 1 bis 3 Monaten (FI Junior, 4.2): heute %s → %s",
    (today, status) => {
      expect(at(fsmeImmun("2031-03-01"), today)).toEqual({
        status,
        ...next(2, "2031-04-01", "2031-06-01"),
        overdueFrom: "2031-06-02",
        source: JUNIOR,
      });
    },
  );

  it("FSME-IMMUN Junior: 3. Dosis nach 5 bis 12 Monaten, Auffrischung nach 3, dann 5 Jahren (FI Junior, 4.2)", () => {
    const doses = ["2031-03-01", "2031-04-01"];
    expect(at(fsmeImmun(...doses), "2031-09-01")).toEqual({
      status: "due",
      ...next(3, "2031-09-01", "2032-04-01"),
      overdueFrom: "2032-04-02",
      source: JUNIOR,
    });
    const booster = (lastDate: ISODate, dueDate: ISODate, years: number) => ({
      dueDate,
      latestDate: null,
      overdueFrom: dueDate,
      dose: null,
      timing: "normal",
      reason: { kind: "booster", lastDate, intervalYears: years },
      source: JUNIOR,
    });
    const series = [...doses, "2031-09-01"];
    expect(at(fsmeImmun(...series), "2034-08-31")).toEqual({
      status: "soon",
      ...booster("2031-09-01", "2034-09-01", 3),
    });
    expect(at(fsmeImmun(...series), "2034-09-01").status).toBe("overdue");
    expect(at(fsmeImmun(...series, "2034-09-01"), "2034-09-01")).toEqual({
      status: "protected",
      ...booster("2034-09-01", "2039-09-01", 5),
    });
  });

  it("der Grund der Auffrischung nennt die Genauigkeit der letzten Dosis", () => {
    const doses = fsmeImmun("2031-03-01", "2031-04-01");
    const reason = (last: Vaccination) =>
      at([...doses, last], "2033-01-10").reason;
    expect(reason(month("2031-09"))).toEqual({
      kind: "booster",
      lastDate: "2031-09-01",
      intervalYears: 3,
      lastPrecision: "month",
    });
    expect(reason(year("2032"))).toEqual({
      kind: "booster",
      lastDate: "2032-01-01",
      intervalYears: 3,
      lastPrecision: "year",
    });
    expect(reason(shot("2031-09-01", "fsme-immun"))).toEqual({
      kind: "booster",
      lastDate: "2031-09-01",
      intervalYears: 3,
    });
  });

  it("Encepur Kinder: 14 Tage bis 3 Monate, dann 9 bis 12 Monate (FI Encepur Kinder, 4.2)", () => {
    expect(at(encepur("2031-03-01"), "2031-03-15")).toEqual({
      status: "due",
      ...next(2, "2031-03-15", "2031-06-01"),
      overdueFrom: "2031-06-02",
      source: ENCEPUR_KINDER,
    });
    expect(at(encepur("2031-03-01", "2031-03-15"), "2031-12-15")).toEqual({
      status: "due",
      ...next(3, "2031-12-15", "2032-03-15"),
      overdueFrom: "2032-03-16",
      source: ENCEPUR_KINDER,
    });
  });

  it("die Fachinformation richtet sich nach dem Alter bei der letzten Dosis (S. 69 Tab. 12)", () => {
    const edition = (v: Vaccination[]) => at(v, "2043-06-01").source?.edition;
    // FSME-IMMUN Junior bis unter 16, Encepur Kinder bis unter 12 Jahre
    expect(edition(fsmeImmun("2043-01-13"))).toBe(JUNIOR.edition);
    expect(edition(fsmeImmun("2043-01-14"))).toBe(ADULT_FSME_IMMUN);
    expect(edition(encepur("2039-01-13"))).toBe(ENCEPUR_KINDER.edition);
    expect(edition(encepur("2039-01-14"))).toBe(ADULT_ENCEPUR);
    expect(edition([...encepur("2038-05-01"), ...encepur("2039-02-01")])).toBe(
      ADULT_ENCEPUR,
    );
    // Ohne Impfstoff gelten die Werte von FSME-IMMUN.
    expect(edition([freeShot("2043-01-13", ["tbe"])])).toBe(JUNIOR.edition);
    expect(edition([freeShot("2043-01-14", ["tbe"])])).toBe(ADULT_FSME_IMMUN);
  });

  it("liegt der Termin vor dem 2. Geburtstag, beginnt „bald“ 28 Tage vorher (Entwurf)", () => {
    const doses = fsmeImmun("2028-01-14", "2028-02-14");
    // 3. Dosis am 14.07.2028
    expect(at(doses, "2028-06-15").status).toBe("future");
    expect(at(doses, "2028-06-16").status).toBe("soon");
    // Nach dem 2. Geburtstag gilt der eingestellte Vorlauf.
    const later = fsmeImmun("2029-01-14", "2029-02-14");
    expect(at(later, "2029-05-13", kid, 2).status).toBe("future");
    expect(at(later, "2029-05-14", kid, 2).status).toBe("soon");
  });

  it("dieselben Termine wie bei Erwachsenen, auch mit ungenauem Datum", () => {
    const histories: [Vaccination[], Note[]?][] = [
      [fsmeImmun("2031-03-01")],
      [fsmeImmun("2031-03-01", "2031-04-15", "2032-02-01", "2035-02-01")],
      [encepur("2038-03-01", "2039-03-15")],
      [[...encepur("2031-03-01"), ...fsmeImmun("2031-04-01")]],
      [[year("2031")], imprecise],
      [[shot("2031-01-01", "encepur", "year"), ...encepur("2032-05-01")]],
      [[month("2031-03"), ...fsmeImmun("2031-05-01")]],
    ];
    for (const [vaccinations, notes] of histories)
      for (const today of ["2039-03-20", "2043-02-01", "2045-01-13"]) {
        const adult = run(tbeRule, { person: kid, vaccinations, today });
        const child = at(vaccinations, today);
        // Eigene Tests haben nur die Quelle und der Tag, ab dem es überfällig ist.
        const { source, overdueFrom } = child;
        expect(child).toEqual({ ...adult, source, overdueFrom, notes });
      }
  });

  it("hängt der Termin an einem ungenauen Datum, steht ein Hinweis dabei (Entwurf, Ungenaues Datum)", () => {
    expect(at([year("2031")], "2031-04-02")).toEqual({
      status: "overdue",
      ...next(2, "2031-02-01", "2031-04-01"),
      overdueFrom: "2031-04-02",
      source: JUNIOR,
      notes: imprecise,
    });
    // „03/2031“ kann die letzte Dosis sein, solange die genaue nicht später war.
    const notes = (...v: Vaccination[]) => at(v, "2032-06-01").notes;
    expect(notes(month("2031-03"), ...fsmeImmun("2031-03-31"))).toEqual(
      imprecise,
    );
    expect(notes(month("2031-03"), ...fsmeImmun("2031-04-01"))).toBeUndefined();
    expect(notes(...fsmeImmun("2031-03-01"), month("2031-04"))).toEqual(
      imprecise,
    );
  });

  it("drei Einträge mit derselben Jahreszahl sind drei Dosen, Auffrischung nach 3 Jahren (FI Junior, 4.2)", () => {
    const booster = {
      dueDate: "2027-01-01",
      overdueFrom: "2027-01-01",
      dose: null,
      reason: {
        kind: "booster",
        lastDate: "2024-01-01",
        intervalYears: 3,
        lastPrecision: "year",
      },
      notes: imprecise,
    };
    const born2020 = person("2020-05-10", { fsme: "yes" });
    const vaccinations = [year("2024"), year("2024"), year("2024")];
    expect(at(vaccinations, "2026-06-30", born2020)).toMatchObject({
      status: "protected",
      ...booster,
    });
    expect(at(vaccinations, "2026-12-31", born2020)).toMatchObject({
      status: "soon",
      ...booster,
    });
    expect(at(vaccinations, "2027-01-01", born2020)).toMatchObject({
      status: "overdue",
      ...booster,
    });
  });

  it("zwei genaue Einträge desselben Tages bleiben eine Dosis (FI Junior, 4.2)", () => {
    expect(
      at(fsmeImmun("2031-03-01", "2031-03-01"), "2031-04-01"),
    ).toMatchObject(next(2, "2031-04-01", "2031-06-01"));
  });
});
