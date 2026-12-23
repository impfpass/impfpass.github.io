import { shot } from "@/test/rules";
import { keepCreatedAt, mergedCreatedAt } from "./createdAt";
import type { DatePrecision, Vaccination } from "./model";

const CREATED = "2027-12-01T10:00:00.000Z";
const EDITED = "2028-03-19T10:00:00.000Z";
const NOW = "2028-12-01T10:00:00.000Z";

const entry = (
  date: string,
  datePrecision: DatePrecision,
  over: Partial<Vaccination> = {},
): Vaccination => ({
  ...shot(date, "boostrix-polio", datePrecision),
  id: "v1",
  createdAt: CREATED,
  updatedAt: EDITED,
  ...over,
});

describe("keepCreatedAt: seit wann die Dosis mit diesem Datum da steht", () => {
  const since = (
    old: Vaccination,
    change: Partial<Vaccination>,
    now = NOW,
  ): string =>
    keepCreatedAt(old, { ...old, ...change, updatedAt: now }).createdAt;
  const year2027 = entry("2027-01-01", "year");

  it.each<[string, Partial<Vaccination>]>([
    ["ein Jahr", { date: "2028-01-01" }],
    ["ein Monat", { date: "2028-05-01", datePrecision: "month" }],
    ["ein Tag", { date: "2028-05-10", datePrecision: "day" }],
    [
      "der Tag nach dem Eintragen",
      { date: "2027-12-02", datePrecision: "day" },
    ],
  ])(
    "beginnt das neue Datum später als der Eintrag, gilt jetzt: %s",
    (_name, change) => {
      expect(since(year2027, change)).toBe(NOW);
    },
  );

  it.each<[string, Partial<Vaccination>]>([
    ["früheres Jahr", { date: "2026-01-01" }],
    [
      "genauer Tag am Tag des Eintragens",
      { date: "2027-12-01", datePrecision: "day" },
    ],
    ["Monat des Eintragens", { date: "2027-12-01", datePrecision: "month" }],
    ["nur eine Notiz", { note: "links" }],
  ])("sonst bleibt der Zeitpunkt: %s", (_name, change) => {
    expect(since(year2027, change)).toBe(CREATED);
  });

  it("ein schon früher berichtigter Eintrag behält den Tag der Berichtigung", () => {
    const corrected = entry("2028-01-01", "year");
    expect(since(corrected, { note: "links" })).toBe(EDITED);
    expect(since(entry("2028-03-19", "day"), { note: "links" })).toBe(EDITED);
  });

  it("liegt auch die letzte Änderung vor dem Zeitraum, bleibt der Zeitpunkt", () => {
    const wrongClock = entry("2028-04-01", "month");
    expect(since(wrongClock, { note: "links" })).toBe(CREATED);
  });

  it("weiteres Speichern ändert nichts mehr", () => {
    const save = (
      old: Vaccination,
      change: Partial<Vaccination>,
      now: string,
    ) => keepCreatedAt(old, { ...old, ...change, updatedAt: now });
    const changed = save(year2027, { date: "2028-01-01" }, EDITED);
    const noted = save(changed, { note: "links" }, NOW);
    const again = save(noted, { batch: "X1" }, "2029-02-01T10:00:00.000Z");
    expect([changed, noted, again].map((v) => v.createdAt)).toEqual([
      EDITED,
      EDITED,
      EDITED,
    ]);
  });

  it("es zählt der Tag am Ort, nicht der in UTC", () => {
    // 31.12.2027, 23:30 UTC ist in Deutschland schon der 1. Januar.
    const newYear = "2027-12-31T23:30:00.000Z";
    expect(
      since(entry("2027-01-01", "year", { createdAt: newYear }), {
        date: "2028-01-01",
      }),
    ).toBe(newYear);
  });

  it("sonst ändert sich am Eintrag nichts", () => {
    const next = entry("2028-01-01", "year", { note: "neu", updatedAt: NOW });
    expect(keepCreatedAt(year2027, next)).toEqual({ ...next, createdAt: NOW });
  });
});

describe("mergedCreatedAt: zwei Einträge derselben Dosis", () => {
  const JUNE = "2028-06-01T10:00:00.000Z";
  const at = (createdAt: string, date = "2028-01-01") =>
    entry(date, "year", { createdAt });

  it("der frühere Zeitpunkt, der nicht vor dem Zeitraum liegt", () => {
    expect(mergedCreatedAt(at(EDITED), at(JUNE))).toBe(EDITED);
    expect(mergedCreatedAt(at(JUNE), at(EDITED))).toBe(EDITED);
    expect(mergedCreatedAt(at(JUNE), at(CREATED))).toBe(JUNE);
    expect(mergedCreatedAt(at(CREATED), at(JUNE))).toBe(JUNE);
  });

  it("liegen beide davor, der frühere", () => {
    const next = "2027-12-02T10:00:00.000Z";
    expect(mergedCreatedAt(at(next), at(CREATED))).toBe(CREATED);
    expect(mergedCreatedAt(at(CREATED), at(next))).toBe(CREATED);
  });
});
