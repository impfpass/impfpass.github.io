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
import {
  countNext,
  doseNotes,
  enteredOrder,
  limitToOrder,
  NO_DOSES,
  possibleOrders,
  type Count,
  type Dose,
} from "./doses";
import {
  childStatus,
  earlierOf,
  expired,
  laterOf,
  maybeIndicated,
  overdueAfter,
  unclear,
  withNotes,
} from "./status";

export interface PrimaryOptions {
  id: RecommendationId;
  /**
   * Auf die Grundimmunisierung folgen Auffrischungen. Ist sie vollständig, fällt
   * der Hinweis auf nicht zählende Dosen weg: Er träfe auch Kinder, die nach
   * einem früheren Plan richtig geimpft sind.
   */
  boosterFollows?: true;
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
  /** Ab diesem Alter in Jahren wird eine unvollständige Serie nicht fortgesetzt (S. 61). */
  until?: {
    age: number;
    cause: ExpiredCause;
    source: SourceRef;
    /** Bei einer Erkrankung kommt die Impfung auch danach in Frage. */
    unlessIll?: true;
  };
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

interface NextDose {
  number: number;
  due: ISODate;
  overdueFrom: ISODate;
  basis: Basis;
}

type StateWith<Next> = {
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
  | ({ state: "open" } & Next)
);

/** `of` ist die Zahl der Dosen, wenn jede weitere zu ihrem Termin kommt. */
export type PrimaryState = StateWith<NextDose & { of: number }>;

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
export const PRIMARY_PLAN: SeriesPlan = {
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

/** Ab diesen Tagen gilt bei Beginn die Zeile „toddler“ und „older“. */
const startLimits = (birthDate: ISODate, plan: SeriesPlan) => [
  addYears(birthDate, 1),
  addInterval(birthDate, plan.olderFromAge ?? { years: 5 }),
];

function startOf(date: ISODate, birthDate: ISODate, plan: SeriesPlan): Start {
  const [toddler, older] = startLimits(birthDate, plan);
  if (date < toddler) return "infant";
  return date < older ? "toddler" : "older";
}

/**
 * Dieselbe Reihenfolge mit der 1. Dosis erst an einer dieser Altersgrenzen, wenn
 * sie dort gewesen sein kann. Danach genügen weniger Dosen oder kürzere Abstände.
 */
function laterStarts(
  order: Dose[],
  birthDate: ISODate,
  plan: SeriesPlan,
): Dose[][] {
  const first = limitToOrder(order).at(0);
  if (!first) return [];
  return startLimits(birthDate, plan)
    .filter((day) => first.from < day && day <= first.to)
    .map((day) => [{ ...first, from: day }, ...order.slice(1)]);
}

function isPreterm(ctx: RuleContext, opts: PrimaryOptions): boolean {
  if (!planOf(opts).rows.preterm) return false;
  return opts.preterm ?? ctx.person.answers.preterm === true;
}

interface Walk {
  start: Start;
  given: number;
  notCounted: number;
  closing: Dose | null;
  /** Tag der letzten Dosis, von dem aus geplant wird; leer ohne Dosis. */
  last: ISODate;
}

/** Geht die Dosen in dieser Reihenfolge durch, bis eine die Serie abschließt. */
function walk(order: Dose[], ctx: RuleContext, opts: PrimaryOptions): Walk {
  const { birthDate } = ctx.person;
  const preterm = isPreterm(ctx, opts);
  const start = opts.birthDose
    ? "birth"
    : startOf(order.at(0)?.from ?? ctx.today, birthDate, planOf(opts));
  const { twoDoses } = planOf(opts);
  const row = rowFor(start, preterm, planOf(opts));
  const needed = dosesNeeded(start, preterm, opts);
  // Von den vier Dosen der Frühgeborenen genügen mit 11 Monaten drei.
  const closesFrom = start === "birth" ? needed : Math.min(needed, 3);
  const doses = limitToOrder(order);

  /** Frühester Tag, an dem die Dosis nach diesem Stand als letzte zählt. */
  const closingDay = (count: Count, dose: Dose): ISODate | null => {
    const number = count.counted + 1;
    if (number < closesFrom) return null;
    const [next] = countNext([count], dose, row.counts);
    if (next.counted < number) return null;
    const days = [next.last];
    // Der lange Abstand gilt zur vorigen Dosis, auch wenn sie nicht zählt.
    if (row.closing) days.push(addMonths(count.last, row.closing.months));
    // Frühgeborene brauchen vor dem Alter von 11 Monaten vier Dosen.
    if (preterm && number === 3) days.push(addMonths(birthDate, CLOSING_AGE));
    return laterOf(...days);
  };

  /** Ab diesem Tag schließt die Dosis die Serie ab, gleich was davor zählt. */
  const closingDayByAge = (dose: Dose, before: Dose[]): ISODate | null => {
    const days: ISODate[] = [];
    if (opts.closeFromAge) days.push(addInterval(birthDate, opts.closeFromAge));
    if (twoDoses) {
      const birthday = addInterval(birthDate, twoDoses.fromAge);
      const first = before.find((d) => d.to >= birthday);
      if (first)
        days.push(addInterval(laterOf(first.from, birthday), twoDoses.gap));
    }
    return days.length > 0 ? laterOf(dose.from, earlierOf(...days)) : null;
  };

  let counts = [NO_DOSES];
  for (const [i, dose] of doses.entries()) {
    const answer = dose.v.practice?.[opts.id];
    const facts = ({ counted, notCounted, last }: Count) => ({
      start,
      given: counted + 1,
      notCounted,
      last,
    });
    if (answer === "complete") return { ...facts(counts[0]), closing: dose };
    if (answer !== "another") {
      const byAge = closingDayByAge(dose, doses.slice(0, i));
      const closings = [
        { count: counts[0], day: byAge },
        ...counts.map((count) => ({ count, day: closingDay(count, dose) })),
      ].flatMap(({ count, day }) =>
        day !== null && day <= dose.to ? [{ count, day }] : [],
      );
      if (closings.length > 0) {
        const { count, day } = closings.reduce((a, b) =>
          b.day < a.day ? b : a,
        );
        return { ...facts(count), closing: { ...dose, from: day } };
      }
    }
    counts = countNext(counts, dose, row.counts);
  }
  const [{ counted, notCounted, last }] = counts;
  return { start, given: counted, notCounted, last, closing: null };
}

/** Termin und Ende des Zeitraums; ein Alter meint den ganzen Monat (S. 7). */
function stepDates(
  step: Step,
  last: ISODate,
  birthDate: ISODate,
): { due: ISODate; overdueFrom: ISODate } {
  const byAge =
    step.age === undefined ? undefined : addMonths(birthDate, step.age);
  // Geplant wird ab der letzten Dosis, ob sie zählt oder nicht.
  const byGap = last ? addInterval(last, step.gap) : undefined;
  const due = laterOf(...[byAge, byGap].filter((d) => d !== undefined));
  if (last && step.latest)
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
  last: ISODate,
  ctx: RuleContext,
  opts: PrimaryOptions,
): ISODate | null {
  const { twoDoses } = planOf(opts);
  if (!twoDoses) return null;
  const birthday = addInterval(ctx.person.birthDate, twoDoses.fromAge);
  if (!doses.some((dose) => dose.to >= birthday)) return null;
  return addInterval(laterOf(birthday, last), twoDoses.gap);
}

/** Ist das Kind so alt, dass eine einzige Dosis die Serie abschließt? */
const closesByAge = (ctx: RuleContext, { closeFromAge }: PrimaryOptions) =>
  closeFromAge !== undefined &&
  ctx.today >= addInterval(ctx.person.birthDate, closeFromAge);

function nextDose(
  { start, given, last }: Walk,
  another: boolean,
  doses: Dose[],
  ctx: RuleContext,
  opts: PrimaryOptions,
): NextDose {
  const { birthDate } = ctx.person;
  const number = given + 1;
  const second = another ? null : secondOfTwo(doses, last, ctx, opts);
  if (second)
    return {
      number,
      due: second,
      overdueFrom: overdueAfter(second, birthDate),
      basis: "age",
    };
  const preterm = isPreterm(ctx, opts);
  const { steps, extra = EXTRA } = rowFor(start, preterm, planOf(opts));
  const step = another ? extra : (steps[number - 1] ?? extra);

  let dates = stepDates(step, last, birthDate);
  // Ab 11 Monaten schließt schon die dritte Dosis ab, mit langem Abstand.
  if (
    start === "infant" &&
    preterm &&
    number === 3 &&
    !another &&
    dates.due >= addMonths(birthDate, CLOSING_AGE)
  )
    dates = stepDates(CLOSING, last, birthDate);
  return {
    number,
    ...dates,
    basis: another ? "practice" : closesByAge(ctx, opts) ? "age" : "start",
  };
}

type ClosedWalk = Walk & { closing: Dose };

/**
 * Der früheste Abschluss, sonst schlösse bei einem ungenauen Datum erst die
 * Auffrischung Jahre später ab.
 */
function earliestClosing(walks: Walk[]): ClosedWalk | null {
  let earliest: ClosedWalk | null = null;
  for (const { closing, ...walked } of walks)
    if (closing && (!earliest || closing.from < earliest.closing.from))
      earliest = { ...walked, closing };
  return earliest;
}

function seriesState(
  doses: Dose[],
  ctx: RuleContext,
  opts: PrimaryOptions,
): StateWith<NextDose> {
  const preterm = isPreterm(ctx, opts);
  const entered = enteredOrder(doses, opts.id);
  const last = entered.doses.at(-1);
  const another =
    opts.another === true || last?.v.practice?.[opts.id] === "another";
  // Die Praxis kannte alle Einträge bis zu ihrer Antwort. Sagt sie, dass eine
  // Dosis fehlt, schließt auch keine andere Reihenfolge von ihnen die Serie ab.
  const orders = possibleOrders(entered.doses, entered);
  const walks = orders.map((order) => walk(order, ctx, opts));
  // Der früheste Tag der 1. Dosis bestimmt nur für den Termin die Zeile der
  // Tabelle. Vollständig ist die Serie auch, wenn sie es bei einem späteren
  // Beginn wäre; das gilt immer, sonst schlösse eine Auffrischung sie noch einmal ab.
  const laterWalks = orders
    .flatMap((order) => laterStarts(order, ctx.person.birthDate, planOf(opts)))
    .map((order) => walk(order, ctx, opts));
  const complete = earliestClosing([...walks, ...laterWalks]);
  if (complete) {
    const { start, given, notCounted, closing } = complete;
    return { start, given, notCounted, preterm, state: "complete", closing };
  }

  // Ohne Abschluss gilt die Reihenfolge, in der die meisten Dosen zählen, bei
  // gleich vielen die eingetragene.
  const best = walks.reduce((a, b) => (b.given > a.given ? b : a));
  const { start, given, notCounted } = best;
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
    !secondOfTwo(doses, best.last, ctx, opts)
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
    ...nextDose(best, another, doses, ctx, opts),
  };
}

/** Eine Dosis, die es noch nicht gibt, für `totalDoses`. */
function plannedDose(day: ISODate): Dose {
  const enteredAt = `${day}T12:00:00.000Z`;
  return {
    v: {
      id: `planned-${day}`,
      personId: "",
      date: day,
      datePrecision: "day",
      productId: null,
      label: "",
      diseases: [],
      source: "manual",
      createdAt: enteredAt,
      updatedAt: enteredAt,
    },
    from: day,
    to: day,
  };
}

/**
 * Wie viele Dosen es werden, wenn ab heute jede zu ihrem Termin kommt. Das hängt
 * auch vom Alter bei den nächsten Dosen ab, deshalb wird der Plan zu Ende gespielt.
 */
function totalDoses(
  next: { number: number; due: ISODate },
  doses: Dose[],
  ctx: RuleContext,
  opts: PrimaryOptions,
): number {
  const day = laterOf(ctx.today, next.due);
  const planned = [...doses, plannedDose(day)];
  const later = { ...ctx, today: day };
  // Die Antwort der Praxis galt der Dosis, die jetzt gegeben ist.
  const state = seriesState(planned, later, { ...opts, another: false });
  // Nicht `state.given`: Bei ungenauem Datum schließt vielleicht eine andere
  // Reihenfolge ab als die, aus der `next` kommt, und in ihr zählen weniger.
  if (state.state === "complete") return next.number;
  if (state.state === "open" && state.number > next.number)
    return totalDoses(state, planned, later, opts);
  return Math.max(next.number, dosesNeeded(state.start, state.preterm, opts));
}

/** Grundimmunisierung: Welche Dosen zählen, welche schließt ab, was fehlt? */
export function primarySeries(
  doses: Dose[],
  ctx: RuleContext,
  opts: PrimaryOptions,
): PrimaryState {
  const state = seriesState(doses, ctx, opts);
  if (state.state !== "open") return state;
  // Dass ab einem Alter eine Dosis genügt, zählt erst, wenn das Kind so alt ist.
  // Vorher nennt die App die Dosen der Tabelle.
  const planOpts = closesByAge(ctx, opts)
    ? opts
    : { ...opts, closeFromAge: undefined };
  return { ...state, of: totalDoses(state, doses, ctx, planOpts) };
}

/**
 * Könnte eine fehlende Angabe zur Frühgeburt erklären, warum Dosen nicht zählen
 * oder die Serie nicht vollständig ist? `term` ist der Stand ohne die Angabe.
 */
export function maybePreterm(
  doses: Dose[],
  ctx: RuleContext,
  term: PrimaryState,
  opts: PrimaryOptions,
): boolean {
  // Mit einer Dosis nach der Geburt braucht ein Frühgeborenes mehr Dosen, nicht weniger.
  if (isPreterm(ctx, opts) || opts.birthDose) return false;
  const preterm = seriesState(doses, ctx, { ...opts, preterm: true });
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
  return doseNotes(doses, s.notCounted, {
    others: maybePreterm(doses, ctx, s, opts)
      ? [{ kind: "maybe_preterm" }]
      : [],
  });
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
  plan: SeriesPlan,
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

/**
 * Bis wann nachgeholt wird, bei Babys nur, wenn die Dosis überfällig ist. Kommt
 * die Impfung wegen einer Erkrankung auch danach in Frage, wäre der Satz falsch.
 */
function catchUpNotes(
  s: Extract<PrimaryState, { state: "open" }>,
  ctx: RuleContext,
  { until }: PrimaryOptions,
): Note[] {
  if (!until || (until.unlessIll && maybeIndicated(ctx))) return [];
  const late =
    ctx.today >= s.overdueFrom ||
    ctx.today >= addYears(ctx.person.birthDate, 1);
  return late ? [{ kind: "catch_up_until", age: until.age }] : [];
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
  if (s.state === "complete") {
    const kept = opts.boosterFollows
      ? notes.filter((note) => note.kind !== "not_counted")
      : notes;
    const result = next(s.closing);
    return { ...result, ...withNotes([...(result.notes ?? []), ...kept]) };
  }

  if (opts.until) {
    const { age, cause, source } = opts.until;
    // Läge die nächste Dosis erst nach dem Zeitfenster, gibt es sie nicht mehr.
    const nextDay = s.state === "open" ? laterOf(ctx.today, s.due) : ctx.today;
    if (nextDay >= addYears(ctx.person.birthDate, age))
      return { ...expired(cause, s.given, notes), source };
  }
  if (s.state === "open")
    return openPrimary(
      s,
      ctx,
      [...catchUpNotes(s, ctx, opts), ...notes],
      nextDoseSource(s, ctx, plan),
      plan,
    );
  return {
    ...unclear(s.cause, s.answerFor, notes),
    source:
      s.start === "birth" ? primarySource(s.start, ctx) : gapSource(s, plan),
  };
}
