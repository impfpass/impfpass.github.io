import { describe, expect, it } from "vitest";
import type { Decision, ISODate, Vaccination } from "@/core/model";
import { person, run, shot } from "@/test/rules";
import { meningococcalAcwyRule } from "./meningococcalAcwy";

const kid = person("2027-01-14");
const illKid = person("2027-01-14", { chronicIllness: true });
const adult = person("2005-03-10");

/** Ein Datum steht für eine taggenaue Dosis Nimenrix. */
type Entry = ISODate | Vaccination;

const nimenrix = (date: ISODate) => shot(date, "nimenrix");
const year = (y: string) => shot(`${y}-01-01`, "nimenrix", "year");
const month = (m: string) => shot(`${m}-01`, "nimenrix", "month");
const menC = (date: ISODate) => shot(date, "menjugate");

const pick = ({ productId, diseases }: Vaccination) => ({
  productId,
  diseases,
});

const acwy = (
  entries: Entry[],
  today: ISODate,
  who = kid,
  decision?: Decision["kind"],
) =>
  run(meningococcalAcwyRule, {
    person: who,
    vaccinations: entries.map((e) => (typeof e === "string" ? nimenrix(e) : e)),
    today,
    decision,
  });

const complete = {
  status: "protected",
  dueDate: null,
  latestDate: null,
  dose: null,
  timing: "normal",
  reason: { kind: "complete" },
  source: { page: 29, section: "Kap. 3.2 Meningokokken" },
};

/** Offen bei Kindern, mit festem Termin; die Quelle ist die der Regel. */
const open = {
  dueDate: "2039-01-14",
  overdueFrom: "2042-01-14",
  latestDate: null,
  dose: null,
  timing: "normal",
  reason: { kind: "acwy" },
  recommendedUntilAge: 15,
};

const earlier = [{ kind: "acwy_earlier" }];

describe("meningococcalAcwyRule bei Kindern (S. 8 Tab. 1B, S. 29)", () => {
  it("nennt die Zielgruppe wie die STIKO (S. 16)", () => {
    expect(meningococcalAcwyRule).toMatchObject({
      id: "meningococcal_acwy",
      diseases: ["meningococcal_acwy"],
      source: { page: 8, section: "Tab. 1B" },
      discussTopic: "chronic",
      discussTargetGroup:
        "Gesundheitlich gefährdete Personen mit angeborener oder erworbener Immundefizienz",
    });
  });

  it.each([
    ["2030-01-01", "future"],
    ["2038-07-13", "future"],
    ["2038-07-14", "soon"],
    ["2039-01-13", "soon"],
    ["2039-01-14", "due"],
    ["2042-01-13", "due"],
    ["2042-01-14", "overdue"],
    ["2045-01-13", "overdue"],
  ])(
    "fällig ab dem 12., überfällig ab dem 15. Geburtstag (S. 8 Tab. 1B): %s → %s",
    (today, status) => {
      const result = acwy([], today);
      expect(result).toMatchObject({ ...open, status });
      expect(result).not.toHaveProperty("notes");
    },
  );

  it("eine Dosis ab dem 12. Geburtstag genügt, am Tag davor nicht (S. 29)", () => {
    expect(acwy(["2039-01-14"], "2039-02-01")).toMatchObject(complete);
    expect(acwy(["2039-01-14"], "2039-02-01")).not.toHaveProperty("notes");
    expect(acwy(["2039-01-13"], "2039-02-01")).toMatchObject({
      ...open,
      status: "due",
      notes: earlier,
    });
    expect(acwy(["2039-01-13", "2039-06-01"], "2039-07-01")).toMatchObject(
      complete,
    );
  });

  it("eine frühere Impfung gegen Meningokokken C oder ACWY ändert nichts, ein Hinweis sagt es (S. 29)", () => {
    for (const dose of [menC("2028-03-01"), nimenrix("2030-05-01")])
      for (const today of ["2031-01-01", "2039-01-14", "2042-01-14"])
        expect(acwy([dose], today)).toEqual({
          ...acwy([], today),
          notes: earlier,
        });
  });

  it("Meningokokken C ab dem 12. Geburtstag oder B ersetzen sie auch nicht (S. 29)", () => {
    for (const dose of [menC("2039-01-14"), shot("2028-03-01", "bexsero")]) {
      const result = acwy([dose], "2039-02-01");
      expect(result).toMatchObject({ ...open, status: "due" });
      // Der Satz spricht von einer Meningokokken-Impfung vor dem 12. Geburtstag.
      expect(result).not.toHaveProperty("notes");
    }
    expect(acwy([menC("2039-01-13")], "2039-02-01").notes).toEqual(earlier);
  });

  it("ungenaues Datum: zählt, wenn die Dosis nach dem 12. Geburtstag gewesen sein kann (Entwurf, „Ungenaues Datum“)", () => {
    expect(acwy([year("2039")], "2039-01-14")).toMatchObject(complete);
    expect(acwy([year("2039")], "2039-01-13")).toMatchObject({
      status: "soon",
      notes: earlier,
    });
    expect(acwy([month("2039-01")], "2039-03-01")).toMatchObject(complete);
    for (const dose of [month("2038-12"), year("2038")])
      expect(acwy([dose], "2039-03-01")).toMatchObject({
        status: "due",
        notes: earlier,
      });
    // Beim Eintragen war sie schon gegeben.
    const saved = { ...year("2039"), createdAt: "2039-01-13T12:00:00.000Z" };
    expect(acwy([saved], "2039-03-01").status).toBe("due");
  });

  it("geboren am 29. Februar (S. 8)", () => {
    const leap = person("2028-02-29");
    expect(acwy([], "2040-02-28", leap).status).toBe("soon");
    expect(acwy([], "2040-02-29", leap)).toMatchObject({
      status: "due",
      dueDate: "2040-02-29",
      overdueFrom: "2043-02-28",
    });
  });
});

describe("meningococcalAcwyRule bei falscher Uhr", () => {
  it("liegt der ganze Zeitraum nach heute, schützt die Dosis noch nicht (S. 29)", () => {
    expect(acwy([year("2041")], "2040-12-31").status).toBe("due");
    expect(acwy([year("2041")], "2041-01-01")).toMatchObject(complete);
  });
});

describe("meningococcalAcwyRule bei chronischer Erkrankung unter 12 Jahren (S. 16 Tab. 2, S. 29)", () => {
  const INDICATION = {
    page: 16,
    section: "Tab. 2, Meningokokken, Kategorie I",
  };
  const card = {
    status: "discuss",
    dueDate: "2039-01-14",
    latestDate: null,
    dose: null,
    timing: "normal",
    reason: { kind: "discuss", topic: "chronic", normalAge: 12 },
    source: INDICATION,
  };
  const recommended = {
    dueDate: null,
    latestDate: null,
    dose: null,
    timing: "normal",
    reason: { kind: "indication", indication: "doctor" },
    source: INDICATION,
  };
  const at = (entries: Entry[], today: ISODate, decision?: Decision["kind"]) =>
    acwy(entries, today, illKid, decision);
  /** Eingetragen nach der Antwort; sie steht in `run` am 26.11.2026 um 10 Uhr. */
  const later = (date: ISODate): Vaccination => ({
    ...nimenrix(date),
    createdAt: "2026-11-26T10:00:00.001Z",
  });

  it("Karte bis zum 12. Geburtstag, danach die normale Regel", () => {
    for (const today of ["2027-01-14", "2039-01-13"]) {
      expect(at([], today)).toMatchObject(card);
      expect(at([], today)).not.toHaveProperty("notes");
      expect(at([], today)).not.toHaveProperty("overdueFrom");
    }
    expect(at([], "2039-01-14")).toMatchObject({ ...open, status: "due" });
  });

  it("auch hier sagt ein Hinweis, dass eine frühere Dosis die mit 12 nicht ersetzt (S. 29)", () => {
    expect(at(["2030-05-01"], "2031-01-01")).toMatchObject({
      ...card,
      notes: earlier,
    });
  });

  it("nach „Trifft nicht zu“ die normale Regel", () => {
    expect(at([], "2030-01-01", "doctor_not_applicable")).toEqual(
      acwy([], "2030-01-01"),
    );
  });

  it("„Praxis empfiehlt sie“: sofort fällig ohne Datum, nie überfällig", () => {
    for (const today of ["2027-03-01", "2039-01-13"])
      for (const entries of [[], ["2027-02-20"]]) {
        const result = at(entries, today, "doctor_recommends");
        expect(result).toMatchObject({
          ...recommended,
          status: "due",
          overdueFrom: null,
        });
        // „Ersetzt diese nicht“ meint die Dosis mit 12, nicht die der Praxis.
        expect(result).not.toHaveProperty("notes");
      }
  });

  it.each([
    ["2030-02-01", "future"],
    ["2038-07-13", "future"],
    ["2038-07-14", "soon"],
    ["2039-01-13", "soon"],
  ])(
    "nach der ersten danach eingetragenen Dosis gilt der normale Plan für den 12. Geburtstag (S. 29): %s → %s",
    (today, status) => {
      const doses = [later("2030-02-01")];
      const normal = acwy(["2030-02-01"], today);
      expect(normal).toMatchObject({ ...open, status, notes: earlier });
      // Ob die Erkrankung weitere Dosen verlangt, weiß nur die Praxis.
      expect(at(doses, today, "doctor_recommends")).toEqual({
        ...normal,
        notes: [...earlier, { kind: "practice_open", beforeNext: true }],
      });
    },
  );

  it("mit 12 ist sie auch nach dieser Dosis fällig, erst eine ab 12 genügt (S. 29)", () => {
    const doses = [later("2030-02-01")];
    expect(at(doses, "2039-01-14", "doctor_recommends")).toEqual({
      ...acwy([], "2039-01-14"),
      notes: earlier,
    });
    expect(at(["2039-01-14"], "2039-02-01", "doctor_recommends")).toMatchObject(
      complete,
    );
  });

  it("eine danach eingetragene Dosis gegen Meningokokken C oder B genügt nicht (S. 16)", () => {
    for (const product of ["menjugate", "bexsero"])
      expect(
        at(
          [{ ...later("2030-02-01"), ...pick(shot("2030-02-01", product)) }],
          "2030-03-01",
          "doctor_recommends",
        ).status,
      ).toBe("due");
  });
});

describe("meningococcalAcwyRule bei Erwachsenen (S. 16 Tab. 2, S. 29)", () => {
  const due = {
    status: "due",
    dueDate: null,
    latestDate: "2030-03-09",
    dose: null,
    timing: "normal",
    reason: { kind: "acwy" },
    source: expect.objectContaining({
      page: 16,
      section: "Tab. 2, Meningokokken, Kategorie S",
    }),
  };

  it("nachzuholen bis zum Tag vor dem 25. Geburtstag, ohne Felder der Kinderregeln", () => {
    for (const today of ["2026-12-22", "2030-03-09"])
      expect(acwy([], today, adult)).toStrictEqual(due);
    expect(acwy([], "2030-03-10", adult)).toMatchObject({
      status: "not_applicable",
      latestDate: null,
      reason: { kind: "none" },
    });
  });

  it("am 18. Geburtstag wird aus „überfällig“ „fällig“, spätestens vor dem 25.", () => {
    expect(acwy([], "2023-03-09", adult)).toMatchObject({
      status: "overdue",
      overdueFrom: "2020-03-10",
      latestDate: null,
    });
    expect(acwy([], "2023-03-10", adult)).toStrictEqual(due);
  });

  it("eine Dosis ab dem 12. Geburtstag genügt, am Tag davor nicht (S. 29)", () => {
    const result = acwy(["2017-03-10"], "2026-12-22", adult);
    expect(result).toMatchObject(complete);
    expect(result).not.toHaveProperty("overdueFrom");
    expect(acwy(["2017-03-09"], "2026-12-22", adult)).toStrictEqual({
      ...due,
      notes: earlier,
    });
    expect(acwy([year("2017")], "2026-12-22", adult)).toMatchObject(complete);
    // Vollständig bleibt vollständig (Entwurf, „Reihenfolge“).
    expect(acwy(["2017-03-10"], "2030-03-10", adult)).toMatchObject(complete);
  });

  it("chronische Erkrankung und Antwort der Praxis ändern ab 12 nichts (S. 29)", () => {
    const ill = person("2005-03-10", { chronicIllness: true });
    for (const decision of [
      undefined,
      "doctor_recommends",
      "doctor_not_applicable",
    ] as const) {
      expect(acwy([], "2026-12-22", ill, decision)).toStrictEqual(due);
      expect(acwy([], "2030-03-10", ill, decision).status).toBe(
        "not_applicable",
      );
    }
  });

  it("geboren am 29. Februar (S. 29)", () => {
    const leap = person("2004-02-29");
    expect(acwy([], "2029-02-27", leap)).toMatchObject({
      status: "due",
      latestDate: "2029-02-27",
    });
    expect(acwy([], "2029-02-28", leap).status).toBe("not_applicable");
  });
});
