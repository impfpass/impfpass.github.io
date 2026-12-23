import { describe, expect, it } from "vitest";
import type {
  Decision,
  ISODate,
  PracticeAnswer,
  Vaccination,
} from "@/core/model";
import { freeShot, person, run, shot } from "@/test/rules";
import { pneumococcalRule } from "../recommendations/pneumococcal";
import { childPneumococcalRule } from "./pneumococcal";

const kid = person("2027-01-14");
const pretermKid = person("2027-01-14", { preterm: true });
const illKid = person("2027-01-14", { chronicIllness: true });

/** Ein Datum steht für eine taggenaue Dosis. */
type Entry = ISODate | Vaccination;

const pcv = (date: ISODate) => shot(date, "vaxneuvance");
const year = (y: string) => shot(`${y}-01-01`, "vaxneuvance", "year");
const month = (m: string) => shot(`${m}-01`, "vaxneuvance", "month");
const answered = (
  date: ISODate,
  pneumococcal: PracticeAnswer,
): Vaccination => ({ ...pcv(date), practice: { pneumococcal } });

const pneumo = (
  entries: Entry[],
  today: ISODate,
  who = kid,
  decision?: Decision["kind"],
) =>
  run(childPneumococcalRule, {
    person: who,
    vaccinations: entries.map((e) => (typeof e === "string" ? pcv(e) : e)),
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
  ages: [2, 4, 11],
  given,
  preterm: false,
});
const catchUp = (given: number, total: number) => ({
  kind: "catch_up",
  given,
  total,
});

/** Steht ab dem 1. Geburtstag bei jeder offenen Serie. */
const until = { kind: "catch_up_until", age: 2 };

const complete = {
  status: "protected",
  dueDate: null,
  dose: null,
  reason: { kind: "complete" },
};

const lastGap = {
  status: "discuss",
  dueDate: null,
  dose: null,
  reason: {
    kind: "discuss",
    topic: "unclear",
    cause: { kind: "last_gap", months: 6 },
  },
  source: { page: 40 },
};

const expired = (given: number) => ({
  status: "expired",
  dueDate: null,
  dose: null,
  reason: { kind: "expired", cause: "pneumococcal", given },
  source: { page: 65, section: "Tab. 11B" },
});

type Row = [doses: ISODate[], today: ISODate, expected: object];

describe("childPneumococcalRule: Beginn unter 12 Monaten (S. 8 Tab. 1A, S. 31, S. 64 Tab. 11A)", () => {
  it("heißt wie die Regel für Erwachsene, mit derselben Zielgruppe", () => {
    expect(childPneumococcalRule).toMatchObject({
      id: "pneumococcal",
      diseases: ["pneumococcal"],
      discussTopic: "chronic",
      discussTargetGroup: pneumococcalRule.discussTargetGroup,
    });
  });

  it("1. Dosis mit 2 Monaten, überfällig einen Monat später (S. 8)", () => {
    const at = (today: ISODate) => pneumo([], today).status;
    expect(at("2027-02-13")).toBe("future");
    expect(at("2027-02-14")).toBe("soon");
    expect(at("2027-03-13")).toBe("soon");
    expect(at("2027-03-14")).toBe("due");
    expect(at("2027-04-13")).toBe("due");
    expect(at("2027-04-14")).toBe("overdue");
    expect(pneumo([], "2027-03-14")).toMatchObject({
      ...open(1, 3, "2027-03-14", "2027-04-14"),
      timing: "normal",
      reason: schedule(0),
      source: { page: 8, section: "Tab. 1A" },
    });
  });

  it.each<Row>([
    [["2027-03-14"], "2027-03-20", open(2, 3, "2027-05-14", "2027-06-14")],
    // 8 Wochen nach der 1. Dosis, nicht 2 Monate
    [["2027-04-20"], "2027-04-25", open(2, 3, "2027-06-15", "2027-07-15")],
    [
      ["2027-03-14", "2027-05-14"],
      "2027-05-20",
      open(3, 3, "2027-12-14", "2028-01-14"),
    ],
    [
      ["2027-03-14", "2027-06-20"],
      "2027-06-25",
      open(3, 3, "2027-12-20", "2028-01-20"),
    ],
  ])(
    "Termine mit 8 Wochen und 6 Monaten Abstand (S. 31): %j, heute %s → %j",
    (doses, today, expected) => {
      const result = pneumo(doses, today);
      expect(result).toMatchObject({
        ...expected,
        timing: "follow_up",
        reason: schedule(doses.length),
        source: { page: 8 },
      });
      expect(result).not.toHaveProperty("notes");
    },
  );

  it("eine Dosis zählt ab 8 Wochen Abstand (S. 31, S. 61)", () => {
    expect(pneumo(["2027-03-14", "2027-05-09"], "2027-05-10")).toMatchObject({
      ...open(3, 3, "2027-12-14", "2028-01-14"),
      reason: schedule(2),
    });
    // 55 Tage: Der nächste Termin rechnet trotzdem ab dieser Dosis.
    expect(pneumo(["2027-03-14", "2027-05-08"], "2027-05-10")).toMatchObject({
      ...open(2, 3, "2027-07-03", "2027-08-03"),
      reason: schedule(1),
      notes: [{ kind: "not_counted", count: 1 }, { kind: "maybe_preterm" }],
    });
  });

  it("vollständig mit 6 Monaten vor der letzten Dosis, am Tag davor unklar (S. 31, S. 40)", () => {
    const at = (third: ISODate) =>
      pneumo(["2027-03-14", "2027-05-14", third], "2027-11-20");
    expect(at("2027-11-14")).toMatchObject(complete);
    expect(at("2027-11-13")).toMatchObject(lastGap);
  });
});

describe("childPneumococcalRule: Frühgeborene mit 2, 3, 4 und 11 Monaten (S. 8, S. 31)", () => {
  it.each<Row>([
    [[], "2027-03-13", open(1, 4, "2027-03-14", "2027-04-14")],
    [["2027-03-14"], "2027-03-20", open(2, 4, "2027-04-14", "2027-05-14")],
    // 4 Wochen nach der 1. Dosis, nicht 1 Monat
    [["2027-04-20"], "2027-04-25", open(2, 4, "2027-05-18", "2027-06-18")],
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
    // Fällt die 3. Dosis auf 11 Monate, schließt sie mit 6 Monaten Abstand ab.
    [
      ["2027-03-14", "2027-11-15"],
      "2027-11-20",
      open(3, 4, "2027-12-13", "2028-01-13"),
    ],
    [
      ["2027-03-14", "2027-11-16"],
      "2027-11-20",
      open(3, 3, "2028-05-16", "2028-06-16"),
    ],
  ])("Termine: %j, heute %s → %j", (doses, today, expected) => {
    expect(pneumo(doses, today, pretermKid)).toMatchObject({
      ...expected,
      reason: {
        kind: "schedule",
        ages: [2, 3, 4, 11],
        given: doses.length,
        preterm: true,
      },
    });
  });

  it("eine Dosis zählt ab 4 Wochen Abstand (S. 31)", () => {
    const given = (second: ISODate) =>
      pneumo(["2027-03-14", second], "2027-04-20", pretermKid).reason;
    expect(given("2027-04-11")).toMatchObject({ given: 2 });
    expect(given("2027-04-10")).toMatchObject({ given: 1 });
  });

  it("die 3. Dosis schließt ab 11 Monaten ab, am Tag davor nicht (S. 31)", () => {
    const at = (third: ISODate) =>
      pneumo(["2027-03-14", "2027-04-14", third], "2027-12-20", pretermKid);
    expect(at("2027-12-14")).toMatchObject(complete);
    expect(at("2027-12-13")).toMatchObject({
      status: "future",
      ...open(4, 4, "2028-06-13", "2028-07-13"),
    });
  });

  it("fehlt die Angabe, fragt die Detailseite danach (S. 8)", () => {
    expect(pneumo(["2027-03-14", "2027-04-14"], "2027-05-01").notes).toEqual([
      { kind: "not_counted", count: 1 },
      { kind: "maybe_preterm" },
    ]);
  });

  it("ab dem 1. Geburtstag gelten 8 Wochen wie für alle (S. 31, S. 65)", () => {
    expect(pneumo(["2028-02-01"], "2028-02-10", pretermKid)).toMatchObject(
      open(2, 2, "2028-03-28", "2028-04-28"),
    );
    expect(
      pneumo(["2028-02-01", "2028-03-27"], "2028-04-01", pretermKid),
    ).toMatchObject(open(2, 2, "2028-05-22", "2028-06-22"));
  });
});

describe("childPneumococcalRule: zwei Dosen ab dem 1. Geburtstag (S. 31, S. 65 Tab. 11B)", () => {
  it("ohne Dosis fehlen ab dem 1. Geburtstag zwei", () => {
    expect(pneumo([], "2028-01-13").dose).toEqual({ number: 1, of: 3 });
    expect(pneumo([], "2028-01-14")).toMatchObject({
      status: "overdue",
      ...open(1, 2, "2027-03-14", "2027-04-14"),
      reason: catchUp(0, 2),
      source: { page: 65, section: "Tab. 11B" },
    });
  });

  it("die 2. Dosis nach 8 Wochen", () => {
    expect(pneumo(["2028-02-01"], "2028-02-10")).toMatchObject({
      status: "future",
      ...open(2, 2, "2028-03-28", "2028-04-28"),
      timing: "follow_up",
      reason: catchUp(1, 2),
      source: { page: 65, section: "Tab. 11B" },
    });
    expect(pneumo(["2028-02-01", "2028-03-28"], "2028-04-01")).toMatchObject(
      complete,
    );
    expect(pneumo(["2028-02-01", "2028-03-27"], "2028-04-01")).toMatchObject({
      ...open(2, 2, "2028-05-22", "2028-06-22"),
      reason: catchUp(1, 2),
      notes: [until, { kind: "not_counted", count: 1 }],
    });
  });

  it("es genügen zwei Dosen mit 8 Wochen Abstand, auch mit einer dazwischen", () => {
    const at = (third: ISODate) =>
      pneumo(["2028-02-01", "2028-03-01", third], "2028-04-01");
    expect(at("2028-03-28")).toMatchObject(complete);
    expect(at("2028-03-27")).toMatchObject(
      open(2, 2, "2028-05-22", "2028-06-22"),
    );
  });

  it("war die letzte Dosis schon nach dem 1. Geburtstag, die nächste nach 8 Wochen", () => {
    expect(pneumo(["2027-06-14", "2028-01-20"], "2028-02-01")).toMatchObject({
      ...open(3, 3, "2028-03-16", "2028-04-16"),
      reason: catchUp(2, 3),
      source: { page: 65, section: "Tab. 11B" },
    });
    const at = (third: ISODate) =>
      pneumo(["2027-06-14", "2028-01-20", third], "2028-04-01");
    expect(at("2028-03-16")).toMatchObject(complete);
    expect(at("2028-03-15")).toMatchObject(
      open(3, 3, "2028-05-10", "2028-06-10"),
    );
  });

  it("die Grenze ist der 1. Geburtstag", () => {
    const at = (second: ISODate) =>
      pneumo(["2027-06-14", second], "2028-01-20");
    expect(at("2028-01-14")).toMatchObject(
      open(3, 3, "2028-03-10", "2028-04-10"),
    );
    expect(at("2028-01-13")).toMatchObject(
      open(3, 3, "2028-07-13", "2028-08-13"),
    );
    // Beginn am Tag vor dem Geburtstag: drei Dosen
    expect(pneumo(["2028-01-13"], "2028-01-20")).toMatchObject(
      open(2, 3, "2028-03-09", "2028-04-09"),
    );
    expect(pneumo(["2028-01-14"], "2028-01-20")).toMatchObject(
      open(2, 2, "2028-03-10", "2028-04-10"),
    );
    expect(pneumo(["2028-01-13", "2028-03-09"], "2028-04-01")).toMatchObject(
      open(3, 3, "2028-05-04", "2028-06-04"),
    );
    expect(pneumo(["2028-01-14", "2028-03-10"], "2028-04-01")).toMatchObject(
      complete,
    );
  });

  it("eine zu frühe Dosis ab dem 1. Geburtstag ist trotzdem die erste der beiden", () => {
    // 31 Tage nach der Dosis vom 20.12. zählt sie nicht als zweite der Serie.
    const doses = ["2027-12-20", "2028-01-20"];
    expect(pneumo(doses, "2028-02-01")).toMatchObject({
      ...open(2, 2, "2028-03-16", "2028-04-16"),
      notes: [until, { kind: "not_counted", count: 1 }],
    });
    expect(pneumo([...doses, "2028-03-16"], "2028-04-01")).toMatchObject(
      complete,
    );
  });
});

describe("childPneumococcalRule: unklar (S. 40; Entwurf, „Unklare Fälle“)", () => {
  const first = ["2027-03-14", "2027-05-14"];

  it("drei Dosen vor dem 1. Geburtstag ohne Abschluss", () => {
    const third = pcv("2027-07-14");
    expect(pneumo([...first, third], "2027-08-01")).toMatchObject({
      ...lastGap,
      reason: { ...lastGap.reason, answerFor: third.id, normalAge: null },
    });
  });

  it("die nächste schließt ab dem 1. Geburtstag mit 6 Monaten Abstand ab, am Tag davor nicht", () => {
    const at = (fourth: ISODate) =>
      pneumo([...first, "2027-07-14", fourth], "2028-02-01");
    expect(at("2028-01-14")).toMatchObject(complete);
    expect(at("2028-01-13")).toMatchObject(lastGap);
  });

  it("nie, wenn eine Dosis nach dem 1. Geburtstag lag: dann fehlt eine", () => {
    const early = ["2027-07-14", "2027-09-14", "2027-11-14"];
    expect(pneumo([...early, "2028-01-13"], "2028-01-20")).toMatchObject(
      lastGap,
    );
    expect(pneumo([...early, "2028-01-14"], "2028-01-20")).toMatchObject({
      ...open(5, 5, "2028-03-10", "2028-04-10"),
      reason: catchUp(4, 5),
    });
  });

  it("Frühgeborene erst mit vier Dosen (S. 31)", () => {
    const three = [...first, "2027-07-14"];
    expect(pneumo(three, "2027-08-01", pretermKid)).toMatchObject(
      open(4, 4, "2028-01-14", "2028-02-14"),
    );
    expect(
      pneumo([...three, "2027-09-14"], "2027-10-01", pretermKid),
    ).toMatchObject(lastGap);
  });

  it("„Keine weitere Dosis nötig“ schließt die Serie ab", () => {
    const doses = [...first, answered("2027-07-14", "complete")];
    for (const today of ["2027-08-01", "2029-01-14"])
      expect(pneumo(doses, today)).toMatchObject(complete);
  });

  it("„Noch eine Dosis nötig“: 6 Monate nach der letzten, dann gelten die normalen Regeln", () => {
    const doses = [...first, answered("2027-07-20", "another")];
    expect(pneumo(doses, "2027-08-01")).toMatchObject({
      status: "future",
      ...open(4, 4, "2028-01-20", "2028-02-20"),
      reason: catchUp(3, 4),
      source: { page: 40 },
    });
    const at = (fourth: Entry) => pneumo([...doses, fourth], "2028-02-01");
    expect(at("2028-01-20")).toMatchObject(complete);
    // Nach dem Geburtstag, aber vor den 6 Monaten: noch eine nach 8 Wochen
    expect(at("2028-01-19")).toMatchObject(
      open(5, 5, "2028-03-15", "2028-04-15"),
    );
    const early = pcv("2028-01-13");
    expect(at(early)).toMatchObject({
      ...lastGap,
      reason: { answerFor: early.id },
    });
  });

  it("die Antwort gilt auch bei zwei Dosen ab dem 1. Geburtstag", () => {
    const doses = ["2028-01-20", answered("2028-03-20", "another")];
    expect(pneumo(doses, "2028-04-01")).toMatchObject(
      open(3, 3, "2028-09-20", "2028-10-20"),
    );
    expect(pneumo([...doses, "2028-09-20"], "2028-10-01")).toMatchObject(
      complete,
    );
  });
});

describe("childPneumococcalRule: bis zum 2. Geburtstag (S. 61, S. 65 Tab. 11B, Anmerkung d)", () => {
  it.each<[ISODate[]]>([
    [[]],
    [["2027-03-14"]],
    [["2027-06-14", "2028-01-20"]],
  ])("eine unvollständige Serie wird danach nicht nachgeholt: %j", (doses) => {
    expect(pneumo(doses, "2029-01-13").status).toBe("overdue");
    expect(pneumo(doses, "2029-01-14")).toMatchObject(expired(doses.length));
    expect(pneumo(doses, "2029-01-14")).not.toHaveProperty("notes");
  });

  it("läge die nächste Dosis erst danach, ist sie schon jetzt abgelaufen (Entwurf, „Reihenfolge“)", () => {
    expect(pneumo(["2028-12-01"], "2028-12-01")).toMatchObject(expired(1));
    expect(pneumo(["2028-11-19"], "2028-11-20")).toMatchObject(expired(1));
    expect(pneumo(["2028-11-18"], "2028-11-20")).toMatchObject({
      status: "future",
      ...open(2, 2, "2029-01-13", "2029-02-13"),
    });
  });

  it("auch eine unklare Serie ist dann abgelaufen (Entwurf, „Reihenfolge“)", () => {
    const doses = ["2027-03-14", "2027-05-14", "2027-07-14"];
    expect(pneumo(doses, "2029-01-13")).toMatchObject(lastGap);
    expect(pneumo(doses, "2029-01-14")).toMatchObject(expired(3));
  });

  it("vollständig bleibt vollständig (S. 62)", () => {
    for (const doses of [
      ["2027-03-14", "2027-05-14", "2027-12-14"],
      ["2028-02-01", "2028-03-28"],
    ])
      expect(pneumo(doses, "2044-12-31")).toMatchObject(complete);
  });
});

describe("childPneumococcalRule: PPSV23 gehört nie zur Serie (S. 70 Tab. 12: ab 2 Jahren)", () => {
  const ppsv = (date: ISODate) => shot(date, "pneumovax-23");

  it("nach dem 2. Geburtstag vervollständigt es sie nicht", () => {
    const doses = ["2027-03-14", "2027-05-14"];
    expect(pneumo(doses, "2029-07-14")).toMatchObject(expired(2));
    expect(pneumo([...doses, ppsv("2029-08-01")], "2029-09-01")).toMatchObject(
      expired(2),
    );
    expect(pneumo([ppsv("2029-08-01")], "2029-09-01")).toMatchObject(
      expired(0),
    );
  });

  it("vor dem 2. Geburtstag eingetragen ändert es die Serie nicht", () => {
    expect(pneumo(["2028-02-01", ppsv("2028-03-28")], "2028-04-01")).toEqual(
      pneumo(["2028-02-01"], "2028-04-01"),
    );
  });

  it("am selben Tag verdeckt es den Konjugat-Impfstoff nicht", () => {
    const doses = [ppsv("2028-02-01"), "2028-02-01", "2028-03-28"];
    expect(pneumo(doses, "2028-04-01")).toMatchObject(complete);
  });
});

describe("childPneumococcalRule: chronische Erkrankung ab 2 Jahren (S. 17)", () => {
  const card = {
    status: "discuss",
    dueDate: null,
    dose: null,
    reason: { kind: "discuss", topic: "chronic", normalAge: null },
    source: { page: 17, section: "Tab. 2, Pneumokokken, Kategorie I" },
  };
  const series = ["2027-03-14", "2027-05-14", "2027-12-14"];

  it("Karte ab dem 2. Geburtstag, vorher die normale Regel", () => {
    expect(pneumo([], "2029-01-13", illKid)).toMatchObject({
      status: "overdue",
      ...open(1, 2, "2027-03-14", "2027-04-14"),
    });
    expect(pneumo(series, "2029-01-13", illKid)).toMatchObject(complete);
    for (const doses of [[], ["2027-03-14"], series])
      expect(pneumo(doses, "2029-01-14", illKid)).toMatchObject(card);
  });

  it("nach „Trifft nicht zu“ die normale Regel", () => {
    const at = (doses: Entry[]) =>
      pneumo(doses, "2029-01-14", illKid, "doctor_not_applicable");
    expect(at([])).toMatchObject(expired(0));
    expect(at(series)).toMatchObject(complete);
  });

  it("„Praxis empfiehlt sie“ ohne Dosis: fällig ohne Datum, nie überfällig", () => {
    for (const today of ["2029-01-14", "2044-12-31"])
      expect(pneumo([], today, illKid, "doctor_recommends")).toStrictEqual({
        status: "due",
        dueDate: null,
        latestDate: null,
        overdueFrom: null,
        dose: null,
        timing: "normal",
        reason: { kind: "indication", indication: "doctor" },
        source: expect.objectContaining(card.source),
      });
    // Vor dem 2. Geburtstag gilt der Kalender.
    expect(pneumo([], "2029-01-13", illKid, "doctor_recommends")).toMatchObject(
      { dueDate: "2027-03-14" },
    );
  });

  it.each(["synflorix", "prevenar-13", "vaxneuvance"])(
    "frühestens 1 Jahr nach einem Konjugat-Impfstoff (S. 17, S. 32 Tab. 4): %s",
    (product) => {
      const at = (today: ISODate) =>
        pneumo(
          [shot("2028-04-20", product)],
          today,
          illKid,
          "doctor_recommends",
        );
      expect(at("2029-04-19")).toMatchObject({
        status: "soon",
        dueDate: "2029-04-20",
        overdueFrom: null,
        reason: { kind: "indication", indication: "doctor" },
      });
      expect(at("2029-04-20").status).toBe("due");
      expect(at("2035-01-01").status).toBe("due");
    },
  );

  it("frühestens 6 Jahre nach PPSV23 (S. 17)", () => {
    const at = (today: ISODate) =>
      pneumo(
        [shot("2029-02-01", "pneumovax-23")],
        today,
        illKid,
        "doctor_recommends",
      );
    expect(at("2029-03-01")).toMatchObject({
      status: "future",
      dueDate: "2035-02-01",
      overdueFrom: null,
    });
    expect(at("2035-01-31").status).toBe("soon");
    expect(at("2035-02-01").status).toBe("due");
  });

  it("eine Dosis PCV20 schließt ab, mit und ohne Antwort der Praxis (S. 17)", () => {
    const doses = [...series, shot("2029-05-01", "prevenar-20")];
    for (const decision of ["doctor_recommends", undefined] as const)
      expect(pneumo(doses, "2029-06-01", illKid, decision)).toMatchObject({
        ...complete,
        source: card.source,
      });
  });

  const born2023 = person("2023-06-01", { chronicIllness: true });
  const practice = (doses: ISODate[], today: ISODate) =>
    pneumo(doses, today, born2023, "doctor_recommends");

  it("liegt der Abstand vor dem 2. Geburtstag, ist PCV20 erst an ihm fällig (S. 17)", () => {
    const doses = ["2023-08-01", "2023-10-01", "2024-05-02"];
    expect(practice(doses, "2025-05-31")).toMatchObject(complete);
    for (const today of ["2025-06-01", "2026-12-15"])
      expect(practice(doses, today)).toMatchObject({
        status: "due",
        dueDate: "2025-06-01",
        overdueFrom: null,
        reason: { kind: "indication", indication: "doctor" },
      });
  });

  it("liegt der Abstand nach dem 2. Geburtstag, gilt der Abstand (S. 17)", () => {
    const doses = ["2023-08-01", "2023-10-01", "2024-08-02"];
    expect(practice(doses, "2025-06-01")).toMatchObject({
      status: "soon",
      dueDate: "2025-08-02",
    });
    expect(practice(doses, "2025-08-01").status).toBe("soon");
    expect(practice(doses, "2025-08-02")).toMatchObject({
      status: "due",
      dueDate: "2025-08-02",
    });
  });

  const recommended = (doses: Entry[], today: ISODate = "2029-09-01") =>
    pneumo(doses, today, illKid, "doctor_recommends");
  const noProduct = (date: ISODate) => freeShot(date, ["pneumococcal"]);

  it("ohne Impfstoff zählt eine Dosis vor dem 2. Geburtstag als Konjugat-Impfstoff (S. 17, S. 31)", () => {
    const doses = ["2027-03-14", "2027-05-14", noProduct("2027-12-14")];
    expect(recommended(doses, "2029-01-14")).toMatchObject({
      status: "due",
      dueDate: "2029-01-14",
      overdueFrom: null,
    });
    expect(recommended([noProduct("2029-01-13")]).dueDate).toBe("2030-01-13");
    // Ab dem 2. Geburtstag kann es PPSV23 gewesen sein.
    expect(recommended([noProduct("2029-01-14")]).dueDate).toBe("2035-01-14");
    // „2029“ kann vor dem Geburtstag gelegen haben.
    expect(
      recommended([{ ...noProduct("2029-01-01"), datePrecision: "year" }]),
    ).toMatchObject({ dueDate: "2030-01-01", notes: [{ kind: "imprecise" }] });
  });

  describe("ein Hinweis bittet um den Impfstoff, wenn er fehlt und deshalb 6 Jahre gelten (S. 17)", () => {
    const missing = { kind: "pneumococcal_product" };
    const ppsv23 = (date: ISODate) => shot(date, "pneumovax-23");
    const notes = (...doses: Vaccination[]) =>
      recommended(doses, "2031-01-01").notes ?? [];

    it("ja: auch vor einer späteren Dosis mit kürzerem Abstand", () => {
      expect(notes(noProduct("2029-02-01"))).toEqual([missing]);
      expect(notes(noProduct("2029-02-01"), pcv("2030-02-01"))).toEqual([
        missing,
      ]);
    });

    it("steht vor dem Hinweis auf das ungefähre Datum", () => {
      const year: Vaccination = {
        ...noProduct("2030-01-01"),
        datePrecision: "year",
      };
      expect(notes(year)).toEqual([missing, { kind: "imprecise" }]);
    });

    it.each<[string, Vaccination[]]>([
      ["ohne Dosis", []],
      ["mit Impfstoff", [ppsv23("2029-02-01")]],
      [
        "eine Dosis mit Impfstoff bestimmt den Termin",
        [noProduct("2029-02-01"), ppsv23("2030-02-01")],
      ],
      [
        "der Impfstoff steht am selben Tag",
        [noProduct("2029-02-01"), ppsv23("2029-02-01")],
      ],
      // Dann war es ein Konjugat-Impfstoff, und es gilt 1 Jahr.
      ["vor dem 2. Geburtstag gegeben", [noProduct("2029-01-13")]],
    ])("nein: %s", (_name, doses) => {
      expect(notes(...doses)).toEqual([]);
    });
  });

  it("PCV20 schließt ab dem 2. Geburtstag mit einer Dosis ab, am Tag davor nicht (S. 17)", () => {
    const at = (date: ISODate) =>
      pneumo([shot(date, "prevenar-20")], "2029-02-01", illKid);
    expect(at("2029-01-14")).toMatchObject({
      ...complete,
      source: card.source,
    });
    expect(at("2029-01-13")).toMatchObject(card);
    const month20 = (m: string) => shot(`${m}-01`, "prevenar-20", "month");
    expect(pneumo([month20("2029-01")], "2029-02-01", illKid)).toMatchObject(
      complete,
    );
    expect(pneumo([month20("2028-12")], "2029-02-01", illKid)).toMatchObject(
      card,
    );
  });

  it("eine einzelne Dosis PCV20 als Baby zählt wie die anderen Konjugat-Impfstoffe (S. 17, S. 31)", () => {
    const baby = [shot("2027-03-14", "prevenar-20")];
    expect(pneumo(baby, "2029-01-14", illKid)).toMatchObject(card);
    expect(recommended(baby, "2029-01-14")).toMatchObject({
      status: "due",
      dueDate: "2029-01-14",
      overdueFrom: null,
    });
    expect(
      recommended([shot("2028-12-01", "prevenar-20")], "2029-02-01"),
    ).toMatchObject({ status: "future", dueDate: "2029-12-01" });
  });

  it("eine vollständige Serie mit PCV20 genügt (S. 17)", () => {
    const pcv20 = (...dates: ISODate[]) =>
      dates.map((date) => shot(date, "prevenar-20"));
    const baby = pcv20("2027-03-14", "2027-05-14");
    for (const doses of [
      [...baby, ...pcv20("2027-12-14")],
      pcv20("2028-02-01", "2028-03-28"),
    ]) {
      expect(pneumo(doses, "2029-01-14", illKid)).toMatchObject(complete);
      expect(recommended(doses)).toMatchObject(complete);
    }
    // PPSV23 nach dem 2. Geburtstag vervollständigt die Serie des Babys nicht.
    const withPpsv = [...baby, shot("2029-08-01", "pneumovax-23")];
    expect(pneumo(withPpsv, "2029-09-01", illKid)).toMatchObject(card);
    expect(recommended(withPpsv).dueDate).toBe("2035-08-01");
  });

  it.each(["year", "month"] as const)(
    "auch PPSV23 mit ungenauem Datum gehört nicht zur Serie des Babys, Genauigkeit %s (S. 70 Tab. 12)",
    (precision) => {
      const doses = [
        shot("2027-03-14", "prevenar-20"),
        shot("2027-05-14", "prevenar-20"),
        shot("2029-01-01", "pneumovax-23", precision),
      ];
      expect(pneumo(doses, "2030-02-01", illKid)).toMatchObject(card);
      expect(recommended(doses, "2030-02-01")).toMatchObject({
        status: "future",
        dueDate: "2035-01-01",
        notes: [{ kind: "imprecise" }],
      });
    },
  );

  it("die Serie des Babys endet am Tag vor dem 2. Geburtstag, auch bei ungenauem Datum (S. 65)", () => {
    const juneKid = person("2027-06-10", { chronicIllness: true });
    const at = (first: ISODate, second: Entry) =>
      pneumo([shot(first, "prevenar-20"), second], "2029-07-01", juneKid);
    // Vom 18.04. bis zum 09.06. sind es nur 52 Tage.
    expect(at("2029-04-18", month("2029-06"))).toMatchObject(card);
    expect(at("2029-04-18", "2029-06-13")).toMatchObject(card);
    // 56 Tage passen genau bis zum 09.06., am Tag darauf nicht mehr.
    expect(at("2029-04-14", month("2029-06"))).toMatchObject(complete);
    expect(at("2029-04-14", "2029-06-09")).toMatchObject(complete);
    expect(at("2029-04-15", month("2029-06"))).toMatchObject(card);
    expect(at("2029-04-15", "2029-06-10")).toMatchObject(card);
  });

  it("der spätere der beiden Abstände gilt, gleich in welcher Reihenfolge (S. 17, S. 32 Tab. 4)", () => {
    expect(
      recommended([
        shot("2029-02-01", "pneumovax-23"),
        shot("2029-08-01", "vaxneuvance"),
      ]).dueDate,
    ).toBe("2035-02-01");
    expect(
      recommended([
        shot("2029-02-01", "vaxneuvance"),
        shot("2029-08-01", "pneumovax-23"),
      ]).dueDate,
    ).toBe("2035-08-01");
    // Mehr als 5 Jahre später entscheidet wieder der Konjugat-Impfstoff.
    expect(
      recommended(
        [shot("2029-02-01", "pneumovax-23"), shot("2034-02-02", "vaxneuvance")],
        "2034-03-01",
      ).dueDate,
    ).toBe("2035-02-02");
  });

  it("Konjugat-Impfstoff und PPSV23 am selben Tag: 6 Jahre, gleich in welcher Reihenfolge eingetragen (S. 17)", () => {
    const both = [
      shot("2029-02-01", "vaxneuvance"),
      shot("2029-02-01", "pneumovax-23"),
    ];
    for (const doses of [both, [...both].reverse()])
      expect(recommended(doses).dueDate).toBe("2035-02-01");
  });

  it.each<[string, (string | null)[], ISODate]>([
    ["PCV13 und ohne Impfstoff", ["prevenar-13", null], "2030-02-01"],
    ["PCV15 und ohne Impfstoff", ["vaxneuvance", null], "2030-02-01"],
    ["PPSV23 und ohne Impfstoff", ["pneumovax-23", null], "2035-02-01"],
    [
      "PCV15, PPSV23 und ohne Impfstoff",
      ["vaxneuvance", "pneumovax-23", null],
      "2035-02-01",
    ],
    ["zweimal ohne Impfstoff", [null, null], "2035-02-01"],
    [
      "ohne Impfstoff neben einem gegen etwas anderes",
      ["boostrix", null],
      "2035-02-01",
    ],
  ])(
    "am selben Tag zählt der bekannte Impfstoff, gleich in welcher Reihenfolge: %s (S. 17)",
    (_name, products, dueDate) => {
      const doses = products.map((id) =>
        id ? shot("2029-02-01", id) : noProduct("2029-02-01"),
      );
      for (const list of [doses, doses.toReversed()])
        expect(recommended(list).dueDate).toBe(dueDate);
    },
  );

  it("nur mit dem Jahr zählt ein Eintrag ohne Impfstoff auch neben PCV15 vom 1. Januar (S. 17)", () => {
    const doses = [
      { ...noProduct("2030-01-01"), datePrecision: "year" as const },
      shot("2030-01-01", "vaxneuvance"),
    ];
    for (const list of [doses, doses.toReversed()])
      expect(recommended(list).dueDate).toBe("2036-01-01");
  });

  it("PCV20 und ein Eintrag ohne Impfstoff am selben Tag: PCV20 zählt (S. 17)", () => {
    const both = [noProduct("2029-05-01"), shot("2029-05-01", "prevenar-20")];
    for (const doses of [both, [...both].reverse()])
      expect(pneumo(doses, "2029-06-01", illKid)).toMatchObject({
        ...complete,
        source: card.source,
      });
  });

  describe("PCV20 und andere Einträge am selben Tag: Antworten der Praxis gelten in jeder Reihenfolge (S. 40)", () => {
    const orders = <T>(items: T[]): T[][] =>
      items.length === 0
        ? [[]]
        : items.flatMap((item, i) =>
            orders(items.toSpliced(i, 1)).map((rest) => [item, ...rest]),
          );
    const withAnswer = (entry: Vaccination, pneumococcal?: PracticeAnswer) =>
      pneumococcal ? { ...entry, practice: { pneumococcal } } : entry;

    /** Ohne Antwort offen: Am 02.07. fehlen noch Dosen. */
    const early = (...entries: Vaccination[]) =>
      orders(entries).map(
        (sameDay) => pneumo(sameDay, "2027-08-01").dose?.number ?? "complete",
      );
    /** Ohne Antwort vollständig mit der 3. Dosis. */
    const third = (...entries: Vaccination[]) =>
      orders(entries).map(
        (sameDay) =>
          pneumo(["2027-03-14", "2027-05-14", ...sameDay], "2028-01-01").dose
            ?.number ?? "complete",
      );
    const pcv20 = (date: ISODate, answer?: PracticeAnswer) =>
      withAnswer(shot(date, "prevenar-20"), answer);
    const free = (date: ISODate, answer?: PracticeAnswer) =>
      withAnswer(noProduct(date), answer);
    const [july, december] = ["2027-07-02", "2027-12-14"];

    it("die Antwort am anderen Eintrag geht nicht verloren", () => {
      expect(early(pcv20(july), free(july))).toEqual([2, 2]);
      expect(early(pcv20(july), free(july, "complete"))).toEqual([
        "complete",
        "complete",
      ]);
      expect(third(pcv20(december), free(december))).toEqual([
        "complete",
        "complete",
      ]);
      expect(third(pcv20(december), free(december, "another"))).toEqual([4, 4]);
    });

    it("widersprechen sich die Einträge, fehlt noch eine Dosis", () => {
      expect(early(pcv20(july, "another"), free(july, "complete"))).toEqual([
        2, 2,
      ]);
      expect(early(pcv20(july, "complete"), free(july, "another"))).toEqual([
        2, 2,
      ]);
    });

    it("bei drei Einträgen genauso", () => {
      const six = <T>(value: T) => Array<T>(6).fill(value);
      const vaxneuvance = withAnswer(pcv(july), "another");
      expect(early(pcv20(july), free(july, "complete"), pcv(july))).toEqual(
        six("complete"),
      );
      expect(early(pcv20(july), free(july, "complete"), vaxneuvance)).toEqual(
        six(2),
      );
      expect(
        early(pcv20(july, "complete"), free(july, "another"), vaxneuvance),
      ).toEqual(six(2));
    });
  });

  it("„2030“ schließt erst ab, wenn das Jahr begonnen hat (S. 17)", () => {
    const at = (today: ISODate) =>
      pneumo([shot("2030-01-01", "prevenar-20", "year")], today, illKid);
    expect(at("2029-12-31")).toMatchObject(card);
    expect(at("2030-01-01")).toMatchObject(complete);
  });

  it("ist das Datum der entscheidenden Dosis ungenau, sagt das ein Hinweis (Entwurf, „Ungenaues Datum“)", () => {
    const at = (doses: Entry[]) =>
      pneumo(doses, "2029-02-01", illKid, "doctor_recommends");
    expect(at([month("2028-04")])).toMatchObject({
      dueDate: "2029-04-01",
      notes: [{ kind: "imprecise" }],
    });
    expect(at([year("2027"), "2028-04-20"])).not.toHaveProperty("notes");
  });
});

describe("childPneumococcalRule: ungenaues Datum (S. 61; Entwurf, „Ungenaues Datum“)", () => {
  const notes = [{ kind: "imprecise" }];

  it("dreimal „2027“ ist eine vollständige Serie", () => {
    expect(
      pneumo([year("2027"), year("2027"), year("2027")], "2028-02-01"),
    ).toMatchObject({ ...complete, notes });
  });

  it("die 3. Dosis „2027“ kann nach den genauen Daten gewesen sein (S. 31)", () => {
    const doses = ["2027-03-14", "2027-05-14", year("2027")];
    expect(pneumo(doses, "2028-02-01")).toMatchObject({ ...complete, notes });
    // Sie liegt spätestens heute: Erst ab dem 14.11. passen 6 Monate dazwischen.
    expect(pneumo(doses, "2027-11-14")).toMatchObject(complete);
    expect(pneumo(doses, "2027-11-13")).toMatchObject(lastGap);
  });

  it("die 2. Dosis „2028“ kann nach dem 1. Geburtstag gewesen sein (S. 65)", () => {
    const doses = ["2027-06-14", year("2028")];
    // Gerechnet wird vom frühesten Tag, an dem sie als erste von zweien zählt.
    expect(pneumo(doses, "2028-02-01")).toMatchObject({
      ...open(3, 3, "2028-03-10", "2028-04-10"),
      notes: [until, ...notes],
    });
    const saved = { ...year("2028"), createdAt: "2028-02-01T08:00:00.000Z" };
    const at = (third: ISODate) =>
      pneumo(["2027-06-14", saved, third], "2028-03-10");
    expect(at("2028-03-10")).toMatchObject(complete);
    expect(at("2028-03-09").status).not.toBe("protected");
  });

  it("zweimal „2028“ sind zwei Dosen ab dem 1. Geburtstag, wenn 8 Wochen passen (S. 65)", () => {
    const at = (today: ISODate) =>
      pneumo([year("2028"), year("2028")], today).status;
    expect(at("2028-03-10")).toBe("protected");
    expect(at("2028-03-09")).not.toBe("protected");
  });

  it("„2028“ kann auch zwischen zwei genauen Dosen gelegen haben (S. 65)", () => {
    // Vom 14.01. bis 24.02. liegt sie nach dem Geburtstag und 8 Wochen vor dem 20.04.
    const at = (last: ISODate) =>
      pneumo(["2027-11-01", year("2028"), "2028-01-10", last], "2028-05-01");
    expect(at("2028-04-20")).toMatchObject({ ...complete, notes });
    expect(at("2028-03-10")).toMatchObject(complete);
    expect(at("2028-03-09").status).not.toBe("protected");
  });

  it("Zählen und langer Abstand müssen am selben Tag passen (S. 31, S. 40)", () => {
    // Geboren am 13.08.2027: „2028“ zählt ab dem 20.03., 8 Wochen nach dem 24.01.
    const august = person("2027-08-13");
    const at = (last: ISODate) =>
      pneumo([year("2028"), "2028-01-24", last], "2028-08-01", august);
    expect(at("2028-07-26")).toMatchObject(lastGap);
    expect(
      pneumo([year("2028"), "2028-01-24", "2028-09-20"], "2028-10-01", august),
    ).toMatchObject({ ...complete, notes });
  });

  it("dieselbe Dosis ist nicht beide auf einmal", () => {
    expect(pneumo([year("2028")], "2028-12-01")).toMatchObject({
      status: "overdue",
      ...open(2, 2, "2028-03-10", "2028-04-10"),
      reason: catchUp(1, 2),
    });
  });

  it("„Januar 2028“ kann am 1. Geburtstag oder danach gewesen sein, „Dezember 2027“ nicht", () => {
    const at = (last: string) =>
      pneumo(["2027-08-14", "2027-10-14", month(last)], "2028-02-01");
    expect(at("2028-01")).toMatchObject(open(4, 4, "2028-03-10", "2028-04-10"));
    expect(at("2027-12")).toMatchObject(lastGap);
  });

  it("nach „Noch eine Dosis nötig“ schließt ein ungenauer Eintrag die Serie nicht ab", () => {
    const doses = [
      year("2027"),
      "2027-03-14",
      answered("2027-05-14", "another"),
    ];
    for (const today of ["2027-06-01", "2027-11-14"])
      expect(pneumo(doses, today)).toMatchObject(
        open(4, 4, "2027-11-14", "2027-12-14"),
      );
  });

  it("ein Eintrag ohne Impfstoff zählt für die Serie mit (S. 61)", () => {
    expect(
      pneumo(
        [
          freeShot("2028-02-01", ["pneumococcal"]),
          freeShot("2028-03-28", ["pneumococcal"]),
        ],
        "2028-04-01",
      ),
    ).toMatchObject(complete);
  });
});
