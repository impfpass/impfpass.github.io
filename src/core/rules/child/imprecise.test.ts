import { describe, expect, it } from "vitest";
import { addDays, addMonths } from "@/core/dates";
import type { DatePrecision, ISODate, Vaccination } from "@/core/model";
import { person, run, shot } from "@/test/rules";
import { addInterval, type Interval } from "../helpers";
import type { Rule } from "../types";
import { childDoses, type Dose } from "./doses";
import { childHibRule } from "./hib";
import { childMeningococcalBRule } from "./meningococcalB";
import { childMmrRule } from "./mmr";
import { childPertussisRule } from "./pertussis";
import { childPneumococcalRule } from "./pneumococcal";
import { childPolioRule } from "./polio";
import { childRotavirusRule } from "./rotavirus";
import { childVaricellaRule } from "./varicella";

// Eine Serie mit ungenauen Daten ist genau dann vollständig, wenn es Tage gibt,
// mit denen sie es bei genauen Daten wäre. Hier sucht ein zweites, einfaches
// Verfahren solche Tage: Es setzt sie ein und fragt die Regel noch einmal.

/** Zufall mit festem Anfang (mulberry32), damit jeder Lauf dasselbe prüft. */
function randomFrom(seed: number) {
  let state = seed;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (from: number, to: number) =>
    from + Math.floor(next() * (to - from + 1));
  return { int, pick: <V>(values: V[]) => values[int(0, values.length - 1)] };
}
type Random = ReturnType<typeof randomFrom>;

/** Abstände und Altersgrenzen, an denen eine Regel anders entscheiden kann. */
const GAPS: Interval[] = [
  { days: 1 },
  { days: 28 },
  { days: 56 },
  { months: 5 },
  { months: 6 },
  { months: 12 },
];
const AGES: Interval[] = [
  { days: 42 },
  { months: 9 },
  { months: 11 },
  { months: 12 },
  { months: 24 },
];

/** Für jede Dosis ein eigener Tag, der früheste oder einer an einer Grenze. */
function* assignments(
  birthDate: ISODate,
  rest: Dose[],
  done: Vaccination[] = [],
): Generator<Vaccination[]> {
  if (rest.length === 0) yield done;
  const free = done.length > 0 ? addDays(done[done.length - 1].date, 1) : "";
  for (const dose of rest) {
    const earliest = dose.from > free ? dose.from : free;
    const days = new Set([
      earliest,
      ...AGES.map((age) => addInterval(birthDate, age)),
      ...done.flatMap((v) => GAPS.map((gap) => addInterval(v.date, gap))),
    ]);
    for (const date of days)
      if (earliest <= date && date <= dose.to)
        yield* assignments(
          birthDate,
          rest.filter((other) => other !== dose),
          [...done, { ...dose.v, date, datePrecision: "day" }],
        );
  }
}

/** Gegen Rotaviren wird vor dem Alter von 6 Wochen nicht geimpft (S. 34). */
function laterDay(dose: Dose, age: Interval, birthDate: ISODate): ISODate {
  const start = addInterval(birthDate, age);
  return dose.from < start && start <= dose.to ? start : dose.from;
}

function randomEntries(
  random: Random,
  birthDate: ISODate,
  products: string[],
): Vaccination[] {
  const { int, pick } = random;
  const count = int(2, 4);
  let imprecise = 0;
  let date = addMonths(birthDate, pick([2, 3, 9, 10, 11, 12]));
  return Array.from({ length: count }, (_, i) => {
    if (i > 0)
      date = addInterval(
        date,
        pick<Interval>([
          { days: int(1, 60) },
          { days: 28 },
          { days: 56 },
          { months: 6 },
          { months: int(2, 7) },
        ]),
      );
    const precision: DatePrecision =
      i === count - 1 && imprecise === 0
        ? "year"
        : imprecise < 2
          ? pick(["day", "month", "year"])
          : "day";
    if (precision !== "day") imprecise += 1;
    return shot(date, pick(products), precision);
  });
}

describe("ungenaue Daten: vollständig genau dann, wenn es mit einzelnen Tagen so sein kann (Entwurf, „Ungenaues Datum“)", () => {
  it.each<[string, Rule, string[], { preterm?: boolean }?]>([
    ["Kinderlähmung", childPolioRule, ["ipv-merieux"]],
    [
      "Kinderlähmung, Frühgeborene",
      childPolioRule,
      ["ipv-merieux"],
      { preterm: true },
    ],
    ["Keuchhusten", childPertussisRule, ["infanrix"]],
    ["Hib", childHibRule, ["act-hib"]],
    ["Pneumokokken", childPneumococcalRule, ["prevenar-20"]],
    ["Meningokokken B", childMeningococcalBRule, ["bexsero"]],
    ["Rotaviren", childRotavirusRule, ["rotarix", "rotarix", "rotateq"]],
    ["Masern, Mumps, Röteln", childMmrRule, ["priorix"]],
    ["Windpocken", childVaricellaRule, ["varivax"]],
  ])("%s", (_name, rule, products, answers) => {
    const random = randomFrom(2027);
    const fromAge = { days: rule.id === "rotavirus" ? 42 : 0 };
    const wrong: object[] = [];
    let complete = 0;
    for (let i = 0; i < 150; i++) {
      const birthDate = addDays("2027-01-01", random.int(0, 364));
      const vaccinations = randomEntries(random, birthDate, products);
      const last = vaccinations.map((v) => v.date).sort()[
        vaccinations.length - 1
      ];
      // Ein paar Tage Luft: Jeder Eintrag braucht einen eigenen Tag.
      const today = addDays(last, random.pick([3, 40, 370]));
      const who = person(birthDate, answers);
      const isComplete = (entries: Vaccination[]) =>
        run(rule, { person: who, vaccinations: entries, today }).status ===
        "protected";
      const doses = childDoses(
        {
          person: who,
          vaccinations,
          decision: undefined,
          today,
          leadMonths: 6,
          seasonDay: "09-01",
        },
        rule.diseases[0],
      ).map((dose) => ({ ...dose, from: laterDay(dose, fromAge, birthDate) }));

      let possible = false;
      for (const entries of assignments(birthDate, doses)) {
        possible = isComplete(entries);
        if (possible) break;
      }
      if (possible) complete += 1;
      if (isComplete(vaccinations) !== possible)
        wrong.push({
          birthDate,
          today,
          possible,
          entries: vaccinations.map((v) => `${v.date} ${v.datePrecision}`),
        });
    }
    expect(wrong).toEqual([]);
    // Beides kommt vor, sonst prüft der Vergleich nichts.
    expect(complete).toBeGreaterThan(15);
    expect(complete).toBeLessThan(135);
  });
});

describe("ungenaue Daten: Die nächste Dosis ist nie mehr als die letzte („4. Dosis von 3“)", () => {
  it.each<[string, Rule, string]>([
    ["Kinderlähmung", childPolioRule, "ipv-merieux"],
    ["Keuchhusten", childPertussisRule, "infanrix"],
    ["Hib", childHibRule, "act-hib"],
    ["Pneumokokken", childPneumococcalRule, "prevenar-20"],
    ["Meningokokken B", childMeningococcalBRule, "bexsero"],
  ])("%s, auch bei Frühgeborenen", (_name, rule, product) => {
    const random = randomFrom(2028);
    const wrong: object[] = [];
    let open = 0;
    for (let i = 0; i < 1000; i++) {
      const birthDate = addDays("2027-01-01", random.int(0, 364));
      const vaccinations = randomEntries(random, birthDate, [product]);
      const last = vaccinations.map((v) => v.date).sort()[
        vaccinations.length - 1
      ];
      const today = addDays(last, random.pick([3, 40, 120, 370]));
      const preterm = random.pick([true, false]);
      const { dose } = run(rule, {
        person: person(birthDate, { preterm }),
        vaccinations,
        today,
      });
      if (!dose) continue;
      open += 1;
      if (dose.number > dose.of)
        wrong.push({
          birthDate,
          preterm,
          today,
          dose,
          entries: vaccinations.map((v) => `${v.date} ${v.datePrecision}`),
        });
    }
    expect(wrong).toEqual([]);
    expect(open).toBeGreaterThan(100);
  });
});
