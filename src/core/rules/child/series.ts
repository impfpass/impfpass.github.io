import { addMonths, addYears } from "../../dates";
import type { ISODate } from "../../model";
import { addInterval, type Interval } from "../helpers";
import type {
  Note,
  RecommendationId,
  RuleContext,
  UnclearCause,
} from "../types";
import {
  ageReached,
  gapAfter,
  gapPossible,
  possibleOrders,
  type Dose,
} from "./doses";
import { laterOf, overdueAfter } from "./status";

export interface PrimaryOptions {
  id: RecommendationId;
  /** Ab diesem Alter schließt eine einzige Dosis die Serie ab. */
  closeFromAge?: Interval;
  /** Fehlt der Wert, gilt die Angabe der Person. */
  preterm?: boolean;
}

/** Alter bei der 1. Dosis: unter 12 Monaten, bis 4 Jahre, ab 5 Jahren. */
type Start = "infant" | "toddler" | "older";

export type PrimaryState = {
  given: number;
  notCounted: number;
  preterm: boolean;
  start: Start;
} & (
  | { state: "complete"; closing: Dose }
  | {
      state: "unclear";
      cause: UnclearCause;
      /** Kennung der Impfung, zu der die Antwort der Praxis gehört. */
      answerFor: string;
    }
  | {
      state: "open";
      number: number;
      of: number;
      due: ISODate;
      overdueFrom: ISODate;
    }
);

/** Termin einer Dosis in Monaten: Alter und Abstand zur letzten Dosis. */
interface Step {
  age?: number;
  gap: number;
}

const FIRST: Step = { age: 2, gap: 0 };
const CLOSING: Step = { age: 11, gap: 6 };

/** Tab. 1A (S. 8) und Tab. 11A bis 11D (S. 64 bis 67). */
const STEPS: Record<Start | "preterm", Step[]> = {
  infant: [FIRST, { age: 4, gap: 2 }, CLOSING],
  preterm: [FIRST, { age: 3, gap: 1 }, { age: 4, gap: 1 }, CLOSING],
  toddler: [FIRST, { gap: 2 }, { gap: 6 }],
  older: [FIRST, { gap: 1 }, { gap: 6 }],
};

/** Vier Dosen für Frühgeborene gibt es nur bei Beginn unter 12 Monaten. */
const stepsFor = (start: Start, preterm: boolean) =>
  STEPS[start === "infant" && preterm ? "preterm" : start];

function startOf(date: ISODate, birthDate: ISODate): Start {
  if (date < addYears(birthDate, 1)) return "infant";
  return date < addYears(birthDate, 5) ? "toddler" : "older";
}

function isPreterm(ctx: RuleContext, opts: PrimaryOptions): boolean {
  return opts.preterm ?? ctx.person.answers.preterm === true;
}

/** Geht die Dosen der Reihe nach durch, bis eine die Serie abschließt. */
function walk(
  doses: Dose[],
  ctx: RuleContext,
  opts: PrimaryOptions,
): {
  start: Start;
  given: number;
  notCounted: number;
  closing: Dose | null;
} {
  const { birthDate } = ctx.person;
  const preterm = isPreterm(ctx, opts);
  const start = startOf(doses.at(0)?.from ?? ctx.today, birthDate);
  const countingGap = { days: start === "infant" && !preterm ? 56 : 28 };
  const closingGap = { months: start === "older" ? 5 : 6 };

  // Ab 11 Monaten schließt auch bei Frühgeborenen schon die dritte Dosis ab.
  const needed = (dose: Dose) =>
    preterm && !ageReached(dose, birthDate, { months: 11 }) ? 4 : 3;

  let given = 0;
  let notCounted = 0;
  let lastCounted: Dose | undefined;
  let previous: Dose | undefined;
  for (const dose of doses) {
    const answer = dose.v.practice?.[opts.id];
    const counts =
      lastCounted === undefined || gapPossible(lastCounted, dose, countingGap);
    const closesByAge =
      opts.closeFromAge !== undefined &&
      ageReached(dose, birthDate, opts.closeFromAge);
    // Der lange Abstand gilt zur vorigen Dosis, auch wenn sie nicht zählt.
    const closesByGap =
      counts &&
      previous !== undefined &&
      given + 1 >= needed(dose) &&
      gapAfter(previous, dose, closingGap);
    if (
      answer === "complete" ||
      (answer !== "another" && (closesByAge || closesByGap))
    )
      return { start, given: given + 1, notCounted, closing: dose };
    if (counts) {
      given += 1;
      lastCounted = dose;
    } else {
      notCounted += 1;
    }
    previous = dose;
  }
  return { start, given, notCounted, closing: null };
}

/** Termin und Ende des Zeitraums; ein Alter meint den ganzen Monat (S. 7). */
function stepDates(
  step: Step,
  last: ISODate | undefined,
  birthDate: ISODate,
): { due: ISODate; overdueFrom: ISODate } {
  const byAge =
    step.age === undefined ? undefined : addMonths(birthDate, step.age);
  const byGap = last === undefined ? undefined : addMonths(last, step.gap);
  const due = laterOf(...[byAge, byGap].filter((d) => d !== undefined));
  const overdueFrom = overdueAfter(due, birthDate);
  return {
    due,
    overdueFrom:
      step.age !== undefined && due === byAge
        ? laterOf(overdueFrom, addMonths(birthDate, step.age + 1))
        : overdueFrom,
  };
}

function nextDose(
  number: number,
  start: Start,
  doses: Dose[],
  ctx: RuleContext,
  opts: PrimaryOptions,
): { number: number; of: number; due: ISODate; overdueFrom: ISODate } {
  const { birthDate } = ctx.person;
  // Geplant wird ab der letzten eingetragenen Dosis, ob sie zählt oder nicht.
  const last = doses.length
    ? laterOf(...doses.map((dose) => dose.from))
    : undefined;
  const preterm = isPreterm(ctx, opts);
  const steps = stepsFor(start, preterm);

  let dates = stepDates(steps[number - 1] ?? { gap: 6 }, last, birthDate);
  let of = Math.max(number, steps.length);
  if (
    steps === STEPS.preterm &&
    number === 3 &&
    dates.due >= addMonths(birthDate, 11)
  ) {
    dates = stepDates(CLOSING, last, birthDate);
    of = 3;
  }
  if (
    opts.closeFromAge &&
    ctx.today >= addInterval(birthDate, opts.closeFromAge)
  )
    of = number;
  return { number, of, ...dates };
}

/** Grundimmunisierung: Welche Dosen zählen, welche schließt ab, was fehlt? */
export function primarySeries(
  doses: Dose[],
  ctx: RuleContext,
  opts: PrimaryOptions,
): PrimaryState {
  const preterm = isPreterm(ctx, opts);
  const last = doses.at(-1);
  // Die Praxis kannte alle Einträge. Sagt sie, dass eine Dosis fehlt, schließt
  // auch keine andere Reihenfolge die Serie ab.
  const another = last?.v.practice?.[opts.id] === "another";
  const orders = another ? [doses] : possibleOrders(doses);
  const walks = orders.map((order) => walk(order, ctx, opts));
  for (const { closing, ...facts } of walks) {
    if (closing) return { ...facts, preterm, state: "complete", closing };
  }

  // Ohne Abschluss gilt die eingetragene Reihenfolge.
  const { start, given, notCounted } = walks[0];
  const facts = { start, given, notCounted, preterm };
  if (last && !another && given >= stepsFor(start, preterm).length) {
    return {
      ...facts,
      state: "unclear",
      cause: { kind: "last_gap", months: start === "older" ? 5 : 6 },
      answerFor: last.v.id,
    };
  }
  return {
    ...facts,
    state: "open",
    ...nextDose(given + 1, start, doses, ctx, opts),
  };
}

/**
 * Könnte eine fehlende Angabe zur Frühgeburt erklären, warum Dosen nicht zählen
 * oder die Serie nicht vollständig ist?
 */
export function maybePreterm(
  doses: Dose[],
  ctx: RuleContext,
  opts: PrimaryOptions,
): boolean {
  if (isPreterm(ctx, opts)) return false;
  const term = primarySeries(doses, ctx, { ...opts, preterm: false });
  const preterm = primarySeries(doses, ctx, { ...opts, preterm: true });
  if (preterm.state === "complete" && term.state !== "complete") return true;
  return (
    ctx.today < addYears(ctx.person.birthDate, 1) && preterm.given > term.given
  );
}

export function primaryNotes(
  doses: Dose[],
  ctx: RuleContext,
  s: PrimaryState,
  opts: PrimaryOptions,
): Note[] {
  const notes: Note[] = [];
  if (s.notCounted > 0)
    notes.push({ kind: "not_counted", count: s.notCounted });
  if (maybePreterm(doses, ctx, opts)) notes.push({ kind: "maybe_preterm" });
  if (doses.some((dose) => dose.v.datePrecision !== "day"))
    notes.push({ kind: "imprecise" });
  return notes;
}
