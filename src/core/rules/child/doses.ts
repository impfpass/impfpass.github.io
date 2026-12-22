import { addDays, addMonths, todayISO } from "../../dates";
import type { DiseaseId, ISODate, Vaccination } from "../../model";
import { addInterval, dosesOf, type Interval } from "../helpers";
import type { Note, RuleContext } from "../types";
import { earlierOf, laterOf } from "./status";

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

function toDose(v: Vaccination, birthDate: ISODate, today: ISODate): Dose {
  if (v.datePrecision === "day") return { v, from: v.date, to: v.date };
  const end = periodEnd(v);
  const latest = end < today ? end : today;
  // Liegt der ganze Zeitraum vor der Geburt, stimmt eines der Daten nicht;
  // dann bleibt er wie eingetragen, sonst läge `from` nach `to`.
  const from = v.date < birthDate && birthDate <= latest ? birthDate : v.date;
  // Beim Eintragen war die Dosis schon gegeben. Liegt der Tag vor `from`, stimmt
  // die Uhr oder ein Import nicht, dann gilt er nicht.
  const saved = todayISO(new Date(v.updatedAt));
  const to = from <= saved && saved < latest ? saved : latest;
  return { v, from, to };
}

/** Dosen gegen die Krankheit, aufsteigend nach dem eingetragenen Datum. */
export function childDoses(
  ctx: RuleContext,
  disease: DiseaseId,
  /** Impfstoffe, die nicht mitzählen. */
  exclude: string[] = [],
): Dose[] {
  return dosesOf(ctx.vaccinations, disease, {
    keepImprecise: true,
    exclude,
  }).map((v) => toDose(v, ctx.person.birthDate, ctx.today));
}

/**
 * Reihenfolgen, in denen die Dosen gewesen sein können: wie eingetragen und,
 * falls sich dadurch etwas ändert, jede am spätesten möglichen Tag. Ein Eintrag
 * „2027“ steht sonst immer vor den genauen Daten des Jahres.
 */
export function possibleOrders(doses: Dose[]): Dose[][] {
  const byEnd = [...doses].sort((a, b) =>
    a.to < b.to ? -1 : a.to > b.to ? 1 : 0,
  );
  return byEnd.every((dose, i) => dose === doses[i]) ? [doses] : [doses, byEnd];
}

/**
 * Engt jede Dosis auf die Tage ein, die in dieser Reihenfolge möglich sind:
 * nicht vor dem frühesten Tag der vorigen, nicht nach dem spätesten der
 * folgenden. Genaue Daten bleiben, wie sie sind.
 */
export function limitToOrder(order: Dose[]): Dose[] {
  return order.map((dose, i) => {
    const from = laterOf(...order.slice(0, i + 1).map((d) => d.from));
    const to = earlierOf(...order.slice(i).map((d) => d.to));
    // Nur bei falschen Daten wie einer Dosis vor der Geburt passt nichts mehr.
    return from <= to ? { ...dose, from, to } : dose;
  });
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
 * Hinweise auf Dosen, die nicht zählen, und auf ungenaue Daten. `notCounted`
 * kamen zu früh nach der vorigen, für `tooYoung` war das Kind noch zu jung.
 */
export function doseNotes(
  doses: Dose[],
  notCounted: number,
  opts: {
    tooYoung?: number;
    /** Weitere Hinweise, sie stehen vor dem auf ungenaue Daten. */
    others?: Note[];
  } = {},
): Note[] {
  const { tooYoung = 0, others = [] } = opts;
  const notes: Note[] = [];
  if (notCounted > 0) notes.push({ kind: "not_counted", count: notCounted });
  if (tooYoung > 0)
    notes.push({ kind: "not_counted", count: tooYoung, because: "age" });
  notes.push(...others);
  if (doses.some((dose) => dose.v.datePrecision !== "day"))
    notes.push({ kind: "imprecise" });
  return notes;
}
