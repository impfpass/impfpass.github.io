import { describe, expect, it } from "vitest";
import type {
  Decision,
  ISODate,
  PracticeAnswer,
  Vaccination,
} from "@/core/model";
import { person, run, shot } from "@/test/rules";
import { childMeningococcalBRule } from "./meningococcalB";

const kid = person("2027-01-14");
const pretermKid = person("2027-01-14", { preterm: true });
const illKid = person("2027-01-14", { chronicIllness: true });

/** Ein Datum steht für eine taggenaue Dosis. */
type Entry = ISODate | Vaccination;

const bexsero = (date: ISODate) => shot(date, "bexsero");
const year = (y: string) => shot(`${y}-01-01`, "bexsero", "year");
const month = (m: string) => shot(`${m}-01`, "bexsero", "month");
const answered = (
  date: ISODate,
  meningococcal_b: PracticeAnswer,
): Vaccination => ({ ...bexsero(date), practice: { meningococcal_b } });

const menB = (
  entries: Entry[],
  today: ISODate,
  who = kid,
  decision?: Decision["kind"],
) =>
  run(childMeningococcalBRule, {
    person: who,
    vaccinations: entries.map((e) => (typeof e === "string" ? bexsero(e) : e)),
    today,
    decision,
  });

const open = (
  number: number,
  of: number,
  dueDate: ISODate,
  overdueFrom: ISODate,
) => ({ dose: { number, of }, dueDate, overdueFrom });

const schedule = (given: number) => ({
  kind: "schedule",
  ages: [2, 4, 12],
  given,
  preterm: false,
});
const catchUp = (given: number, total: number) => ({
  kind: "catch_up",
  given,
  total,
});

/** Steht ab dem 1. Geburtstag bei jeder offenen Serie. */
const until = { kind: "catch_up_until", age: 5 };

const complete = {
  status: "protected",
  dueDate: null,
  dose: null,
  reason: { kind: "complete" },
};

const lastGap = (months: 6 | 12) => ({
  status: "discuss",
  dueDate: null,
  dose: null,
  reason: {
    kind: "discuss",
    topic: "unclear",
    cause: { kind: "last_gap", months },
  },
  source:
    months === 6
      ? { page: 64, section: "Tab. 11A" }
      : { page: 65, section: "Tab. 11B" },
});

const expired = (given: number) => ({
  status: "expired",
  dueDate: null,
  dose: null,
  reason: { kind: "expired", cause: "meningococcal_b", given },
  source: { page: 28, section: "Kap. 3.2 Meningokokken" },
});

type Row = [doses: ISODate[], today: ISODate, expected: object];

describe("childMeningococcalBRule: Beginn unter 12 Monaten (S. 8 Tab. 1A, S. 28, S. 64 Tab. 11A)", () => {
  it("nennt die Zielgruppe wie die STIKO (S. 16)", () => {
    expect(childMeningococcalBRule).toMatchObject({
      id: "meningococcal_b",
      diseases: ["meningococcal_b"],
      source: { page: 8, section: "Tab. 1A" },
      discussTopic: "chronic",
      discussTargetGroup:
        "Gesundheitlich gefährdete Personen mit angeborener oder erworbener Immundefizienz",
    });
  });

  it("1. Dosis mit 2 Monaten, überfällig einen Monat später (S. 8)", () => {
    const at = (today: ISODate) => menB([], today).status;
    expect(at("2027-02-13")).toBe("future");
    expect(at("2027-02-14")).toBe("soon");
    expect(at("2027-03-13")).toBe("soon");
    expect(at("2027-03-14")).toBe("due");
    expect(at("2027-04-13")).toBe("due");
    expect(at("2027-04-14")).toBe("overdue");
    expect(menB([], "2027-03-14")).toMatchObject({
      ...open(1, 3, "2027-03-14", "2027-04-14"),
      latestDate: null,
      timing: "normal",
      reason: schedule(0),
      source: { page: 8, section: "Tab. 1A" },
    });
  });

  it.each<Row>([
    [["2027-03-14"], "2027-03-20", open(2, 3, "2027-05-14", "2027-06-14")],
    [["2027-04-20"], "2027-04-25", open(2, 3, "2027-06-20", "2027-07-20")],
    [
      ["2027-03-14", "2027-05-14"],
      "2027-05-20",
      open(3, 3, "2028-01-14", "2028-02-14"),
    ],
    [
      ["2027-06-20", "2027-10-20"],
      "2027-10-25",
      open(3, 3, "2028-04-20", "2028-05-20"),
    ],
  ])(
    "Termine mit 2, 4 und 12 Monaten, auch bei Frühgeborenen (S. 8, S. 28): %j, heute %s → %j",
    (doses, today, expected) => {
      const result = menB(doses, today);
      expect(result).toMatchObject({
        ...expected,
        timing: "follow_up",
        reason: schedule(doses.length),
        source: { page: 8 },
      });
      expect(result).not.toHaveProperty("notes");
      expect(menB(doses, today, pretermKid)).toEqual(result);
    },
  );

  it("eine Dosis zählt ab 8 Wochen Abstand, auch bei Frühgeborenen (S. 28, S. 61)", () => {
    for (const who of [kid, pretermKid]) {
      expect(
        menB(["2027-03-14", "2027-05-09"], "2027-05-10", who),
      ).toMatchObject({
        ...open(3, 3, "2028-01-14", "2028-02-14"),
        reason: schedule(2),
      });
      // 55 Tage; nach einer Frühgeburt fragt die App hier nie.
      const early = menB(["2027-03-14", "2027-05-08"], "2027-05-10", who);
      expect(early).toMatchObject({
        ...open(2, 3, "2027-07-08", "2027-08-08"),
        reason: schedule(1),
      });
      expect(early.notes).toEqual([{ kind: "not_counted", count: 1 }]);
    }
  });

  it("vollständig mit 6 Monaten vor der letzten Dosis, am Tag davor unklar (S. 64 Tab. 11A)", () => {
    const third = bexsero("2027-11-13");
    const at = (entry: Entry) =>
      menB(["2027-03-14", "2027-05-14", entry], "2027-11-20");
    expect(at("2027-11-14")).toMatchObject(complete);
    expect(at(third)).toMatchObject(lastGap(6));
    expect(at(third).reason).toMatchObject({ answerFor: third.id });
  });

  it("die 6 Monate gelten zur vorigen Dosis, auch wenn sie nicht zählt (S. 64)", () => {
    const at = (last: ISODate) =>
      menB(["2027-03-14", "2027-05-14", "2027-06-14", last], "2027-12-20");
    expect(at("2027-12-14")).toMatchObject(complete);
    expect(at("2027-12-13")).toMatchObject(lastGap(6));
  });
});

describe("childMeningococcalBRule: Beginn mit 12 bis 23 Monaten (S. 28, S. 65 Tab. 11B, Anmerkung e)", () => {
  it.each<Row>([
    [["2028-03-01"], "2028-03-10", open(2, 3, "2028-05-01", "2028-06-01")],
    [
      ["2028-03-01", "2028-05-01"],
      "2028-05-10",
      open(3, 3, "2029-05-01", "2030-05-01"),
    ],
  ])(
    "2. Dosis nach 2 Monaten, 3. nach 12 bis 24 Monaten: %j, heute %s → %j",
    (doses, today, expected) => {
      expect(menB(doses, today)).toMatchObject({
        ...expected,
        latestDate: null,
        timing: "follow_up",
        reason: catchUp(doses.length, 3),
        source: { page: 65, section: "Tab. 11B" },
      });
    },
  );

  it("die 3. Dosis ist erst nach 24 Monaten überfällig (S. 28)", () => {
    const at = (today: ISODate) =>
      menB(["2028-03-01", "2028-05-01"], today).status;
    expect(at("2028-10-31")).toBe("future");
    expect(at("2028-11-01")).toBe("soon");
    expect(at("2029-04-30")).toBe("soon");
    expect(at("2029-05-01")).toBe("due");
    expect(at("2030-04-30")).toBe("due");
    expect(at("2030-05-01")).toBe("overdue");
  });

  it("vollständig mit 12 Monaten vor der 3. Dosis, am Tag davor unklar (S. 28)", () => {
    const early = bexsero("2029-04-30");
    const at = (third: Entry) =>
      menB(["2028-03-01", "2028-05-01", third], "2029-06-01");
    expect(at("2029-05-01")).toMatchObject(complete);
    expect(at(early)).toMatchObject(lastGap(12));
    expect(at(early).reason).toMatchObject({ answerFor: early.id });
  });

  it("eine Dosis zählt ab 8 Wochen Abstand (S. 28, S. 61)", () => {
    expect(menB(["2028-03-01", "2028-04-26"], "2028-05-10")).toMatchObject({
      ...open(3, 3, "2029-04-26", "2030-04-26"),
      reason: catchUp(2, 3),
    });
    expect(menB(["2028-03-01", "2028-04-25"], "2028-05-10")).toMatchObject({
      ...open(2, 3, "2028-06-25", "2028-07-25"),
      reason: catchUp(1, 3),
      notes: [until, { kind: "not_counted", count: 1 }],
    });
  });

  it("die Grenze ist der 1. Geburtstag (S. 28)", () => {
    expect(menB([], "2028-01-13")).toMatchObject({
      ...open(1, 3, "2027-03-14", "2027-04-14"),
      reason: schedule(0),
    });
    expect(menB([], "2028-01-14")).toMatchObject({
      ...open(1, 3, "2027-03-14", "2027-04-14"),
      reason: catchUp(0, 3),
    });
    expect(menB(["2028-01-13", "2028-03-13"], "2028-04-01")).toMatchObject({
      ...open(3, 3, "2028-09-13", "2028-10-13"),
      reason: schedule(2),
    });
    expect(menB(["2028-01-14", "2028-03-14"], "2028-04-01")).toMatchObject({
      ...open(3, 3, "2029-03-14", "2030-03-14"),
      reason: catchUp(2, 3),
    });
  });

  it("läuft auch nach dem 2. Geburtstag so weiter, ohne den Hinweis auf weniger Dosen (Entwurf, „Grundimmunisierung“)", () => {
    const result = menB(["2028-03-01"], "2029-06-01");
    expect(result).toMatchObject({
      status: "overdue",
      ...open(2, 3, "2028-05-01", "2028-06-01"),
    });
    expect(result.notes).toEqual([until]);
  });
});

describe("childMeningococcalBRule: Beginn ab 2 Jahren (S. 28, S. 65 Tab. 11B, Anmerkung e)", () => {
  it("zwei Dosen im Abstand von 1 Monat", () => {
    expect(menB(["2029-02-01"], "2029-02-10")).toMatchObject({
      ...open(2, 2, "2029-03-01", "2029-06-01"),
      timing: "follow_up",
      reason: catchUp(1, 2),
      source: { page: 65, section: "Tab. 11B" },
    });
    expect(menB(["2029-02-01", "2029-03-01"], "2029-03-10")).toMatchObject(
      complete,
    );
    // 27 Tage: zählt nicht, geplant wird trotzdem ab dieser Dosis.
    expect(menB(["2029-02-01", "2029-02-28"], "2029-03-10")).toMatchObject({
      ...open(2, 2, "2029-03-28", "2029-06-28"),
      reason: catchUp(1, 2),
      notes: [until, { kind: "not_counted", count: 1 }],
    });
  });

  it("vollständig, sobald die 2. Dosis zählt, auch mit einer dazwischen", () => {
    const at = (third: ISODate) =>
      menB(["2029-02-01", "2029-02-20", third], "2029-03-10");
    expect(at("2029-03-01")).toMatchObject(complete);
    expect(at("2029-02-28")).toMatchObject(
      open(2, 2, "2029-03-28", "2029-06-28"),
    );
  });

  it("die Grenze ist der 2. Geburtstag (S. 28)", () => {
    expect(menB([], "2029-01-13").dose).toEqual({ number: 1, of: 3 });
    expect(menB([], "2029-01-14")).toMatchObject({
      status: "overdue",
      ...open(1, 2, "2027-03-14", "2027-04-14"),
      reason: catchUp(0, 2),
      source: { page: 65, section: "Tab. 11B" },
    });
    expect(menB(["2029-01-13"], "2029-01-20")).toMatchObject(
      open(2, 3, "2029-03-13", "2029-06-13"),
    );
    expect(menB(["2029-01-14"], "2029-01-20")).toMatchObject(
      open(2, 2, "2029-02-14", "2029-05-14"),
    );
  });
});

describe("childMeningococcalBRule: im 1. Lebensjahr begonnen, ab 2 Jahren weitergeführt (S. 65; Entwurf, „Meningokokken B“)", () => {
  const continued = { kind: "menb_continued" };

  it("bleibt beim Schema mit drei Dosen und sagt es ab dem 2. Geburtstag", () => {
    expect(menB(["2027-06-14"], "2029-06-01")).toMatchObject({
      status: "overdue",
      ...open(2, 3, "2027-08-14", "2027-09-14"),
      reason: schedule(1),
      notes: [until, continued],
    });
    const notes = (today: ISODate) => menB(["2027-06-14"], today).notes;
    expect(notes("2029-01-14")).toEqual([until, continued]);
    expect(notes("2029-01-13")).toEqual([until]);
  });

  it("zwei Dosen ab dem 2. Geburtstag genügen dann nicht", () => {
    expect(
      menB(["2027-06-14", "2029-03-01", "2029-04-26"], "2029-05-01"),
    ).toMatchObject(lastGap(6));
    expect(menB(["2027-06-14", "2029-03-01"], "2029-04-01")).toMatchObject({
      ...open(3, 3, "2029-09-01", "2029-12-01"),
      notes: [until, continued],
    });
  });

  it("steht hinter den übrigen Hinweisen", () => {
    expect(menB(["2027-03-14", "2027-05-08"], "2029-06-01").notes).toEqual([
      until,
      { kind: "not_counted", count: 1 },
      continued,
    ]);
  });

  it("nicht, wenn die Serie vollständig, unklar oder von der Praxis verlängert ist", () => {
    const first = ["2027-03-14", "2027-05-14"];
    for (const third of [
      bexsero("2028-01-14"),
      bexsero("2027-07-14"),
      answered("2027-07-14", "another"),
    ])
      expect(
        menB([...first, third], "2029-06-01").notes ?? [],
      ).not.toContainEqual(continued);
  });
});

describe("childMeningococcalBRule: Antwort der Praxis (S. 28, S. 64; Entwurf, „Unklare Fälle“)", () => {
  const baby = ["2027-03-14", "2027-05-14"];
  const toddler = ["2028-03-01", "2028-05-01"];

  it("„Keine weitere Dosis nötig“ schließt die Serie ab, auch nach dem 5. Geburtstag", () => {
    for (const today of ["2029-06-01", "2032-01-14"]) {
      expect(
        menB([...baby, answered("2027-07-14", "complete")], today),
      ).toMatchObject(complete);
      expect(
        menB([...toddler, answered("2029-04-30", "complete")], today),
      ).toMatchObject(complete);
    }
  });

  it("„Noch eine Dosis nötig“, Beginn unter 12 Monaten: 6 Monate nach der letzten", () => {
    const doses = [...baby, answered("2027-07-20", "another")];
    expect(menB(doses, "2027-08-01")).toMatchObject({
      status: "future",
      ...open(4, 4, "2028-01-20", "2028-02-20"),
      reason: catchUp(3, 4),
      source: { page: 64, section: "Tab. 11A" },
    });
    const at = (fourth: ISODate) => menB([...doses, fourth], "2028-02-01");
    expect(at("2028-01-20")).toMatchObject(complete);
    expect(at("2028-01-19")).toMatchObject(lastGap(6));
  });

  it("„Noch eine Dosis nötig“, Beginn mit 12 bis 23 Monaten: 12 Monate nach der letzten", () => {
    const doses = [...toddler, answered("2029-04-30", "another")];
    expect(menB(doses, "2029-06-01")).toMatchObject({
      status: "future",
      ...open(4, 4, "2030-04-30", "2031-04-30"),
      reason: catchUp(3, 4),
      source: { page: 65, section: "Tab. 11B" },
    });
    const at = (fourth: ISODate) => menB([...doses, fourth], "2030-05-01");
    expect(at("2030-04-30")).toMatchObject(complete);
    expect(at("2030-04-29")).toMatchObject(lastGap(12));
  });

  it("Beginn ab 2 Jahren: nach der Antwort zählt wieder 1 Monat, unklar wird es nie", () => {
    // Die Antwort bleibt an der Dosis, wenn jemand danach eine frühere ändert.
    const doses = ["2029-02-01", answered("2029-03-01", "another")];
    expect(menB(doses, "2029-03-10")).toMatchObject(
      open(3, 3, "2029-09-01", "2029-12-01"),
    );
    const at = (third: ISODate) => menB([...doses, third], "2029-04-01");
    expect(at("2029-03-29")).toMatchObject(complete);
    expect(at("2029-03-28")).toMatchObject({
      ...open(3, 3, "2029-09-28", "2029-12-28"),
      notes: [until, { kind: "not_counted", count: 1 }],
    });
  });
});

describe("childMeningococcalBRule: bis zum 5. Geburtstag (S. 28, S. 65)", () => {
  it("eine fehlende oder unvollständige Impfung wird danach nicht nachgeholt", () => {
    for (const doses of [
      [],
      ["2027-03-14"],
      ["2028-03-01", "2028-05-01"],
      ["2029-02-01"],
    ]) {
      expect(menB(doses, "2032-01-13").status).toBe("overdue");
      expect(menB(doses, "2032-01-14")).toMatchObject(expired(doses.length));
      expect(menB(doses, "2032-01-14")).not.toHaveProperty("notes");
    }
  });

  it("läge die nächste Dosis erst danach, ist sie schon jetzt abgelaufen (Entwurf, „Reihenfolge“)", () => {
    expect(menB(["2031-12-20"], "2031-12-20")).toMatchObject(expired(1));
    expect(menB(["2031-12-14"], "2031-12-20")).toMatchObject(expired(1));
    expect(menB(["2031-12-13"], "2031-12-20")).toMatchObject({
      status: "soon",
      ...open(2, 2, "2032-01-13", "2032-04-13"),
    });
  });

  it("auch eine unklare Serie ist dann abgelaufen (Entwurf, „Reihenfolge“)", () => {
    const doses = ["2028-03-01", "2028-05-01", "2029-04-30"];
    expect(menB(doses, "2032-01-13")).toMatchObject(lastGap(12));
    expect(menB(doses, "2032-01-14")).toMatchObject(expired(3));
  });

  it("vollständig bleibt vollständig (S. 62)", () => {
    for (const doses of [
      ["2027-03-14", "2027-05-14", "2028-01-14"],
      ["2028-03-01", "2028-05-01", "2029-05-01"],
      ["2029-02-01", "2029-03-01"],
    ])
      expect(menB(doses, "2044-12-31")).toMatchObject(complete);
  });
});

describe("childMeningococcalBRule: chronische Erkrankung ab 5 Jahren (S. 16 Tab. 2, S. 29)", () => {
  const INDICATION = {
    page: 16,
    section: "Tab. 2, Meningokokken, Kategorie I",
  };
  const card = {
    status: "discuss",
    dueDate: null,
    latestDate: null,
    dose: null,
    timing: "normal",
    reason: { kind: "discuss", topic: "chronic", normalAge: null },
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
  const series = ["2027-03-14", "2027-05-14", "2028-01-14"];
  /** Eingetragen nach der Antwort; sie steht in `run` am 26.11.2026 um 10 Uhr. */
  const later = (date: ISODate): Vaccination => ({
    ...bexsero(date),
    createdAt: "2026-11-26T10:00:00.001Z",
  });

  it("Karte ab dem 5. Geburtstag, wenn die Serie fehlt oder unvollständig ist", () => {
    for (const doses of [[], ["2027-03-14"]]) {
      // Bis dahin dasselbe wie ohne Erkrankung, nur ohne „nur bis zum 5. Geburtstag“.
      const { notes, ...before } = menB(doses, "2032-01-13", illKid);
      const healthy = menB(doses, "2032-01-13");
      expect({ ...before, notes: [until, ...(notes ?? [])] }).toEqual(healthy);
      const result = menB(doses, "2032-01-14", illKid);
      expect(result).toMatchObject(card);
      expect(result).not.toHaveProperty("notes");
    }
    const unclear = ["2028-03-01", "2028-05-01", "2029-04-30"];
    expect(menB(unclear, "2032-01-13", illKid)).toMatchObject(lastGap(12));
    expect(menB(unclear, "2032-01-14", illKid)).toMatchObject(card);
  });

  it("schon vorher, wenn die nächste Dosis erst nach dem Geburtstag läge", () => {
    expect(menB(["2031-12-14"], "2031-12-20", illKid)).toMatchObject(card);
    expect(menB(["2031-12-13"], "2031-12-20", illKid).status).toBe("soon");
  });

  it("mit vollständiger Serie geschützt, ohne Karte", () => {
    for (const decision of [undefined, "doctor_recommends"] as const)
      expect(menB(series, "2032-01-14", illKid, decision)).toMatchObject(
        complete,
      );
  });

  it("nach „Trifft nicht zu“ die normale Regel", () => {
    expect(
      menB([], "2032-01-14", illKid, "doctor_not_applicable"),
    ).toMatchObject(expired(0));
  });

  it("„Praxis empfiehlt sie“: sofort fällig ohne Datum, nie überfällig", () => {
    for (const today of ["2032-01-14", "2044-12-31"])
      for (const doses of [[], ["2027-03-14"]]) {
        const result = menB(doses, today, illKid, "doctor_recommends");
        expect(result).toMatchObject({
          ...recommended,
          status: "due",
          overdueFrom: null,
        });
        expect(result).not.toHaveProperty("notes");
      }
    // Vor dem 5. Geburtstag gilt der Kalender.
    expect(menB([], "2032-01-13", illKid, "doctor_recommends")).toMatchObject({
      dueDate: "2027-03-14",
    });
  });

  it("mit der ersten danach eingetragenen Dosis geschützt, die Praxis entscheidet über weitere", () => {
    const at = (entries: Entry[], today: ISODate = "2032-04-01") =>
      menB(entries, today, illKid, "doctor_recommends");
    const given = {
      ...recommended,
      status: "protected",
      notes: [{ kind: "practice_open" }],
    };
    expect(at(["2032-02-10"]).status).toBe("due");
    expect(at([later("2032-02-10")])).toMatchObject(given);
    // Auch nach der zweiten: Wie viele nötig sind, hängt von der Erkrankung ab.
    expect(at([later("2032-02-10"), later("2032-03-10")])).toMatchObject(given);
    // Vor dem 5. Geburtstag zählt auch sie nach dem Kalender.
    expect(at([later("2029-02-01")], "2032-01-13")).toMatchObject(
      open(2, 2, "2029-03-01", "2029-06-01"),
    );
  });

  it("auch vor dem 5. Geburtstag, wenn der Kalender ohne sie schon abgelaufen war", () => {
    const at = (entries: Entry[], today: ISODate) =>
      menB(entries, today, illKid, "doctor_recommends");
    const practiceOpen = {
      ...recommended,
      status: "protected",
      notes: [{ kind: "practice_open" }],
    };
    // Die 2. Dosis läge am 14.01.2032. Nach 4 Wochen zählt sie schon am 11.01.
    const older = ["2031-12-14", later("2032-01-11")];
    // Beginn mit 13 Monaten: Die 3. Dosis läge 12 Monate nach der 2.
    const toddler = ["2028-03-01", "2031-12-01", later("2032-01-11")];
    for (const doses of [older, toddler])
      for (const today of ["2032-01-11", "2032-01-13", "2032-01-14"])
        expect(at(doses, today)).toMatchObject(practiceOpen);
    // Auch nach einer weiteren Dosis und wenn eine ältere nachgetragen wird
    const second = {
      ...later("2032-01-12"),
      createdAt: "2026-11-26T10:00:00.002Z",
    };
    expect(at([later("2031-12-15"), second], "2032-01-13")).toMatchObject(
      practiceOpen,
    );
    expect(at(["2031-12-14", later("2031-06-01")], "2032-01-13")).toMatchObject(
      practiceOpen,
    );
    // Ohne die Antwort der Praxis bleibt es beim Kalender.
    expect(menB(older, "2032-01-13", illKid)).toMatchObject(complete);
  });

  it("schließt sie die Serie noch nach dem Kalender ab, steht der Satz zur Praxis vom ersten Tag an", () => {
    const at = (
      entries: Entry[],
      today: ISODate,
      decision?: "doctor_recommends",
    ) => menB(entries, today, illKid, decision);
    const NOTE = { kind: "practice_open" };
    // Hätte die 2. Dosis noch am 13.01. gepasst, entscheidet bis dahin der Kalender.
    const inTime = ["2031-12-13", later("2032-01-11")];
    for (const today of ["2032-01-11", "2032-01-13"]) {
      const result = at(inTime, today, "doctor_recommends");
      expect(result).toMatchObject(complete);
      expect(result.notes).toEqual([NOTE]);
    }
    // Vom 5. Geburtstag an gilt die Empfehlung der Praxis.
    expect(at(inTime, "2032-01-14", "doctor_recommends")).toMatchObject({
      ...recommended,
      status: "protected",
      notes: [NOTE],
    });
    // Ohne Empfehlung, mit älteren Dosen und solange noch eine Dosis fehlt
    expect(at(inTime, "2032-01-13")).not.toHaveProperty("notes");
    expect(
      at(["2031-11-13", "2032-01-11"], "2032-01-13", "doctor_recommends"),
    ).not.toHaveProperty("notes");
    expect(
      at([later("2031-12-13")], "2032-01-05", "doctor_recommends"),
    ).not.toHaveProperty("notes");
  });
});

describe("childMeningococcalBRule: ungenaues Datum (S. 61; Entwurf, „Ungenaues Datum“)", () => {
  const notes = [{ kind: "imprecise" }];

  it("dreimal „2027“ ist eine vollständige Serie", () => {
    expect(
      menB([year("2027"), year("2027"), year("2027")], "2028-02-01"),
    ).toMatchObject({ ...complete, notes });
  });

  it("die 3. Dosis „2027“ kann nach den genauen Daten gewesen sein (S. 64)", () => {
    const doses = ["2027-03-14", "2027-05-14", year("2027")];
    expect(menB(doses, "2027-11-14")).toMatchObject({ ...complete, notes });
    expect(menB(doses, "2027-11-13")).toMatchObject(lastGap(6));
  });

  it("nur der Monat bekannt: der Abstand gilt, wenn er passen kann (S. 28, S. 64)", () => {
    const baby = ["2027-03-14", "2027-05-14"];
    expect(menB([...baby, month("2027-11")], "2028-02-01")).toMatchObject(
      complete,
    );
    expect(menB([...baby, month("2027-10")], "2028-02-01")).toMatchObject(
      lastGap(6),
    );
    const toddler = ["2028-03-01", "2028-05-20"];
    expect(menB([...toddler, month("2029-05")], "2029-07-01")).toMatchObject(
      complete,
    );
    expect(menB([...toddler, month("2029-04")], "2029-07-01")).toMatchObject(
      lastGap(12),
    );
  });

  it("Beginn ab 2 Jahren: 4 Wochen können zwischen „Februar“ und dem 1. März liegen, zwischen „Februar“ und dem 28. nicht", () => {
    const at = (second: ISODate) =>
      menB([month("2029-02"), second], "2029-03-10");
    expect(at("2029-03-01")).toMatchObject({ ...complete, notes });
    expect(at("2029-02-28")).toMatchObject({
      ...open(2, 2, "2029-03-28", "2029-06-28"),
      notes: [until, { kind: "not_counted", count: 1 }, ...notes],
    });
    // Der Monat kann auch nach dem genauen Datum gewesen sein.
    const after = (first: ISODate) =>
      menB([first, month("2029-03")], "2029-04-01");
    expect(after("2029-03-03")).toMatchObject(complete);
    expect(after("2029-03-04").status).not.toBe("protected");
  });

  it("der früheste mögliche Tag entscheidet, nach welcher Zeile die Serie läuft (Festlegung im Plan)", () => {
    // „2028“ beginnt vor dem 1., „2029“ vor dem 2. Geburtstag. War die Dosis
    // 2029 erst danach, schließt die 2. zu ihrem Termin ab.
    expect(menB([year("2028")], "2028-02-01")).toMatchObject({
      ...open(2, 3, "2028-03-01", "2028-04-01"),
      reason: schedule(1),
      notes: [until, ...notes],
    });
    expect(menB([year("2029")], "2029-02-01")).toMatchObject({
      ...open(2, 2, "2029-03-01", "2029-06-01"),
      reason: catchUp(1, 2),
      notes: [until, ...notes],
    });
    expect(menB([month("2029-02")], "2029-02-10")).toMatchObject(
      open(2, 2, "2029-03-01", "2029-06-01"),
    );
  });

  it("vollständig, wenn die 1. Dosis ab dem 2. Geburtstag gewesen sein kann (S. 28)", () => {
    const at = (born: ISODate, entries: Entry[]) =>
      menB(entries, "2029-12-10", person(born));
    // Geburtstag am 19.10., 4 Wochen später ist der 16.11.
    const october = (second: ISODate) =>
      at("2027-10-19", [month("2029-10"), second]);
    expect(october("2029-11-24")).toMatchObject({ ...complete, notes });
    expect(october("2029-11-16")).toMatchObject(complete);
    expect(october("2029-11-15").status).not.toBe("protected");
    // Der Geburtstag am letzten Tag des Zeitraums und einen Tag danach
    const doses = () => [month("2029-10"), "2029-11-28"];
    expect(at("2027-10-31", doses())).toMatchObject(complete);
    expect(at("2027-11-01", doses())).toMatchObject({
      dose: { number: 3, of: 3 },
    });
    // Vor dem 10.10. liegt „2029“ in jedem Fall vor dem Geburtstag, danach war
    // der 10.10. die 1. Dosis.
    expect(
      at("2027-10-19", [year("2029"), "2029-10-10", "2029-11-20"]).status,
    ).not.toBe("protected");
  });

  it("geplant wird vom frühesten möglichen Tag (Entwurf, „Ungenaues Datum“)", () => {
    expect(menB(["2028-03-01", month("2028-05")], "2028-06-10")).toMatchObject({
      ...open(3, 3, "2029-05-01", "2030-05-01"),
      notes: [until, ...notes],
    });
  });

  it("nach „Noch eine Dosis nötig“ schließt ein ungenauer Eintrag die Serie nicht ab", () => {
    const doses = [
      year("2027"),
      "2027-03-14",
      answered("2027-05-14", "another"),
    ];
    for (const today of ["2027-06-01", "2027-11-14"])
      expect(menB(doses, today)).toMatchObject(
        open(4, 4, "2027-11-14", "2027-12-14"),
      );
  });

  it("Beginn ab 2 Jahren: Nach dieser Antwort muss der Monat in der eingetragenen Reihenfolge passen", () => {
    const entry: Vaccination = {
      ...year("2030"),
      practice: { meningococcal_b: "another" },
    };
    // Ab dem 1. Januar gerechnet liegen 4 Wochen erst am 29. dazwischen.
    expect(menB([entry, "2030-01-29"], "2031-02-01")).toMatchObject(complete);
    // Mit 27 Tagen kam die 2. zu früh und zählt nicht.
    expect(menB([entry, "2030-01-28"], "2031-02-01")).toMatchObject(
      open(2, 2, "2030-02-28", "2030-05-28"),
    );
  });
});
