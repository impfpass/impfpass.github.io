import { addMonths, addYears } from "../../dates";
import type { ISODate } from "../../model";
import { ADULT_AGE } from "../ages";
import {
  childDoses,
  doseNotes,
  limitToOrder,
  possibleOrders,
  type Dose,
} from "../child/doses";
import { FOUR_WEEKS } from "../child/series";
import {
  childStatus,
  complete,
  laterOf,
  NOT_APPLICABLE,
  overdueAfter,
  unclear,
  withNotes,
} from "../child/status";
import { addInterval, nextDoseStatus } from "../helpers";
import type { Rule, RuleContext, RuleResult } from "../types";
import { eb4 } from "./eb4";
import { FI_GARDASIL_9 } from "./fachinfo";

/** Empfohlen von 9 bis 14 Jahren, nachzuholen bis zum 18. Geburtstag (S. 25). */
const FROM_AGE = 9;
/** Beginnt die Serie ab diesem Alter, sind drei Dosen nötig (S. 8, Anm. g). */
const THREE_DOSES_FROM_AGE = 15;

// Abstände in Monaten (FI Gardasil 9, 4.2).
/** Mit diesem Abstand genügen zwei Dosen (auch S. 8, Anm. g). */
const TWO_DOSE_GAP = 5;
const TWO_DOSE_LATEST = 13;
const SECOND_OF_THREE = 2;
/** Die 3. Dosis kommt frühestens so lange nach der 1. … */
const THIRD_AFTER_FIRST = 6;
/** … und nach der 2.; auch nach „Noch eine Dosis nötig“. */
const CLOSING_GAP = 3;

/** Stand nach einer Dosis; jede liegt so früh, wie es dafür möglich ist. */
interface Series {
  twoDoses: boolean;
  complete: boolean;
  counted: number;
  notCounted: number;
  first: ISODate;
  lastCounted: ISODate;
  /** Tag der letzten eingetragenen Dosis, ob sie zählt oder nicht. */
  last: ISODate;
}

function startWith(dose: Dose, birthDate: ISODate): Series {
  return {
    twoDoses: dose.from < addYears(birthDate, THREE_DOSES_FROM_AGE),
    complete: dose.v.practice?.hpv === "complete",
    counted: 1,
    notCounted: 0,
    first: dose.from,
    lastCounted: dose.from,
    last: dose.from,
  };
}

/**
 * Wie es mit dieser Dosis weitergehen kann. Bei ungenauem Datum sind es zwei
 * Möglichkeiten: Sie zählt, oder sie kam zu früh und dafür liegt der nächste
 * Abstand weiter zurück.
 */
function add(s: Series, dose: Dose): Series[] {
  if (s.complete) return [s];
  const answer = dose.v.practice?.hpv;
  const closingGap =
    s.counted >= 2 ? CLOSING_GAP : s.twoDoses ? TWO_DOSE_GAP : null;
  if (
    answer === "complete" ||
    (answer !== "another" &&
      closingGap !== null &&
      dose.to >= addMonths(s.last, closingGap))
  )
    return [{ ...s, complete: true, counted: s.counted + 1 }];

  const early = laterOf(dose.from, s.last);
  const counting = laterOf(early, addInterval(s.lastCounted, FOUR_WEEKS));
  const next: Series[] = [];
  if (counting <= dose.to)
    next.push({
      ...s,
      counted: s.counted + 1,
      lastCounted: counting,
      last: counting,
    });
  if (early < counting)
    next.push({ ...s, notCounted: s.notCounted + 1, last: early });
  return next;
}

/**
 * Eine vollständige Möglichkeit, sonst die mit den meisten zählenden Dosen und
 * mit Beginn vor dem 18. Geburtstag; nur so eine Serie geht danach weiter.
 */
function bestSeries(doses: Dose[], birthDate: ISODate): Series | null {
  if (doses.length === 0) return null;
  // Die Praxis kannte alle Einträge bis zu ihrer Antwort, dann gilt deren Reihenfolge.
  const orders = doses.some((dose) => dose.v.practice?.hpv === "another")
    ? [doses]
    : possibleOrders(doses);
  const all = orders.flatMap((order) => {
    const [first, ...rest] = limitToOrder(order);
    return rest.reduce<Series[]>(
      (states, dose) => states.flatMap((s) => add(s, dose)),
      [startWith(first, birthDate)],
    );
  });
  const birthday = addYears(birthDate, ADULT_AGE);
  return (
    all.find((s) => s.complete) ??
    all
      .filter((s) => s.first < birthday)
      .reduce((a, b) => (b.counted > a.counted ? b : a))
  );
}

/** Termin der nächsten Dosis und, wenn es einen gibt, der späteste (FI). */
function nextDates(s: Series): { due: ISODate; latest: ISODate | null } {
  if (s.counted === 1)
    return s.twoDoses
      ? {
          due: addMonths(s.last, TWO_DOSE_GAP),
          latest: addMonths(s.first, TWO_DOSE_LATEST),
        }
      : { due: addMonths(s.last, SECOND_OF_THREE), latest: null };
  const due = addMonths(s.last, CLOSING_GAP);
  return {
    due:
      s.counted === 2
        ? laterOf(due, addMonths(s.first, THIRD_AFTER_FIRST))
        : due,
    latest: null,
  };
}

function firstDose(ctx: RuleContext): RuleResult {
  const { birthDate } = ctx.person;
  const dueDate = addYears(birthDate, FROM_AGE);
  const overdueFrom = addYears(birthDate, THREE_DOSES_FROM_AGE);
  return {
    status: childStatus(dueDate, overdueFrom, ctx),
    dueDate,
    latestDate: null,
    overdueFrom,
    recommendedUntilAge: THREE_DOSES_FROM_AGE,
    dose: { number: 1, of: ctx.today < overdueFrom ? 2 : 3 },
    timing: "normal",
    reason: { kind: "hpv", adult: false },
  };
}

function nextDose(ctx: RuleContext, s: Series, adult: boolean): RuleResult {
  const { birthDate } = ctx.person;
  const { due, latest } = nextDates(s);
  // Auch nach einer Dosis vor dem 9. Geburtstag kommt die nächste nicht davor.
  const dueDate = laterOf(due, addYears(birthDate, FROM_AGE));
  const number = s.counted + 1;
  const base = {
    dueDate,
    dose: { number, of: s.twoDoses && number === 2 ? 2 : Math.max(number, 3) },
    timing: "follow_up",
    reason: { kind: "hpv", adult },
  } as const;
  if (adult)
    return {
      ...base,
      status: nextDoseStatus(dueDate, latest, ctx.today, ctx.leadMonths),
      latestDate: latest,
      source: eb4(61, "Kap. 6.3 Teilgeimpfte Personen"),
    };
  const usual = overdueAfter(dueDate, birthDate);
  const overdueFrom = latest ? laterOf(latest, usual) : usual;
  return {
    ...base,
    status: childStatus(dueDate, overdueFrom, ctx),
    latestDate: null,
    overdueFrom,
    source: FI_GARDASIL_9,
  };
}

export const hpvRule: Rule = {
  id: "hpv",
  diseases: ["hpv"],
  source: eb4(8, "Tab. 1B"),
  evaluate(ctx) {
    const { birthDate } = ctx.person;
    const birthday = addYears(birthDate, ADULT_AGE);
    const adult = ctx.today >= birthday;
    const doses = childDoses(ctx, "hpv");
    // Nach dem 18. Geburtstag geht nur eine vorher begonnene Serie weiter (S. 61).
    if (adult && !doses.some((dose) => dose.from < birthday))
      return NOT_APPLICABLE;

    const last = doses.at(-1);
    const series = bestSeries(doses, birthDate);
    if (!last || !series) return firstDose(ctx);

    const notes = doseNotes(doses, series.notCounted);
    if (series.complete)
      return adult ? NOT_APPLICABLE : complete(undefined, withNotes(notes));
    // Drei Dosen zählen, die letzte kam aber zu früh nach der vorigen.
    if (series.counted >= 3 && last.v.practice?.hpv !== "another")
      return adult
        ? NOT_APPLICABLE
        : {
            ...unclear(
              { kind: "last_gap", months: CLOSING_GAP },
              last.v.id,
              notes,
            ),
            source: FI_GARDASIL_9,
          };
    return { ...nextDose(ctx, series, adult), ...withNotes(notes) };
  },
};
