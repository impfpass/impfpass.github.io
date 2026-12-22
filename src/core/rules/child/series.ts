import { addMonths, addYears } from "../../dates";
import type { ISODate } from "../../model";
import { addInterval, type Interval } from "../helpers";
import { eb4 } from "../recommendations/eb4";
import type {
  ExpiredCause,
  Note,
  RecommendationId,
  RuleContext,
  RuleResult,
  SourceRef,
  UnclearCause,
} from "../types";
import { gapPossible, limitToOrder, possibleOrders, type Dose } from "./doses";
import {
  childStatus,
  earlierOf,
  expired,
  laterOf,
  overdueAfter,
  unclear,
  withNotes,
} from "./status";

export interface PrimaryOptions {
  id: RecommendationId;
  /** Fehlt der Wert, gelten die Termine der Sechsfach-Impfung. */
  plan?: SeriesPlan;
  /** Ab diesem Alter schließt eine einzige Dosis die Serie ab. */
  closeFromAge?: Interval;
  /** Fehlt der Wert, gilt die Angabe der Person. */
  preterm?: boolean;
  /** Hepatitis B mit einer Dosis in der ersten Lebenswoche: eigener Plan (S. 24). */
  birthDose?: boolean;
  /**
   * Die Praxis hat „Noch eine Dosis nötig“ schon an einer früheren Dosis
   * geantwortet. Sonst gilt nur die Antwort an der letzten.
   */
  another?: boolean;
  /** Ab diesem Alter wird eine unvollständige Serie nicht fortgesetzt (S. 61). */
  until?: { age: Interval; cause: ExpiredCause; source: SourceRef };
}

/** Termin einer Dosis: Alter in Monaten und Abstand zur letzten Dosis. */
export interface Step {
  age?: number;
  gap: Interval;
  /** Spätester Abstand, danach ist sie überfällig; sonst gilt die übliche Frist. */
  latest?: Interval;
}

/** Langer Abstand vor der letzten Dosis und wo er steht. */
export interface ClosingGap {
  months: 5 | 6 | 12;
  source: SourceRef;
}

/** Eine Zeile der Tabelle: Was gilt bei Beginn in diesem Alter? */
export interface PlanRow {
  steps: Step[];
  /** Ab diesem Abstand zur letzten zählenden zählt eine Dosis. */
  counts: Interval;
  /** Fehlt er, genügt es, dass die letzte Dosis zählt. */
  closing?: ClosingGap;
  /** Nach „Noch eine Dosis nötig“; sonst 6 Monate nach der letzten. */
  extra?: Step;
}

export interface SeriesPlan {
  rows: Record<Exclude<Start, "birth">, PlanRow> & {
    /** Beginn unter 12 Monaten; fehlt die Zeile, gilt für Frühgeborene „infant“. */
    preterm?: PlanRow;
  };
  /** Ab diesem Alter gilt „older“, sonst ab 5 Jahren. */
  olderFromAge?: Interval;
  /**
   * Zwei Dosen ab diesem Alter mit diesem Abstand genügen, auch nach früheren
   * Dosen. Nach der ersten ist die nächste deshalb nach diesem Abstand dran.
   */
  twoDoses?: { fromAge: Interval; gap: Interval };
}

/**
 * Alter bei der 1. Dosis: unter 12 Monaten, bis 4 Jahre, ab 5 Jahren (oder ab
 * `olderFromAge`). „birth“ steht für den eigenen Plan mit einer Dosis in der
 * ersten Lebenswoche.
 */
type Start = "birth" | "infant" | "toddler" | "older";

/**
 * Wonach sich die nächste Dosis richtet: nach der Tabelle zum Beginn, nach dem
 * Alter, weil jetzt weniger Dosen genügen, oder nach der Praxis.
 */
type Basis = "start" | "age" | "practice";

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
      /** Kennung der Impfung, zu der die Antwort der Praxis gehört; null ohne Knöpfe. */
      answerFor: string | null;
    }
  | {
      state: "open";
      number: number;
      of: number;
      due: ISODate;
      overdueFrom: ISODate;
      basis: Basis;
    }
);

/** Mit 11 Monaten ist die letzte Dosis dran. */
const CLOSING_AGE = 11;

export const FIRST: Step = { age: 2, gap: {} };
export const CLOSING: Step = { age: CLOSING_AGE, gap: { months: 6 } };
/** Wenn die Praxis noch eine Dosis verlangt oder die Tabelle zu Ende ist. */
const EXTRA: Step = { gap: { months: 6 } };

const GAP_SOURCE = eb4(40, "Kap. 4.5 Impfabstände");

export const FOUR_WEEKS: Interval = { days: 28 };
export const EIGHT_WEEKS: Interval = { days: 56 };
export const SIX_MONTHS: ClosingGap = { months: 6, source: GAP_SOURCE };
const FIVE_MONTHS: ClosingGap = { months: 5, source: GAP_SOURCE };

/** Tab. 1A (S. 8) und Tab. 11A bis 11D (S. 64 bis 67). */
const PRIMARY_PLAN: SeriesPlan = {
  rows: {
    infant: {
      steps: [FIRST, { age: 4, gap: { months: 2 } }, CLOSING],
      counts: EIGHT_WEEKS,
      closing: SIX_MONTHS,
    },
    preterm: {
      steps: [
        FIRST,
        { age: 3, gap: { months: 1 } },
        { age: 4, gap: { months: 1 } },
        CLOSING,
      ],
      counts: FOUR_WEEKS,
      closing: SIX_MONTHS,
    },
    toddler: {
      steps: [FIRST, { gap: { months: 2 } }, { gap: { months: 6 } }],
      counts: FOUR_WEEKS,
      closing: SIX_MONTHS,
    },
    older: {
      steps: [FIRST, { gap: { months: 1 } }, { gap: { months: 6 } }],
      counts: FOUR_WEEKS,
      closing: FIVE_MONTHS,
    },
  },
};

/**
 * 0-1-6 oder 0-1-2-12 Monate, das weiß nur die Praxis (S. 24). Die App nennt
 * einen Termin erst nach „Noch eine Dosis nötig“.
 */
const BIRTH_ROW: PlanRow = {
  steps: [],
  counts: FOUR_WEEKS,
  closing: FIVE_MONTHS,
};

const planOf = (opts: PrimaryOptions) => opts.plan ?? PRIMARY_PLAN;

function rowFor(start: Start, preterm: boolean, plan: SeriesPlan): PlanRow {
  if (start === "birth") return BIRTH_ROW;
  // Vier Dosen für Frühgeborene gibt es nur bei Beginn unter 12 Monaten.
  if (start === "infant" && preterm)
    return plan.rows.preterm ?? plan.rows.infant;
  return plan.rows[start];
}

/** So viele zählende Dosen gehören zur Serie. */
function dosesNeeded(
  start: Start,
  preterm: boolean,
  opts: PrimaryOptions,
): number {
  if (start === "birth") return preterm ? 4 : 3;
  return rowFor(start, preterm, planOf(opts)).steps.length;
}

function startOf(date: ISODate, birthDate: ISODate, plan: SeriesPlan): Start {
  if (date < addYears(birthDate, 1)) return "infant";
  const older = addInterval(birthDate, plan.olderFromAge ?? { years: 5 });
  return date < older ? "toddler" : "older";
}

function isPreterm(ctx: RuleContext, opts: PrimaryOptions): boolean {
  if (!planOf(opts).rows.preterm) return false;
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
  const start = opts.birthDose
    ? "birth"
    : startOf(doses.at(0)?.from ?? ctx.today, birthDate, planOf(opts));
  const { twoDoses } = planOf(opts);
  const row = rowFor(start, preterm, planOf(opts));
  const needed = dosesNeeded(start, preterm, opts);
  // Von den vier Dosen der Frühgeborenen genügen mit 11 Monaten drei.
  const closesFrom = start === "birth" ? needed : Math.min(needed, 3);

  // Fürs Zählen gelten alle möglichen Tage, für den Abschluss nur die, die in
  // dieser Reihenfolge bleiben.
  const limited = limitToOrder(doses);

  /**
   * Die Dosis mit den Tagen, an denen sie die Serie abschließt, sonst null.
   * `number` ist null, wenn sie nicht zählt, `lastCounted` die Stelle der letzten
   * zählenden davor.
   */
  const closingBy = (
    i: number,
    number: number | null,
    lastCounted: number,
  ): Dose | null => {
    const dose = limited[i];
    const days: ISODate[] = [];
    if (opts.closeFromAge) days.push(addInterval(birthDate, opts.closeFromAge));
    if (twoDoses) {
      const birthday = addInterval(birthDate, twoDoses.fromAge);
      // Die übrigen Dosen sind hier egal, also auch ihre Reihenfolge.
      const first = doses.slice(0, i).find((d) => d.to >= birthday);
      if (first)
        days.push(addInterval(laterOf(first.from, birthday), twoDoses.gap));
    }
    if (number !== null && number >= closesFrom) {
      // Der lange Abstand gilt zur vorigen Dosis, auch wenn sie nicht zählt.
      const afterGap = row.closing
        ? addMonths(limited[i - 1].from, row.closing.months)
        : addInterval(limited[lastCounted].from, row.counts);
      // Frühgeborene brauchen vor dem Alter von 11 Monaten vier Dosen.
      days.push(
        preterm && number === 3
          ? laterOf(afterGap, addMonths(birthDate, CLOSING_AGE))
          : afterGap,
      );
    }
    if (days.length === 0) return null;
    const from = laterOf(dose.from, earlierOf(...days));
    return from <= dose.to ? { ...dose, from } : null;
  };

  let given = 0;
  let notCounted = 0;
  let lastCounted = -1;
  for (const [i, dose] of doses.entries()) {
    const answer = dose.v.practice?.[opts.id];
    const counts =
      lastCounted < 0 || gapPossible(doses[lastCounted], dose, row.counts);
    const closing =
      answer === "complete"
        ? limited[i]
        : answer === "another"
          ? null
          : closingBy(i, counts ? given + 1 : null, lastCounted);
    if (closing) return { start, given: given + 1, notCounted, closing };
    if (counts) {
      given += 1;
      lastCounted = i;
    } else {
      notCounted += 1;
    }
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
  const byGap = last === undefined ? undefined : addInterval(last, step.gap);
  const due = laterOf(...[byAge, byGap].filter((d) => d !== undefined));
  if (last !== undefined && step.latest)
    return { due, overdueFrom: addInterval(last, step.latest) };
  const overdueFrom = overdueAfter(due, birthDate);
  return {
    due,
    overdueFrom:
      step.age !== undefined && due === byAge
        ? laterOf(overdueFrom, addMonths(birthDate, step.age + 1))
        : overdueFrom,
  };
}

/**
 * Termin der anderen von zwei Dosen, die ab einem Alter genügen; null, solange
 * keine von ihnen gegeben sein kann.
 */
function secondOfTwo(
  doses: Dose[],
  ctx: RuleContext,
  opts: PrimaryOptions,
): ISODate | null {
  const { twoDoses } = planOf(opts);
  if (!twoDoses) return null;
  const birthday = addInterval(ctx.person.birthDate, twoDoses.fromAge);
  if (!doses.some((dose) => dose.to >= birthday)) return null;
  const last = laterOf(birthday, ...doses.map((dose) => dose.from));
  return addInterval(last, twoDoses.gap);
}

function nextDose(
  number: number,
  start: Start,
  another: boolean,
  doses: Dose[],
  ctx: RuleContext,
  opts: PrimaryOptions,
): Pick<
  Extract<PrimaryState, { state: "open" }>,
  "number" | "of" | "due" | "overdueFrom" | "basis"
> {
  const { birthDate } = ctx.person;
  // Geplant wird ab der letzten eingetragenen Dosis, ob sie zählt oder nicht.
  const last = doses.length
    ? laterOf(...doses.map((dose) => dose.from))
    : undefined;
  const second = another ? null : secondOfTwo(doses, ctx, opts);
  if (second)
    return {
      number,
      of: number,
      due: second,
      overdueFrom: overdueAfter(second, birthDate),
      basis: "age",
    };
  const preterm = isPreterm(ctx, opts);
  const { steps, extra = EXTRA } = rowFor(start, preterm, planOf(opts));
  const step = another ? extra : (steps[number - 1] ?? extra);

  let dates = stepDates(step, last, birthDate);
  let of = Math.max(number, dosesNeeded(start, preterm, opts));
  if (start === "infant" && preterm && number <= 3) {
    // Ab 11 Monaten schließt schon die dritte Dosis ab, mit langem Abstand.
    const closingAge = addMonths(birthDate, CLOSING_AGE);
    if (number === 3 && !another && dates.due >= closingAge)
      dates = stepDates(CLOSING, last, birthDate);
    // Bis zur dritten Dosis liegt zwischen den Dosen je ein Monat.
    const third = addMonths(laterOf(ctx.today, dates.due), 3 - number);
    if (third >= closingAge) of = 3;
  }
  const closesByAge =
    opts.closeFromAge !== undefined &&
    ctx.today >= addInterval(birthDate, opts.closeFromAge);
  if (closesByAge) of = number;
  return {
    number,
    of,
    ...dates,
    basis: another ? "practice" : closesByAge ? "age" : "start",
  };
}

/** Grundimmunisierung: Welche Dosen zählen, welche schließt ab, was fehlt? */
export function primarySeries(
  doses: Dose[],
  ctx: RuleContext,
  opts: PrimaryOptions,
): PrimaryState {
  const preterm = isPreterm(ctx, opts);
  const last = doses.at(-1);
  const saysAnother = (dose: Dose | undefined) =>
    dose?.v.practice?.[opts.id] === "another";
  const another = opts.another === true || saysAnother(last);
  // Die Praxis kannte alle Einträge bis zu ihrer Antwort. Sagt sie, dass eine
  // Dosis fehlt, schließt auch keine andere Reihenfolge die Serie ab.
  const orders = doses.some(saysAnother) ? [doses] : possibleOrders(doses);
  const walks = orders.map((order) => walk(order, ctx, opts));
  // Es gilt der früheste Abschluss, sonst schlösse bei einem ungenauen Datum
  // erst die Auffrischung Jahre später ab.
  let complete: Extract<PrimaryState, { state: "complete" }> | null = null;
  for (const { closing, ...facts } of walks) {
    if (closing && (!complete || closing.from < complete.closing.from))
      complete = { ...facts, preterm, state: "complete", closing };
  }
  if (complete) return complete;

  // Ohne Abschluss gilt die eingetragene Reihenfolge.
  const { start, given, notCounted } = walks[0];
  const facts = { start, given, notCounted, preterm };
  if (last && !another && start === "birth") {
    return {
      ...facts,
      state: "unclear",
      cause: { kind: "birth_dose" },
      // Vor der dritten Dosis steht fest, dass noch welche fehlen. Ob eine
      // davon zu früh kam, beurteilt die Praxis mit.
      answerFor: doses.length >= 3 ? last.v.id : null,
    };
  }
  const { closing } = rowFor(start, preterm, planOf(opts));
  if (
    last &&
    !another &&
    closing &&
    given >= dosesNeeded(start, preterm, opts) &&
    // Ist eine von zwei Dosen gegeben, die genügen, fehlt nur die andere.
    !secondOfTwo(doses, ctx, opts)
  ) {
    return {
      ...facts,
      state: "unclear",
      cause: { kind: "last_gap", months: closing.months },
      answerFor: last.v.id,
    };
  }
  return {
    ...facts,
    state: "open",
    ...nextDose(given + 1, start, another, doses, ctx, opts),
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
  // Mit einer Dosis nach der Geburt braucht ein Frühgeborenes mehr Dosen, nicht weniger.
  if (isPreterm(ctx, opts) || opts.birthDose) return false;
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

/** Die Tabelle, nach der die App eine Serie mit diesem Beginn weiterführt. */
export function primarySource(start: Start, ctx: RuleContext): SourceRef {
  switch (start) {
    case "birth":
      return eb4(24, "Kap. 3.2 Hepatitis B");
    case "infant":
      return eb4(8, "Tab. 1A");
    case "toddler":
      return eb4(65, "Tab. 11B");
    case "older":
      // Bei Meningokokken B beginnt diese Zeile schon mit 2 Jahren.
      if (ctx.today < addYears(ctx.person.birthDate, 5))
        return eb4(65, "Tab. 11B");
      return ctx.today < addYears(ctx.person.birthDate, 11)
        ? eb4(66, "Tab. 11C")
        : eb4(67, "Tab. 11D");
  }
}

/** Wo der lange Abstand vor der letzten Dosis steht. */
const gapSource = (s: PrimaryState, plan: SeriesPlan) =>
  rowFor(s.start, s.preterm, plan).closing?.source ?? GAP_SOURCE;

/** Die Fundstelle, die Termin und Zahl der nächsten Dosis erklärt. */
function nextDoseSource(
  s: Extract<PrimaryState, { state: "open" }>,
  ctx: RuleContext,
  plan: SeriesPlan,
): SourceRef {
  if (s.start === "birth" || s.basis === "start")
    return primarySource(s.start, ctx);
  if (s.basis === "practice") return gapSource(s, plan);
  return primarySource(startOf(ctx.today, ctx.person.birthDate, plan), ctx);
}

/** Die nächste Dosis einer offenen Grundimmunisierung. */
export function openPrimary(
  s: Extract<PrimaryState, { state: "open" }>,
  ctx: RuleContext,
  notes: Note[],
  source: SourceRef,
  plan: SeriesPlan = PRIMARY_PLAN,
): RuleResult {
  return {
    status: childStatus(s.due, s.overdueFrom, ctx),
    dueDate: s.due,
    latestDate: null,
    overdueFrom: s.overdueFrom,
    dose: { number: s.number, of: s.of },
    timing: s.number === 1 ? "normal" : "follow_up",
    reason:
      s.start === "infant" && s.basis === "start"
        ? {
            kind: "schedule",
            ages: rowFor(s.start, s.preterm, plan).steps.flatMap(
              (step) => step.age ?? [],
            ),
            given: s.given,
            preterm: s.preterm,
          }
        : { kind: "catch_up", given: s.given, total: s.of },
    source,
    ...withNotes(notes),
  };
}

/** Ergebnis einer Regel; was nach der vollständigen Serie kommt, sagt `next`. */
export function primaryResult(
  doses: Dose[],
  s: PrimaryState,
  ctx: RuleContext,
  opts: PrimaryOptions,
  next: (closing: Dose) => RuleResult,
): RuleResult {
  const notes = primaryNotes(doses, ctx, s, opts);
  const plan = planOf(opts);
  if (s.state === "complete")
    return { ...next(s.closing), ...withNotes(notes) };

  if (opts.until) {
    const { age, cause, source } = opts.until;
    // Läge die nächste Dosis erst nach dem Zeitfenster, gibt es sie nicht mehr.
    const nextDay = s.state === "open" ? laterOf(ctx.today, s.due) : ctx.today;
    if (nextDay >= addInterval(ctx.person.birthDate, age))
      return { ...expired(cause, s.given, notes), source };
  }
  if (s.state === "open")
    return openPrimary(s, ctx, notes, nextDoseSource(s, ctx, plan), plan);
  return {
    ...unclear(s.cause, s.answerFor, notes),
    source:
      s.start === "birth" ? primarySource(s.start, ctx) : gapSource(s, plan),
  };
}
