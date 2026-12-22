import { describe, expect, it } from "vitest";
import type { ISODate, Vaccination } from "@/core/model";
import { freeShot, person, run, shot } from "@/test/rules";
import { childVaricellaRule } from "./varicella";

const kid = person("2027-01-14");

const mmr = (...dates: ISODate[]) => dates.map((d) => shot(d, "priorix"));
const varicella = (...dates: ISODate[]) => dates.map((d) => shot(d, "varivax"));

const at = (vaccinations: Vaccination[], today: ISODate) =>
  run(childVaricellaRule, { person: kid, vaccinations, today });

const complete = {
  status: "protected",
  dueDate: null,
  dose: null,
  reason: { kind: "complete" },
};

const tooClose = { kind: "too_close", other: "measles" };

describe("childVaricellaRule (S. 8 Tab. 1A, S. 35)", () => {
  it("heißt wie die Regel für Erwachsene", () => {
    expect(childVaricellaRule).toMatchObject({
      id: "varicella",
      diseases: ["varicella"],
      source: { page: 8, section: "Tab. 1A" },
    });
  });

  it("Priorix-Tetra zählt mit, auch als 2. Dosis nach Varivax (S. 35)", () => {
    expect(
      at([shot("2027-12-14", "priorix-tetra")], "2028-01-01"),
    ).toMatchObject({ dueDate: "2028-04-14", dose: { number: 2, of: 2 } });
    const doses = [
      ...varicella("2027-12-14"),
      shot("2028-04-14", "priorix-tetra"),
    ];
    expect(at(doses, "2028-05-01")).toMatchObject(complete);
  });

  it("die Grenze von 9 Monaten gibt es hier nicht (Entwurf, S. 27 nennt nur Masern)", () => {
    for (const date of ["2027-10-13", "2027-10-14"])
      expect(at(varicella(date), "2027-11-01")).toMatchObject({
        dueDate: "2028-01-14",
        overdueFrom: "2028-02-14",
        dose: { number: 2, of: 2 },
      });
  });

  it("ungenaues Datum: Kann der Abstand gepasst haben, lag es am Alter (Entwurf)", () => {
    // „2027“ kann auch lange nach dem 5. Februar gewesen sein, aber nicht nach
    // dem 1. Geburtstag.
    const doses = [
      shot("2027-01-01", "varivax", "year"),
      ...varicella("2027-02-05"),
    ];
    expect(at(doses, "2027-06-01").notes).toContainEqual({
      kind: "not_counted",
      count: 1,
      because: "age",
    });
  });

  it("der gemeinsame Termin mit Masern steht immer dabei, das Masernschutzgesetz nicht (S. 8, S. 27)", () => {
    for (const doses of [[], varicella("2027-12-14", "2028-04-14")])
      expect(at(doses, "2028-05-01").notes).toEqual([
        { kind: "mmr_varicella_gap" },
      ]);
    expect(at([], "2027-12-01").notes).toEqual([{ kind: "mmr_varicella_gap" }]);
  });
});

describe("childVaricellaRule: eine Masernimpfung verschiebt den Termin (S. 35)", () => {
  it.each<[ISODate, string]>([
    ["2027-12-20", "soon"],
    ["2028-01-16", "soon"],
    ["2028-01-17", "due"],
    ["2028-02-16", "due"],
    ["2028-02-17", "overdue"],
  ])("1. Dosis nach MMR am 20.12.2027: heute %s → %s", (today, status) => {
    expect(at(mmr("2027-12-20"), today)).toMatchObject({
      status,
      dueDate: "2028-01-17",
      overdueFrom: "2028-02-17",
      dose: { number: 1, of: 2 },
    });
  });

  it("frühestens 4 Wochen danach: Termin mit 11 Monaten bleibt oder rückt um einen Tag", () => {
    expect(at(mmr("2027-11-16"), "2027-12-01")).toMatchObject({
      dueDate: "2027-12-14",
      overdueFrom: "2028-01-14",
    });
    expect(at(mmr("2027-11-17"), "2027-12-01")).toMatchObject({
      dueDate: "2027-12-15",
      overdueFrom: "2028-01-15",
    });
  });

  it.each<[ISODate, ISODate, ISODate]>([
    ["2028-03-17", "2028-04-14", "2028-05-14"],
    ["2028-03-18", "2028-04-15", "2028-05-14"],
    ["2028-04-02", "2028-04-30", "2028-05-14"],
    ["2028-04-03", "2028-05-01", "2028-05-15"],
  ])(
    "2. Dosis: MMR am %s, danach bleiben mindestens 14 Tage Zeit",
    (date, dueDate, overdueFrom) => {
      const doses = [...varicella("2027-12-14"), ...mmr("2027-12-14", date)];
      expect(at(doses, "2028-04-05")).toMatchObject({
        dueDate,
        overdueFrom,
        dose: { number: 2, of: 2 },
      });
    },
  );

  it.each<[ISODate, ISODate, ISODate]>([
    ["2027-12-20", "2028-04-14", "2028-05-14"],
    ["2030-05-01", "2030-05-29", "2030-06-12"],
  ])(
    "am selben Tag gegeben (%s) verschiebt sich nichts",
    (date, dueDate, overdueFrom) => {
      const both = [...mmr(date), ...varicella(date)];
      const alone = varicella(date);
      for (const doses of [both, alone])
        expect(at(doses, date)).toMatchObject({ dueDate, overdueFrom });
      expect(at(both, date).notes).not.toContainEqual(tooClose);
    },
  );

  it("ungenaues Datum: ab dem frühesten möglichen Tag", () => {
    const month = at([shot("2027-12-01", "priorix", "month")], "2028-01-01");
    expect(month).toMatchObject({
      dueDate: "2027-12-29",
      overdueFrom: "2028-01-29",
    });
    expect(month.notes).toContainEqual({ kind: "imprecise" });

    // „2027“ kann lange genug her sein, dann ist der Termin genau.
    const year = at([shot("2027-01-01", "priorix", "year")], "2028-01-01");
    expect(year).toMatchObject({
      dueDate: "2027-12-14",
      overdueFrom: "2028-01-14",
    });
    expect(year.notes).not.toContainEqual({ kind: "imprecise" });

    // Der Termin folgt hier dem genauen Datum.
    const both = at(
      [shot("2027-01-01", "priorix", "year"), ...mmr("2027-12-20")],
      "2028-01-01",
    );
    expect(both.dueDate).toBe("2028-01-17");
    expect(both.notes).not.toContainEqual({ kind: "imprecise" });
  });
});

describe("childVaricellaRule: zu dicht nach der Masernimpfung (S. 35)", () => {
  const notesFor = (own: Vaccination[], other: Vaccination[]) =>
    at([...own, ...other], "2028-06-01").notes;

  it("beide zählen, der Hinweis steht bei der späteren", () => {
    const doses = [...mmr("2027-12-14"), ...varicella("2027-12-20")];
    const result = at(doses, "2028-01-20");
    expect(result).toMatchObject({
      dueDate: "2028-04-14",
      dose: { number: 2, of: 2 },
      reason: { given: 1 },
    });
    expect(result.notes).toContainEqual(tooClose);
  });

  it("27 Tage danach ein Hinweis, 28 Tage danach keiner", () => {
    expect(notesFor(varicella("2028-01-10"), mmr("2027-12-14"))).toContainEqual(
      tooClose,
    );
    expect(
      notesFor(varicella("2028-01-11"), mmr("2027-12-14")),
    ).not.toContainEqual(tooClose);
  });

  it("MMR nach den Windpocken: hier kein Hinweis, weder an Tag 6 noch an Tag 28", () => {
    for (const date of ["2027-12-26", "2028-01-17"])
      expect(notesFor(varicella("2027-12-20"), mmr(date))).not.toContainEqual(
        tooClose,
      );
  });

  it("der Hinweis bleibt, wenn die Serie vollständig ist", () => {
    const result = at(
      [
        ...mmr("2027-12-14", "2028-04-14"),
        ...varicella("2027-12-20", "2028-04-14"),
      ],
      "2028-06-01",
    );
    expect(result).toMatchObject(complete);
    expect(result.notes).toContainEqual(tooClose);
  });

  it("nicht bei einer Dosis, die ohnehin nicht zählt", () => {
    const doses = [
      shot("2028-02-01", "priorix-tetra"),
      ...varicella("2028-02-10"),
    ];
    const { notes } = at(doses, "2028-03-01");
    expect(notes).toContainEqual({ kind: "not_counted", count: 1 });
    expect(notes).not.toContainEqual(tooClose);
  });

  it("nur gegen Mumps: kein Hinweis auf Masern", () => {
    expect(
      notesFor(varicella("2027-12-20"), [freeShot("2027-12-14", ["mumps"])]),
    ).not.toContainEqual(tooClose);
  });

  it("ungenaues Datum: nur, wenn weder 4 Wochen noch derselbe Tag möglich sind", () => {
    const march = (updatedAt: string) => ({
      ...shot("2028-03-01", "varivax", "month"),
      updatedAt,
    });
    const before = mmr("2028-02-28");
    // Eingetragen am 26. März, also höchstens 27 Tage danach gegeben
    expect(
      notesFor([march("2028-03-26T10:00:00.000Z")], before),
    ).toContainEqual(tooClose);
    expect(
      notesFor([march("2028-03-27T10:00:00.000Z")], before),
    ).not.toContainEqual(tooClose);
    // Derselbe Tag ist möglich.
    expect(
      notesFor([march("2028-03-10T10:00:00.000Z")], mmr("2028-03-05")),
    ).not.toContainEqual(tooClose);
  });
});
