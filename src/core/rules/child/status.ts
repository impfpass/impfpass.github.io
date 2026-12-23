import { addDays, addMonths, addYears } from "../../dates";
import type { DiseaseId, ISODate, Vaccination } from "../../model";
import { doctorRecommends } from "../ageOrDoctor";
import type {
  ExpiredCause,
  Note,
  RuleContext,
  RuleResult,
  SourceRef,
  UnclearCause,
} from "../types";

/** Liegt ein Termin davor, gelten die kurzen Fristen für Babys. */
export function beforeSecondBirthday(
  date: ISODate,
  birthDate: ISODate,
): boolean {
  return date < addYears(birthDate, 2);
}

/** `overdueFrom` null heißt: wird nie überfällig. */
export function childStatus(
  due: ISODate,
  overdueFrom: ISODate | null,
  ctx: RuleContext,
): "future" | "soon" | "due" | "overdue" {
  if (overdueFrom !== null && ctx.today >= overdueFrom) return "overdue";
  if (ctx.today >= due) return "due";
  const soonFrom = beforeSecondBirthday(due, ctx.person.birthDate)
    ? addDays(due, -28)
    : addMonths(due, -ctx.leadMonths);
  return ctx.today >= soonFrom ? "soon" : "future";
}

/** Ende des Zeitraums, wenn die STIKO keinen spätesten Abstand nennt. */
export function overdueAfter(due: ISODate, birthDate: ISODate): ISODate {
  return addMonths(due, beforeSecondBirthday(due, birthDate) ? 1 : 3);
}

export function laterOf(...dates: ISODate[]): ISODate {
  return dates.reduce((a, b) => (b > a ? b : a));
}

export function earlierOf(...dates: ISODate[]): ISODate {
  return dates.reduce((a, b) => (b < a ? b : a));
}

const NO_DATES = {
  dueDate: null,
  latestDate: null,
  dose: null,
  timing: "normal",
} as const;

export function complete(
  source?: SourceRef,
  extra?: Partial<RuleResult>,
): RuleResult {
  return {
    ...NO_DATES,
    status: "protected",
    reason: { kind: "complete" },
    ...(source && { source }),
    ...extra,
  };
}

export const NOT_APPLICABLE: RuleResult = {
  ...NO_DATES,
  status: "not_applicable",
  reason: { kind: "none" },
};

export const withNotes = (notes: Note[] | undefined) =>
  notes?.length ? { notes } : {};

export function expired(
  cause: ExpiredCause,
  given: number,
  notes?: Note[],
): RuleResult {
  return {
    ...NO_DATES,
    status: "expired",
    reason: { kind: "expired", cause, given },
    ...withNotes(notes),
  };
}

export function unclear(
  cause: UnclearCause,
  answerFor: string | null,
  notes?: Note[],
): RuleResult {
  return {
    ...NO_DATES,
    status: "discuss",
    reason: {
      kind: "discuss",
      topic: "unclear",
      cause,
      answerFor,
      normalAge: null,
    },
    ...withNotes(notes),
  };
}

/** Karte bei chronischer Erkrankung, wenn es kein Regelalter gibt. */
export const DISCUSS_CHRONIC = {
  ...NO_DATES,
  status: "discuss",
  reason: { kind: "discuss", topic: "chronic", normalAge: null },
} as const satisfies RuleResult;

/**
 * Kommt die Impfung wegen einer Erkrankung in Frage? Ja, wenn die Praxis sie
 * empfiehlt oder bei chronischer Erkrankung noch nichts dazu gesagt hat.
 */
export const maybeIndicated = ({ person, decision }: RuleContext): boolean =>
  decision?.kind === "doctor_recommends" ||
  (person.answers.chronicIllness && decision?.kind !== "doctor_not_applicable");

/** Ist die Dosis erst nach diesem Zeitpunkt eingetragen? */
export const enteredAfter = (v: Vaccination, timestamp: string) =>
  Date.parse(v.createdAt) > Date.parse(timestamp);

/**
 * Die Praxis empfiehlt eine Impfung, bei der die Zahl der Dosen von der
 * Erkrankung abhängt: sofort fällig und mit der ersten Dosis, die nach der
 * Antwort eingetragen ist, geschützt. Ohne diese Antwort null.
 */
export function afterDoctor(
  ctx: RuleContext,
  diseases: DiseaseId[],
  base: { source: SourceRef },
): RuleResult | null {
  const { decision } = ctx;
  if (decision?.kind !== "doctor_recommends") return null;
  const given = ctx.vaccinations.some(
    (v) =>
      enteredAfter(v, decision.at) &&
      v.diseases.some((disease) => diseases.includes(disease)),
  );
  const recommended = doctorRecommends(ctx, null, base.source);
  return given
    ? {
        ...recommended,
        status: "protected",
        notes: [{ kind: "practice_open" }],
      }
    : { ...recommended, overdueFrom: null };
}
