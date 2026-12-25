import { describe, expect, it } from "vitest";
import { addDays } from "@/core/dates";
import type { DatePrecision, ISODate, Vaccination } from "@/core/model";
import { freeShot, person, run, shot } from "@/test/rules";
import { pneumococcalRule } from "./pneumococcal";

describe("pneumococcalRule", () => {
  it("Pneumokokken: Tag vor und am 60. Geburtstag (Epid Bull 4/2026, S. 17)", () => {
    const p = person("1966-11-27");
    expect(
      run(pneumococcalRule, { person: p, today: "2026-11-26", leadMonths: 0 }),
    ).toMatchObject({
      status: "future",
      dueDate: "2026-11-27",
      reason: { kind: "age", age: 60 },
      source: { page: 17, section: "Tab. 2, Pneumokokken, Kategorie S" },
    });
    expect(
      run(pneumococcalRule, { person: p, today: "2026-11-27", leadMonths: 0 }),
    ).toMatchObject({ status: "due", dueDate: "2026-11-27" });
  });

  it("Pneumokokken: ab 60 einmalig PCV20, danach keine Wiederholung (Epid Bull 4/2026, S. 17)", () => {
    const vaccinations = [shot("2020-05-10", "prevenar-20")];
    expect(
      run(pneumococcalRule, {
        person: person("1960-01-01"),
        vaccinations,
        today: "2040-01-01",
      }),
    ).toMatchObject({ status: "protected", reason: { kind: "complete" } });
    // in jedem Alter, auch mit 30
    expect(
      run(pneumococcalRule, {
        person: person("1996-01-01"),
        vaccinations,
        today: "2026-11-27",
      }),
    ).toMatchObject({ status: "protected" });
  });

  it("Pneumokokken: Capvaxive zählt wie PCV20 (Epid Bull 4/2026, S. 17)", () => {
    expect(
      run(pneumococcalRule, {
        person: person("1960-01-01"),
        vaccinations: [shot("2026-01-10", "capvaxive")],
        today: "2026-11-27",
      }),
    ).toMatchObject({ status: "protected" });
  });

  it("Pneumokokken: frühestens 6 Jahre nach PPSV23 (Epid Bull 4/2026, S. 17)", () => {
    const p = person("1960-01-01");
    const vaccinations = [shot("2020-05-10", "pneumovax-23")];
    expect(
      run(pneumococcalRule, {
        person: p,
        vaccinations,
        today: "2026-05-09",
        leadMonths: 0,
      }),
    ).toMatchObject({
      status: "future",
      dueDate: "2026-05-10",
      reason: { kind: "after_dose", lastDate: "2020-05-10", intervalYears: 6 },
    });
    expect(
      run(pneumococcalRule, {
        person: p,
        vaccinations,
        today: "2026-05-10",
        leadMonths: 0,
      }),
    ).toMatchObject({ status: "due", dueDate: "2026-05-10" });
  });

  it("Pneumokokken: frühere PPSV23-Dosis nach 60 verschiebt den Termin, die Begründung nennt den Abstand (Epid Bull 4/2026, S. 17)", () => {
    expect(
      run(pneumococcalRule, {
        person: person("1960-01-01"),
        vaccinations: [shot("2022-03-10", "pneumovax-23")],
        today: "2026-11-27",
      }),
    ).toMatchObject({
      status: "future",
      dueDate: "2028-03-10",
      reason: { kind: "after_dose", lastDate: "2022-03-10", intervalYears: 6 },
      source: { page: 17, section: "Tab. 2, Pneumokokken, Kategorie S" },
    });
  });

  it("Pneumokokken: liegt die frühere Dosis lange zurück, zählt der 60. Geburtstag (Epid Bull 4/2026, S. 17)", () => {
    expect(
      run(pneumococcalRule, {
        person: person("1970-01-01"),
        vaccinations: [shot("2015-01-01", "pneumovax-23")],
        today: "2026-11-27",
      }),
    ).toMatchObject({
      status: "future",
      dueDate: "2030-01-01",
      reason: { kind: "age", age: 60 },
    });
  });

  it("Pneumokokken: Eintrag ohne Impfstoff zählt wie PPSV23 (Epid Bull 4/2026, S. 17)", () => {
    expect(
      run(pneumococcalRule, {
        person: person("1960-01-01"),
        vaccinations: [freeShot("2020-05-10", ["pneumococcal"])],
        today: "2026-05-09",
        leadMonths: 0,
      }),
    ).toMatchObject({
      status: "future",
      dueDate: "2026-05-10",
      reason: { kind: "after_dose", lastDate: "2020-05-10", intervalYears: 6 },
    });
  });

  it("Pneumokokken: nach PCV13 oder PCV15 nach 1 Jahr (Epid Bull 4/2026, S. 17)", () => {
    const p = person("1960-01-01");
    for (const product of ["prevenar-13", "vaxneuvance"]) {
      const vaccinations = [shot("2025-03-01", product)];
      expect(
        run(pneumococcalRule, {
          person: p,
          vaccinations,
          today: "2026-02-28",
          leadMonths: 0,
        }),
      ).toMatchObject({
        status: "future",
        dueDate: "2026-03-01",
        reason: {
          kind: "after_dose",
          lastDate: "2025-03-01",
          intervalYears: 1,
        },
      });
      expect(
        run(pneumococcalRule, {
          person: p,
          vaccinations,
          today: "2026-03-01",
          leadMonths: 0,
        }),
      ).toMatchObject({ status: "due" });
    }
  });

  it("Pneumokokken: nach PCV10 (Synflorix) nach 1 Jahr (Epid Bull 4/2026, S. 32 Tab. 4)", () => {
    const at = (today: string) =>
      run(pneumococcalRule, {
        person: person("1960-01-01"),
        vaccinations: [shot("2025-03-01", "synflorix")],
        today,
        leadMonths: 0,
      });
    expect(at("2026-02-28")).toMatchObject({
      status: "future",
      dueDate: "2026-03-01",
      reason: { kind: "after_dose", lastDate: "2025-03-01", intervalYears: 1 },
    });
    expect(at("2026-03-01")).toMatchObject({ status: "due" });
  });

  it("Pneumokokken: Karte bei chronischer Erkrankung, Arzt empfiehlt → fällig (Epid Bull 4/2026, S. 31)", () => {
    const p = person("1981-06-01", { chronicIllness: true });
    const today = "2026-11-27";
    expect(run(pneumococcalRule, { person: p, today })).toMatchObject({
      status: "discuss",
      dueDate: "2041-06-01",
      reason: { kind: "discuss", topic: "chronic", normalAge: 60 },
      source: { page: 31 },
    });
    expect(
      run(pneumococcalRule, {
        person: p,
        decision: "doctor_recommends",
        today,
      }),
    ).toMatchObject({
      status: "due",
      dueDate: null,
      reason: { kind: "indication", indication: "doctor" },
    });
    expect(
      run(pneumococcalRule, {
        person: p,
        decision: "doctor_not_applicable",
        today,
      }),
    ).toMatchObject({ status: "future", dueDate: "2041-06-01" });
    // 17 Jahre: keine Karte
    expect(
      run(pneumococcalRule, {
        person: person("2008-11-28", { chronicIllness: true }),
        today,
      }).status,
    ).toBe("future");
  });

  it("Pneumokokken: Arzt empfiehlt nach früherer PPSV23-Dosis → Datum nach 6 Jahren (Epid Bull 4/2026, S. 31)", () => {
    const p = person("1981-06-01", { chronicIllness: true });
    const vaccinations = [shot("2024-02-01", "pneumovax-23")];
    expect(
      run(pneumococcalRule, {
        person: p,
        vaccinations,
        decision: "doctor_recommends",
        today: "2026-11-27",
      }),
    ).toMatchObject({
      status: "future",
      dueDate: "2030-02-01",
      reason: { kind: "indication", indication: "doctor" },
    });
    expect(
      run(pneumococcalRule, {
        person: p,
        vaccinations,
        decision: "doctor_recommends",
        today: "2030-02-01",
      }),
    ).toMatchObject({ status: "due", dueDate: "2030-02-01" });
  });
});

describe("pneumococcalRule: Jede frühere Dosis verlangt ihren Abstand (Epid Bull 4/2026, S. 17)", () => {
  const ppsv23 = (date: ISODate) => shot(date, "pneumovax-23");
  const pcv15 = (date: ISODate) => shot(date, "vaxneuvance");
  const unknown = (date: ISODate, datePrecision: DatePrecision = "day") => ({
    ...freeShot(date, ["pneumococcal"]),
    datePrecision,
  });
  const after = (lastDate: ISODate, intervalYears: number) => ({
    kind: "after_dose",
    lastDate,
    intervalYears,
  });
  const HISTORIES: [string, Vaccination[], ISODate, object][] = [
    [
      "PPSV23, dann PCV15",
      [ppsv23("2024-03-01"), pcv15("2025-03-01")],
      "2030-03-01",
      after("2024-03-01", 6),
    ],
    [
      "PCV15, dann PPSV23",
      [pcv15("2024-03-01"), ppsv23("2025-03-01")],
      "2031-03-01",
      after("2025-03-01", 6),
    ],
    [
      "am selben Tag, PPSV23 zuerst eingetragen",
      [ppsv23("2024-03-01"), pcv15("2024-03-01")],
      "2030-03-01",
      after("2024-03-01", 6),
    ],
    [
      "am selben Tag, PCV15 zuerst eingetragen",
      [pcv15("2024-03-01"), ppsv23("2024-03-01")],
      "2030-03-01",
      after("2024-03-01", 6),
    ],
    [
      "PPSV23 ist länger als 6 Jahre her, PCV15 noch kein Jahr",
      [ppsv23("2019-03-01"), pcv15("2026-03-01")],
      "2027-03-01",
      after("2026-03-01", 1),
    ],
    [
      "Eintrag ohne Impfstoff, dann PCV15",
      [freeShot("2024-03-01", ["pneumococcal"]), pcv15("2025-03-01")],
      "2030-03-01",
      after("2024-03-01", 6),
    ],
    // Taggenaue Einträge desselben Tages sind eine Dosis, der Impfstoff ist bekannt.
    [
      "am selben Tag, PCV13 zuerst, dann ohne Impfstoff",
      [shot("2025-03-01", "prevenar-13"), unknown("2025-03-01")],
      "2026-03-01",
      after("2025-03-01", 1),
    ],
    [
      "am selben Tag, ohne Impfstoff zuerst, dann PCV13",
      [unknown("2025-03-01"), shot("2025-03-01", "prevenar-13")],
      "2026-03-01",
      after("2025-03-01", 1),
    ],
    [
      "am selben Tag PCV15, ohne Impfstoff und PPSV23",
      [pcv15("2024-03-01"), unknown("2024-03-01"), ppsv23("2024-03-01")],
      "2030-03-01",
      after("2024-03-01", 6),
    ],
    [
      "am selben Tag zweimal ohne Impfstoff",
      [unknown("2025-03-01"), unknown("2025-03-01")],
      "2031-03-01",
      after("2025-03-01", 6),
    ],
    [
      "am selben Tag ein Impfstoff gegen etwas anderes",
      [shot("2025-03-01", "boostrix"), unknown("2025-03-01")],
      "2031-03-01",
      after("2025-03-01", 6),
    ],
    [
      "PCV15 am 1. Januar, dann nur das Jahr ohne Impfstoff",
      [pcv15("2025-01-01"), unknown("2025-01-01", "year")],
      "2031-01-01",
      after("2025-01-01", 6),
    ],
    [
      "nur das Jahr ohne Impfstoff, dann PCV15 am 1. Januar",
      [unknown("2025-01-01", "year"), pcv15("2025-01-01")],
      "2031-01-01",
      after("2025-01-01", 6),
    ],
    [
      "ohne Impfstoff am 1. Januar, PCV15 nur mit dem Jahr",
      [unknown("2025-01-01"), shot("2025-01-01", "vaxneuvance", "year")],
      "2031-01-01",
      after("2025-01-01", 6),
    ],
    ["nur PCV15", [pcv15("2025-03-01")], "2026-03-01", after("2025-03-01", 1)],
    [
      "nur PPSV23",
      [ppsv23("2024-03-01")],
      "2030-03-01",
      after("2024-03-01", 6),
    ],
  ];

  it.each(HISTORIES)("ab 60: %s", (_name, vaccinations, dueDate, reason) => {
    const at = (today: ISODate) =>
      run(pneumococcalRule, {
        person: person("1960-01-01"),
        vaccinations,
        today,
        leadMonths: 0,
      });
    expect(at(addDays(dueDate, -1))).toMatchObject({
      status: "future",
      dueDate,
      reason,
    });
    expect(at(dueDate)).toMatchObject({ status: "due", dueDate, reason });
  });

  it.each(HISTORIES)(
    "vor 60, der Arzt empfiehlt sie: %s",
    (_name, vaccinations, dueDate) => {
      const at = (today: ISODate) =>
        run(pneumococcalRule, {
          person: person("1981-06-01", { chronicIllness: true }),
          vaccinations,
          decision: "doctor_recommends",
          today,
          leadMonths: 0,
        });
      const reason = { kind: "indication", indication: "doctor" };
      expect(at(addDays(dueDate, -1))).toMatchObject({
        status: "future",
        dueDate,
        reason,
      });
      expect(at(dueDate)).toMatchObject({ status: "due", dueDate, reason });
    },
  );

  it.each<[DatePrecision, ISODate, object]>([
    ["year", "2024-01-01", { lastPrecision: "year" }],
    ["month", "2024-03-01", { lastPrecision: "month" }],
    ["day", "2024-03-10", {}],
  ])(
    "der Grund nennt die Genauigkeit der Dosis, die den Termin bestimmt, ein Hinweis den ungefähren Termin: %s",
    (precision, lastDate, last) => {
      const at = (birthDate: ISODate) =>
        run(pneumococcalRule, {
          person: person(birthDate),
          vaccinations: [
            shot("2024-03-10", "pneumovax-23", precision),
            // Die letzte Dosis bestimmt ihn nicht.
            shot(
              "2025-03-10",
              "vaxneuvance",
              precision === "day" ? "year" : "day",
            ),
          ],
          today: "2026-12-23",
        });
      const result = at("1960-01-01");
      expect(result.reason).toEqual({ ...after(lastDate, 6), ...last });
      expect(result.notes).toEqual(
        precision === "day" ? undefined : [{ kind: "imprecise" }],
      );
      // Zählt der 60. Geburtstag, ist der Termin genau.
      expect(at("1972-01-01")).toMatchObject({
        dueDate: "2032-01-01",
        reason: { kind: "age" },
      });
      expect(at("1972-01-01")).not.toHaveProperty("notes");
    },
  );

  it.each<[DatePrecision, ISODate]>([
    ["year", "2030-01-01"],
    ["month", "2030-03-01"],
    ["day", "2030-03-10"],
  ])(
    "der Arzt empfiehlt sie: Hängt der Termin an einer ungenauen Dosis, sagt das ein Hinweis: %s",
    (precision, dueDate) => {
      const result = run(pneumococcalRule, {
        person: person("1981-06-01", { chronicIllness: true }),
        vaccinations: [
          shot("2024-03-10", "pneumovax-23", precision),
          // Die letzte Dosis bestimmt ihn nicht.
          shot(
            "2025-03-10",
            "vaxneuvance",
            precision === "day" ? "year" : "day",
          ),
        ],
        decision: "doctor_recommends",
        today: "2026-12-23",
      });
      expect(result).toMatchObject({
        dueDate,
        reason: { kind: "indication", indication: "doctor" },
      });
      expect(result.notes).toEqual(
        precision === "day" ? undefined : [{ kind: "imprecise" }],
      );
    },
  );

  it("enden zwei Abstände am selben Tag, nennt die Begründung die spätere Dosis", () => {
    const doses = [ppsv23("2020-03-01"), pcv15("2025-03-01")];
    for (const vaccinations of [doses, doses.toReversed()])
      expect(
        run(pneumococcalRule, {
          person: person("1960-01-01"),
          vaccinations,
          today: "2025-12-01",
        }),
      ).toMatchObject({
        dueDate: "2026-03-01",
        reason: after("2025-03-01", 1),
      });
  });

  it("„2024“ kam nach dem 1. Januar 2024 und ist deshalb die letzte Dosis", () => {
    const doses = [
      ppsv23("2024-01-01"),
      shot("2024-01-01", "pneumovax-23", "year"),
    ];
    for (const vaccinations of [doses, doses.toReversed()]) {
      const result = run(pneumococcalRule, {
        person: person("1960-01-01"),
        vaccinations,
        today: "2026-12-23",
      });
      expect(result.reason).toEqual({
        ...after("2024-01-01", 6),
        lastPrecision: "year",
      });
      expect(result.notes).toEqual([{ kind: "imprecise" }]);
    }
  });

  describe("ein Hinweis bittet um den Impfstoff, wenn er fehlt und der Eintrag den Termin bestimmt", () => {
    const missing = { kind: "pneumococcal_product" };
    const free = (date: ISODate) => freeShot(date, ["pneumococcal"]);
    const notes = (
      vaccinations: Vaccination[],
      birthDate: ISODate = "1960-01-01",
      decision?: "doctor_recommends",
    ) =>
      run(pneumococcalRule, {
        person: person(birthDate),
        vaccinations,
        decision,
        today: "2026-12-23",
      }).notes ?? [];

    it("ja: mit 60 und wenn die Praxis sie früher empfiehlt", () => {
      expect(notes([free("2022-03-10")])).toEqual([missing]);
      expect(
        notes([free("2022-03-10")], "1981-06-01", "doctor_recommends"),
      ).toEqual([missing]);
      // Nach PCV15 zählt weiter der längere Abstand zum Eintrag davor.
      expect(notes([free("2022-03-10"), pcv15("2024-03-10")])).toEqual([
        missing,
      ]);
    });

    it("steht vor dem Hinweis auf das ungefähre Datum", () => {
      expect(
        notes([
          {
            ...shot("2022-01-01", "pneumovax-23", "year"),
            productId: null,
          },
        ]),
      ).toEqual([missing, { kind: "imprecise" }]);
    });

    it("nein: wenn eine Dosis mit Impfstoff oder der 60. Geburtstag den Termin bestimmt oder PCV20 genügt", () => {
      expect(notes([ppsv23("2022-03-10")])).toEqual([]);
      expect(notes([free("2018-03-10"), ppsv23("2022-03-10")])).toEqual([]);
      expect(notes([free("2022-03-10"), ppsv23("2022-03-10")])).toEqual([]);
      expect(notes([free("2015-03-10")], "1970-01-01")).toEqual([]);
      expect(
        notes([free("2022-03-10"), shot("2024-03-10", "prevenar-20")]),
      ).toEqual([]);
      expect(notes([], "1981-06-01", "doctor_recommends")).toEqual([]);
    });
  });

  it("PCV20 genügt, gleich was davor, danach oder am selben Tag eingetragen ist", () => {
    const pcv20 = shot("2024-03-01", "prevenar-20");
    for (const vaccinations of [
      [ppsv23("2023-03-01"), pcv20],
      [pcv20, ppsv23("2025-03-01")],
      [pcv20, pcv15("2024-03-01")],
      [pcv15("2024-03-01"), pcv20],
    ])
      for (const decision of [undefined, "doctor_recommends"] as const)
        expect(
          run(pneumococcalRule, {
            person: person(decision ? "1981-06-01" : "1960-01-01"),
            vaccinations,
            decision,
            today: "2026-12-23",
          }),
        ).toMatchObject({
          status: "protected",
          reason: { kind: "complete" },
        });
  });
});
