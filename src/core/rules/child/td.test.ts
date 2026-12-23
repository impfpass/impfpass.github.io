import { describe, expect, it } from "vitest";
import type { ISODate, Vaccination } from "@/core/model";
import { freeShot, person, run, shot } from "@/test/rules";
import { childTdRule } from "./td";

const kid = person("2027-01-14");

const hexa = (...dates: ISODate[]) =>
  dates.map((date) => shot(date, "infanrix-hexa"));
const repevax = (...dates: ISODate[]) =>
  dates.map((date) => shot(date, "repevax"));

/** Grundimmunisierung nach Plan, vollständig am 14.12.2027. */
const primary = () => hexa("2027-03-14", "2027-05-14", "2027-12-14");

const td = (vaccinations: Vaccination[], today: ISODate, who = kid) =>
  run(childTdRule, { person: who, vaccinations, today });

type Row = [boosters: ISODate[], today: ISODate, expected: object];

describe("childTdRule: Grundimmunisierung (S. 8 Tab. 1A, S. 64 bis 67)", () => {
  it("heißt wie die Regel für Erwachsene", () => {
    expect(childTdRule).toMatchObject({
      id: "td",
      diseases: ["tetanus", "diphtheria"],
    });
  });

  it.each([
    ["2027-02-13", "future"],
    ["2027-02-14", "soon"],
    ["2027-03-13", "soon"],
    ["2027-03-14", "due"],
    ["2027-04-13", "due"],
    ["2027-04-14", "overdue"],
  ])(
    "1. Dosis mit 2 Monaten (S. 8 Tab. 1A): heute %s → %s",
    (today, status) => {
      expect(td([], today)).toMatchObject({
        status,
        dueDate: "2027-03-14",
        latestDate: null,
        overdueFrom: "2027-04-14",
        dose: { number: 1, of: 3 },
        timing: "normal",
        reason: {
          kind: "schedule",
          ages: [2, 4, 11],
          given: 0,
          preterm: false,
        },
        source: { page: 8, section: "Tab. 1A" },
      });
    },
  );

  it("unklar, wenn vor der letzten Dosis keine 6 Monate lagen (S. 40)", () => {
    const doses = hexa("2027-03-14", "2027-05-14", "2027-07-14");
    expect(td(doses, "2027-08-01")).toMatchObject({
      status: "discuss",
      dueDate: null,
      reason: {
        kind: "discuss",
        topic: "unclear",
        cause: { kind: "last_gap", months: 6 },
        answerFor: doses[2].id,
      },
      source: { page: 40 },
    });
  });

  it("die Antwort „Keine weitere Dosis nötig“ führt zu den Auffrischungen (S. 8 Tab. 1B)", () => {
    const [first, second, third] = hexa(
      "2027-03-14",
      "2027-05-14",
      "2027-07-14",
    );
    const answered = { ...third, practice: { td: "complete" as const } };
    expect(td([first, second, answered], "2027-08-01")).toMatchObject({
      status: "protected",
      dueDate: "2032-01-14",
    });
  });

  it("beginnt „2032“ erst mit dem 5. Geburtstag, genügen 5 Monate vor der 3. Dosis (S. 66)", () => {
    const doses = (third: ISODate) => [
      shot("2032-01-01", "repevax", "year"),
      ...repevax("2032-12-07", third),
    ];
    const at = (third: ISODate) =>
      td(doses(third), "2033-06-01", person("2027-08-23"));
    expect(at("2033-05-08").status).toBe("protected");
    expect(at("2033-05-07").status).toBe("protected");
    expect(at("2033-05-06")).toMatchObject({
      status: "discuss",
      reason: { cause: { kind: "last_gap" } },
    });
  });

  it("eine Auffrischung ändert nichts daran, dass die Serie mit der 3. Dosis vollständig war (S. 8 Tab. 1B, S. 66)", () => {
    // Ab dem 5. Geburtstag: nach der 2. Auffrischung sind es 10 Jahre statt 5.
    for (const first of [
      shot("2032-01-01", "repevax", "year"),
      ...repevax("2032-08-23"),
    ]) {
      const at = (...boosters: ISODate[]) =>
        td(
          [first, ...repevax("2032-12-07", "2033-05-08", ...boosters)],
          "2043-06-01",
          person("2027-08-23"),
        );
      expect(at("2038-05-08", "2043-05-07").dueDate).toBe("2048-05-07");
      expect(at("2038-05-08", "2043-05-08")).toMatchObject({
        status: "protected",
        dueDate: "2053-05-08",
        reason: { kind: "booster", intervalYears: 10 },
      });
    }
    // Ab dem 1. Geburtstag: Die 2. Auffrischung hat Zeit bis zum 17. Geburtstag.
    for (const first of [
      shot("2029-02-01", "infanrix-hexa", "month"),
      ...hexa("2029-02-28"),
    ])
      expect(
        td(
          [
            first,
            ...hexa("2029-03-28", "2029-09-28"),
            ...repevax("2033-02-28"),
          ],
          "2033-03-01",
          person("2028-02-28"),
        ),
      ).toMatchObject({
        status: "protected",
        dueDate: "2038-02-28",
        overdueFrom: "2045-02-28",
        reason: { kind: "booster_age", from: 9, to: 16 },
      });
  });

  it("drei Einträge „2027“ sind eine vollständige Serie (S. 61)", () => {
    const doses = ["2027-01-01", "2027-01-01", "2027-01-01"].map((date) =>
      shot(date, "infanrix-hexa", "year"),
    );
    expect(td(doses, "2028-02-01")).toMatchObject({
      status: "protected",
      dueDate: "2032-01-14",
      notes: [{ kind: "imprecise" }],
    });
  });
});

describe("childTdRule: Auffrischungen nach Abschluss vor dem 5. Geburtstag (S. 8 Tab. 1B, S. 65 Text zu Tab. 11B)", () => {
  const first = {
    dueDate: "2032-01-14",
    overdueFrom: "2034-01-14",
    recommendedUntilAge: 7,
    latestDate: null,
    dose: null,
    timing: "normal",
    reason: { kind: "booster_age", from: 5, to: 6 },
    source: { page: 8, section: "Tab. 1B" },
  };

  it.each([
    ["2031-07-13", "protected"],
    ["2031-07-14", "soon"],
    ["2032-01-13", "soon"],
    ["2032-01-14", "due"],
    ["2034-01-13", "due"],
    ["2034-01-14", "overdue"],
    // Fehlt sie, bleibt sie auch nach dem 9. Geburtstag überfällig.
    ["2036-01-14", "overdue"],
    ["2036-06-01", "overdue"],
  ])("1. Auffrischung mit 5 bis 6 Jahren: heute %s → %s", (today, status) => {
    expect(td(primary(), today)).toMatchObject({ ...first, status });
  });

  it("frühestens 2 Jahre nach dem Abschluss, überfällig 1 Jahr später", () => {
    const late = hexa("2030-10-01", "2030-12-01", "2031-06-01");
    const at = (today: ISODate) => td(late, today);
    expect(at("2033-05-31")).toMatchObject({
      status: "soon",
      dueDate: "2033-06-01",
      overdueFrom: "2034-06-01",
      reason: { kind: "booster_age", from: 5, to: 6 },
    });
    expect(at("2033-06-01").status).toBe("due");
    expect(at("2034-05-31").status).toBe("due");
    expect(at("2034-06-01").status).toBe("overdue");
    expect(at("2033-06-01")).not.toHaveProperty("recommendedUntilAge");
  });

  it.each<Row>([
    // zu früh nach dem Abschluss: weiter die 1., gerechnet ab der letzten Dosis
    [
      ["2033-05-31"],
      "2033-06-15",
      {
        dueDate: "2035-05-31",
        overdueFrom: "2036-05-31",
        reason: { kind: "booster_age", from: 5, to: 6 },
      },
    ],
    [
      ["2033-06-01"],
      "2033-06-15",
      {
        dueDate: "2038-06-01",
        overdueFrom: "2044-01-14",
        reason: { kind: "booster_age", from: 9, to: 16 },
      },
    ],
  ])(
    "sie zählt ab 2 Jahren nach dem Abschluss am 01.06.2031: %j, heute %s → %j",
    (boosters, today, expected) => {
      expect(
        td(
          [
            ...hexa("2030-10-01", "2030-12-01", "2031-06-01"),
            ...repevax(...boosters),
          ],
          today,
        ),
      ).toMatchObject(expected);
    },
  );

  it.each<Row>([
    [
      ["2030-06-01"],
      "2030-07-01",
      { ...first, status: "protected", dueDate: "2032-06-01" },
    ],
    [
      ["2031-01-13"],
      "2031-02-01",
      { ...first, status: "protected", dueDate: "2033-01-13" },
    ],
    [
      ["2031-01-14"],
      "2031-02-01",
      {
        status: "protected",
        dueDate: "2036-01-14",
        overdueFrom: "2044-01-14",
        recommendedUntilAge: 17,
        reason: { kind: "booster_age", from: 9, to: 16 },
      },
    ],
  ])(
    "sie zählt ab dem 4. Geburtstag (S. 70): %j, heute %s → %j",
    (boosters, today, expected) => {
      expect(td([...primary(), ...repevax(...boosters)], today)).toMatchObject(
        expected,
      );
    },
  );

  it.each([
    ["2036-08-09", "protected"],
    ["2036-08-10", "soon"],
    ["2037-02-09", "soon"],
    ["2037-02-10", "due"],
    ["2044-01-13", "due"],
    ["2044-01-14", "overdue"],
  ])(
    "2. Auffrischung ab 9 Jahren und 5 Jahre nach der 1.: heute %s → %s",
    (today, status) => {
      expect(td([...primary(), ...repevax("2032-02-10")], today)).toMatchObject(
        {
          status,
          dueDate: "2037-02-10",
          overdueFrom: "2044-01-14",
          recommendedUntilAge: 17,
          latestDate: null,
          dose: null,
          timing: "normal",
          reason: { kind: "booster_age", from: 9, to: 16 },
          source: { page: 8, section: "Tab. 1B" },
        },
      );
    },
  );

  const everyTenYears = (lastDate: ISODate, dueDate: ISODate) => ({
    status: "protected",
    dueDate,
    reason: { kind: "booster", lastDate, intervalYears: 10 },
  });
  const second = (dueDate: ISODate) => ({
    status: "protected",
    dueDate,
    overdueFrom: "2044-01-14",
    reason: { kind: "booster_age", from: 9, to: 16 },
  });

  it.each<Row>([
    [["2036-01-13"], "2036-06-01", second("2041-01-13")],
    [["2036-01-14"], "2036-06-01", everyTenYears("2036-01-14", "2046-01-14")],
    [["2036-03-01"], "2036-06-01", everyTenYears("2036-03-01", "2046-03-01")],
  ])(
    "fehlt die 1., gilt eine Dosis ab dem 9. Geburtstag als 2.: %j, heute %s → %j",
    (boosters, today, expected) => {
      const result = td([...primary(), ...repevax(...boosters)], today);
      expect(result).toMatchObject(expected);
    },
  );

  it("nach der 2. geht es alle 10 Jahre weiter, ohne „empfohlen bis“", () => {
    expect(
      td([...primary(), ...repevax("2036-03-01")], "2036-06-01"),
    ).not.toHaveProperty("recommendedUntilAge");
  });

  it.each<Row>([
    [["2034-06-01", "2036-05-31"], "2036-07-01", second("2041-05-31")],
    [
      ["2034-06-01", "2036-06-01"],
      "2036-07-01",
      everyTenYears("2036-06-01", "2046-06-01"),
    ],
    [["2033-06-01", "2036-01-13"], "2036-07-01", second("2041-01-13")],
    [
      ["2033-06-01", "2036-01-14"],
      "2036-07-01",
      everyTenYears("2036-01-14", "2046-01-14"),
    ],
  ])(
    "die 2. zählt ab dem 9. Geburtstag und 2 Jahre nach der 1.: %j, heute %s → %j",
    (boosters, today, expected) => {
      expect(td([...primary(), ...repevax(...boosters)], today)).toMatchObject(
        expected,
      );
    },
  );
});

describe("childTdRule: Auffrischungen nach Abschluss ab dem 5. Geburtstag (S. 66 Tab. 11C, S. 67 Tab. 11D)", () => {
  const late = () => hexa("2033-09-01", "2033-10-01", "2034-05-01");

  it.each([
    [
      "2032-01-13",
      {
        dueDate: "2034-01-13",
        overdueFrom: "2035-01-13",
        reason: { kind: "booster_age", from: 5, to: 6 },
      },
    ],
    [
      "2032-01-14",
      {
        dueDate: "2037-01-14",
        overdueFrom: "2042-01-14",
        reason: { kind: "booster_range", lastDate: "2032-01-14" },
      },
    ],
  ])(
    "der 5. Geburtstag entscheidet über die Zeile: Abschluss am %s → %j",
    (closing, expected) => {
      expect(
        td(hexa("2031-05-01", "2031-07-01", closing), "2032-02-01"),
      ).toMatchObject({ status: "protected", ...expected });
    },
  );

  it.each([
    ["2038-10-31", "protected"],
    ["2038-11-01", "soon"],
    ["2039-04-30", "soon"],
    ["2039-05-01", "due"],
    ["2044-04-30", "due"],
    ["2044-05-01", "overdue"],
  ])("fällig 5, überfällig 10 Jahre danach: heute %s → %s", (today, status) => {
    const result = td(late(), today);
    expect(result).toMatchObject({
      status,
      dueDate: "2039-05-01",
      overdueFrom: "2044-05-01",
      latestDate: null,
      dose: null,
      timing: "normal",
      reason: { kind: "booster_range", lastDate: "2034-05-01" },
      source: { page: 67, section: "Tab. 11D" },
    });
    expect(result).not.toHaveProperty("recommendedUntilAge");
  });

  it("bis zum 11. Geburtstag gilt Tab. 11C (S. 66), danach Tab. 11D (S. 67)", () => {
    expect(td(late(), "2038-01-13").source).toMatchObject({
      page: 66,
      section: "Tab. 11C",
    });
    expect(td(late(), "2038-01-14").source).toMatchObject({
      page: 67,
      section: "Tab. 11D",
    });
  });

  it.each<Row>([
    [
      ["2039-04-30"],
      "2039-06-01",
      {
        dueDate: "2044-04-30",
        reason: { kind: "booster_range", lastDate: "2039-04-30" },
      },
    ],
    [
      ["2039-05-01"],
      "2039-06-01",
      {
        dueDate: "2044-05-01",
        overdueFrom: "2049-05-01",
        reason: { kind: "booster_range", lastDate: "2039-05-01" },
      },
    ],
    [
      ["2039-05-01", "2044-04-30"],
      "2044-06-01",
      {
        dueDate: "2049-04-30",
        reason: { kind: "booster_range", lastDate: "2044-04-30" },
      },
    ],
    [
      ["2039-05-01", "2044-05-01"],
      "2044-06-01",
      {
        dueDate: "2054-05-01",
        reason: { kind: "booster", lastDate: "2044-05-01", intervalYears: 10 },
      },
    ],
  ])(
    "eine Auffrischung zählt 5 Jahre nach der vorigen: %j, heute %s → %j",
    (boosters, today, expected) => {
      expect(td([...late(), ...repevax(...boosters)], today)).toMatchObject({
        status: "protected",
        ...expected,
      });
    },
  );
});

describe("childTdRule: Grundimmunisierung nur mit Jahr eingetragen (S. 8 Tab. 1B, S. 65)", () => {
  const year = () => shot("2027-01-01", "infanrix-hexa", "year");
  const records = {
    "3. Dosis „2027“": () => [...hexa("2027-03-14", "2027-05-14"), year()],
    "dreimal „2027“": () => [year(), year(), year()],
    "3. Dosis am 14.12.2027": primary,
  };

  it.each<Row>([
    [
      ["2031-02-01"],
      "2031-03-01",
      { dueDate: "2036-02-01", overdueFrom: "2044-01-14" },
    ],
    [
      ["2032-02-10"],
      "2032-03-01",
      { dueDate: "2037-02-10", overdueFrom: "2044-01-14" },
    ],
    [["2032-02-10", "2036-06-01"], "2036-07-01", { dueDate: "2046-06-01" }],
  ])(
    "die Auffrischungen rechnen wie beim genauen Datum: %j, heute %s → %j",
    (boosters, today, expected) => {
      for (const series of Object.values(records))
        expect(td([...series(), ...repevax(...boosters)], today)).toMatchObject(
          { status: "protected", ...expected },
        );
    },
  );
});

describe("childTdRule: Die Krankheit mit den wenigsten Dosen entscheidet (S. 16)", () => {
  it("eine reine Tetanus-Impfung ersetzt die Auffrischung nicht", () => {
    const doses = [...primary(), freeShot("2032-03-01", ["tetanus"])];
    expect(td(doses, "2032-04-01")).toMatchObject({
      status: "due",
      dueDate: "2032-01-14",
      overdueFrom: "2034-01-14",
      reason: { kind: "booster_age", from: 5, to: 6 },
    });
  });

  it.each([["tetanus"], ["diphtheria"]] as const)(
    "eine Dosis nur gegen %s hilft der anderen Krankheit in der Grundimmunisierung nicht",
    (disease) => {
      expect(
        td(
          [...hexa("2027-03-14"), freeShot("2027-05-14", [disease])],
          "2027-06-01",
        ),
      ).toMatchObject({
        status: "due",
        dose: { number: 2, of: 3 },
        dueDate: "2027-05-14",
        reason: { kind: "schedule", given: 1 },
      });
    },
  );

  it("ganz ohne Dosis gegen Diphtherie fehlt noch die 1.", () => {
    const tetanus = ["2027-03-14", "2027-05-14", "2027-12-14"].map((date) =>
      freeShot(date, ["tetanus"]),
    );
    expect(td(tetanus, "2028-02-01")).toMatchObject({
      status: "overdue",
      dose: { number: 1, of: 3 },
      dueDate: "2027-03-14",
      reason: { kind: "catch_up", given: 0, total: 3 },
      source: { page: 65, section: "Tab. 11B" },
    });
  });

  it("eine unklare Serie geht der vollständigen vor, auch mit mehr Dosen", () => {
    const extra = freeShot("2027-07-14", ["diphtheria"]);
    expect(td([...primary(), extra], "2028-02-01")).toMatchObject({
      status: "discuss",
      reason: { topic: "unclear", cause: { kind: "last_gap", months: 6 } },
    });
  });

  it.each([
    ["tetanus", "diphtheria"],
    ["diphtheria", "tetanus"],
  ] as const)(
    "bei gleich vielen Dosen geht die unklare Serie vor (S. 40): %s unklar, %s offen",
    (unclearDisease, openDisease) => {
      // Erst nach der Antwort eingetragen, die Praxis kannte sie noch nicht.
      const last = {
        ...freeShot("2027-07-14", [unclearDisease]),
        createdAt: "2027-08-01T10:00:00.000Z",
      };
      const another = {
        ...freeShot("2027-07-20", [openDisease]),
        practice: { td: "another" as const },
      };
      expect(
        td([...hexa("2027-03-14", "2027-05-14"), last, another], "2027-08-01"),
      ).toMatchObject({
        status: "discuss",
        reason: { topic: "unclear", answerFor: last.id },
      });
    },
  );

  describe.each([
    ["tetanus", "diphtheria"],
    ["diphtheria", "tetanus"],
  ] as const)(
    "beide unklar, die letzte Dosis einzeln gegen %s und danach gegen %s: Eine Antwort gilt für beide (S. 16, S. 40)",
    (one, other) => {
      const [first, second] = hexa("2027-03-14", "2027-05-14");
      const lastOf = {
        [one]: freeShot("2027-07-14", [one]),
        [other]: freeShot("2027-07-20", [other]),
      };
      const at = (
        practice: Vaccination["practice"],
        answeredFor: string,
        more: Vaccination[] = [],
        today: ISODate = "2027-08-01",
      ) =>
        td(
          [
            first,
            second,
            ...[lastOf[one], lastOf[other]].map((v) =>
              v.id === answeredFor ? { ...v, practice } : v,
            ),
            ...more,
          ],
          today,
        );

      it.each([one, other])(
        "„Keine weitere Dosis nötig“ an der Dosis gegen %s",
        (disease) => {
          expect(at({ td: "complete" }, lastOf[disease].id)).toMatchObject({
            status: "protected",
            reason: { kind: "booster_age" },
          });
        },
      );

      it.each([one, other])(
        "„Noch eine Dosis nötig“ an der Dosis gegen %s: 6 Monate nach der letzten, dann sind beide vollständig",
        (disease) => {
          const answer = [{ td: "another" }, lastOf[disease].id] as const;
          expect(at(...answer)).toMatchObject({
            dose: { number: 4, of: 4 },
            dueDate: "2028-01-20",
            reason: { kind: "catch_up", given: 3, total: 4 },
          });
          expect(at(...answer, hexa("2028-01-20"), "2028-02-01")).toMatchObject(
            { status: "protected", dueDate: "2032-01-14" },
          );
        },
      );
    },
  );

  it("war nur eine unklar, wartet ihre fehlende Dosis nicht auf die andere (S. 16)", () => {
    const [first, second, third] = hexa(
      "2027-03-14",
      "2027-05-14",
      "2027-07-14",
    );
    const answered = { ...third, practice: { td: "another" as const } };
    // Jahre später: Gegen Diphtherie sind es 4 Dosen mit genug Abstand.
    const diphtheria = freeShot("2029-04-14", ["diphtheria"]);
    expect(
      td([first, second, answered, diphtheria], "2029-05-01"),
    ).toMatchObject({ status: "overdue", dueDate: "2028-01-14" });
  });

  it("eine Antwort macht die andere Krankheit nicht vollständig, wenn ihr Dosen fehlen (S. 16)", () => {
    const tetanus = {
      ...freeShot("2027-07-14", ["tetanus"]),
      practice: { td: "complete" as const },
    };
    expect(
      td([...hexa("2027-03-14", "2027-05-14"), tetanus], "2027-08-01"),
    ).toMatchObject({ dose: { number: 3, of: 3 }, dueDate: "2027-12-14" });
  });

  it("hat die andere mehr Dosen, zählt trotzdem die Dosis, die für beide spät genug kommt (S. 40)", () => {
    const [first, second, third] = hexa(
      "2027-03-14",
      "2027-05-14",
      "2027-07-14",
    );
    // Mit 8 Wochen Abstand zählt sie: gegen Tetanus sind es 4 Dosen.
    const tetanus = freeShot("2027-09-14", ["tetanus"]);
    const answered = { ...third, practice: { td: "another" as const } };
    const doses = [first, second, answered, tetanus];
    expect(td(doses, "2027-10-01")).toMatchObject({
      dose: { number: 4, of: 4 },
      dueDate: "2028-03-14",
      overdueFrom: "2028-04-14",
      status: "future",
    });
    expect(td([...doses, ...hexa("2028-03-14")], "2028-04-01")).toMatchObject({
      status: "protected",
      dueDate: "2032-01-14",
    });
  });

  describe.each([
    ["tetanus", "2027-08-01"],
    ["diphtheria", "2027-08-01"],
    // Mit 8 Wochen Abstand zählt sie, dann sind es 4 und 3 Dosen.
    ["tetanus", "2027-09-14"],
    ["diphtheria", "2027-09-14"],
  ] as const)(
    "beide unklar, danach noch eine Dosis nur gegen %s am %s (S. 40)",
    (disease, date) => {
      const [first, second, third] = hexa(
        "2027-03-14",
        "2027-05-14",
        "2027-07-14",
      );
      const single = freeShot(date, [disease]);
      const at = (practice?: Vaccination["practice"]) =>
        td([first, second, { ...third, practice }, single], "2027-10-01");

      it("die Frage gehört zur Dosis gegen beide", () => {
        expect(at()).toMatchObject({
          status: "discuss",
          reason: { topic: "unclear", answerFor: third.id },
        });
      });

      it("nach „Keine weitere Dosis nötig“ kommt sie nicht noch einmal", () => {
        expect(at({ td: "complete" })).toMatchObject({
          status: "protected",
          dueDate: "2032-01-14",
          reason: { kind: "booster_age" },
        });
      });

      it("nach „Noch eine Dosis nötig“ auch nicht", () => {
        expect(at({ td: "another" })).toMatchObject({
          dose: { number: 4, of: 4 },
          reason: { kind: "catch_up", given: 3, total: 4 },
        });
      });
    },
  );

  it("nach „Noch eine Dosis nötig“ rechnet der Termin von der letzten Dosis gegen eine der beiden", () => {
    const [first, second, third] = hexa(
      "2027-03-14",
      "2027-05-14",
      "2027-07-14",
    );
    const answered = { ...third, practice: { td: "another" as const } };
    const tetanus = freeShot("2027-08-01", ["tetanus"]);
    expect(td([first, second, answered, tetanus], "2027-10-01")).toMatchObject({
      dueDate: "2028-02-01",
    });
    // Eine Dosis an diesem Tag schließt beide ab.
    expect(
      td(
        [first, second, answered, tetanus, ...hexa("2028-02-01")],
        "2028-03-01",
      ),
    ).toMatchObject({ status: "protected", dueDate: "2032-01-14" });
  });

  it("bei Gleichstand gilt der spätere Termin", () => {
    // Beide eine zählende Dosis, die gegen Tetanus sechs Tage später
    expect(
      td(
        [
          freeShot("2027-04-14", ["diphtheria"]),
          freeShot("2027-04-20", ["tetanus"]),
        ],
        "2027-05-01",
      ),
    ).toMatchObject({ dose: { number: 2 }, dueDate: "2027-06-20" });
    // Beide ohne Auffrischung, die letzte Tetanus-Impfung zählt nicht
    expect(
      td([...primary(), freeShot("2030-06-01", ["tetanus"])], "2030-07-01"),
    ).toMatchObject({ status: "protected", dueDate: "2032-06-01" });
  });
});
