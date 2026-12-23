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

  it.each<[DiseaseId[], DiseaseId[]]>([
    [["measles"], ["mumps", "rubella"]],
    [["mumps", "rubella"], ["measles"]],
  ])(
    "bei gleichem Termin gilt der längere Zeitraum: %j früh begonnen",
    (early, late) => {
      const doses = [
        freeShot("2027-11-10", early),
        freeShot("2028-03-18", late),
      ];
      expect(at(doses, "2028-04-01")).toMatchObject({
        dueDate: "2028-04-15",
        overdueFrom: "2028-05-14",
        dose: { number: 2, of: 2 },
      });
    },
  );

  it("nennt eine Dosis, die gegen eine andere Komponente nicht zählt (S. 27)", () => {
    const mr = (date: ISODate) => freeShot(date, ["measles", "rubella"]);
    const result = at([mr("2027-09-14"), mr("2027-12-14")], "2027-12-20");
    // Gegen Mumps fehlt noch jede Dosis.
    expect(result.dose).toEqual({ number: 1, of: 2 });
    expect(result.notes).toEqual([
      { kind: "mmr_varicella_gap" },
      { kind: "not_counted", count: 1, because: "age" },
      { kind: "measles_proof" },
    ]);
  });

  it("nennt die nicht zählenden Dosen aller Komponenten, nicht nur der gewählten", () => {
    // Masern: die Dosis mit 8 Monaten; Mumps: die 6 Tage nach der 1.
    const doses = [
      freeShot("2027-09-14", ["measles"]),
      ...mmr("2027-12-14", "2027-12-20"),
      freeShot("2028-04-14", ["measles", "rubella"]),
    ];
    const result = at(doses, "2028-05-01");
    expect(result.dose).toEqual({ number: 2, of: 2 });
    expect(result.notes?.filter((note) => note.kind === "not_counted")).toEqual(
      [
        { kind: "not_counted", count: 1 },
        { kind: "not_counted", count: 1, because: "age" },
      ],
    );
  });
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

  it("Hinweis auch, wenn die Impfung nur einen Teil abdeckt und ein anderer entscheidet", () => {
    const doses = [
      ...varicella("2027-12-14"),
      freeShot("2027-12-20", ["measles", "rubella"]),
    ];
    const result = at(doses, "2028-01-01");
    expect(result.dose).toEqual({ number: 1, of: 2 });
    expect(result.notes).toEqual([
      { kind: "mmr_varicella_gap" },
      tooClose,
      { kind: "measles_proof" },
    ]);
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
  const GAP = { kind: "mmr_varicella_gap" };
  const PROOF = { kind: "measles_proof" };
  it.each<[string, ISODate[], object[]]>([
    ["ohne Dosis", [], [GAP, PROOF]],
    ["mit einer Dosis", ["2027-12-14"], [GAP, PROOF]],
    // Ist nichts mehr offen, gibt es keinen Abstand mehr einzuhalten.
    ["vollständig", ["2027-12-14", "2028-04-14"], [PROOF]],
  ])("Masernschutzgesetz und gemeinsamer Termin %s", (_, dates, expected) => {
    expect(at(mmr(...dates), "2028-05-01").notes).toEqual(expected);
  });

  const single = (date: ISODate, ...diseases: DiseaseId[]) =>
    freeShot(date, diseases);
  const tooSoon = (count: number) => ({ kind: "not_counted", count });
  const tooYoung = (count: number) => ({ ...tooSoon(count), because: "age" });
  it.each<[string, Vaccination[], object[]]>([
    [
      "einzeln gegen Masern und Mumps vor 9 Monaten",
      [single("2027-09-01", "measles"), single("2027-09-20", "mumps")],
      [tooYoung(2)],
    ],
    ["ein Eintrag gegen alle drei", mmr("2027-09-01"), [tooYoung(1)]],
    [
      "einzeln zu bald nach der gemeinsamen",
      [
        ...mmr("2027-12-14"),
        single("2027-12-28", "mumps"),
        single("2028-01-04", "measles"),
      ],
      [tooSoon(2)],
    ],
    [
      "jeder Grund für sich",
      [
        single("2027-09-01", "measles"),
        ...mmr("2027-12-14"),
        single("2027-12-20", "rubella"),
      ],
      [tooSoon(1), tooYoung(1)],
    ],
    [
      "gegen Masern zu bald, gegen die anderen die 1. Dosis",
      [single("2027-12-14", "measles"), ...mmr("2027-12-28")],
      [tooSoon(1)],
    ],
  ])(
    "zählt jede Dosis, die gegen eine der drei nicht zählt, einmal je Grund: %s (S. 16, S. 27)",
    (_name, vaccinations, expected) => {
      const { notes = [] } = at(vaccinations, "2028-01-10");
      expect(notes.filter(({ kind }) => kind === "not_counted")).toEqual(
        expected,
      );
    },
  );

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
