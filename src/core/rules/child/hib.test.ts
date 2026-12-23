import { describe, expect, it } from "vitest";
import type { ISODate, PracticeAnswer, Vaccination } from "@/core/model";
import { person, run, shot } from "@/test/rules";
import { childHibRule } from "./hib";
import { childPolioRule } from "./polio";
import { childTdRule } from "./td";

const kid = person("2027-01-14");
const pretermKid = person("2027-01-14", { preterm: true });
const illKid = person("2027-01-14", { chronicIllness: true });

const hexa = (...dates: ISODate[]) =>
  dates.map((date) => shot(date, "infanrix-hexa"));
const year = (y: string) => shot(`${y}-01-01`, "infanrix-hexa", "year");
const answered = (date: ISODate, hib: PracticeAnswer): Vaccination => ({
  ...hexa(date)[0],
  practice: { hib },
});

const hib = (vaccinations: Vaccination[], today: ISODate, who = kid) =>
  run(childHibRule, { person: who, vaccinations, today });

/** Steht ab dem 1. Geburtstag bei jeder offenen Serie. */
const until = { kind: "catch_up_until", age: 5 };

const complete = {
  status: "protected",
  dueDate: null,
  dose: null,
  reason: { kind: "complete" },
};

const lastGap = (answerFor: string) => ({
  status: "discuss",
  dueDate: null,
  dose: null,
  reason: {
    kind: "discuss",
    topic: "unclear",
    cause: { kind: "last_gap", months: 6 },
    answerFor,
    normalAge: null,
  },
});

const expired = (given: number) => ({
  status: "expired",
  dueDate: null,
  dose: null,
  reason: { kind: "expired", cause: "hib", given },
  source: { page: 65, section: "Tab. 11B" },
});

describe("childHibRule: Serie nach Kalender (S. 8 Tab. 1A, S. 64 Tab. 11A)", () => {
  it("heißt „hib“ und gilt der Krankheit Hib", () => {
    expect(childHibRule).toMatchObject({ id: "hib", diseases: ["hib"] });
  });

  it.each<[ISODate[], ISODate]>([
    [[], "2027-03-14"],
    [["2027-03-14"], "2027-04-20"],
    [["2027-04-20"], "2027-06-20"],
    [["2027-03-14", "2027-05-14"], "2027-06-01"],
    [["2027-03-14", "2027-05-08"], "2027-06-01"],
  ])(
    "dieselben Termine wie die anderen Bestandteile (S. 8): %j, heute %s",
    (dates, today) => {
      const doses = hexa(...dates);
      const result = hib(doses, today);
      for (const rule of [childPolioRule, childTdRule])
        expect(
          run(rule, { person: kid, vaccinations: doses, today }),
        ).toMatchObject(result);
    },
  );

  it("3. Dosis mit 11 Monaten (S. 8 Tab. 1A)", () => {
    expect(hib(hexa("2027-03-14", "2027-05-14"), "2027-12-14")).toMatchObject({
      status: "due",
      dueDate: "2027-12-14",
      overdueFrom: "2028-01-14",
      dose: { number: 3, of: 3 },
      timing: "follow_up",
      reason: { kind: "schedule", ages: [2, 4, 11], given: 2, preterm: false },
      source: { page: 8, section: "Tab. 1A" },
    });
  });

  it("Frühgeborene mit 2, 3, 4 und 11 Monaten (S. 8, Anmerkung zu Tab. 1A)", () => {
    expect(hib(hexa("2027-03-14"), "2027-04-14", pretermKid)).toMatchObject({
      status: "due",
      dueDate: "2027-04-14",
      dose: { number: 2, of: 4 },
      reason: { kind: "schedule", ages: [2, 3, 4, 11], preterm: true },
    });
  });

  it("vollständig ohne Auffrischung (S. 8)", () => {
    const doses = hexa("2027-03-14", "2027-05-14", "2027-12-14");
    for (const today of ["2027-12-14", "2032-01-14", "2044-12-31"])
      expect(hib(doses, today)).toMatchObject(complete);
  });
});

describe("childHibRule: ab dem 1. Geburtstag schließt eine Dosis ab (S. 65 Tab. 11B)", () => {
  it("ohne Dosis fehlt ab dem 1. Geburtstag nur eine", () => {
    expect(hib([], "2028-01-13").dose).toEqual({ number: 1, of: 3 });
    for (const today of ["2028-01-14", "2028-06-01"])
      expect(hib([], today)).toMatchObject({
        status: "overdue",
        dueDate: "2027-03-14",
        overdueFrom: "2027-04-14",
        dose: { number: 1, of: 1 },
        timing: "normal",
        reason: { kind: "catch_up", given: 0, total: 1 },
        source: { page: 65, section: "Tab. 11B" },
      });
  });

  it("eine Dosis am 1. Geburtstag schließt ab, am Tag davor nicht", () => {
    expect(hib(hexa("2028-01-14"), "2028-01-20")).toMatchObject(complete);
    expect(hib(hexa("2028-01-13"), "2028-01-20")).toMatchObject({
      status: "future",
      dueDate: "2028-03-13",
      overdueFrom: "2028-04-13",
      dose: { number: 2, of: 2 },
      reason: { kind: "catch_up", given: 1, total: 2 },
    });
  });

  it("sie schließt auch eine unklare Serie ab (S. 40, S. 65)", () => {
    const doses = hexa("2027-03-14", "2027-05-14", "2027-07-14");
    expect(hib(doses, "2027-08-01")).toMatchObject({
      ...lastGap(doses[2].id),
      source: { page: 40 },
    });
    const withFourth = (date: ISODate) =>
      hib([...doses, ...hexa(date)], "2028-02-01").status;
    expect(withFourth("2028-01-13")).toBe("discuss");
    expect(withFourth("2028-01-14")).toBe("protected");
  });

  it("die Antwort der Praxis gilt (S. 40; Entwurf, „Unklare Fälle“)", () => {
    const first = hexa("2027-03-14", "2027-05-14");
    expect(
      hib([...first, answered("2027-07-14", "complete")], "2027-08-01"),
    ).toMatchObject(complete);
    expect(
      hib([...first, answered("2027-07-14", "another")], "2027-08-01"),
    ).toMatchObject({
      status: "future",
      dueDate: "2028-01-14",
      dose: { number: 4, of: 4 },
      reason: { kind: "catch_up", given: 3, total: 4 },
    });
  });
});

describe("childHibRule: bis zum 5. Geburtstag (S. 61, S. 65 Tab. 11B)", () => {
  it.each<[ISODate[]]>([
    [[]],
    [["2027-03-14"]],
    [["2027-03-14", "2027-05-14"]],
  ])(
    "eine unvollständige Impfung wird danach nicht nachgeholt: %j",
    (dates) => {
      const doses = hexa(...dates);
      expect(hib(doses, "2032-01-13").status).toBe("overdue");
      expect(hib(doses, "2032-01-14")).toMatchObject(expired(dates.length));
      expect(hib(doses, "2032-01-14")).not.toHaveProperty("notes");
    },
  );

  it("auch eine unklare Serie ist dann abgelaufen (Entwurf, „Reihenfolge“)", () => {
    const doses = hexa("2027-03-14", "2027-05-14", "2027-07-14");
    expect(hib(doses, "2032-01-13")).toMatchObject(lastGap(doses[2].id));
    expect(hib(doses, "2032-01-14")).toMatchObject(expired(3));
  });

  it("vollständig bleibt vollständig (S. 62)", () => {
    expect(hib(hexa("2028-01-14"), "2032-01-14")).toMatchObject(complete);
    expect(
      hib(
        [
          ...hexa("2027-03-14", "2027-05-14"),
          answered("2027-07-14", "complete"),
        ],
        "2032-01-14",
      ),
    ).toMatchObject(complete);
  });

  it("läge die nächste Dosis erst danach, ist sie schon jetzt abgelaufen (Entwurf, „Reihenfolge“)", () => {
    const at = (date: ISODate) =>
      hib([answered(date, "another")], "2031-08-01");
    expect(at("2031-07-13")).toMatchObject({
      status: "soon",
      dueDate: "2032-01-13",
    });
    expect(at("2031-07-14")).toMatchObject(expired(1));
  });

  it("bei chronischer Erkrankung mit dem Hinweis zur Milz (S. 12)", () => {
    expect(hib([], "2032-01-14", illKid)).toMatchObject({
      ...expired(0),
      notes: [{ kind: "spleen" }],
    });
    // Eine Dosis, die nicht zählt, steht weiter dabei.
    expect(
      hib(hexa("2027-03-14", "2027-04-14"), "2032-01-14", illKid).notes,
    ).toEqual([{ kind: "not_counted", count: 1 }, { kind: "spleen" }]);
    expect(hib([], "2032-01-13", illKid).notes).toEqual([until]);
    expect(hib(hexa("2028-01-14"), "2032-01-14", illKid)).not.toHaveProperty(
      "notes",
    );
  });
});

describe("childHibRule: ungenaues Datum (Entwurf, „Ungenaues Datum“)", () => {
  const notes = [{ kind: "imprecise" }];

  it("dreimal „2027“ ist vollständig (S. 61)", () => {
    expect(
      hib([year("2027"), year("2027"), year("2027")], "2028-02-01"),
    ).toMatchObject({ ...complete, notes });
  });

  it("„2028“ kann nach dem 1. Geburtstag gewesen sein, „2027“ nicht (S. 65)", () => {
    expect(hib([year("2028")], "2028-06-01")).toMatchObject({
      ...complete,
      notes,
    });
    expect(hib([year("2027")], "2028-06-01")).toMatchObject({
      status: "overdue",
      dueDate: "2027-05-14",
      dose: { number: 2, of: 2 },
      notes: [until, ...notes],
    });
  });
});
