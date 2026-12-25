import { addDays, addMonths, addYears, SIGNIFICANT_LENGTH } from "../dates";
import type { DiseaseId, ISODate, Vaccination } from "../model";
import type { LastPrecision, RecommendationId, RuleResult } from "./types";

export type Interval = { days?: number; months?: number; years?: number };

/** Addiert Jahre, dann Monate, dann Tage. */
export function addInterval(date: ISODate, i: Interval): ISODate {
  let result = date;
  if (i.years) result = addYears(result, i.years);
  if (i.months) result = addMonths(result, i.months);
  if (i.days) result = addDays(result, i.days);
  return result;
}

/** Taggenaue Einträge desselben Tages sind eine Dosis. */
export const sameDay = (a: Vaccination, b: Vaccination) =>
  a.datePrecision === "day" && b.datePrecision === "day" && a.date === b.date;

/** Der genauere Eintrag zuerst. */
const byPrecision = (a: Vaccination, b: Vaccination): number =>
  SIGNIFICANT_LENGTH[b.datePrecision] - SIGNIFICANT_LENGTH[a.datePrecision];

/**
 * Die Einträge in der Reihenfolge, die für diese Empfehlung bei gleichem Datum
 * gilt. Ohne sie hinge das Ergebnis an der Liste, die der Speicher nach der
 * zufälligen Kennung liefert. Vorn steht, was zuerst eingetragen wurde. Einträge,
 * zu denen die Praxis hier „Noch eine Dosis nötig“ gesagt hat, kommen zuletzt,
 * damit diese Antwort gilt.
 */
export function inEntryOrder(
  vaccinations: Vaccination[],
  id: RecommendationId,
): Vaccination[] {
  const isAsked = (v: Vaccination) => v.practice?.[id] === "another";
  return vaccinations.toSorted(
    (a, b) =>
      Number(isAsked(a)) - Number(isAsked(b)) ||
      a.createdAt.localeCompare(b.createdAt) ||
      a.id.localeCompare(b.id),
  );
}

/**
 * Reihenfolge der Dosen: aufsteigend nach dem eingetragenen Datum, bei gleichem
 * der genauere Eintrag zuerst. „2019“ und der 1. Januar 2019 sind zwei Dosen an
 * verschiedenen Tagen, „2019“ kam also danach.
 */
export const compareDoses = (a: Vaccination, b: Vaccination): number =>
  a.date.localeCompare(b.date) || byPrecision(a, b);

/**
 * Alle Einträge gegen die Krankheit, in ihrer Reihenfolge. Ist an einem Tag der
 * Impfstoff bekannt, fehlt dort der Eintrag ohne Impfstoff: Er meint dieselbe Dosis.
 */
export function preferKnownProduct(
  vs: Vaccination[],
  disease: DiseaseId,
): Vaccination[] {
  const own = vs.filter((v) => v.diseases.includes(disease));
  return own.filter(
    (v) =>
      v.productId !== null ||
      !own.some((other) => other.productId !== null && sameDay(v, other)),
  );
}

/**
 * Impfungen gegen die Krankheit in der Reihenfolge von `compareDoses`. Nur
 * taggenaue Einträge desselben Tages sind eine Dosis. Einträge mit nur Monat oder
 * Jahr liegen auf dem frühesten Tag und zählen einzeln: Drei Impfungen „2019“
 * sind drei Dosen.
 */
export function dosesOf(
  vs: Vaccination[],
  disease: DiseaseId,
  opts: { exclude?: string[] } = {},
): Vaccination[] {
  const exclude = opts.exclude ?? [];
  const sorted = vs
    .filter(
      (v) =>
        v.diseases.includes(disease) &&
        !(v.productId !== null && exclude.includes(v.productId)),
    )
    .sort(compareDoses);
  return sorted.filter(
    (v, i) => !sorted.slice(0, i).some((other) => sameDay(v, other)),
  );
}

/** Für eine Begründung mit `lastDate`; leer, wenn der Eintrag taggenau ist. */
export const precisionOf = ({ datePrecision }: Vaccination): LastPrecision =>
  datePrecision === "day" ? {} : { lastPrecision: datePrecision };

/** Der Hinweis dazu: Hängt der Termin an einem ungenauen Eintrag, ist er es auch. */
export const impreciseNote = ({
  lastPrecision,
}: LastPrecision): Pick<RuleResult, "notes"> =>
  lastPrecision ? { notes: [{ kind: "imprecise" }] } : {};

export function startStatus(
  due: ISODate | null,
  today: ISODate,
  leadMonths: number,
): "future" | "soon" | "due" {
  if (due === null || today >= due) return "due";
  if (today >= addMonths(due, -leadMonths)) return "soon";
  return "future";
}

export function boosterStatus(
  due: ISODate,
  today: ISODate,
  leadMonths: number,
): "protected" | "soon" | "overdue" {
  if (today >= due) return "overdue";
  if (today >= addMonths(due, -leadMonths)) return "soon";
  return "protected";
}

export function nextDoseStatus(
  earliest: ISODate,
  latest: ISODate | null,
  today: ISODate,
  leadMonths: number,
): "future" | "soon" | "due" | "overdue" {
  if (latest !== null && today > latest) return "overdue";
  if (today >= earliest) return "due";
  if (today >= addMonths(earliest, -leadMonths)) return "soon";
  return "future";
}

/**
 * `steps[i]` ist der Abstand der Dosis i + 2 zur vorigen Dosis.
 * Aufrufer rufen es nur bei unvollständiger Serie auf.
 */
export function nextInSeries(
  doses: Vaccination[],
  steps: { min: Interval; max?: Interval }[],
  today: ISODate,
  leadMonths: number,
): Pick<
  RuleResult,
  "status" | "dueDate" | "latestDate" | "dose" | "timing" | "notes"
> {
  const total = steps.length + 1;
  const last = doses.at(-1);
  if (!last) {
    return {
      status: "due",
      dueDate: null,
      latestDate: null,
      dose: { number: 1, of: total },
      timing: "normal",
    };
  }
  const step = steps[doses.length - 1];
  const earliest = addInterval(last.date, step.min);
  const latest = step.max ? addInterval(last.date, step.max) : null;
  return {
    status: nextDoseStatus(earliest, latest, today, leadMonths),
    dueDate: earliest,
    latestDate: latest,
    dose: { number: doses.length + 1, of: total },
    timing: "follow_up",
    ...impreciseNote(precisionOf(last)),
  };
}

/** Erst das Datum, dann die laufende Nummer als Zahl. */
export function compareVersions(a: string, b: string): number {
  const [dateA, numA = "0"] = a.split(".");
  const [dateB, numB = "0"] = b.split(".");
  if (dateA !== dateB) return dateA < dateB ? -1 : 1;
  return Number(numA) - Number(numB);
}
