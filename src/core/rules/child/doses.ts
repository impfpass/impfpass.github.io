import { addDays, addMonths, todayISO } from "../../dates";
import type { DiseaseId, ISODate, Vaccination } from "../../model";
import {
  addInterval,
  askedLast,
  byPrecision,
  dosesOf,
  type Interval,
} from "../helpers";
import type { Note, RuleContext } from "../types";
import { earlierOf, enteredAfter, laterOf } from "./status";

/** Eine Dosis mit dem frühesten und spätesten Tag, an dem sie gewesen sein kann. */
export interface Dose {
  v: Vaccination;
  from: ISODate;
  to: ISODate;
}

/** Letzter Tag des Monats oder Jahres, für das ein ungenaues Datum steht. */
function periodEnd(v: Vaccination): ISODate {
  if (v.datePrecision === "year") return `${v.date.slice(0, 4)}-12-31`;
  if (v.datePrecision === "month") return addDays(addMonths(v.date, 1), -1);
  return v.date;
}

export function toDose(
  v: Vaccination,
  birthDate: ISODate,
  today: ISODate,
): Dose {
  if (v.datePrecision === "day") return { v, from: v.date, to: v.date };
  const end = periodEnd(v);
  const latest = end < today ? end : today;
  // Liegt der ganze Zeitraum vor der Geburt, stimmt eines der Daten nicht;
  // dann bleibt er wie eingetragen, sonst läge `from` nach `to`.
  const from = v.date < birthDate && birthDate <= latest ? birthDate : v.date;
  // Beim Eintragen war die Dosis schon gegeben. Liegt der Tag vor `from`, wurde
  // das Datum vor Version 1.4 berichtigt (seitdem hält `keepCreatedAt` den Tag
  // fest), dann gilt der Tag der letzten Änderung: Auch da war sie schon
  // gegeben. Liegt auch der davor, ging die Uhr falsch.
  const saved = [v.createdAt, v.updatedAt]
    .map((timestamp) => todayISO(new Date(timestamp)))
    .find((day) => day >= from);
  return { v, from, to: earlierOf(latest, saved ?? latest) };
}

/**
 * Von mehreren taggenauen Einträgen eines Tages bleibt einer: der erste, für den
 * `prefer` gilt, sonst der erste. Eine Antwort der Praxis an einem von ihnen gilt
 * für den Tag, gleich in welcher Folge sie in der Liste stehen. Widersprechen
 * sich zwei, fehlt noch eine Dosis.
 */
function onePerDay(
  vaccinations: Vaccination[],
  prefer: (v: Vaccination) => boolean,
): Vaccination[] {
  return vaccinations.flatMap((v) => {
    if (v.datePrecision !== "day") return [v];
    const sameDay = vaccinations.filter(
      (other) => other.datePrecision === "day" && other.date === v.date,
    );
    if (v !== (sameDay.find(prefer) ?? sameDay[0])) return [];
    const practice = { ...v.practice };
    // Seit wann „Noch eine Dosis nötig“ da steht, braucht `enteredOrder`.
    let askedAt: string | undefined;
    for (const other of sameDay)
      for (const [id, answer] of Object.entries(other.practice ?? {})) {
        if (answer === "another") {
          practice[id] = answer;
          if (!askedAt || Date.parse(other.updatedAt) > Date.parse(askedAt))
            askedAt = other.updatedAt;
        } else practice[id] ??= answer;
      }
    if (Object.keys(practice).length === 0) return [v];
    return [{ ...v, practice, updatedAt: askedAt ?? v.updatedAt }];
  });
}

/**
 * Aufsteigend nach dem eingetragenen Datum. „2027“ und der 1. Januar 2027 sind
 * zwei Dosen an verschiedenen Tagen, „2027“ kam also danach. `compareDoses` stellt
 * die taggenaue nach hinten, dann passte eine feste Reihenfolge nie.
 */
export const byEnteredDate = (a: Vaccination, b: Vaccination) =>
  a.date.localeCompare(b.date) || byPrecision(b, a) || askedLast(a, b);

/** Dosen gegen die Krankheit in der Reihenfolge von `byEnteredDate`. */
export function childDoses(
  ctx: RuleContext,
  disease: DiseaseId,
  opts: {
    /** Impfstoffe, die nicht mitzählen. */
    exclude?: string[];
    /** Welcher von zwei Einträgen am selben Tag zählt; sonst der erste. */
    prefer?: (v: Vaccination) => boolean;
  } = {},
): Dose[] {
  const { exclude = [], prefer = () => false } = opts;
  const own = ctx.vaccinations.filter(
    (v) =>
      v.diseases.includes(disease) &&
      !(v.productId !== null && exclude.includes(v.productId)),
  );
  return dosesOf(onePerDay(own, prefer), disease)
    .toSorted(byEnteredDate)
    .map((v) => toDose(v, ctx.person.birthDate, ctx.today));
}

/** Die eingetragene Reihenfolge und welche Paare darin feststehen. */
export interface EnteredOrder {
  doses: Dose[];
  /** Kam `a` sicher vor `b`? */
  isFixed: (a: Dose, b: Dose) => boolean;
  /** Hat die Praxis zu einer davon geantwortet? */
  isAnswered: boolean;
}

/**
 * „Noch eine Dosis nötig“ gilt für die Einträge, die es bei der Antwort gab:
 * Deren Reihenfolge steht damit fest. Eine später eingetragene Dosis kam nach
 * der beantworteten, wenn ihr Zeitraum das zulässt; nach dem Datum allein stünde
 * ein Eintrag „2027“ immer davor.
 */
export function enteredOrder(
  doses: Dose[],
  recommendation: string,
): EnteredOrder {
  const answered = doses
    .filter((dose) => dose.v.practice?.[recommendation] === "another")
    .sort((a, b) => Date.parse(a.v.updatedAt) - Date.parse(b.v.updatedAt));
  const isNew = (dose: Dose, asked: Dose) =>
    dose !== asked && enteredAfter(dose.v, asked.v.updatedAt);
  const isNext = (dose: Dose, asked: Dose) =>
    isNew(dose, asked) && dose.to > asked.from;

  let order = doses;
  for (const asked of answered) {
    const before = order.slice(0, order.indexOf(asked));
    const next = before.filter((dose) => isNext(dose, asked));
    order = [
      ...before.filter((dose) => !next.includes(dose)),
      asked,
      ...next,
      ...order.slice(before.length + 1),
    ];
  }
  return {
    doses: order,
    isAnswered: doses.some((dose) => dose.v.practice?.[recommendation]),
    isFixed: (a, b) =>
      order.indexOf(a) < order.indexOf(b) &&
      answered.some((asked) =>
        a === asked
          ? !isNew(b, asked) || isNext(b, asked)
          : !isNew(a, asked) && !isNew(b, asked),
      ),
  };
}

/**
 * So viele Reihenfolgen werden höchstens probiert. Das reicht zum Beispiel für
 * drei verschiedene ungenaue Einträge zwischen drei genauen. Darüber kann ein
 * Abschluss unbemerkt bleiben, ein falscher entsteht nicht.
 */
const MAX_ORDERS = 120;

const dayAfter = (day: ISODate) => addDays(day, 1);

/**
 * Die Reihenfolge, in der jede Dosis so spät wie möglich liegt. Null heißt, dass
 * in keiner Reihenfolge jede ihren eigenen Tag hat.
 */
function latestOrder(doses: Dose[]): Dose[] | null {
  const order: Dose[] = [];
  let rest = doses;
  let free: ISODate | null = null;
  while (rest.length > 0) {
    const end = laterOf(...rest.map((dose) => dose.to));
    const day: ISODate = free === null ? end : earlierOf(end, free);
    const next = rest
      .filter((dose) => dose.to >= day)
      .reduce((a, b) => (b.from >= a.from ? b : a));
    if (next.from > day) return null;
    order.unshift(next);
    rest = rest.filter((dose) => dose !== next);
    free = addDays(day, -1);
  }
  return order;
}

/** Hat in dieser Reihenfolge jede Dosis einen eigenen Tag? */
export function isPossibleOrder(order: Dose[]): boolean {
  let free: ISODate = "";
  return order.every((dose) => {
    const day = laterOf(dose.from, free);
    free = dayAfter(day);
    return day <= dose.to;
  });
}

/**
 * Reihenfolgen, in denen die Dosen gewesen sein können, die eingetragene zuerst.
 * Ein Eintrag „2027“ steht sonst immer vor den genauen Daten des Jahres. Jede
 * Dosis braucht einen eigenen Tag; geht das auch ohne feste Paare nie, bleibt die
 * eingetragene.
 *
 * Es zählt nur, an welchen Tagen Dosen waren, nicht welche an welchem. Von zwei
 * Reihenfolgen mit denselben Tagen reicht deshalb eine.
 */
export function possibleOrders(
  doses: Dose[],
  opts: {
    /** Es zählt auch, welche Dosis welcher Art an welchem Tag war. */
    kindOf?: (dose: Dose) => string | null;
    /** Paare, deren Folge feststeht, siehe `enteredOrder`. */
    isFixed?: EnteredOrder["isFixed"];
    /** Mit einer Antwort der Praxis zählt auch, an welchem Tag die Dosis war. */
    isAnswered?: boolean;
  } = {},
): Dose[][] {
  const {
    kindOf = () => null,
    isFixed = () => false,
    isAnswered = false,
  } = opts;
  const latest = latestOrder(doses);
  if (!latest) return [doses];
  const index = new Map(doses.map((dose, i) => [dose, i]));
  /** Muss `b` nie vor `a` stehen, weil die beiden dann auch tauschen könnten? */
  const goesFirst = (a: Dose, b: Dose) =>
    (a.from === b.from && a.to === b.to
      ? index.get(a)! < index.get(b)!
      : !isAnswered && a.from <= b.from && a.to <= b.to) &&
    kindOf(a) === kindOf(b) &&
    doses.every(
      (dose) =>
        isFixed(dose, a) === isFixed(dose, b) &&
        isFixed(a, dose) === isFixed(b, dose),
    );
  const followsFixed = (order: Dose[]) =>
    order.every((dose, i) =>
      order.slice(i + 1).every((later) => !isFixed(later, dose)),
    );

  const orders: Dose[][] = [];
  const extend = (order: Dose[], rest: Dose[], earliest: ISODate) => {
    if (rest.length === 0) orders.push(order);
    for (const [i, dose] of rest.entries()) {
      if (orders.length > MAX_ORDERS) return;
      if (rest.some((other) => isFixed(other, dose) || goesFirst(other, dose)))
        continue;
      const others = rest.toSpliced(i, 1);
      const day = laterOf(dose.from, earliest);
      if (day <= dose.to && others.every((other) => other.to > day))
        extend([...order, dose], others, dayAfter(day));
    }
  };
  extend([], doses, "");

  const isEntered = (order: Dose[]) =>
    order.every((dose, i) => dose === doses[i]);
  const all =
    isPossibleOrder(doses) && followsFixed(doses)
      ? [doses, ...orders.filter((order) => !isEntered(order))]
      : orders;
  // Passt keine zu den festen Paaren, stimmt eines der Daten nicht. Dann zählen
  // alle Reihenfolgen; die eingetragene ergäbe Tage, die es nicht gibt.
  if (all.length === 0)
    return opts.isFixed
      ? possibleOrders(doses, { kindOf, isAnswered })
      : [doses];
  if (all.length <= MAX_ORDERS) return all;
  // Die Suche ändert zuerst die hinteren Plätze. Mit den ungenauen Einträgen
  // am Ende schließt die Serie am ehesten ab.
  const first = all.slice(0, MAX_ORDERS - 1);
  return followsFixed(latest) ? [...first, latest] : first;
}

/**
 * Engt jede Dosis auf die Tage ein, die in dieser Reihenfolge möglich sind:
 * mindestens einen Tag nach der vorigen und vor der folgenden. Genaue Daten
 * bleiben, wie sie sind.
 */
export function limitToOrder(order: Dose[]): Dose[] {
  const from = order.map((dose) => dose.from);
  const to = order.map((dose) => dose.to);
  for (let i = 1; i < order.length; i++)
    from[i] = laterOf(from[i], dayAfter(from[i - 1]));
  for (let i = order.length - 1; i > 0; i--)
    to[i - 1] = earlierOf(to[i - 1], addDays(to[i], -1));
  // Nur bei falschen Daten wie einer Dosis vor der Geburt passt nichts mehr.
  return order.map((dose, i) =>
    from[i] <= to[i] ? { ...dose, from: from[i], to: to[i] } : dose,
  );
}

/** Stand nach einer Dosis; jede liegt so früh, wie es dafür möglich ist. */
export interface Count {
  counted: number;
  notCounted: number;
  /** Tag der letzten zählenden Dosis, leer ohne Dosis. */
  lastCounted: ISODate;
  /** Tag der letzten Dosis, ob sie zählt oder nicht; leer ohne Dosis. */
  last: ISODate;
}

export const NO_DOSES: Count = {
  counted: 0,
  notCounted: 0,
  lastCounted: "",
  last: "",
};

/**
 * Wie es mit der nächsten Dosis einer Reihenfolge weitergehen kann, zuerst der
 * Stand mit den meisten zählenden Dosen. Bei ungenauem Datum sind es zwei
 * Möglichkeiten: Sie zählt, oder sie kam zu früh nach der letzten zählenden
 * (S. 61) und dafür liegt der nächste Abstand weiter zurück.
 */
export function countNext(counts: Count[], dose: Dose, min: Interval): Count[] {
  const next = counts.flatMap((count): Count[] => {
    const { counted, notCounted, lastCounted, last } = count;
    if (counted === 0)
      return [
        { ...NO_DOSES, counted: 1, lastCounted: dose.from, last: dose.from },
      ];
    // Nur bei falschen Daten bleibt für sie kein eigener Tag.
    const early =
      last < dose.from ? dose.from : last < dose.to ? dayAfter(last) : last;
    const day = laterOf(early, addInterval(lastCounted, min));
    const skipped = { ...count, notCounted: notCounted + 1, last: early };
    if (day > dose.to) return [skipped];
    const added = {
      counted: counted + 1,
      notCounted,
      lastCounted: day,
      last: day,
    };
    return early < day ? [added, skipped] : [added];
  });
  // Mit weniger Dosen und späteren Tagen wird keine weitere Dosis möglich.
  return next
    .sort((a, b) => b.counted - a.counted || a.last.localeCompare(b.last))
    .filter(
      (a, i, all) =>
        !all
          .slice(0, i)
          .some((b) => b.last <= a.last && b.lastCounted <= a.lastCounted),
    );
}

/**
 * Kann die Dosis an diesem Tag oder danach gewesen sein? Geht die Uhr falsch,
 * liegt `from` nach `to`, dann nie.
 */
export function reaches(dose: Dose, day: ISODate): boolean {
  return laterOf(dose.from, day) <= dose.to;
}

/** Kann `next` mindestens diesen Abstand nach `previous` gekommen sein? */
export function gapAfter(previous: Dose, next: Dose, min: Interval): boolean {
  return next.to >= addInterval(previous.from, min);
}

/**
 * Kann zwischen den beiden Dosen mindestens dieser Abstand liegen? Bei
 * ungenauem Datum auch in umgekehrter Reihenfolge.
 */
export function gapPossible(a: Dose, b: Dose, min: Interval): boolean {
  return gapAfter(a, b, min) || gapAfter(b, a, min);
}

/** Kann das Kind bei der Dosis dieses Alter schon erreicht haben? */
export function ageReached(
  d: Dose,
  birthDate: ISODate,
  age: Interval,
): boolean {
  return d.to >= addInterval(birthDate, age);
}

/** Eine Dosis zählt nicht, wenn sie zu früh nach der letzten zählenden kam (S. 61). */
export function countDoses(
  doses: Dose[],
  min: Interval,
): { counted: Dose[]; notCounted: Dose[] } {
  const counted: Dose[] = [];
  const notCounted: Dose[] = [];
  for (const dose of doses) {
    const last = counted.at(-1);
    if (!last || gapPossible(last, dose, min)) counted.push(dose);
    else notCounted.push(dose);
  }
  return { counted, notCounted };
}

/**
 * Hinweise auf Dosen, die nicht zählen, weil sie zu früh nach der vorigen kamen,
 * und auf ungenaue Daten.
 */
export function doseNotes(
  doses: Dose[],
  notCounted: number,
  opts: {
    /** Weitere Hinweise, sie stehen vor dem auf ungenaue Daten. */
    others?: Note[];
  } = {},
): Note[] {
  const { others = [] } = opts;
  const notes: Note[] = [];
  if (notCounted > 0) notes.push({ kind: "not_counted", count: notCounted });
  notes.push(...others);
  if (doses.some((dose) => dose.v.datePrecision !== "day"))
    notes.push({ kind: "imprecise" });
  return notes;
}
