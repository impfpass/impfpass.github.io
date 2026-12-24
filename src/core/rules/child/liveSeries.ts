import { addDays, addMonths, addYears } from "../../dates";
import type { ISODate, Vaccination } from "../../model";
import { addInterval, type Interval } from "../helpers";
import { eb4 } from "../recommendations/eb4";
import type { Note, RuleContext, RuleResult } from "../types";
import {
  ageReached,
  doseNotes,
  gapAfter,
  isPossibleOrder,
  limitToOrder,
  possibleOrders,
  reaches,
  type Dose,
} from "./doses";
import { FOUR_WEEKS, primarySource } from "./series";
import { childStatus, complete, earlierOf, laterOf } from "./status";

export interface LiveOptions {
  /** Wogegen `other` schützt, für den Hinweis auf zu wenig Abstand. */
  other: Extract<Note, { kind: "too_close" }>["other"];
  /** Weitere Lebendimpfungen, von denen die nächste Dosis Abstand braucht. */
  alsoAfter: Dose[];
}

/**
 * Nach einer Dosis davor folgen noch zwei, und zwar „MMR/V“, also auch gegen
 * Windpocken (S. 15 mit Anmerkung a, S. 27).
 */
const MIN_AGE: Interval = { months: 9 };
/** 1. und 2. Dosis nach dem Impfkalender, Alter in Monaten (S. 8 Tab. 1A). */
export const FIRST_AGE = 11;
const SECOND_AGE = 15;
/** Nach einer 1. Dosis mit 9 oder 10 Monaten folgt die 2. in diesem Alter (S. 27). */
const SECOND_AGE_EARLY = 12;
const TOTAL = 2;

/** Die 2. Dosis folgt 4 bis 6 Wochen nach einer späten 1. (S. 65 bis 67). */
const SIX_WEEKS: Interval = { days: 42 };

const EARLY_SOURCE = eb4(15, "Tab. 2, Masern");

const latestFrom = (doses: Dose[]) => laterOf(...doses.map((d) => d.from));

/** Kann die 1. Dosis schon vor dem Alter von 11 Monaten gegeben worden sein? */
const startedEarly = (first: Dose, birthDate: ISODate) =>
  first.from < addMonths(birthDate, FIRST_AGE);

/** Ab diesem Tag zählt eine spätere Dosis als 2., je nach Alter bei der 1. */
function secondCountsFrom(first: Dose, birthDate: ISODate): ISODate {
  const firstAge = addMonths(birthDate, FIRST_AGE);
  const late = addInterval(laterOf(first.from, firstAge), FOUR_WEEKS);
  if (!startedEarly(first, birthDate)) return late;
  const early = addMonths(birthDate, SECOND_AGE_EARLY);
  return first.to >= firstAge ? earlierOf(early, late) : early;
}

/** Zählende Dosen, höchstens zwei, und die bis dahin nicht zählenden. */
interface LiveCount {
  counted: Dose[];
  notCounted: Dose[];
}

/**
 * Bei ungenauem Datum kann eine Dosis auch vor dem Mindestalter gewesen sein und
 * macht so den Platz für die folgenden frei. Hier zählt erst die mit der Nummer
 * `start`, die davor waren zu früh. Null, wenn das nicht sein kann.
 */
function startingAt(
  start: number,
  order: Dose[],
  birthDate: ISODate,
): Dose[] | null {
  // Widersprechen sich die Einträge, gilt die eingetragene Reihenfolge.
  if (!isPossibleOrder(order)) return start === 0 ? limitToOrder(order) : null;
  const minAge = addInterval(birthDate, MIN_AGE);
  const doses = order.map((dose, i) =>
    i < start
      ? { ...dose, to: earlierOf(dose.to, addDays(minAge, -1)) }
      : { ...dose, from: laterOf(dose.from, minAge) },
  );
  return isPossibleOrder(doses) ? limitToOrder(doses) : null;
}

function countLive(own: Dose[], birthDate: ISODate): LiveCount {
  const doses = own.filter((dose) => ageReached(dose, birthDate, MIN_AGE));
  const underAge = own.filter((dose) => !doses.includes(dose));
  const orders = possibleOrders(doses);
  for (const start of doses.keys())
    for (const order of orders) {
      const limited = startingAt(start, order, birthDate);
      if (!limited) continue;
      const day = secondCountsFrom(limited[start], birthDate);
      const second = limited.findIndex(
        (dose, i) => i > start && reaches(dose, day),
      );
      if (second < 0) continue;
      return {
        counted: [order[start], order[second]],
        notCounted: [
          ...underAge,
          ...order.slice(0, second).toSpliced(start, 1),
        ],
      };
    }
  const [first] = orders;
  return {
    counted: first.slice(0, 1),
    notCounted: [...underAge, ...first.slice(1)],
  };
}

type Reason = "gap" | "age" | "unknown";

/**
 * Warum `dose` nicht zählt, wenn `first` die 1. Dosis war. Der Abstand geht vor.
 * Am Alter liegt es nur nach frühem Beginn: Dann schließt erst eine Dosis ab dem
 * 1. Geburtstag ab.
 */
function reasonAfter(first: Dose, dose: Dose, birthDate: ISODate): Reason {
  const firstAge = addMonths(birthDate, FIRST_AGE);
  const birthday = addMonths(birthDate, SECOND_AGE_EARLY);
  if (
    !gapAfter(first, dose, FOUR_WEEKS) ||
    first.from >= firstAge ||
    dose.from >= birthday
  )
    return "gap";
  return first.to < firstAge &&
    dose.to < birthday &&
    dose.from >= addInterval(first.to, FOUR_WEEKS)
    ? "age"
    : "unknown";
}

/** Der Grund, wenn er an jedem möglichen Tag der Dosen derselbe ist. */
function reasonFor(dose: Dose, own: Dose[], birthDate: ISODate): Reason {
  const minAge = addInterval(birthDate, MIN_AGE);
  const old = own.filter((other) => other.to >= minAge);
  if (!old.includes(dose)) return "age";

  /** Als 1. Dosis lag sie vor allen anderen, die das Alter sicher hatten. */
  const asFirst = (d: Dose): Dose => {
    const ends = old
      .filter((other) => other !== d && other.from >= minAge)
      .map((other) => addDays(other.to, -1));
    return {
      ...d,
      from: laterOf(d.from, minAge),
      to: earlierOf(d.to, ...ends),
    };
  };
  const reasons = new Set<Reason>();
  for (const other of old) {
    if (other.from < minAge) reasons.add("age");
    if (other === dose) continue;
    for (const [a, b] of [
      [other, dose],
      [dose, other],
    ]) {
      const first = asFirst(a);
      const next = { ...b, from: laterOf(b.from, addDays(first.from, 1)) };
      if (first.from <= first.to && next.from <= next.to)
        reasons.add(reasonAfter(first, next, birthDate));
    }
  }
  const [reason = "unknown", ...more] = reasons;
  return more.length > 0 ? "unknown" : reason;
}

/** Ein Eintrag, der gegen eine Krankheit nicht zählt, und warum. */
export interface Uncounted {
  v: Vaccination;
  reason: Reason;
}

/** Die nicht zählenden Einträge der Dosen `own` gegen eine Krankheit. */
export const uncountedDoses = (own: Dose[], birthDate: ISODate): Uncounted[] =>
  countLive(own, birthDate).notCounted.map((dose) => ({
    v: dose.v,
    reason: reasonFor(dose, own, birthDate),
  }));

/**
 * Hinweise auf Einträge, die nicht zählen, je Grund einer. Ein Eintrag gegen
 * mehrere Krankheiten zählt darin einmal.
 */
export function notCountedNotes(uncounted: Uncounted[]): Note[] {
  return (["gap", "age", "unknown"] as const).flatMap((reason): Note[] => {
    const ids = uncounted.filter((r) => r.reason === reason).map((r) => r.v.id);
    if (ids.length === 0) return [];
    return [
      {
        kind: "not_counted",
        count: new Set(ids).size,
        ...(reason !== "gap" && { because: reason }),
      },
    ];
  });
}

/** Termin und Ende des Zeitraums, noch ohne Abstand zu anderen Impfungen. */
function datesByPlan(
  own: Dose[],
  first: Dose | undefined,
  birthDate: ISODate,
): { due: ISODate; overdueFrom: ISODate } {
  const age = (months: number) => addMonths(birthDate, months);
  if (!first) return { due: age(FIRST_AGE), overdueFrom: age(FIRST_AGE + 1) };
  // Geplant wird ab der letzten eingetragenen Dosis, ob sie zählt oder nicht.
  const last = latestFrom(own);
  const earliest = addInterval(last, FOUR_WEEKS);
  if (startedEarly(first, birthDate)) {
    const due = laterOf(age(SECOND_AGE_EARLY), earliest);
    return {
      due,
      overdueFrom: laterOf(addMonths(due, 1), age(SECOND_AGE_EARLY + 1)),
    };
  }
  return {
    due: laterOf(age(SECOND_AGE), earliest),
    overdueFrom: laterOf(age(SECOND_AGE + 1), addInterval(last, SIX_WEEKS)),
  };
}

/**
 * Verschiebt den Termin, bis 4 Wochen seit den anderen Lebendimpfungen um sind
 * (S. 40). `after` sind die Dosen, von denen er dann abhängt.
 */
function afterOthers(
  dates: { due: ISODate; overdueFrom: ISODate },
  others: Dose[],
  isFirst: boolean,
): { due: ISODate; overdueFrom: ISODate; after: Dose[] } {
  if (others.length === 0) return { ...dates, after: [] };
  const last = latestFrom(others);
  const due = addInterval(last, FOUR_WEEKS);
  if (due <= dates.due) return { ...dates, after: [] };
  return {
    due,
    overdueFrom: laterOf(
      dates.overdueFrom,
      isFirst ? addMonths(due, 1) : addDays(due, 14),
    ),
    after: others.filter((dose) => dose.from === last),
  };
}

/**
 * Weder am selben Tag noch mit 4 Wochen Abstand (S. 40). Bei ungenauem Datum gilt
 * beides als eingehalten, wenn es sein kann.
 */
const isTooClose = (earlier: Dose, later: Dose) =>
  later.from > earlier.to && !gapAfter(earlier, later, FOUR_WEEKS);

/**
 * Die zwei Dosen gegen Masern, Mumps, Röteln oder gegen Windpocken. `other` sind
 * die Dosen der jeweils anderen Impfung.
 */
export function liveSeries(
  own: Dose[],
  other: Dose[],
  ctx: RuleContext,
  opts: LiveOptions,
): RuleResult {
  const { birthDate } = ctx.person;
  const { counted } = countLive(own, birthDate);
  const first = counted.at(0);
  const next =
    counted.length === TOTAL
      ? null
      : afterOthers(
          datesByPlan(own, first, birthDate),
          [...other, ...opts.alsoAfter],
          !first,
        );

  const tooClose = counted.some((dose) =>
    other.some((o) => isTooClose(o, dose)),
  );
  const notes: Note[] = [
    // Ist nichts mehr offen, gibt es keinen Abstand mehr einzuhalten.
    ...(next ? [{ kind: "mmr_varicella_gap" } as const] : []),
    ...doseNotes([...own, ...(next?.after ?? [])], 0, {
      others: [
        ...notCountedNotes(uncountedDoses(own, birthDate)),
        ...(tooClose
          ? [{ kind: "too_close", other: opts.other } as const]
          : []),
      ],
    }),
  ];
  if (!next) return complete(undefined, { notes });

  const given = counted.length;
  const catchUp = (first?.from ?? ctx.today) >= addYears(birthDate, 1);
  return {
    status: childStatus(next.due, next.overdueFrom, ctx),
    dueDate: next.due,
    latestDate: null,
    overdueFrom: next.overdueFrom,
    dose: { number: given + 1, of: TOTAL },
    timing: first ? "follow_up" : "normal",
    reason: catchUp
      ? { kind: "catch_up", given, total: TOTAL }
      : {
          kind: "schedule",
          ages: [FIRST_AGE, SECOND_AGE],
          given,
          preterm: false,
        },
    source: catchUp
      ? // Alle Tabellen zum Nachholen nennen dasselbe, es gilt die zum Alter heute.
        primarySource("older", ctx)
      : first && startedEarly(first, birthDate)
        ? EARLY_SOURCE
        : primarySource("infant", ctx),
    notes,
  };
}
