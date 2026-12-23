import { describe, expect, it } from "vitest";
import { freeShot, person, run, shot } from "@/test/rules";
import { hepatitisARule } from "./hepatitisA";

const TODAY = "2026-11-27";
const p = person("1985-05-05");
const check = (vaccinations: ReturnType<typeof shot>[]) =>
  run(hepatitisARule, { person: p, vaccinations, today: TODAY });

describe("hepatitisARule", () => {
  it("Hepatitis A: ohne Dosis keine Empfehlung (Epid Bull 27/2026, S. 61)", () => {
    expect(check([]).status).toBe("not_applicable");
    expect(hepatitisARule.id).toBe("hepatitis_a");
    expect(hepatitisARule.diseases).toEqual(["hepatitis_a"]);
    expect(hepatitisARule.source).toMatchObject({
      edition: "Epid Bull 27/2026",
      page: 61,
    });
  });

  it("Hepatitis A: 1 Dosis Einzelimpfstoff, 2. frühestens nach 6 Monaten (Epid Bull 27/2026, S. 61, Tab. 5)", () => {
    expect(check([shot("2026-08-27", "havrix")])).toMatchObject({
      status: "soon",
      dueDate: "2027-02-27",
      latestDate: null,
      dose: { number: 2, of: 2 },
      timing: "follow_up",
      reason: { kind: "started", given: 1, total: 2 },
      source: { page: 40 },
    });
  });

  it("Hepatitis A: 1 Dosis vor 8 Monaten ist fällig (Epid Bull 27/2026, S. 61, Tab. 5)", () => {
    expect(check([shot("2026-03-27", "havrix")])).toMatchObject({
      status: "due",
      dueDate: "2026-09-27",
    });
  });

  it("Hepatitis A: alte Einzeldosis wird nicht „überfällig“ (Epid Bull 4/2026, S. 40)", () => {
    expect(check([shot("2016-01-01", "havrix")])).toMatchObject({
      status: "due",
      latestDate: null,
    });
  });

  it("Hepatitis A: 2 Dosen Einzelimpfstoff, geschützt (Epid Bull 27/2026, S. 61)", () => {
    expect(
      check([shot("2020-01-01", "havrix"), shot("2020-08-01", "vaqta")]),
    ).toMatchObject({
      status: "protected",
      dueDate: null,
      dose: null,
      reason: { kind: "long_protection" },
    });
  });

  it("Hepatitis A: Twinrix nach 0, 1, 6 Monaten, geschützt (Epid Bull 27/2026, S. 62, Tab. 6)", () => {
    expect(
      check([
        shot("2026-01-01", "twinrix"),
        shot("2026-02-01", "twinrix"),
        shot("2026-07-01", "twinrix"),
      ]),
    ).toMatchObject({
      status: "protected",
      reason: { kind: "long_protection" },
    });
  });

  it("Hepatitis A: 1 Twinrix, 2. Dosis nach 1 Monat (Epid Bull 27/2026, S. 62, Tab. 6)", () => {
    expect(check([shot("2026-11-01", "twinrix")])).toMatchObject({
      status: "soon",
      dueDate: "2026-12-01",
      dose: { number: 2, of: 3 },
    });
  });

  it("Hepatitis A: 2 Twinrix, 3. Dosis 5 Monate nach der 2. (Epid Bull 27/2026, S. 62, Tab. 6)", () => {
    expect(
      check([shot("2026-01-01", "twinrix"), shot("2026-02-01", "twinrix")]),
    ).toMatchObject({
      status: "due",
      dueDate: "2026-07-01",
      dose: { number: 3, of: 3 },
    });
  });

  it("Hepatitis A: Twinrix-Schnellschema, 4. Dosis nach 12 Monaten (Epid Bull 4/2026, S. 23)", () => {
    expect(
      check([
        shot("2026-01-01", "twinrix"),
        shot("2026-01-08", "twinrix"),
        shot("2026-01-22", "twinrix"),
      ]),
    ).toMatchObject({
      dueDate: "2027-01-01",
      dose: { number: 4, of: 4 },
      reason: { kind: "rapid" },
      source: { page: 62, section: "Kap. 5.6.6 Impfschemata, Tab. 6" },
    });
  });

  it("Hepatitis A: Kann die Twinrix-Dosis „2009“ die letzte mit dem langen Abstand gewesen sein, ist es kein Schnellschema (Epid Bull 4/2026, S. 40)", () => {
    const at = (second: string, third: string) =>
      check([
        shot("2009-01-01", "twinrix", "year"),
        shot(second, "twinrix"),
        shot(third, "twinrix"),
      ]);
    expect(at("2009-03-15", "2009-05-15")).toMatchObject({
      status: "protected",
      reason: { kind: "long_protection" },
    });
    expect(at("2009-10-15", "2009-11-15")).toMatchObject({
      status: "due",
      reason: { kind: "rapid" },
    });
  });

  it("Hepatitis A: Twinrix-Schnellschema, von der 1. Dosis ist nur das Jahr bekannt (Epid Bull 27/2026, S. 62, Tab. 6)", () => {
    const saved = "2026-11-30T10:00:00.000Z";
    const doses = [
      shot("2026-01-01", "twinrix", "year"),
      shot("2026-03-08", "twinrix"),
      shot("2026-03-22", "twinrix"),
    ].map((v) => ({ ...v, createdAt: saved, updatedAt: saved }));
    expect(
      run(hepatitisARule, {
        person: person("1985-05-05"),
        vaccinations: doses,
        today: "2026-12-23",
      }),
    ).toMatchObject({
      status: "soon",
      dueDate: "2027-01-01",
      dose: { number: 4, of: 4 },
      reason: { kind: "rapid" },
      source: { page: 62, section: "Kap. 5.6.6 Impfschemata, Tab. 6" },
    });
  });

  it("Hepatitis A: gemischt, Twinrix und eine Einzeldosis ergeben 3. Dosis (Epid Bull 27/2026, S. 62)", () => {
    expect(
      check([shot("2026-01-01", "twinrix"), shot("2026-07-01", "havrix")]),
    ).toMatchObject({
      status: "soon",
      dueDate: "2026-12-01",
      dose: { number: 3, of: 3 },
    });
  });

  it("Hepatitis A: gemischt, 2 Einzeldosen machen vollständig (Epid Bull 27/2026, S. 61)", () => {
    expect(
      check([
        shot("2020-01-01", "havrix"),
        shot("2020-02-01", "twinrix"),
        shot("2020-08-01", "havrix"),
      ]).status,
    ).toBe("protected");
  });

  it("Hepatitis A: doppelt am selben Tag eingetragen zählt einmal (Epid Bull 27/2026, S. 61)", () => {
    expect(
      check([shot("2026-03-27", "havrix"), shot("2026-03-27", "havrix")]),
    ).toMatchObject({ dose: { number: 2, of: 2 } });
  });

  it("Hepatitis A: freie Eingabe nur gegen Hepatitis A zählt als Einzelimpfstoff (Epid Bull 27/2026, S. 61)", () => {
    expect(check([freeShot("2026-03-27", ["hepatitis_a"])])).toMatchObject({
      dose: { number: 2, of: 2 },
    });
  });

  it("Hepatitis A: freie Eingabe gegen Hepatitis A und B zählt wie Twinrix (Epid Bull 27/2026, S. 62)", () => {
    expect(
      check([freeShot("2026-03-27", ["hepatitis_a", "hepatitis_b"])]),
    ).toMatchObject({
      dose: { number: 2, of: 3 },
      dueDate: "2026-04-27",
    });
  });

  it("Hepatitis A: Dosen mit nur bekanntem Jahr oder Monat zählen einzeln (Epid Bull 27/2026, S. 61)", () => {
    expect(
      check([
        shot("2019-01-01", "havrix", "year"),
        shot("2019-08-01", "havrix", "year"),
      ]).status,
    ).toBe("protected");
    expect(
      check([
        shot("2019-01-01", "twinrix", "year"),
        shot("2019-02-01", "twinrix", "year"),
        shot("2019-07-01", "twinrix", "year"),
      ]).status,
    ).toBe("protected");
    expect(
      check([
        shot("2026-01-01", "twinrix", "month"),
        shot("2026-01-08", "twinrix", "month"),
        shot("2026-01-22", "twinrix", "month"),
      ]),
    ).toMatchObject({ dueDate: "2027-01-01", dose: { number: 4, of: 4 } });
  });

  it("Hepatitis A: Twinrix und Havrix am selben Tag zählen als Einzelimpfstoff, egal in welcher Reihenfolge (Epid Bull 27/2026, S. 61)", () => {
    for (const order of [
      [shot("2026-03-27", "twinrix"), shot("2026-03-27", "havrix")],
      [shot("2026-03-27", "havrix"), shot("2026-03-27", "twinrix")],
    ]) {
      expect(check(order)).toMatchObject({
        dose: { number: 2, of: 2 },
        dueDate: "2026-09-27",
      });
    }
  });

  it("Hepatitis A: Ein Eintrag ohne Impfstoff vom selben Tag meint die Dosis Twinrix und zählt nicht als Einzelimpfstoff, egal in welcher Reihenfolge (Epid Bull 27/2026, S. 62, Tab. 6)", () => {
    const vs = ["2026-01-10", "2026-02-10"].flatMap((date) => [
      freeShot(date, ["hepatitis_a"]),
      shot(date, "twinrix"),
    ]);
    for (const vaccinations of [vs, vs.toReversed()])
      expect(check(vaccinations)).toMatchObject({
        status: "due",
        dueDate: "2026-07-10",
        dose: { number: 3, of: 3 },
        reason: { kind: "started", given: 2, total: 3 },
      });
  });

  it("Hepatitis A: Havrix 720 oder 360 aus den 1990er-Jahren braucht 3 Dosen (Epid Bull 27/2026, S. 61)", () => {
    const old = (date: string, label: string) => ({
      ...shot(date, "havrix"),
      label,
    });
    expect(
      check([old("1995-01-01", "Havrix 720"), old("1995-08-01", "Havrix 720")]),
    ).toMatchObject({ status: "due", dose: { number: 3, of: 3 } });
    expect(
      check([old("1996-01-01", "Havrix 360"), old("1996-02-01", "Havrix 360")])
        .status,
    ).toBe("due");
    expect(
      check([
        old("2010-01-01", "Havrix 720 Kinder"),
        old("2010-08-01", "Havrix 720 Kinder"),
      ]).status,
    ).toBe("protected");
  });
});

describe("Hepatitis A bei Kindern: Wann „bald fällig“ beginnt (Entwurf, „Gemeinsame Begriffe“)", () => {
  const kid = person("2027-01-14");
  const at = (today: string, vaccinations: ReturnType<typeof shot>[]) =>
    run(hepatitisARule, { person: kid, vaccinations, today });
  const next = [shot("2028-02-01", "havrix")];
  const rapid = ["2027-12-01", "2027-12-08", "2027-12-22"].map((date) =>
    shot(date, "twinrix"),
  );
  // Der Termin liegt genau auf dem 2. Geburtstag, dort gilt schon der Vorlauf.
  const later = [shot("2028-07-14", "havrix")];

  it.each([
    ["2. Dosis", "2028-08-01", "2028-07-03", "future", next],
    ["2. Dosis", "2028-08-01", "2028-07-04", "soon", next],
    ["2. Dosis", "2028-08-01", "2028-07-31", "soon", next],
    ["2. Dosis", "2028-08-01", "2028-08-01", "due", next],
    // Auch mit 18 noch offen, dann nach den Regeln für Erwachsene.
    ["2. Dosis", "2028-08-01", "2045-01-14", "due", next],
    ["Schnellschema", "2028-12-01", "2028-11-02", "future", rapid],
    ["Schnellschema", "2028-12-01", "2028-11-03", "soon", rapid],
    ["ab 2 Jahren", "2029-01-14", "2028-07-13", "future", later],
    ["ab 2 Jahren", "2029-01-14", "2028-07-14", "soon", later],
  ])(
    "vor dem 2. Geburtstag 4 Wochen vorher, danach nach dem Vorlauf: %s, Termin %s, heute %s → %s",
    (_, dueDate, today, status, vaccinations) => {
      expect(at(today, vaccinations)).toMatchObject({ dueDate, status });
    },
  );
});
