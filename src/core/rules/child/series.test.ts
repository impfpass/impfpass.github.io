import { describe, expect, it } from "vitest";
import { addDays, addMonths } from "@/core/dates";
import type {
  DatePrecision,
  ISODate,
  PracticeAnswer,
  Vaccination,
} from "@/core/model";
import { freeShot, person, run, shot } from "@/test/rules";
import { eb4 } from "../recommendations/eb4";
import type { Note, Rule, RuleContext } from "../types";
import { childDoses } from "./doses";
import { childHibRule } from "./hib";
import { childMeningococcalBRule } from "./meningococcalB";
import { childPneumococcalRule } from "./pneumococcal";
import { childPolioRule } from "./polio";
import {
  maybePreterm,
  openPrimary,
  PRIMARY_PLAN,
  primaryNotes,
  primaryResult,
  primarySeries,
  type PrimaryOptions,
} from "./series";
import { complete } from "./status";

const kid = person("2027-01-14");
const pretermKid = person("2027-01-14", { preterm: true });
const POLIO: PrimaryOptions = { id: "polio" };

const ipv = (date: ISODate, precision?: DatePrecision) =>
  shot(date, "ipv-merieux", precision);

/** Eintrag, bei dem nur das Jahr bekannt ist. */
const year = (y: string) => ipv(`${y}-01-01`, "year");

const answered = (
  date: ISODate,
  practice: Record<string, PracticeAnswer>,
): Vaccination => ({ ...ipv(date), practice });

/** Ein Datum steht für eine taggenaue Dosis. */
type Entry = ISODate | Vaccination;

function setup(entries: Entry[], today: ISODate, who = kid) {
  const vaccinations = entries.map((e) => (typeof e === "string" ? ipv(e) : e));
  const ctx: RuleContext = {
    person: who,
    vaccinations,
    decision: undefined,
    today,
    leadMonths: 6,
    seasonDay: "09-01",
  };
  return { ctx, doses: childDoses(ctx, "polio"), vaccinations };
}

function series(
  entries: Entry[],
  today: ISODate,
  who = kid,
  opts: PrimaryOptions = POLIO,
) {
  const { ctx, doses } = setup(entries, today, who);
  return primarySeries(doses, ctx, opts);
}

const open = (
  number: number,
  of: number,
  due: ISODate,
  overdueFrom: ISODate,
) => ({ state: "open", number, of, due, overdueFrom });

const closedOn = (date: ISODate) => ({
  state: "complete",
  closing: { v: { date } },
});

const lastGap = (months: number) => ({
  state: "unclear",
  cause: { kind: "last_gap", months },
});

type Row = [doses: ISODate[], today: ISODate, expected: object];

describe("Beginn unter 12 Monaten (S. 8 Tab. 1A, S. 64 Tab. 11A)", () => {
  it.each<Row>([
    [[], "2027-03-13", open(1, 3, "2027-03-14", "2027-04-14")],
    [["2027-03-14"], "2027-03-20", open(2, 3, "2027-05-14", "2027-06-14")],
    [["2027-04-20"], "2027-04-25", open(2, 3, "2027-06-20", "2027-07-20")],
    [
      ["2027-03-14", "2027-05-14"],
      "2027-05-20",
      open(3, 3, "2027-12-14", "2028-01-14"),
    ],
    [
      ["2027-04-20", "2027-06-20"],
      "2027-06-25",
      open(3, 3, "2027-12-20", "2028-01-20"),
    ],
  ])("Termine: %j, heute %s → %j", (doses, today, expected) => {
    expect(series(doses, today)).toMatchObject({
      ...expected,
      given: doses.length,
      notCounted: 0,
      preterm: false,
      start: "infant",
    });
  });

  it.each<Row>([
    [
      ["2027-03-14", "2027-05-09"],
      "2027-05-10",
      { given: 2, notCounted: 0, ...open(3, 3, "2027-12-14", "2028-01-14") },
    ],
    [
      ["2027-03-14", "2027-05-08"],
      "2027-05-10",
      { given: 1, notCounted: 1, ...open(2, 3, "2027-07-08", "2027-08-08") },
    ],
  ])(
    "eine Dosis zählt ab 8 Wochen Abstand (S. 61): %j, heute %s → %j",
    (doses, today, expected) => {
      expect(series(doses, today)).toMatchObject(expected);
    },
  );

  it.each<Row>([
    [
      ["2027-03-14", "2027-05-14", "2027-11-14"],
      "2027-11-20",
      closedOn("2027-11-14"),
    ],
    [["2027-03-14", "2027-05-14", "2027-11-13"], "2027-11-20", lastGap(6)],
    [["2027-03-14", "2027-05-14", "2027-07-14"], "2027-07-20", lastGap(6)],
    [
      ["2027-03-14", "2027-05-14", "2027-07-14", "2027-12-14"],
      "2027-12-20",
      lastGap(6),
    ],
    [
      ["2027-03-14", "2027-05-14", "2027-07-14", "2028-01-14"],
      "2028-01-20",
      closedOn("2028-01-14"),
    ],
  ])(
    "die 3. Dosis schließt mit 6 Monaten Abstand ab (S. 40): %j, heute %s → %j",
    (doses, today, expected) => {
      expect(series(doses, today)).toMatchObject(expected);
    },
  );

  it("der lange Abstand gilt auch zu einer Dosis, die nicht zählt (S. 40)", () => {
    // 2027-06-10 kam 27 Tage nach der 2. Dosis.
    expect(
      series(
        ["2027-03-14", "2027-05-14", "2027-06-10", "2027-12-09"],
        "2027-12-20",
      ),
    ).toMatchObject({ ...lastGap(6), given: 3, notCounted: 1 });
    expect(
      series(
        ["2027-03-14", "2027-05-14", "2027-06-10", "2027-12-10"],
        "2027-12-20",
      ),
    ).toMatchObject({ ...closedOn("2027-12-10"), given: 3, notCounted: 1 });
  });

  it("der nächste Termin rechnet auch von einer Dosis, die nicht zählt (S. 64)", () => {
    expect(
      series(["2027-03-14", "2027-05-14", "2027-06-20"], "2027-06-25"),
    ).toMatchObject({
      given: 2,
      notCounted: 1,
      ...open(3, 3, "2027-12-20", "2028-01-20"),
    });
  });

  it("unklar gehört zur letzten eingetragenen Dosis, auch wenn sie nicht zählt (S. 40)", () => {
    for (const last of ["2027-12-14", "2027-08-01"]) {
      const { ctx, doses, vaccinations } = setup(
        ["2027-03-14", "2027-05-14", "2027-07-14", last],
        "2027-12-20",
      );
      expect(primarySeries(doses, ctx, POLIO)).toMatchObject({
        ...lastGap(6),
        answerFor: vaccinations[3].id,
      });
    }
  });

  it("älteres Schema mit 2, 3, 4 und 11 Monaten ist vollständig (Epid. Bull. 26/2020)", () => {
    expect(
      series(
        ["2027-03-14", "2027-04-14", "2027-05-14", "2027-12-14"],
        "2027-12-20",
      ),
    ).toMatchObject({ ...closedOn("2027-12-14"), given: 3, notCounted: 1 });
  });

  it("vollständig bleibt vollständig, auch nach einer weiteren Dosis (S. 62)", () => {
    expect(
      series(
        ["2027-03-14", "2027-05-14", "2027-11-14", "2027-12-01"],
        "2027-12-20",
      ),
    ).toMatchObject({ ...closedOn("2027-11-14"), given: 3, notCounted: 0 });
  });

  it("Geburt am 31.: Termin und Ende des Zeitraums am Monatsende (S. 8)", () => {
    expect(series([], "2028-01-10", person("2027-12-31"))).toMatchObject(
      open(1, 3, "2028-02-29", "2028-03-31"),
    );
  });
});

describe("Beginn mit 12 Monaten bis 4 Jahren (S. 65 Tab. 11B)", () => {
  it.each<Row>([
    [[], "2028-06-01", open(1, 3, "2027-03-14", "2027-04-14")],
    [["2028-03-01"], "2028-03-05", open(2, 3, "2028-05-01", "2028-06-01")],
    [["2030-03-01"], "2030-03-05", open(2, 3, "2030-05-01", "2030-08-01")],
    [
      ["2028-03-01", "2028-05-01"],
      "2028-05-05",
      open(3, 3, "2028-11-01", "2028-12-01"),
    ],
  ])("Termine: %j, heute %s → %j", (doses, today, expected) => {
    expect(series(doses, today)).toMatchObject({
      ...expected,
      given: doses.length,
      start: "toddler",
    });
  });

  it.each<Row>([
    [
      ["2028-03-01", "2028-03-29"],
      "2028-04-01",
      { given: 2, notCounted: 0, ...open(3, 3, "2028-09-29", "2028-10-29") },
    ],
    [
      ["2028-03-01", "2028-03-28"],
      "2028-04-01",
      { given: 1, notCounted: 1, ...open(2, 3, "2028-05-28", "2028-06-28") },
    ],
  ])(
    "eine Dosis zählt ab 4 Wochen Abstand (S. 61): %j, heute %s → %j",
    (doses, today, expected) => {
      expect(series(doses, today)).toMatchObject(expected);
    },
  );

  it.each<Row>([
    [["2028-03-01", "2028-05-01", "2028-10-31"], "2028-11-05", lastGap(6)],
    [
      ["2028-03-01", "2028-05-01", "2028-11-01"],
      "2028-11-05",
      closedOn("2028-11-01"),
    ],
  ])(
    "die 3. Dosis schließt mit 6 Monaten Abstand ab: %j, heute %s → %j",
    (doses, today, expected) => {
      expect(series(doses, today)).toMatchObject(expected);
    },
  );
});

describe("Welche Zeile gilt (S. 61, S. 63)", () => {
  it.each<[ISODate, string, object]>([
    ["2028-01-13", "infant", open(2, 3, "2028-03-13", "2028-04-13")],
    ["2028-01-14", "toddler", open(2, 3, "2028-03-14", "2028-04-14")],
    ["2032-01-13", "toddler", open(2, 3, "2032-03-13", "2032-06-13")],
    ["2032-01-14", "older", open(2, 3, "2032-02-14", "2032-05-14")],
  ])("Alter bei der 1. Dosis: %s → %s", (first, start, expected) => {
    // Auch Jahre später gilt noch das Alter zu Beginn.
    for (const today of [first, "2036-06-01"]) {
      expect(series([first], today)).toMatchObject({ start, ...expected });
    }
  });

  it.each<[ISODate, string]>([
    ["2028-01-13", "infant"],
    ["2028-01-14", "toddler"],
    ["2032-01-13", "toddler"],
    ["2032-01-14", "older"],
  ])("ohne Dosis zählt das Alter heute: %s → %s", (today, start) => {
    expect(series([], today)).toMatchObject({
      start,
      given: 0,
      ...open(1, 3, "2027-03-14", "2027-04-14"),
    });
  });

  it("bei Beginn unter 12 Monaten braucht die 2. Dosis 8 Wochen, danach 4", () => {
    expect(series(["2028-01-13", "2028-02-17"], "2028-02-20").given).toBe(1);
    expect(series(["2028-01-14", "2028-02-17"], "2028-02-20").given).toBe(2);
  });
});

describe("Beginn ab 5 Jahren (S. 66 Tab. 11C, S. 67 Tab. 11D)", () => {
  it.each<Row>([
    [["2033-03-01"], "2033-03-05", open(2, 3, "2033-04-01", "2033-07-01")],
    [
      ["2033-03-01", "2033-04-01"],
      "2033-04-05",
      open(3, 3, "2033-10-01", "2034-01-01"),
    ],
  ])("Termine: %j, heute %s → %j", (doses, today, expected) => {
    expect(series(doses, today)).toMatchObject({
      ...expected,
      given: doses.length,
      start: "older",
    });
  });

  it("eine Dosis zählt ab 4 Wochen Abstand", () => {
    expect(series(["2033-03-01", "2033-03-29"], "2033-04-05").given).toBe(2);
    expect(series(["2033-03-01", "2033-03-28"], "2033-04-05").given).toBe(1);
  });

  it.each<Row>([
    [
      ["2033-03-01", "2033-04-01", "2033-09-01"],
      "2033-09-05",
      closedOn("2033-09-01"),
    ],
    [["2033-03-01", "2033-04-01", "2033-08-31"], "2033-09-05", lastGap(5)],
  ])(
    "die 3. Dosis schließt ab 5 Monaten Abstand ab („0-1-6 Monate“): %j, heute %s → %j",
    (doses, today, expected) => {
      expect(series(doses, today)).toMatchObject(expected);
    },
  );
});

describe("Frühgeborene (S. 8, Anmerkung zu Tab. 1A)", () => {
  it.each<Row>([
    [[], "2027-03-13", open(1, 4, "2027-03-14", "2027-04-14")],
    [["2027-03-14"], "2027-03-20", open(2, 4, "2027-04-14", "2027-05-14")],
    [
      ["2027-03-14", "2027-04-14"],
      "2027-04-20",
      open(3, 4, "2027-05-14", "2027-06-14"),
    ],
    [
      ["2027-03-14", "2027-04-14", "2027-05-14"],
      "2027-05-20",
      open(4, 4, "2027-12-14", "2028-01-14"),
    ],
    // Ab 11 Monaten schließt erst der lange Abstand ab.
    [
      ["2027-03-14", "2027-11-20"],
      "2027-11-25",
      open(3, 3, "2028-05-20", "2028-06-20"),
    ],
  ])("Termine: %j, heute %s → %j", (doses, today, expected) => {
    expect(series(doses, today, pretermKid)).toMatchObject({
      ...expected,
      given: doses.length,
      preterm: true,
      start: "infant",
    });
  });

  it("eine Dosis zählt ab 4 Wochen Abstand", () => {
    const given = (second: ISODate) =>
      series(["2027-03-14", second], "2027-04-20", pretermKid).given;
    expect(given("2027-04-11")).toBe(2);
    expect(given("2027-04-10")).toBe(1);
  });

  it.each<Row>([
    [
      ["2027-03-14", "2027-04-14", "2027-05-14", "2027-12-14"],
      "2027-12-20",
      closedOn("2027-12-14"),
    ],
    [
      ["2027-03-14", "2027-04-14", "2027-05-14", "2027-10-01"],
      "2027-10-05",
      lastGap(6),
    ],
    // Mit 11 Monaten schließt schon die dritte ab, am Tag davor noch nicht.
    [
      ["2027-03-14", "2027-04-14", "2027-12-14"],
      "2027-12-20",
      closedOn("2027-12-14"),
    ],
    [
      ["2027-03-14", "2027-04-14", "2027-12-13"],
      "2027-12-20",
      open(4, 4, "2028-06-13", "2028-07-13"),
    ],
    // Drei Dosen ohne Abschluss sind nicht unklar, erst vier.
    [
      ["2027-03-14", "2027-11-20", "2028-03-01"],
      "2028-03-05",
      open(4, 4, "2028-09-01", "2028-10-01"),
    ],
  ])("Abschluss: %j, heute %s → %j", (doses, today, expected) => {
    expect(series(doses, today, pretermKid)).toMatchObject(expected);
  });

  it.each<Row>([
    [
      ["2027-03-14", "2027-11-13"],
      "2027-11-20",
      open(3, 4, "2027-12-13", "2028-01-13"),
    ],
    [
      ["2027-03-14", "2027-11-14"],
      "2027-11-20",
      open(3, 3, "2028-05-14", "2028-06-14"),
    ],
  ])(
    "fällt die 3. Dosis auf 11 Monate, gilt der lange Abstand: %j, heute %s → %j",
    (doses, today, expected) => {
      expect(series(doses, today, pretermKid)).toMatchObject(expected);
    },
  );

  it.each<[ISODate[], ISODate, number, number]>([
    [[], "2027-12-14", 1, 3],
    // Zwischen den Dosen liegt je ein Monat: 14.10., 14.11., 14.12.
    [[], "2027-10-13", 1, 4],
    [[], "2027-10-14", 1, 3],
    [["2027-11-20"], "2027-11-25", 2, 3],
    [["2027-10-13"], "2027-10-20", 2, 4],
    [["2027-10-14"], "2027-10-20", 2, 3],
    [["2027-03-14"], "2027-11-13", 2, 4],
    [["2027-03-14"], "2027-11-14", 2, 3],
    [["2027-03-14", "2027-04-14"], "2027-12-13", 3, 4],
    [["2027-03-14", "2027-04-14"], "2027-12-14", 3, 3],
  ])(
    "liegt die 3. Dosis frühestens mit 11 Monaten, sind es drei: %j, heute %s → %i von %i",
    (doses, today, number, of) => {
      expect(series(doses, today, pretermKid)).toMatchObject({
        state: "open",
        number,
        of,
      });
    },
  );

  it("bei Beginn ab 12 Monaten gilt dieselbe Zeile wie für alle (S. 65)", () => {
    expect(series(["2028-03-01"], "2028-03-05", pretermKid)).toMatchObject({
      start: "toddler",
      ...open(2, 3, "2028-05-01", "2028-06-01"),
    });
  });
});

describe("Zahl der Dosen: Jede weitere kommt zu ihrem Termin (S. 8, S. 64 bis 67)", () => {
  it("kommt die 3. Dosis nach 11 Monaten, aber mit weniger als 6 Monaten Abstand, folgt eine 4. (S. 8, S. 40)", () => {
    const doses = ["2027-05-20", "2027-08-20"];
    expect(series(doses, "2028-02-19", pretermKid)).toMatchObject({
      state: "open",
      number: 3,
      of: 4,
    });
    expect(series(doses, "2028-02-20", pretermKid)).toMatchObject({
      state: "open",
      number: 3,
      of: 3,
    });
  });

  it.each<[string, Rule, number]>([
    ["Kinderlähmung", childPolioRule, 71],
    // Danach endet das Zeitfenster vor der letzten Dosis.
    ["Pneumokokken", childPneumococcalRule, 21],
    ["Meningokokken B", childMeningococcalBRule, 58],
  ])(
    "die angesagte Zahl stimmt bei Beginn in jedem Alter: %s",
    (_name, rule, untilMonth) => {
      for (const who of [kid, pretermKid])
        for (let months = 2; months <= untilMonth; months++)
          for (const days of [0, 3, 15]) {
            let today = addDays(addMonths(who.birthDate, months), days);
            const start = today;
            const vaccinations: Vaccination[] = [];
            const announced: number[] = [];
            for (;;) {
              const result = run(rule, { person: who, vaccinations, today });
              if (!result.dose || !result.dueDate) break;
              announced.push(result.dose.of);
              if (result.dueDate > today) today = result.dueDate;
              vaccinations.push(freeShot(today, rule.diseases));
            }
            expect([start, ...announced]).toEqual([
              start,
              ...vaccinations.map(() => vaccinations.length),
            ]);
          }
    },
  );
});

describe("Zahl der Dosen bei ungenauem Datum: Drei zählen, die nächste ist die 4. von 4 (S. 8, S. 40)", () => {
  it("Pneumokokken: keine der drei schließt ab, ab dem 1. Geburtstag folgt eine nach 8 Wochen (S. 17, S. 64)", () => {
    // Es zählen etwa 01.02., 28.03. und 23.05.2028. 6 Monate nach dem 28.03.
    // wäre der 28.09., die 3. Dosis schließt also nicht ab.
    expect(
      run(childPneumococcalRule, {
        person: person("2027-05-01"),
        vaccinations: [
          shot("2028-02-01", "prevenar-20", "month"),
          shot("2028-03-01", "prevenar-20", "month"),
          shot("2028-01-01", "prevenar-20", "year"),
        ],
        today: "2028-09-11",
      }).dose,
    ).toEqual({ number: 4, of: 4 });
  });

  it("Hib bei Frühgeborenen: drei im Abstand von 4 Wochen, die 4. nach 6 Monaten (S. 8, S. 40)", () => {
    expect(
      run(childHibRule, {
        person: person("2027-10-26", { preterm: true }),
        vaccinations: [
          shot("2028-01-05", "act-hib"),
          shot("2028-01-01", "act-hib", "year"),
          shot("2028-05-12", "act-hib"),
        ],
        today: "2028-07-18",
      }),
    ).toMatchObject({ dueDate: "2028-11-12", dose: { number: 4, of: 4 } });
  });
});

describe("Antwort der Praxis (S. 40; Entwurf, „Unklare Fälle“)", () => {
  const first = ["2027-03-14", "2027-05-14"];

  it("„Keine weitere Dosis nötig“ schließt die Serie mit dieser Dosis ab", () => {
    expect(
      series(
        [...first, answered("2027-07-14", { polio: "complete" })],
        "2027-07-20",
      ),
    ).toMatchObject({ ...closedOn("2027-07-14"), given: 3, notCounted: 0 });
  });

  it("sie gilt auch an einer Dosis, die sonst nicht zählt", () => {
    expect(
      series(
        [...first, "2027-07-14", answered("2027-08-01", { polio: "complete" })],
        "2027-08-05",
      ),
    ).toMatchObject({ ...closedOn("2027-08-01"), given: 4, notCounted: 0 });
  });

  it("„Noch eine Dosis nötig“ plant die nächste 6 Monate nach der letzten", () => {
    expect(
      series(
        [...first, answered("2027-07-14", { polio: "another" })],
        "2027-07-20",
      ),
    ).toMatchObject({
      given: 3,
      ...open(4, 4, "2028-01-14", "2028-02-14"),
    });
    // Beginn ab 5 Jahren: Die App plant auch hier mit 6 Monaten.
    expect(
      series(
        [
          "2033-03-01",
          "2033-04-01",
          answered("2033-08-31", { polio: "another" }),
        ],
        "2033-09-05",
      ),
    ).toMatchObject(open(4, 4, "2034-02-28", "2034-05-28"));
  });

  it("nach „Noch eine Dosis nötig“ gelten für die nächste die normalen Regeln", () => {
    const asked = answered("2027-07-14", { polio: "another" });
    const tooEarly = setup([...first, asked, "2027-12-14"], "2027-12-20");
    expect(primarySeries(tooEarly.doses, tooEarly.ctx, POLIO)).toMatchObject({
      ...lastGap(6),
      answerFor: tooEarly.vaccinations[3].id,
    });
    expect(series([...first, asked, "2028-01-14"], "2028-01-20")).toMatchObject(
      closedOn("2028-01-14"),
    );
  });

  it("„Noch eine Dosis nötig“ gilt mit 6 Monaten auch, wenn frühere Dosen fehlen", () => {
    expect(
      series([answered("2027-07-14", { polio: "another" })], "2027-07-20"),
    ).toMatchObject({ given: 1, ...open(2, 3, "2028-01-14", "2028-02-14") });
    // Der Abstand gilt auch, wenn er vor dem Alter von 11 Monaten endet.
    expect(
      series(
        ["2027-03-14", answered("2027-05-14", { polio: "another" })],
        "2027-05-20",
      ),
    ).toMatchObject({ given: 2, ...open(3, 3, "2027-11-14", "2027-12-14") });
  });

  it("eine Dosis mit „Noch eine Dosis nötig“ schließt nie selbst ab", () => {
    expect(
      series(
        [...first, answered("2027-11-14", { polio: "another" })],
        "2027-11-20",
      ),
    ).toMatchObject(open(4, 4, "2028-05-14", "2028-06-14"));
  });

  it.each<PracticeAnswer>(["complete", "another"])(
    "eine Antwort zu einer anderen Empfehlung ändert nichts: %s",
    (answer) => {
      expect(
        series(
          [...first, answered("2027-07-14", { hepatitis_b: answer })],
          "2027-07-20",
        ),
      ).toMatchObject(lastGap(6));
    },
  );
});

describe("Ungenaues Datum (S. 61; Entwurf, „Ungenaues Datum“)", () => {
  it("dreimal „2027“ ist eine vollständige Serie", () => {
    const { ctx, doses } = setup(
      [year("2027"), year("2027"), year("2027")],
      "2028-02-01",
    );
    const state = primarySeries(doses, ctx, POLIO);
    expect(state).toMatchObject({ state: "complete", given: 3, notCounted: 0 });
    expect(primaryNotes(doses, ctx, state, POLIO)).toEqual([
      { kind: "imprecise" },
    ]);
  });

  it("im Juni eingetragen wird dreimal „2027“ nicht von allein vollständig", () => {
    const entry = () => ({
      ...year("2027"),
      createdAt: "2027-06-10T08:00:00.000Z",
    });
    const entries = [entry(), entry(), entry()];
    for (const today of ["2027-06-10", "2027-07-14", "2028-02-01"]) {
      expect(series(entries, today)).toMatchObject({ ...lastGap(6), given: 3 });
    }
  });

  it("ein Eintrag „2027“ kann auch die letzte Dosis gewesen sein", () => {
    const exact = ["2027-03-14", "2027-05-14"];
    const withYear = [year("2027"), ...exact];
    expect(series(withYear, "2028-01-01")).toMatchObject({
      state: "complete",
      closing: { v: { datePrecision: "year" } },
      given: 3,
    });
    // Er liegt spätestens heute: Erst ab dem 14.11. passen 6 Monate dazwischen.
    expect(series(withYear, "2027-11-14").state).toBe("complete");
    expect(series(withYear, "2027-11-13")).toMatchObject(lastGap(6));
    expect(series(exact, "2028-01-01")).toMatchObject(
      open(3, 3, "2027-12-14", "2028-01-14"),
    );
  });

  it.each<[string, Entry[], ISODate, 5 | 6]>([
    [
      "„2027“, 01.10.2027, 01.02.2028",
      [year("2027"), "2027-10-01", "2028-02-01"],
      "2028-03-01",
      6,
    ],
    [
      "dasselbe mit genauem Datum, 01.05.2027",
      ["2027-05-01", "2027-10-01", "2028-02-01"],
      "2028-03-01",
      6,
    ],
    [
      "„2027“, 01.08.2027, 15.01.2028",
      [year("2027"), "2027-08-01", "2028-01-15"],
      "2028-02-01",
      6,
    ],
    [
      "„2027“, 05.11.2027, 05.01.2028",
      [year("2027"), "2027-11-05", "2028-01-05"],
      "2028-02-01",
      6,
    ],
    [
      "Beginn ab 5 Jahren: „2033“, 01.10.2033, 15.01.2034",
      [year("2033"), "2033-10-01", "2034-01-15"],
      "2034-02-01",
      5,
    ],
    [
      "„2028“ läge vor der folgenden Dosis: 01.08.2027, 14.10.2027, „2028“, 01.03.2028",
      ["2027-08-01", "2027-10-14", year("2028"), "2028-03-01"],
      "2028-05-01",
      6,
    ],
  ])(
    "kein möglicher Tag schließt die Serie ab: %s",
    (_name, entries, today, months) => {
      expect(series(entries, today)).toMatchObject(lastGap(months));
    },
  );

  it("Zählen und langer Abstand müssen am selben Tag passen", () => {
    // „2028“ zählt ab dem 17.02., 4 Wochen nach dem 20.01.; 6 Monate später ist
    // der 17.08. Vor dem 20.01. sind es keine 4 Wochen.
    const between = (last: ISODate) =>
      series([year("2028"), "2028-01-20", last], "2028-09-01");
    expect(between("2028-08-17")).toMatchObject({
      ...closedOn("2028-08-17"),
      given: 3,
    });
    expect(between("2028-08-16")).toMatchObject({ ...lastGap(6), given: 3 });
    // Zweimal „2027“: 14.01. und 11.03.
    const twice = (last: ISODate) =>
      series([year("2027"), year("2027"), last], "2027-10-01");
    expect(twice("2027-09-11")).toMatchObject(closedOn("2027-09-11"));
    expect(twice("2027-09-10")).toMatchObject({ ...lastGap(6), given: 3 });
  });

  it("der nächste Termin rechnet von einem Tag, an dem die letzte Dosis zählt", () => {
    // „03/2029“ zählt nur am 29. bis 31., also nach dem 1. März.
    const entries = [ipv("2029-03-01"), ipv("2029-03-01", "month")];
    expect(series(entries, "2029-05-01")).toMatchObject({
      given: 2,
      ...open(3, 3, "2029-09-29", "2029-12-29"),
    });
    expect(series([...entries, "2029-09-29"], "2029-10-01")).toMatchObject(
      closedOn("2029-09-29"),
    );
    expect(series([...entries, "2029-09-28"], "2029-10-01")).toMatchObject(
      lastGap(6),
    );
  });

  describe("die 1. Dosis kann erst an der Altersgrenze gewesen sein (S. 64 bis 66)", () => {
    const born = (date: ISODate) => person(date);

    it("5. Geburtstag: Danach genügen 5 Monate vor der letzten Dosis", () => {
      // „2032“ ab dem Geburtstag am 23.08.; vom 07.12. an sind es 5 Monate.
      const at = (last: ISODate) =>
        series(
          [year("2032"), "2032-12-07", last],
          "2033-06-01",
          born("2027-08-23"),
        );
      expect(at("2033-05-07")).toMatchObject({
        ...closedOn("2033-05-07"),
        start: "older",
        given: 3,
      });
      expect(at("2033-05-06")).toMatchObject({
        ...lastGap(6),
        start: "toddler",
      });
    });

    it("1. Geburtstag: Danach genügen 4 Wochen zwischen den ersten Dosen", () => {
      // Vom 01.02. bis zum 28.03. sind es 55 Tage, vom 28.02. an 28.
      const at = (second: ISODate) =>
        series(
          [ipv("2029-02-01", "month"), second, "2029-09-28"],
          "2029-10-01",
          born("2028-02-28"),
        );
      expect(at("2029-03-28")).toMatchObject({
        ...closedOn("2029-09-28"),
        start: "toddler",
      });
      expect(at("2029-03-27")).toMatchObject({ state: "open", given: 2 });
    });

    it("einen Tag nach dem Ende des Zeitraums gilt sie nicht", () => {
      const five = (birthDate: ISODate) =>
        series(
          [year("2032"), "2033-02-01", "2033-07-01"],
          "2033-07-10",
          born(birthDate),
        ).state;
      expect(five("2027-12-31")).toBe("complete");
      expect(five("2028-01-01")).toBe("unclear");
      const one = (birthDate: ISODate) =>
        series(
          [ipv("2029-02-01", "month"), "2029-03-28", "2029-09-28"],
          "2029-10-01",
          born(birthDate),
        ).state;
      expect(one("2028-02-28")).toBe("complete");
      expect(one("2028-03-01")).toBe("open");
    });

    it("eine spätere Dosis verschiebt den Abschluss nicht (Entwurf: Vollständig bleibt vollständig)", () => {
      const at = (...later: ISODate[]) =>
        series(
          [year("2032"), "2032-12-07", "2033-05-08", ...later],
          "2043-07-01",
          born("2027-08-23"),
        );
      const closed = {
        ...closedOn("2033-05-08"),
        start: "older",
        given: 3,
      };
      expect(at()).toMatchObject(closed);
      // 6 Monate nach der 3. Dosis schlösse die Serie auch ohne die Grenze ab.
      expect(at("2033-11-08")).toMatchObject(closed);
      expect(at("2038-06-01")).toMatchObject(closed);
    });

    it("schließt die Serie nur bei einem Beginn davor früh ab, gilt dieser Abschluss (S. 65)", () => {
      // Vom 01.01. an passen 8 Wochen, vom 1. Geburtstag am 28.02. keine 4.
      expect(
        series(
          [ipv("2029-01-01", "year"), "2029-03-10", "2029-09-10", "2033-02-28"],
          "2033-03-01",
          born("2028-02-28"),
        ),
      ).toMatchObject({ ...closedOn("2029-09-10"), start: "infant" });
    });

    it("der Termin rechnet weiter vom frühesten Tag (Entwurf, „Ungenaues Datum“)", () => {
      expect(
        series([year("2032"), "2032-12-07"], "2033-01-01", born("2027-08-23")),
      ).toMatchObject({
        ...open(3, 3, "2033-06-07", "2033-09-07"),
        start: "toddler",
      });
    });

    it("nach „Noch eine Dosis nötig“ schließt sie auch so nicht ab (S. 40)", () => {
      const asked = answered("2033-05-08", { polio: "another" });
      expect(
        series(
          [year("2032"), "2032-12-07", asked],
          "2033-06-01",
          born("2027-08-23"),
        ),
      ).toMatchObject({ state: "open", basis: "practice" });
      // „07/2032“ bis zum 10.07. am 5. Geburtstag, „2032“ am 30.07., dann passen
      // 5 Monate. Umgekehrt sind es zwischen den ersten beiden keine 4 Wochen.
      const july = {
        ...ipv("2032-07-01", "month"),
        createdAt: "2032-07-10T08:00:00.000Z",
      };
      const at = (entry: Vaccination) =>
        series(
          [year("2032"), entry, "2032-12-30"],
          "2033-01-10",
          born("2027-07-02"),
        ).state;
      expect(at(july)).toBe("complete");
      expect(at({ ...july, practice: { polio: "another" } })).toBe("unclear");
    });
  });

  it("der Abschluss liegt frühestens nach dem langen Abstand", () => {
    expect(
      series([year("2027"), "2027-03-14", "2027-05-14"], "2028-01-01"),
    ).toMatchObject({ closing: { from: "2027-11-14", to: "2027-12-31" } });
    // Beginn ab 5 Jahren: 5 Monate
    expect(
      series([year("2033"), "2033-03-01", "2033-04-01"], "2034-02-01"),
    ).toMatchObject({ closing: { from: "2033-09-01", to: "2033-12-31" } });
    // Drei ungenaue: 14.01., 8 Wochen später 11.03., 6 Monate später 11.09.
    expect(
      series([year("2027"), year("2027"), year("2027")], "2028-02-01"),
    ).toMatchObject({ closing: { from: "2027-09-11", to: "2027-12-31" } });
  });

  it("er liegt nicht nach der folgenden Dosis", () => {
    expect(
      series(
        ["2027-03-14", "2027-05-14", year("2028"), "2028-03-01"],
        "2028-05-01",
      ),
    ).toMatchObject({
      given: 3,
      closing: { from: "2028-01-01", to: "2028-02-29" },
    });
  });

  it("schließt die 3. Dosis nur ab 11 Monaten ab, liegt er nicht davor (S. 8)", () => {
    expect(
      series(
        ["2027-03-14", "2027-04-14", ipv("2027-12-01", "month")],
        "2028-02-01",
        pretermKid,
      ),
    ).toMatchObject({ closing: { from: "2027-12-14", to: "2027-12-31" } });
  });

  it("bei der Antwort „Keine weitere Dosis nötig“ zählt nur die Reihenfolge", () => {
    const month = {
      ...ipv("2027-05-01", "month"),
      practice: { polio: "complete" as const },
    };
    expect(
      series(["2027-03-14", month, "2027-05-20"], "2027-06-20"),
    ).toMatchObject({
      state: "complete",
      closing: { from: "2027-05-01", to: "2027-05-19" },
    });
  });

  it("ein genaues Datum bleibt beim Abschluss, wie es ist", () => {
    expect(
      series([year("2027"), "2027-05-14", "2027-12-14"], "2028-02-01"),
    ).toMatchObject({ closing: { from: "2027-12-14", to: "2027-12-14" } });
  });

  it("nach „Noch eine Dosis nötig“ schließt er die Serie nicht nachträglich ab", () => {
    const entries = [
      year("2027"),
      "2027-03-14",
      answered("2027-05-14", { polio: "another" }),
    ];
    // Ab dem 14.11. könnte der Eintrag „2027“ 6 Monate nach dem 14.05. liegen.
    for (const today of ["2027-06-01", "2027-11-14"]) {
      expect(series(entries, today)).toMatchObject(
        open(4, 4, "2027-11-14", "2027-12-14"),
      );
    }
  });

  it("„2028“ kam nach dem 01.01.2028, auch wenn die Antwort die Folge festlegt (S. 40)", () => {
    // Stünde „2028“ davor, läge vor dem 01.07. nur der Neujahrstag, und die
    // Serie wäre vollständig.
    const year2028: Vaccination = {
      ...year("2028"),
      practice: { polio: "another" },
    };
    const july = ipv("2028-07-01");
    for (const pair of [
      ["2028-01-01", year2028],
      [year2028, "2028-01-01"],
    ])
      expect(series(["2027-03-14", ...pair, july], "2028-08-01")).toMatchObject(
        {
          ...lastGap(6),
          answerFor: july.id,
        },
      );
  });

  describe("nach „Noch eine Dosis nötig“ mit Jahr eingetragen: Die Dosis kam nach der beantworteten (S. 40)", () => {
    const at = (entry: Vaccination, day: ISODate): Vaccination => ({
      ...entry,
      createdAt: `${day}T10:00:00.000Z`,
      updatedAt: `${day}T10:00:00.000Z`,
    });
    // Beantwortet am 10.04.2029; 6 Monate nach der 3. Dosis ist der 01.10.
    const asked = at(
      answered("2029-04-01", { polio: "another" }),
      "2029-04-10",
    );
    const until = (...later: Entry[]) =>
      setup(["2029-02-01", "2029-03-01", asked, ...later], "2030-02-01");
    const state = (...later: Entry[]) => {
      const { ctx, doses } = until(...later);
      return primarySeries(doses, ctx, POLIO);
    };

    it("6 Monate danach möglich, schließt sie die Serie ab", () => {
      expect(state(at(year("2029"), "2029-11-20"))).toMatchObject({
        state: "complete",
        given: 4,
        closing: { from: "2029-10-01", to: "2029-11-20" },
      });
      expect(state(at(year("2029"), "2029-10-01")).state).toBe("complete");
    });

    it("sonst ist sie unklar, und die Frage gehört zu ihr", () => {
      const later = at(year("2029"), "2029-09-30");
      expect(state(later)).toMatchObject({
        ...lastGap(6),
        answerFor: later.id,
      });
    });

    it("stand sie bei der Antwort schon da, bleibt sie davor", () => {
      expect(state(at(year("2029"), "2029-04-10"))).toMatchObject(
        open(5, 5, "2029-10-01", "2030-01-01"),
      );
    });

    it("bei zwei Einträgen am Tag gilt der Zeitpunkt der Antwort, nicht der erste Eintrag", () => {
      const early = at(ipv("2029-04-01"), "2029-04-02");
      const known = at(year("2029"), "2029-04-05");
      const { ctx, doses } = setup(
        ["2029-02-01", "2029-03-01", early, asked, known],
        "2030-02-01",
      );
      expect(primarySeries(doses, ctx, POLIO)).toMatchObject({
        state: "open",
        number: 5,
      });
    });

    it("ein zweiter Eintrag des Tages ohne Antwort ändert nicht, wann sie kam, gleich in welcher Folge", () => {
      // „2027“ steht erst seit Januar da, 6 Monate nach der 3. ist der 14.12.
      const third = at(
        answered("2027-06-14", { polio: "another" }),
        "2027-06-20",
      );
      const pair = [third, at(ipv("2027-06-14"), "2028-01-20")];
      for (const list of [pair, pair.toReversed()])
        expect(
          series(
            [
              "2027-03-14",
              "2027-05-14",
              ...list,
              at(year("2027"), "2028-01-20"),
            ],
            "2028-02-01",
          ),
        ).toMatchObject({
          state: "complete",
          closing: { from: "2027-12-14", to: "2027-12-31" },
        });
    });

    it("lässt ihr Zeitraum keinen Tag danach zu, bleibt sie davor", () => {
      const march = ipv("2029-03-01", "month");
      expect(state(at(march, "2029-11-20"))).toMatchObject({
        state: "open",
        due: "2029-10-01",
      });
    });

    it("nach einer zweiten Antwort steht auch sie fest", () => {
      const second = {
        ...at(year("2029"), "2029-09-30"),
        practice: { polio: "another" as const },
      };
      // Sie zählt ab dem 29.04.; für den Abschluss reicht auch der 02.04.
      expect(state(second)).toMatchObject(
        open(5, 5, "2029-10-29", "2030-01-29"),
      );
      expect(state(second, at(year("2029"), "2029-12-10"))).toMatchObject({
        state: "complete",
        closing: { from: "2029-10-02", to: "2029-12-10" },
      });
    });
  });

  it("passt der lange Abstand an keiner Stelle, bleibt die Serie unklar", () => {
    // „2027“ läge höchstens 3 Monate nach dem 30.09., davor hilft es nicht.
    expect(
      series([year("2027"), "2027-08-01", "2027-09-30"], "2028-01-01"),
    ).toMatchObject(lastGap(6));
  });

  it("der nächste Termin rechnet vom frühesten Tag, nie vor dem genauen Datum", () => {
    expect(series([year("2029")], "2029-05-01")).toMatchObject(
      open(2, 3, "2029-03-01", "2029-06-01"),
    );
    expect(series([year("2029"), "2029-03-01"], "2029-05-01")).toMatchObject({
      given: 2,
      ...open(3, 3, "2029-09-01", "2029-12-01"),
    });
  });
});

describe("die früheste mögliche Dosis schließt ab (S. 40, S. 62)", () => {
  it("eine 3. Dosis „2027“ und nicht erst die Auffrischung Jahre später", () => {
    const result = series(
      ["2027-03-14", "2027-05-14", year("2027"), "2031-02-01"],
      "2031-03-01",
    );
    expect(result).toMatchObject({
      state: "complete",
      given: 3,
      closing: {
        v: { date: "2027-01-01", datePrecision: "year" },
        from: "2027-11-14",
        to: "2027-12-31",
      },
    });
  });

  it("bei gleichem Tag gilt die eingetragene Reihenfolge", () => {
    // In jeder Reihenfolge schließt der 14.11. ab, einmal als 4., sonst als 3. Dosis.
    expect(
      series(
        [year("2027"), "2027-03-14", "2027-05-14", "2027-11-14"],
        "2028-02-01",
      ),
    ).toMatchObject({ given: 4, closing: { from: "2027-11-14" } });
  });

  it("auch zwischen zwei genauen Dosen", () => {
    // Zwischen dem 14.05. und dem 14.12. liegt „2027“ 6 Monate nach der 2. Dosis.
    const entries = (last: ISODate) => [
      year("2027"),
      "2027-03-14",
      "2027-05-14",
      last,
    ];
    expect(series(entries("2027-12-14"), "2028-02-01")).toMatchObject({
      given: 3,
      closing: {
        v: { datePrecision: "year" },
        from: "2027-11-14",
        to: "2027-12-13",
      },
    });
    expect(series(entries("2027-11-15"), "2028-02-01")).toMatchObject({
      closing: { from: "2027-11-14", to: "2027-11-14" },
    });
  });

  it("nach „Noch eine Dosis nötig“ keine, die die Praxis schon kannte", () => {
    // Ohne die Antwort könnte „2031“ ab dem 01.11. abgeschlossen haben.
    const entries = (second: Entry) => [
      year("2031"),
      "2031-03-01",
      second,
      "2032-02-01",
    ];
    expect(series(entries("2031-05-01"), "2032-03-01")).toMatchObject({
      closing: { from: "2031-11-01" },
    });
    expect(
      series(
        entries(answered("2031-05-01", { polio: "another" })),
        "2032-03-01",
      ),
    ).toMatchObject({ closing: { from: "2032-02-01" } });
  });

  // Alle Dosen standen bei der Antwort schon da, in dieser Folge haben sie aber
  // nicht genug Tage: Vor dem 2. oder 3. Januar müssten zu viele liegen.
  type Known = [ISODate, DatePrecision, createdAt: ISODate, asked?: ISODate];
  it.each<[string, Rule, string, ISODate, Known[], ISODate, object]>([
    [
      // Je 4 Wochen Abstand gehen: 03.01., 31.01., 28.02., 28.03., 05.05.
      "Kinderlähmung, die 6. Dosis 6 Monate nach dem 05.05.",
      childPolioRule,
      "ipv-merieux",
      "2011-02-03",
      [
        ["2013-01-01", "year", "2013-04-04"],
        ["2013-01-01", "year", "2013-05-05"],
        ["2013-01-01", "year", "2013-08-03"],
        ["2013-01-03", "day", "2013-01-03"],
        ["2013-05-05", "day", "2013-05-05", "2013-09-03"],
      ],
      "2014-08-29",
      { dueDate: "2013-11-05", dose: { number: 6, of: 6 } },
    ],
    [
      // Je 8 Wochen Abstand gehen: 02.01., 27.02., 24.04., 01.07., 26.08.
      "Pneumokokken, die 6. Dosis 6 Monate nach dem 26.08.",
      childPneumococcalRule,
      "prevenar-13",
      "2014-01-01",
      [
        ["2014-01-02", "day", "2014-01-02"],
        ["2014-01-01", "year", "2014-04-30"],
        ["2014-01-01", "year", "2014-06-29"],
        ["2014-01-01", "year", "2014-09-29"],
        ["2014-07-01", "month", "2014-07-27", "2014-09-29"],
      ],
      "2014-09-30",
      { dueDate: "2015-02-26", dose: { number: 6, of: 6 } },
    ],
    [
      // Je 8 Wochen Abstand gehen: 01.01.2012, 02.01., 27.02., 24.04.2013
      "Meningokokken B, die 5. Dosis 6 Monate nach dem 24.04.",
      childMeningococcalBRule,
      "bexsero",
      "2011-11-12",
      [
        ["2012-01-01", "year", "2013-08-30"],
        ["2013-01-01", "year", "2013-07-01"],
        ["2013-01-01", "year", "2013-07-01"],
        ["2013-01-02", "day", "2013-07-01", "2013-08-30"],
      ],
      "2014-07-16",
      { dueDate: "2013-10-24", dose: { number: 5, of: 5 } },
    ],
  ])(
    "auch dann nicht, wenn die Einträge in der Folge von damals nicht gewesen sein können: %s (S. 40)",
    (_name, rule, product, birthDate, known, today, expected) => {
      const vaccinations = known.map(
        ([date, precision, createdAt, asked]): Vaccination => ({
          ...shot(date, product, precision),
          createdAt: `${createdAt}T10:00:00.000Z`,
          updatedAt: `${asked ?? createdAt}T10:00:00.000Z`,
          ...(asked && { practice: { [rule.id]: "another" } }),
        }),
      );
      expect(
        run(rule, { person: person(birthDate), vaccinations, today }),
      ).toMatchObject(expected);
    },
  );
});

describe("closeFromAge: Eine Dosis ab diesem Alter schließt allein ab", () => {
  const HIB: PrimaryOptions = { id: "hib", closeFromAge: { years: 1 } };
  const PERTUSSIS: PrimaryOptions = {
    id: "pertussis",
    closeFromAge: { years: 11 },
  };

  it.each<Row>([
    [[], "2028-01-13", open(1, 3, "2027-03-14", "2027-04-14")],
    [[], "2028-01-14", open(1, 1, "2027-03-14", "2027-04-14")],
    [
      ["2027-03-14", "2027-05-14"],
      "2027-05-20",
      open(3, 3, "2027-12-14", "2028-01-14"),
    ],
    [["2028-01-13"], "2028-01-20", open(2, 2, "2028-03-13", "2028-04-13")],
    [["2028-01-14"], "2028-01-20", closedOn("2028-01-14")],
    // „Jede Dosis“ ab dem 1. Geburtstag, auch kurz nach der vorigen
    [["2028-01-13", "2028-01-20"], "2028-01-25", closedOn("2028-01-20")],
    [
      ["2027-03-14", "2027-05-14", "2027-07-14", "2028-01-14"],
      "2028-01-20",
      closedOn("2028-01-14"),
    ],
  ])("Hib (S. 64, S. 65): %j, heute %s → %j", (doses, today, expected) => {
    expect(series(doses, today, kid, HIB)).toMatchObject(expected);
  });

  it.each<Row>([
    [[], "2038-01-14", open(1, 1, "2027-03-14", "2027-04-14")],
    [["2038-01-13"], "2038-01-20", open(2, 2, "2038-02-13", "2038-05-13")],
    [["2038-01-14"], "2038-01-20", closedOn("2038-01-14")],
  ])(
    "Keuchhusten (S. 67 Tab. 11D): %j, heute %s → %j",
    (doses, today, expected) => {
      expect(series(doses, today, kid, PERTUSSIS)).toMatchObject(expected);
    },
  );
});

describe("closeFromAge mit ungenauem Datum (S. 65)", () => {
  const HIB: PrimaryOptions = { id: "hib", closeFromAge: { years: 1 } };

  it("der Abschluss liegt frühestens am 1. Geburtstag", () => {
    expect(series([year("2028")], "2028-06-01", kid, HIB)).toMatchObject({
      state: "complete",
      closing: { from: "2028-01-14", to: "2028-06-01" },
    });
  });

  it("schließt sie auch über den Abstand ab, gilt der frühere Tag", () => {
    expect(
      series(
        ["2027-03-14", "2027-05-14", year("2028")],
        "2028-06-01",
        kid,
        HIB,
      ),
    ).toMatchObject({
      state: "complete",
      closing: { from: "2028-01-01", to: "2028-06-01" },
    });
  });
});

describe("maybePreterm (S. 8; Entwurf, „Angaben zum Kind“)", () => {
  const maybe = (
    entries: Entry[],
    today: ISODate,
    who = kid,
    opts: PrimaryOptions = POLIO,
  ) => {
    const { ctx, doses } = setup(entries, today, who);
    return maybePreterm(doses, ctx, primarySeries(doses, ctx, opts), opts);
  };
  const threeDoses = ["2027-03-14", "2027-04-14", "2027-12-14"];

  it("wahr, wenn die Serie nur mit der Angabe vollständig wäre", () => {
    expect(series(threeDoses, "2028-02-01")).toMatchObject(
      open(3, 3, "2028-06-14", "2028-07-14"),
    );
    expect(maybe(threeDoses, "2028-02-01")).toBe(true);
    expect(maybe(threeDoses, "2036-02-01")).toBe(true);
  });

  it("unter 1 Jahr auch, wenn mit ihr mehr Dosen zählen", () => {
    expect(maybe(["2027-03-14", "2027-04-14"], "2028-01-13")).toBe(true);
    expect(maybe(["2027-03-14", "2027-04-14"], "2028-01-14")).toBe(false);
  });

  it("falsch, wenn die Angabe nichts ändert oder schon da ist", () => {
    expect(
      maybe(["2027-03-14", "2027-05-14", "2027-07-14"], "2027-07-20"),
    ).toBe(false);
    expect(maybe([], "2027-03-14")).toBe(false);
    expect(maybe(threeDoses, "2028-02-01", pretermKid)).toBe(false);
    expect(
      maybe(threeDoses, "2028-02-01", kid, { ...POLIO, preterm: true }),
    ).toBe(false);
  });
});

describe("primaryNotes (S. 61; Entwurf, „Begründungen auf der Detailseite“)", () => {
  const notes = (entries: Entry[], today: ISODate) => {
    const { ctx, doses } = setup(entries, today);
    return primaryNotes(doses, ctx, primarySeries(doses, ctx, POLIO), POLIO);
  };

  it("nennt Dosen, die nicht zählen, und die mögliche Frühgeburt", () => {
    expect(notes(["2027-03-14", "2027-04-14"], "2027-05-01")).toEqual([
      { kind: "not_counted", count: 1 },
      { kind: "maybe_preterm" },
    ]);
  });

  it("nach dem älteren Schema nur die nicht zählende Dosis", () => {
    expect(
      notes(
        ["2027-03-14", "2027-04-14", "2027-05-14", "2027-12-14"],
        "2028-06-01",
      ),
    ).toEqual([{ kind: "not_counted", count: 1 }]);
  });

  it("ein ungenaues Datum, auch nur mit Monat", () => {
    expect(notes([ipv("2027-03-01", "month")], "2027-05-01")).toEqual([
      { kind: "imprecise" },
    ]);
  });

  it("nichts, wenn alles nach Plan läuft", () => {
    expect(
      notes(["2027-03-14", "2027-05-14", "2027-12-14"], "2028-02-01"),
    ).toEqual([]);
  });
});

describe("birthDose: Hepatitis B mit einer Dosis in der ersten Lebenswoche (S. 24)", () => {
  const BIRTH: PrimaryOptions = { id: "hepatitis_b", birthDose: true };
  const unclearBirth = (given: number) => ({
    state: "unclear",
    cause: { kind: "birth_dose" },
    given,
  });

  it.each<Row>([
    [["2027-01-15"], "2027-02-01", { ...unclearBirth(1), answerFor: null }],
    [
      ["2027-01-15", "2027-02-11"],
      "2027-03-01",
      { ...unclearBirth(1), notCounted: 1, answerFor: null },
    ],
    [
      ["2027-01-15", "2027-02-12"],
      "2027-03-01",
      { ...unclearBirth(2), notCounted: 0, answerFor: null },
    ],
    [["2027-01-15", "2027-02-15", "2027-07-14"], "2027-08-01", unclearBirth(3)],
    [
      ["2027-01-15", "2027-02-15", "2027-07-15"],
      "2027-08-01",
      closedOn("2027-07-15"),
    ],
  ])("%j, heute %s → %j", (doses, today, expected) => {
    expect(series(doses, today, kid, BIRTH)).toMatchObject(expected);
  });

  it.each<[ISODate[], number]>([
    [["2027-01-15", "2027-02-15", "2027-03-15"], 3],
    // Die 2. zählt nicht, eingetragen sind trotzdem drei.
    [["2027-01-15", "2027-02-11", "2027-07-15"], 2],
  ])(
    "ab der 3. eingetragenen Dosis gehört die Antwort zur letzten: %j, %i zählen",
    (dates, given) => {
      const { ctx, doses, vaccinations } = setup(dates, "2027-08-01");
      expect(primarySeries(doses, ctx, BIRTH)).toMatchObject({
        ...unclearBirth(given),
        answerFor: vaccinations[2].id,
      });
    },
  );

  it("nach „Noch eine Dosis nötig“ 6 Monate nach der letzten", () => {
    const another = answered("2027-07-14", { hepatitis_b: "another" });
    expect(
      series(["2027-01-15", "2027-02-15", another], "2027-08-01", kid, BIRTH),
    ).toMatchObject(open(4, 4, "2028-01-14", "2028-02-14"));
  });

  it("fragt nicht nach einer Frühgeburt, sie macht die Serie nur länger", () => {
    const { ctx, doses } = setup(
      ["2027-01-15", "2027-02-15", "2027-07-15", "2027-08-20"],
      "2027-09-01",
    );
    expect(
      maybePreterm(doses, ctx, primarySeries(doses, ctx, BIRTH), BIRTH),
    ).toBe(false);
  });
});

describe("openPrimary (S. 8 Tab. 1A, S. 64 bis 67)", () => {
  const SOURCE = eb4(8, "Tab. 1A");
  const openState = (entries: Entry[], today: ISODate, who = kid) => {
    const { ctx, doses } = setup(entries, today, who);
    const s = primarySeries(doses, ctx, POLIO);
    if (s.state !== "open") throw new Error(`Serie ist ${s.state}`);
    return { s, ctx };
  };
  const result = (entries: Entry[], today: ISODate, who = kid) => {
    const { s, ctx } = openState(entries, today, who);
    return openPrimary(s, ctx, [], SOURCE, PRIMARY_PLAN);
  };

  it("nennt Termin, Dosis und Plan", () => {
    expect(result([], "2027-02-14")).toStrictEqual({
      status: "soon",
      dueDate: "2027-03-14",
      latestDate: null,
      overdueFrom: "2027-04-14",
      dose: { number: 1, of: 3 },
      timing: "normal",
      reason: { kind: "schedule", ages: [2, 4, 11], given: 0, preterm: false },
      source: SOURCE,
    });
  });

  it("weitere Dosen sind Folgedosen", () => {
    expect(result(["2027-03-14"], "2027-06-14")).toMatchObject({
      status: "overdue",
      dose: { number: 2, of: 3 },
      timing: "follow_up",
      reason: { kind: "schedule", given: 1 },
    });
  });

  it("Frühgeborene mit 2, 3, 4 und 11 Monaten (S. 8)", () => {
    expect(result(["2027-03-14"], "2027-04-14", pretermKid)).toMatchObject({
      status: "due",
      dose: { number: 2, of: 4 },
      reason: {
        kind: "schedule",
        ages: [2, 3, 4, 11],
        given: 1,
        preterm: true,
      },
    });
  });

  it("bei Beginn ab 12 Monaten wird nachgeholt (S. 65 Tab. 11B)", () => {
    expect(result([], "2028-01-13").reason).toMatchObject({ kind: "schedule" });
    expect(result([], "2028-01-14").reason).toEqual({
      kind: "catch_up",
      given: 0,
      total: 3,
    });
    expect(result(["2028-01-14"], "2028-02-01", pretermKid).reason).toEqual({
      kind: "catch_up",
      given: 1,
      total: 3,
    });
  });

  it("Hinweise stehen nur da, wenn es welche gibt", () => {
    const { s, ctx } = openState(["2027-03-14"], "2027-04-01");
    const notesOf = (notes: Note[]) =>
      openPrimary(s, ctx, notes, SOURCE, PRIMARY_PLAN);
    expect(notesOf([])).not.toHaveProperty("notes");
    expect(notesOf([{ kind: "imprecise" }]).notes).toEqual([
      { kind: "imprecise" },
    ]);
  });
});

describe("primaryResult: Ergebnis mit Hinweisen und Fundstelle", () => {
  const result = (
    entries: Entry[],
    today: ISODate,
    opts: PrimaryOptions = POLIO,
  ) => {
    const { ctx, doses } = setup(entries, today);
    const s = primarySeries(doses, ctx, opts);
    return primaryResult(doses, s, ctx, opts, (closing) =>
      complete(undefined, { dueDate: closing.from }),
    );
  };

  const schedule = (given: number) => ({
    kind: "schedule",
    ages: [2, 4, 11],
    given,
    preterm: false,
  });
  const catchUp = (given: number, total: number) => ({
    kind: "catch_up",
    given,
    total,
  });

  it.each<[Entry[], ISODate, object, number, string]>([
    [["2027-03-14"], "2028-01-13", schedule(1), 8, "Tab. 1A"],
    [["2027-03-14"], "2028-01-14", catchUp(1, 2), 65, "Tab. 11B"],
    [[], "2028-01-14", catchUp(0, 1), 65, "Tab. 11B"],
    [["2027-03-14", "2027-05-14"], "2028-01-14", catchUp(2, 3), 65, "Tab. 11B"],
  ])(
    "Hib: Ab dem 1. Geburtstag reicht eine Dosis (S. 65 Tab. 11B): %j, heute %s → %j",
    (entries, today, reason, page, section) => {
      const hib = { id: "hib", closeFromAge: { years: 1 } } as const;
      expect(result(entries, today, hib)).toMatchObject({
        reason,
        source: { page, section },
      });
    },
  );

  it.each<[Entry[], ISODate, object, number, string]>([
    [["2027-03-14"], "2038-01-13", schedule(1), 8, "Tab. 1A"],
    [["2027-03-14"], "2038-01-14", catchUp(1, 2), 67, "Tab. 11D"],
    [["2029-03-14"], "2038-01-13", catchUp(1, 3), 65, "Tab. 11B"],
    [["2029-03-14"], "2038-01-14", catchUp(1, 2), 67, "Tab. 11D"],
  ])(
    "Keuchhusten: Ab dem 11. Geburtstag reicht eine Dosis (S. 67 Tab. 11D): %j, heute %s → %j",
    (entries, today, reason, page, section) => {
      const pertussis = {
        id: "pertussis",
        closeFromAge: { years: 11 },
      } as const;
      expect(result(entries, today, pertussis)).toMatchObject({
        reason,
        source: { page, section },
      });
    },
  );

  it.each<[Entry[], ISODate, object]>([
    [["2027-03-14", "2027-05-14"], "2027-07-14", catchUp(3, 4)],
    [["2029-03-14", "2029-05-14"], "2029-07-14", catchUp(3, 4)],
  ])(
    "nach „Noch eine Dosis nötig“ gilt der lange Abstand (S. 40), nicht der Kalender: %j, dann %s → %j",
    (entries, date, reason) => {
      expect(
        result([...entries, answered(date, { polio: "another" })], date),
      ).toMatchObject({
        dose: { number: 4, of: 4 },
        reason,
        source: { page: 40, section: "Kap. 4.5 Impfabstände" },
      });
    },
  );

  it.each<[Entry[], ISODate, number, string]>([
    [[], "2028-01-13", 8, "Tab. 1A"],
    [[], "2028-01-14", 65, "Tab. 11B"],
    [[], "2032-01-13", 65, "Tab. 11B"],
    [[], "2032-01-14", 66, "Tab. 11C"],
    [[], "2038-01-13", 66, "Tab. 11C"],
    [[], "2038-01-14", 67, "Tab. 11D"],
    // Eine begonnene Serie läuft nach ihrem Beginn weiter (S. 61).
    [["2027-03-14"], "2038-01-14", 8, "Tab. 1A"],
  ])(
    "offen, mit der Tabelle zum Beginn (S. 8, S. 64 bis 67): %j, heute %s → S. %i, %s",
    (entries, today, page, section) => {
      expect(result(entries, today).source).toMatchObject({ page, section });
    },
  );

  it("unklar (S. 40), mit Hinweisen", () => {
    expect(
      result(
        ["2027-03-14", "2027-04-14", "2027-05-14", "2027-07-14"],
        "2028-02-01",
      ),
    ).toMatchObject({
      status: "discuss",
      reason: { topic: "unclear", cause: { kind: "last_gap", months: 6 } },
      notes: [{ kind: "not_counted", count: 1 }],
      source: { page: 40, section: "Kap. 4.5 Impfabstände" },
    });
  });

  it("vollständig: das Folgeergebnis, ergänzt um die Hinweise (S. 62)", () => {
    expect(
      result(["2027-03-14", "2027-05-14", "2027-12-14"], "2028-02-01"),
    ).toStrictEqual(complete(undefined, { dueDate: "2027-12-14" }));
    expect(
      result(
        ["2027-03-14", "2027-04-14", "2027-05-14", "2027-12-14"],
        "2028-02-01",
      ).notes,
    ).toEqual([{ kind: "not_counted", count: 1 }]);
  });
});
