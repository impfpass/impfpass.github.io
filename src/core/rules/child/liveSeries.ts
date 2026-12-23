import { addDays, addMonths, addYears } from "../../dates";
import type { ISODate } from "../../model";
import { addInterval, type Interval } from "../helpers";
import { eb4 } from "../recommendations/eb4";
import type { Note, RuleContext, RuleResult } from "../types";
import {
  ageReached,
  doseNotes,
  gapAfter,
  gapPossible,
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

/** Zählende Dosen, höchstens zwei, und die bis dahin nicht zählenden je Grund. */
interface LiveCount {
  counted: Dose[];
  /** Zu bald nach der 1. Dosis. */
  tooSoon: number;
  /** Vor dem Mindestalter oder, nach frühem Beginn, vor dem 1. Geburtstag. */
  tooYoung: number;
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
  const underAge = own.length - doses.length;
  if (doses.length === 0)
    return { counted: [], tooSoon: 0, tooYoung: underAge };

  const result = (
    counted: Dose[],
    skipped: Dose[],
    isTooSoon: (dose: Dose) => boolean,
  ): LiveCount => {
    const tooSoon = skipped.filter(isTooSoon).length;
    return { counted, tooSoon, tooYoung: underAge + skipped.length - tooSoon };
  };

  // Am Alter kann es nur nach frühem Beginn liegen. Dann ist der Abstand der
  // Grund, wenn er auch bei ungenauem Datum sicher zu kurz war.
  const orders = possibleOrders(doses);
  for (const start of doses.keys())
    for (const order of orders) {
      const limited = startingAt(start, order, birthDate);
      if (!limited) continue;
      const first = limited[start];
      const day = secondCountsFrom(first, birthDate);
      const second = limited.findIndex(
        (dose, i) => i > start && reaches(dose, day),
      );
      if (second < 0) continue;
      // Nach frühem Beginn schließt erst eine Dosis ab dem 1. Geburtstag ab.
      const early =
        startedEarly(first, birthDate) &&
        limited[second].to >= addMonths(birthDate, SECOND_AGE_EARLY);
      const { counted, tooSoon, tooYoung } = result(
        [order[start], order[second]],
        limited.slice(start + 1, second),
        (dose) => !early || !gapAfter(first, dose, FOUR_WEEKS),
      );
      return { counted, tooSoon, tooYoung: tooYoung + start };
    }
  const [first, ...skipped] = orders[0];
  const early = startedEarly(first, birthDate);
  return result(
    [first],
    skipped,
    (dose) => !early || !gapPossible(first, dose, FOUR_WEEKS),
  );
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
  const { counted, tooSoon, tooYoung } = countLive(own, birthDate);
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
    ...doseNotes([...own, ...(next?.after ?? [])], tooSoon, {
      tooYoung,
      others: tooClose ? [{ kind: "too_close", other: opts.other }] : [],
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
