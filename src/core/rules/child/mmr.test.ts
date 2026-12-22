import { describe, expect, it } from "vitest";
import type { DiseaseId, ISODate, Vaccination } from "@/core/model";
import { freeShot, person, run, shot } from "@/test/rules";
import { childMmrRule } from "./mmr";

const kid = person("2027-01-14");

const mmr = (...dates: ISODate[]) => dates.map((d) => shot(d, "priorix"));
const varicella = (...dates: ISODate[]) => dates.map((d) => shot(d, "varivax"));

const at = (vaccinations: Vaccination[], today: ISODate) =>
  run(childMmrRule, { person: kid, vaccinations, today });

const complete = {
  status: "protected",
  dueDate: null,
  dose: null,
  reason: { kind: "complete" },
};

const tooYoung = { kind: "not_counted", count: 1, because: "age" };

const tooClose = { kind: "too_close", other: "varicella" };

describe("childMmrRule (S. 8 Tab. 1A, S. 27)", () => {
  it("heißt wie die Regel für Erwachsene", () => {
    expect(childMmrRule).toMatchObject({
      id: "mmr",
      diseases: ["measles", "mumps", "rubella"],
      source: { page: 8, section: "Tab. 1A" },
    });
  });

  it("Priorix-Tetra zählt mit (S. 35)", () => {
    const doses = [
      shot("2027-12-14", "priorix-tetra"),
      shot("2028-04-14", "priorix-tetra"),
    ];
    expect(at(doses.slice(0, 1), "2028-01-01")).toMatchObject({
      dueDate: "2028-04-14",
      dose: { number: 2, of: 2 },
    });
    expect(at(doses, "2028-05-01")).toMatchObject(complete);
  });
});

describe("childMmrRule: vor dem Alter von 9 Monaten zählt eine Dosis nicht (S. 27)", () => {
  it("am Tag vor 9 Monaten: danach folgen zwei weitere", () => {
    const result = at(mmr("2027-10-13"), "2027-11-01");
    expect(result).toMatchObject({
      dueDate: "2027-12-14",
      overdueFrom: "2028-01-14",
      dose: { number: 1, of: 2 },
      timing: "normal",
      reason: { kind: "schedule", given: 0 },
    });
    expect(result.notes).toContainEqual(tooYoung);
  });

  it("mit 9 Monaten zählt sie", () => {
    const result = at(mmr("2027-10-14"), "2027-11-01");
    expect(result).toMatchObject({
      dueDate: "2028-01-14",
      dose: { number: 2, of: 2 },
      reason: { given: 1 },
    });
    expect(result.notes?.map((note) => note.kind)).not.toContain("not_counted");
  });

  it("zwei Dosen nach Kalender schließen die Serie ab, eine genügt nicht", () => {
    const early = "2027-09-01";
    const open = at(mmr(early, "2027-12-14"), "2028-01-01");
    expect(open).toMatchObject({
      dueDate: "2028-04-14",
      dose: { number: 2, of: 2 },
    });
    expect(open.notes).toContainEqual(tooYoung);
    const closed = at(mmr(early, "2027-12-14", "2028-04-14"), "2028-05-01");
    expect(closed).toMatchObject(complete);
    expect(closed.notes).toContainEqual(tooYoung);
  });

  it("dazu eine Dosis mit zu kurzem Abstand: zwei Hinweise, erst der Abstand", () => {
    const tooSoon = { kind: "not_counted", count: 1 };
    const doses = mmr("2027-09-01", "2027-12-14", "2028-01-05");
    expect(at(doses, "2028-02-01").notes).toEqual([
      { kind: "mmr_varicella_gap" },
      tooSoon,
      tooYoung,
      { kind: "measles_proof" },
    ]);
    const closed = at([...doses, ...mmr("2028-04-14")], "2028-05-01");
    expect(closed).toMatchObject(complete);
    expect(closed.notes).toEqual([
      { kind: "mmr_varicella_gap" },
      tooSoon,
      tooYoung,
      { kind: "measles_proof" },
    ]);
  });

  it("ungenaues Datum: Es zählt, wenn das Kind 9 Monate alt gewesen sein kann", () => {
    const month = (m: string) => shot(`${m}-01`, "priorix", "month");
    expect(at([month("2027-09")], "2027-11-01").dose?.number).toBe(1);
    expect(at([month("2027-10")], "2027-11-01").dose?.number).toBe(2);
  });
});

describe("childMmrRule: die Komponente mit den wenigsten Dosen entscheidet (S. 16)", () => {
  it.each<[string, DiseaseId[]]>([
    ["nur Masern", ["measles"]],
    ["Masern und Röteln", ["measles", "rubella"]],
    ["nur Mumps", ["mumps"]],
  ])("%s mit 11 Monaten: weiter mit der 1. Dosis", (_, diseases) => {
    expect(at([freeShot("2027-12-14", diseases)], "2027-12-20")).toMatchObject({
      // Auch zwischen zwei Impfungen gegen Masern, Mumps oder Röteln 4 Wochen (S. 40).
      dueDate: "2028-01-11",
      overdueFrom: "2028-02-11",
      dose: { number: 1, of: 2 },
      reason: { kind: "schedule", given: 0 },
    });
  });

  it("zwei Masernimpfungen und eine MMR-Impfung: die 2. gegen Mumps und Röteln fehlt", () => {
    const doses = [freeShot("2027-12-14", ["measles"]), ...mmr("2028-04-14")];
    expect(at(doses, "2028-05-01")).toMatchObject({
      dueDate: "2028-05-12",
      overdueFrom: "2028-05-26",
      dose: { number: 2, of: 2 },
    });
  });

  it.each<[DiseaseId[], DiseaseId[]]>([
    [["measles"], ["mumps", "rubella"]],
    [["mumps", "rubella"], ["measles"]],
  ])(
    "bei Gleichstand gilt der spätere Termin: %j früh begonnen",
    (early, onTime) => {
      // Mit 10 Monaten begonnen: ab dem 1. Geburtstag, sonst mit 15 Monaten.
      const doses = [
        freeShot("2027-11-10", early),
        freeShot("2027-12-14", onTime),
      ];
      expect(at(doses, "2028-01-20")).toMatchObject({
        dueDate: "2028-04-14",
        dose: { number: 2, of: 2 },
      });
    },
  );
});

describe("childMmrRule: Abstand zu Windpocken (S. 8, S. 35)", () => {
  it("die Windpocken-Impfung verschiebt die 1. Dosis um 4 Wochen", () => {
    expect(at(varicella("2027-12-20"), "2027-12-21")).toMatchObject({
      status: "soon",
      dueDate: "2028-01-17",
      overdueFrom: "2028-02-17",
      dose: { number: 1, of: 2 },
    });
  });

  it("Windpocken 27 Tage davor: Hinweis, beide zählen; 28 Tage davor keiner", () => {
    const close = at(
      [...varicella("2027-12-14"), ...mmr("2028-01-10")],
      "2028-01-20",
    );
    expect(close).toMatchObject({ dose: { number: 2, of: 2 } });
    expect(close.notes).toContainEqual(tooClose);
    const apart = at(
      [...varicella("2027-12-14"), ...mmr("2028-01-11")],
      "2028-01-20",
    );
    expect(apart.notes).not.toContainEqual(tooClose);
  });

  it("ungenaues Datum: kein Hinweis, wenn derselbe Tag möglich ist", () => {
    const doses = [
      shot("2027-10-01", "priorix", "month"),
      ...varicella("2027-10-12"),
    ];
    expect(at(doses, "2027-11-20").notes).not.toContainEqual(tooClose);
  });

  it("kein Hinweis bei der früheren der beiden", () => {
    const doses = [...mmr("2027-12-14"), ...varicella("2027-12-20")];
    expect(at(doses, "2028-01-20").notes).not.toContainEqual(tooClose);
  });
});

describe("childMmrRule: Hinweise (S. 27)", () => {
  it.each<[string, ISODate[]]>([
    ["ohne Dosis", []],
    ["mit einer Dosis", ["2027-12-14"]],
    ["vollständig", ["2027-12-14", "2028-04-14"]],
  ])("Masernschutzgesetz und gemeinsamer Termin %s", (_, dates) => {
    const { notes } = at(mmr(...dates), "2028-05-01");
    expect(notes).toEqual([
      { kind: "mmr_varicella_gap" },
      { kind: "measles_proof" },
    ]);
  });

  it("früher in die Kita: bis zum Tag vor 11 Monaten und nur ohne Dosis", () => {
    const early = { kind: "early_daycare" };
    expect(at([], "2027-02-01").notes).toContainEqual(early);
    expect(at([], "2027-12-13").notes).toContainEqual(early);
    expect(at([], "2027-12-14").notes).not.toContainEqual(early);
    expect(at(varicella("2027-11-01"), "2027-12-13").notes).toContainEqual(
      early,
    );
    for (const doses of [
      mmr("2027-10-20"),
      // Auch eine Dosis, die nicht zählt, und eine nur gegen Masern
      mmr("2027-09-01"),
      [freeShot("2027-10-20", ["measles"])],
    ])
      expect(at(doses, "2027-12-13").notes).not.toContainEqual(early);
  });
});
