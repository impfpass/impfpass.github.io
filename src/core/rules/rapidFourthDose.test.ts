import type { ISODate, Vaccination } from "@/core/model";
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
});
