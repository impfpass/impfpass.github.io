import type { DatePrecision } from "@/core/model";
import { freeShot, shot } from "@/test/rules";
import {
  boosterStatus,
  compareVersions,
  dosesOf,
  nextDoseStatus,
  nextInSeries,
  preferKnownProduct,
  rapidFourthDose,
  startStatus,
} from "./helpers";

describe("Statushilfen", () => {
  it("startStatus an den Grenzen des Vorlaufs", () => {
    expect(startStatus("2027-03-01", "2026-08-31", 6)).toBe("future");
    expect(startStatus("2027-03-01", "2026-09-01", 6)).toBe("soon");
    expect(startStatus("2027-03-01", "2027-02-28", 6)).toBe("soon");
    expect(startStatus("2027-03-01", "2027-03-01", 6)).toBe("due");
    expect(startStatus(null, "2026-01-01", 6)).toBe("due");
  });
  it("boosterStatus an den Grenzen", () => {
    expect(boosterStatus("2030-05-04", "2029-11-03", 6)).toBe("protected");
    expect(boosterStatus("2030-05-04", "2029-11-04", 6)).toBe("soon");
    expect(boosterStatus("2030-05-04", "2030-05-04", 6)).toBe("overdue");
  });
  it("nextDoseStatus mit Höchstabstand", () => {
    expect(nextDoseStatus("2027-01-01", "2027-05-01", "2026-06-30", 6)).toBe(
      "future",
    );
    expect(nextDoseStatus("2027-01-01", "2027-05-01", "2026-07-01", 6)).toBe(
      "soon",
    );
    expect(nextDoseStatus("2027-01-01", "2027-05-01", "2027-05-01", 6)).toBe(
      "due",
    );
    expect(nextDoseStatus("2027-01-01", "2027-05-01", "2027-05-02", 6)).toBe(
      "overdue",
    );
    expect(nextDoseStatus("2027-01-01", null, "2040-01-01", 6)).toBe("due");
  });
});

describe("dosesOf", () => {
  it("zählt doppelte Einträge am selben Tag einmal und lässt ausgeschlossene Impfstoffe weg", () => {
    const vs = [
      shot("2024-01-10", "td-immun"),
      shot("2020-05-04", "td-immun"),
      shot("2020-05-04", "boostrix"),
      shot("2019-01-01", "zostavax"),
    ];
    expect(dosesOf(vs, "tetanus").map((v) => v.date)).toEqual([
      "2020-05-04",
      "2024-01-10",
    ]);
    expect(dosesOf(vs, "zoster")).toHaveLength(1);
    expect(dosesOf(vs, "zoster", { exclude: ["zostavax"] })).toEqual([]);
  });

  it("Einträge mit nur Monat oder Jahr zählen einzeln, auch neben einer genauen Dosis vom selben Tag", () => {
    const at = (precision: DatePrecision) =>
      shot("2019-01-01", "rabipur", precision);
    const count = (...precisions: DatePrecision[]) =>
      dosesOf(precisions.map(at), "rabies").length;
    expect(count("year", "year", "year")).toBe(3);
    expect(count("month", "month")).toBe(2);
    expect(count("year", "month")).toBe(2);
    expect(count("day", "day")).toBe(1);
    // Die Folge in der Liste ändert nichts.
    expect(count("day", "day", "year")).toBe(2);
    expect(count("day", "year", "day")).toBe(2);
    expect(count("year", "day", "day")).toBe(2);
  });
});

describe("preferKnownProduct", () => {
  const unknown = freeShot("2025-01-01", ["pneumococcal"]);
  const pcv13 = shot("2025-01-01", "prevenar-13");
  const ppsv23 = shot("2025-01-01", "pneumovax-23");
  const prefer = (...vs: Parameters<typeof preferKnownProduct>[0]) =>
    preferKnownProduct(vs, "pneumococcal");

  it("lässt am selben Tag den Eintrag ohne Impfstoff weg, die Reihenfolge bleibt", () => {
    expect(prefer(unknown, pcv13)).toEqual([pcv13]);
    expect(prefer(pcv13, unknown, ppsv23)).toEqual([pcv13, ppsv23]);
  });

  it("behält ihn ohne bekannten Impfstoff gegen dieselbe Krankheit am selben Tag", () => {
    const boostrix = shot("2025-01-01", "boostrix");
    const nextDay = shot("2025-01-02", "prevenar-13");
    expect(prefer(unknown, unknown)).toEqual([unknown, unknown]);
    expect(prefer(unknown, boostrix)).toEqual([unknown]);
    expect(prefer(unknown, nextDay)).toEqual([unknown, nextDay]);
  });

  it.each(["month", "year"] as const)(
    "ungenaue Einträge zählen einzeln: %s",
    (datePrecision) => {
      const rough = { ...unknown, datePrecision };
      const roughPcv13 = { ...pcv13, datePrecision };
      expect(prefer(rough, pcv13)).toEqual([rough, pcv13]);
      expect(prefer(unknown, roughPcv13)).toEqual([unknown, roughPcv13]);
      expect(prefer(rough, roughPcv13)).toEqual([rough, roughPcv13]);
    },
  );
});

describe("nextInSeries", () => {
  it("ohne Dosis und mit einer Dosis", () => {
    const steps = [{ min: { months: 2 }, max: { months: 6 } }];
    expect(nextInSeries([], steps, "2026-11-27", 6)).toEqual({
      status: "due",
      dueDate: null,
      latestDate: null,
      dose: { number: 1, of: 2 },
      timing: "normal",
    });
    expect(
      nextInSeries([shot("2026-10-01", "shingrix")], steps, "2026-11-27", 6),
    ).toEqual({
      status: "soon",
      dueDate: "2026-12-01",
      latestDate: "2027-04-01",
      dose: { number: 2, of: 2 },
      timing: "follow_up",
    });
  });
});

describe("compareVersions", () => {
  it("vergleicht Datum, dann laufende Nummer als Zahl", () => {
    expect(compareVersions("2026-12-01.2", "2026-12-01.10")).toBeLessThan(0);
    expect(compareVersions("2027-01-01.1", "2026-12-31.9")).toBeGreaterThan(0);
    expect(compareVersions("2026-12-01.1", "2026-12-01.1")).toBe(0);
  });
});

describe("rapidFourthDose", () => {
  it("Schnellschema: 3. Dosis höchstens 2 Monate nach der 1. ergibt 4. Dosis nach 12 Monaten (Epid Bull 27/2026, S. 62, Tab. 6)", () => {
    const twinrix = [
      shot("2026-01-01", "twinrix"),
      shot("2026-01-08", "twinrix"),
      shot("2026-01-22", "twinrix"),
    ];
    expect(rapidFourthDose(twinrix, "2026-11-27", 6)).toEqual({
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
    expect(rapidFourthDose(engerix, "2027-01-02", 6)?.status).toBe("due");
    const standard = [
      shot("2026-01-01", "twinrix"),
      shot("2026-02-01", "twinrix"),
      shot("2026-07-01", "twinrix"),
    ];
    expect(rapidFourthDose(standard, "2026-11-27", 6)).toBeNull();
    expect(rapidFourthDose(twinrix.slice(0, 2), "2026-11-27", 6)).toBeNull();
  });
});

describe("Schnellschema und ungenaue Daten", () => {
  it("Schnellschema: 3. Dosis weniger als 4 Monate nach der 2. ergibt 4. Dosis (Epid Bull 4/2026, S. 40)", () => {
    const late = [
      shot("2026-01-10", "engerix-b"),
      shot("2026-02-10", "engerix-b"),
      shot("2026-03-12", "engerix-b"),
    ];
    expect(rapidFourthDose(late, "2026-11-27", 6)?.dueDate).toBe("2027-01-10");
    const monthFirst = [
      shot("2026-01-15", "engerix-b", "month"),
      shot("2026-02-20", "engerix-b"),
      shot("2026-03-20", "engerix-b"),
    ];
    expect(rapidFourthDose(monthFirst, "2026-11-27", 6)?.dueDate).toBe(
      "2027-01-01",
    );
    const fourMonths = [
      shot("2026-01-01", "engerix-b"),
      shot("2026-02-01", "engerix-b"),
      shot("2026-06-01", "engerix-b"),
    ];
    expect(rapidFourthDose(fourMonths, "2026-11-27", 6)).toBeNull();
  });

  it("Schnellschema: bei nur bekanntem Jahr ist der Abstand offen, kein Schnellschema", () => {
    const years = [
      shot("2019-01-01", "twinrix", "year"),
      shot("2019-02-01", "twinrix", "year"),
      shot("2019-07-01", "twinrix", "year"),
    ];
    expect(rapidFourthDose(years, "2026-11-27", 6)).toBeNull();
  });
});
