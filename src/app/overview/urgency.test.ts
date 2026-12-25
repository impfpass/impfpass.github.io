import type {
  Recommendation,
  RecommendationId,
  RecStatus,
  Timing,
} from "@/core/rules/types";
import { mostUrgent, urgencyOf } from "./urgency";

const TODAY = "2027-04-01";
const BABY = "2027-01-14";
const SIX: RecommendationId[] = [
  "td",
  "pertussis",
  "polio",
  "hib",
  "hepatitis_b",
];

function rec(
  id: RecommendationId,
  status: RecStatus,
  timing: Timing = "normal",
): Recommendation {
  return {
    id,
    diseases: [],
    status,
    dueDate: "2027-03-14",
    latestDate: null,
    dose: null,
    timing,
    reason: { kind: "none" },
    source: {
      edition: "Test",
      date: "2026-01-01",
      section: "Test",
      page: null,
      url: "https://example.org/",
    },
  };
}

it("zählt Karten: die Sechsfach-Impfung einmal", () => {
  const recs = SIX.map((id) => rec(id, "due"));
  expect(urgencyOf(recs, BABY, TODAY)).toEqual({ light: "orange", count: 1 });
  // Ab dem 5. Geburtstag ist jede Empfehlung eine eigene Karte.
  expect(urgencyOf(recs, "2022-04-01", TODAY)).toEqual({
    light: "orange",
    count: 5,
  });
});

it("Überfälliges geht vor: 1 überfällig und 3 fällig → red, 1", () => {
  const recs = [
    rec("mmr", "due"),
    rec("varicella", "due"),
    rec("pneumococcal", "overdue"),
    rec("tbe", "due"),
  ];
  expect(urgencyOf(recs, BABY, TODAY)).toEqual({ light: "red", count: 1 });
});

it("ohne Überfälliges und Fälliges zählt das bald Fällige, auch Jährliches", () => {
  const recs = [
    rec("mmr", "soon"),
    rec("influenza", "due", "season"),
    rec("hpv", "protected"),
  ];
  expect(urgencyOf(recs, BABY, TODAY)).toEqual({ light: "yellow", count: 2 });
  expect(urgencyOf([...recs, rec("tbe", "due")], BABY, TODAY)).toEqual({
    light: "orange",
    count: 1,
  });
});

it("Karten zum Besprechen, Geschütztes, Späteres und Abgelaufenes zählen nicht", () => {
  const recs = [
    rec("varicella", "discuss"),
    rec("rotavirus", "expired"),
    rec("pneumococcal", "declined"),
    rec("tbe", "not_needed"),
    rec("hpv", "protected"),
    rec("meningococcal_b", "future"),
  ];
  expect(urgencyOf(recs, BABY, TODAY)).toEqual({ light: null, count: 0 });
});

it("ohne Empfehlungen ist nichts fällig", () => {
  expect(urgencyOf([], BABY, TODAY)).toEqual({ light: null, count: 0 });
});

it("mostUrgent nimmt die dringendste Farbe aller Profile und zählt sie zusammen", () => {
  expect(
    mostUrgent([
      { light: "red", count: 1 },
      { light: "orange", count: 4 },
      { light: null, count: 0 },
      { light: "red", count: 2 },
    ]),
  ).toEqual({ light: "red", count: 3 });
  expect(
    mostUrgent([
      { light: "yellow", count: 2 },
      { light: "orange", count: 1 },
    ]),
  ).toEqual({ light: "orange", count: 1 });
  expect(mostUrgent([{ light: "yellow", count: 2 }])).toEqual({
    light: "yellow",
    count: 2,
  });
  expect(mostUrgent([{ light: null, count: 0 }])).toEqual({
    light: null,
    count: 0,
  });
});
