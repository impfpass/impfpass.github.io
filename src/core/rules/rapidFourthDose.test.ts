import type { DatePrecision, ISODate, Vaccination } from "@/core/model";
import { person, shot } from "@/test/rules";
import { rapidFourthDose } from "./rapidFourthDose";

const rapid = (doses: Vaccination[], today: ISODate) =>
  rapidFourthDose(doses, {
    person: person("2009-01-10"),
    vaccinations: doses,
    decision: undefined,
    today,
    leadMonths: 6,
    seasonDay: "09-01",
  });

describe("rapidFourthDose", () => {
  it("Schnellschema: 3. Dosis höchstens 2 Monate nach der 1. ergibt 4. Dosis nach 12 Monaten (Epid Bull 27/2026, S. 62, Tab. 6)", () => {
    const twinrix = [
      shot("2026-01-01", "twinrix"),
      shot("2026-01-08", "twinrix"),
      shot("2026-01-22", "twinrix"),
    ];
    expect(rapid(twinrix, "2026-11-27")).toEqual({
      status: "soon",
      dueDate: "2027-01-01",
      latestDate: null,
      dose: { number: 4, of: 4 },
      timing: "follow_up",
    });
    const engerix = [
      shot("2026-01-01", "engerix-b"),
      shot("2026-02-01", "engerix-b"),
      shot("2026-03-01", "engerix-b"),
    ];
    expect(rapid(engerix, "2027-01-02")?.status).toBe("due");
    const standard = [
      shot("2026-01-01", "twinrix"),
      shot("2026-02-01", "twinrix"),
      shot("2026-07-01", "twinrix"),
    ];
    expect(rapid(standard, "2026-11-27")).toBeNull();
    expect(rapid(twinrix.slice(0, 2), "2026-11-27")).toBeNull();
  });
});

describe("Schnellschema und ungenaue Daten", () => {
  it("Schnellschema: 3. Dosis weniger als 4 Monate nach der 2. ergibt 4. Dosis (Epid Bull 4/2026, S. 40)", () => {
    const late = [
      shot("2026-01-10", "engerix-b"),
      shot("2026-02-10", "engerix-b"),
      shot("2026-03-12", "engerix-b"),
    ];
    expect(rapid(late, "2026-11-27")?.dueDate).toBe("2027-01-10");
    const monthFirst = [
      shot("2026-01-15", "engerix-b", "month"),
      shot("2026-02-20", "engerix-b"),
      shot("2026-03-20", "engerix-b"),
    ];
    expect(rapid(monthFirst, "2026-11-27")?.dueDate).toBe("2027-01-01");
    const fourMonths = [
      shot("2026-01-01", "engerix-b"),
      shot("2026-02-01", "engerix-b"),
      shot("2026-06-01", "engerix-b"),
    ];
    expect(rapid(fourMonths, "2026-11-27")).toBeNull();
  });

  it("kein Schnellschema: 4 Monate nach der 2. genügen, auch wenn die 1. keine 4 Wochen davor war (Epid Bull 4/2026, S. 40)", () => {
    const at = (third: ISODate) =>
      rapid(
        ["2026-01-05", "2026-01-20", third].map((date) =>
          shot(date, "twinrix"),
        ),
        "2026-12-23",
      );
    expect(at("2026-06-01")).toBeNull();
    expect(at("2026-05-20")).toBeNull();
    expect(at("2026-05-19")).toMatchObject({ dueDate: "2027-01-05" });
  });

  it("Schnellschema: bei nur bekanntem Jahr ist der Abstand offen, kein Schnellschema", () => {
    const years = [
      shot("2019-01-01", "twinrix", "year"),
      shot("2019-02-01", "twinrix", "year"),
      shot("2019-07-01", "twinrix", "year"),
    ];
    expect(rapid(years, "2026-11-27")).toBeNull();
  });

  describe("von der 1. Dosis ist nur das Jahr bekannt: Kann sie 4 Monate nach der 3. gewesen sein? (Epid Bull 4/2026, S. 40)", () => {
    const at = (
      year: number,
      exact: [ISODate, ISODate],
      today: ISODate,
      enteredOn: ISODate,
    ) => {
      const saved = `${enteredOn}T10:00:00.000Z`;
      const doses = [
        shot(`${year}-01-01`, "infanrix-hexa", "year"),
        ...exact.map((date) => shot(date, "infanrix-hexa")),
      ];
      return rapid(
        doses.map((v) => ({ ...v, createdAt: saved, updatedAt: saved })),
        today,
      );
    };

    it.each<[string, number, [ISODate, ISODate]]>([
      ["im Herbst", 2009, ["2009-03-15", "2009-05-15"]],
      ["gerade noch am 31.12.", 2009, ["2009-07-01", "2009-08-31"]],
    ])("ja, %s: kein Schnellschema", (_name, year, exact) => {
      expect(at(year, exact, "2027-06-01", "2020-05-01")).toBeNull();
    });

    it.each<[string, number, [ISODate, ISODate], ISODate, ISODate]>([
      [
        "sie war im Jahr davor",
        2008,
        ["2009-03-15", "2009-05-15"],
        "2027-06-01",
        "2020-05-01",
      ],
      [
        "das Jahr reicht nicht",
        2009,
        ["2009-10-15", "2009-11-15"],
        "2027-06-01",
        "2020-05-01",
      ],
      [
        "um einen Tag zu knapp",
        2009,
        ["2009-07-01", "2009-09-01"],
        "2027-06-01",
        "2020-05-01",
      ],
      [
        "das Jahr ist noch nicht so weit",
        2026,
        ["2026-01-10", "2026-02-10"],
        "2026-04-01",
        "2026-04-01",
      ],
      [
        "beim Eintragen war es noch nicht so weit",
        2026,
        ["2026-01-10", "2026-02-10"],
        "2026-12-01",
        "2026-03-01",
      ],
    ])(
      "nein, %s: 4. Dosis 12 Monate nach der 1.",
      (_name, year, exact, today, enteredOn) => {
        expect(at(year, exact, today, enteredOn)).toMatchObject({
          dueDate: `${year + 1}-01-01`,
          dose: { number: 4, of: 4 },
        });
      },
    );
  });

  describe("die 2. oder 3. Dosis ist ungenau: Kann der lange Abstand vor der letzten gepasst haben? (Epid Bull 4/2026, S. 40)", () => {
    const at = (
      entries: [ISODate, DatePrecision?][],
      enteredOn: ISODate,
      today: ISODate = "2027-06-01",
    ) => {
      const saved = `${enteredOn}T10:00:00.000Z`;
      return rapid(
        entries.map(([date, precision]) => ({
          ...shot(date, "engerix-b", precision),
          createdAt: saved,
          updatedAt: saved,
        })),
        today,
      );
    };
    // „2026“ steht in der Liste vor dem Januar, war aber die 2. oder 3. Dosis.
    const second = (exact: ISODate): [ISODate, DatePrecision?][] => [
      ["2025-11-20"],
      ["2026-01-01", "year"],
      [exact],
    ];
    const third: [ISODate, DatePrecision?][] = [
      ["2025-11-01"],
      ["2025-12-15"],
      ["2026-01-01", "year"],
    ];

    it.each<[string, [ISODate, DatePrecision?][], ISODate]>([
      [
        "„2026“ als 2. von drei, am 09.05. eingetragen",
        second("2026-01-10"),
        "2026-05-09",
      ],
      ["„2026“ als 3. von drei, am 14.04. eingetragen", third, "2026-04-14"],
    ])(
      "nein, %s: 4. Dosis 12 Monate nach der 1.",
      (_name, entries, enteredOn) => {
        expect(at(entries, enteredOn)).toMatchObject({
          dueDate: `2026-11-${entries[0][0].slice(-2)}`,
          dose: { number: 4, of: 4 },
        });
      },
    );

    it.each<[string, [ISODate, DatePrecision?][], ISODate]>([
      [
        "„2026“ als 2. von drei, am 10.05. eingetragen",
        second("2026-01-10"),
        "2026-05-10",
      ],
      ["„2026“ als 3. von drei, am 15.04. eingetragen", third, "2026-04-15"],
      [
        "„Juni“ kann 4 Monate nach dem 20. Februar gewesen sein",
        [["2026-01-10"], ["2026-02-20"], ["2026-06-01", "month"]],
        "2026-11-27",
      ],
    ])("ja, %s: kein Schnellschema", (_name, entries, enteredOn) => {
      expect(at(entries, enteredOn)).toBeNull();
    });

    it("sind alle drei nur mit dem Jahr bekannt, zählt der Tag des Eintragens", () => {
      const years: [ISODate, DatePrecision?][] = [1, 2, 3].map(() => [
        "2026-01-01",
        "year",
      ]);
      // 4 Wochen und 4 Monate nach dem 1. Januar
      expect(at(years, "2026-05-28")).toMatchObject({ dueDate: "2027-01-01" });
      expect(at(years, "2026-05-29")).toBeNull();
    });

    it("liegen die beiden genauen keine 4 Wochen auseinander, war es ein Schnellschema (Epid Bull 27/2026, S. 62, Tab. 6)", () => {
      for (const exact of ["2025-12-31", "2026-01-04"])
        expect(
          at([["2025-12-24"], ["2026-01-01", "year"], [exact]], "2027-01-01"),
        ).toMatchObject({ dueDate: "2026-12-24" });
    });
  });

  describe("liegen die 2. und 3. Dosis keine 4 Wochen auseinander, war die Dosis „2009“ die erste (Epid Bull 27/2026, S. 62, Tab. 6: 0, 7, 21 Tage)", () => {
    const at = (third: ISODate, precision: DatePrecision = "day") =>
      rapid(
        [
          shot("2009-01-01", "twinrix", "year"),
          shot("2009-03-15", "twinrix"),
          shot(third, "twinrix", precision),
        ],
        "2027-06-01",
      );

    it("27 Tage: 4. Dosis 12 Monate nach der 1.", () => {
      expect(at("2009-04-11")).toMatchObject({
        dueDate: "2010-01-01",
        dose: { number: 4, of: 4 },
      });
    });

    it("28 Tage: kein Schnellschema", () => {
      expect(at("2009-04-12")).toBeNull();
    });

    it("nur „April 2009“ kann 28 Tage später gewesen sein: kein Schnellschema", () => {
      expect(at("2009-04-01", "month")).toBeNull();
    });

    it("„März 2009“ kann auch 28 Tage nach der genauen Dosis gewesen sein: 02.03. ja, 04.03. nein", () => {
      const after = (exact: ISODate) =>
        rapid(
          [
            shot("2009-01-01", "twinrix", "year"),
            shot("2009-03-01", "twinrix", "month"),
            shot(exact, "twinrix"),
          ],
          "2027-06-01",
        );
      expect(after("2009-03-02")).toBeNull();
      expect(after("2009-03-04")).toMatchObject({ dueDate: "2010-01-01" });
    });
  });
});
