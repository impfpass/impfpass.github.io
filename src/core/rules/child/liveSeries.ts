import { addDays, addMonths, addYears } from "../../dates";
import type { ISODate } from "../../model";
import { addInterval, type Interval } from "../helpers";
import { eb4 } from "../recommendations/eb4";
import type { Note, RuleContext, RuleResult } from "../types";
import {
  ageReached,
  gapAfter,
  gapPossible,
  limitToOrder,
  possibleOrders,
  type Dose,
} from "./doses";
import { FOUR_WEEKS, primarySource } from "./series";
import { childStatus, complete, earlierOf, laterOf } from "./status";

export interface LiveOptions {
  /** Wogegen `other` schützt, für den Hinweis auf zu wenig Abstand. */
  other: Extract<Note, { kind: "too_close" }>["other"];
  /** Jüngere Kinder brauchen danach noch zwei Dosen (S. 27). */
  minAgeMonths?: number;
  /** Weitere Lebendimpfungen, von denen die nächste Dosis Abstand braucht. */
  alsoAfter?: Dose[];
}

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

/** Ab diesem Tag zählt eine spätere Dosis als 2., je nach Alter bei der 1. */
function secondCountsFrom(first: Dose, birthDate: ISODate): ISODate {
  const firstAge = addMonths(birthDate, FIRST_AGE);
  const days: ISODate[] = [];
  if (first.from < firstAge) days.push(addMonths(birthDate, SECOND_AGE_EARLY));
  if (first.to >= firstAge)
    days.push(addInterval(laterOf(first.from, firstAge), FOUR_WEEKS));
  return earlierOf(...days);
}

/** Zählende Dosen, höchstens zwei, und die bis dahin nicht zählenden je Grund. */
interface LiveCount {
  counted: Dose[];
  /** Zu bald nach der 1. Dosis. */
  tooSoon: number;
  /** Vor dem Mindestalter oder, nach frühem Beginn, vor dem 1. Geburtstag. */
  tooYoung: number;
}

function countLive(
  own: Dose[],
  birthDate: ISODate,
  minAgeMonths: number | undefined,
): LiveCount {
  const doses =
    minAgeMonths === undefined
      ? own
      : own.filter((dose) =>
          ageReached(dose, birthDate, { months: minAgeMonths }),
        );
  if (doses.length === 0)
    return { counted: [], tooSoon: 0, tooYoung: own.length };

  const result = (first: Dose, skipped: Dose[], second?: Dose): LiveCount => {
    // Am Alter kann es nur nach frühem Beginn liegen. Dann ist der Abstand der
    // Grund, wenn er auch bei ungenauem Datum sicher zu kurz war.
    const early = first.from < addMonths(birthDate, FIRST_AGE);
    const tooSoon = skipped.filter(
      (dose) => !early || !gapPossible(first, dose, FOUR_WEEKS),
    ).length;
    return {
      counted: second ? [first, second] : [first],
      tooSoon,
      tooYoung: own.length - doses.length + skipped.length - tooSoon,
    };
  };

  for (const order of possibleOrders(doses)) {
    const limited = limitToOrder(order);
    const day = secondCountsFrom(limited[0], birthDate);
    const second = limited.findIndex((dose, i) => i > 0 && dose.to >= day);
    if (second > 0)
      return result(order[0], order.slice(1, second), order[second]);
  }
  return result(doses[0], doses.slice(1));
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
  if (first.from < age(FIRST_AGE)) {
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

const isImprecise = (dose: Dose) => dose.v.datePrecision !== "day";

/** Verschiebt den Termin, bis 4 Wochen seit den anderen Lebendimpfungen um sind (S. 40). */
function afterOthers(
  dates: { due: ISODate; overdueFrom: ISODate },
  others: Dose[],
  isFirst: boolean,
): { due: ISODate; overdueFrom: ISODate; imprecise: boolean } {
  if (others.length === 0) return { ...dates, imprecise: false };
  const last = latestFrom(others);
  const due = addInterval(last, FOUR_WEEKS);
  if (due <= dates.due) return { ...dates, imprecise: false };
  return {
    due,
    overdueFrom: laterOf(
      dates.overdueFrom,
      isFirst ? addMonths(due, 1) : addDays(due, 14),
    ),
    imprecise: others.some((dose) => dose.from === last && isImprecise(dose)),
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
  const { counted, tooSoon, tooYoung } = countLive(
    own,
    birthDate,
    opts.minAgeMonths,
  );
  const first = counted.at(0);
  const next =
    counted.length === TOTAL
      ? null
      : afterOthers(
          datesByPlan(own, first, birthDate),
          [...other, ...(opts.alsoAfter ?? [])],
          !first,
        );

  const notes: Note[] = [{ kind: "mmr_varicella_gap" }];
  if (tooSoon > 0) notes.push({ kind: "not_counted", count: tooSoon });
  if (tooYoung > 0)
    notes.push({ kind: "not_counted", count: tooYoung, because: "age" });
  if (counted.some((dose) => other.some((o) => isTooClose(o, dose))))
    notes.push({ kind: "too_close", other: opts.other });
  if (own.some(isImprecise) || next?.imprecise)
    notes.push({ kind: "imprecise" });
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
      : first && first.from < addMonths(birthDate, FIRST_AGE)
        ? EARLY_SOURCE
        : primarySource("infant", ctx),
    notes,
  };
}
