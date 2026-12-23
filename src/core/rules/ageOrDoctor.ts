import { addYears, ageOn } from "../dates";
import type { ISODate } from "../model";
import { impreciseNote, startStatus } from "./helpers";
import type {
  LastPrecision,
  RuleContext,
  RuleResult,
  SourceRef,
} from "./types";

/** Frühere Dosis, nach der die nächste frühestens `intervalYears` später kommt. */
interface After extends LastPrecision {
  lastDate: ISODate;
  intervalYears: number;
}

const earliestAfter = ({ lastDate, intervalYears }: After) =>
  addYears(lastDate, intervalYears);

/**
 * Jede frühere Dosis verlangt ihren Abstand: die, nach der die nächste am
 * spätesten kommt, bei gleichem Termin die erste. Null ohne Dosis.
 */
export const latestAfter = <T extends After>(doses: T[]): T | null =>
  doses
    .toSorted((a, b) => earliestAfter(b).localeCompare(earliestAfter(a)))
    .at(0) ?? null;

/** Der Arzt empfiehlt die Impfung: sofort oder nach dem Abstand zur früheren Dosis. */
export function doctorRecommends(
  ctx: RuleContext,
  after: After | null,
  source: SourceRef,
  dose: RuleResult["dose"] = null,
): RuleResult {
  const earliest = after && earliestAfter(after);
  return {
    latestDate: null,
    dose,
    timing: "normal",
    status: startStatus(earliest, ctx.today, ctx.leadMonths),
    dueDate: earliest,
    reason: { kind: "indication", indication: "doctor" },
    source,
    ...(after && impreciseNote(after)),
  };
}

/**
 * Gemeinsames Muster „Alter oder Arzt“ für Impfungen, die ab einem Alter
 * empfohlen sind und bei Grunderkrankung früher in Frage kommen.
 */
export function ageOrDoctor(
  ctx: RuleContext,
  opts: {
    /** Regelalter A. */
    age: number;
    /** Alter, ab dem die STIKO bei Grunderkrankung eine Indikation nennt. */
    discussFrom: number;
    source: SourceRef;
    discussSource: SourceRef;
    after?: After | null;
    dose?: { number: number; of: number } | null;
  },
): RuleResult {
  const after = opts.after ?? null;
  const earliest = after && earliestAfter(after);
  const dose = opts.dose ?? null;
  const base = { latestDate: null, dose, timing: "normal" as const };

  if (ctx.decision?.kind === "doctor_recommends")
    return doctorRecommends(ctx, after, opts.discussSource, dose);

  const birthday = addYears(ctx.person.birthDate, opts.age);
  const age = ageOn(ctx.person.birthDate, ctx.today);
  if (
    ctx.person.answers.chronicIllness &&
    ctx.decision?.kind !== "doctor_not_applicable" &&
    age >= opts.discussFrom &&
    age < opts.age
  ) {
    return {
      ...base,
      status: "discuss",
      dueDate: birthday,
      reason: { kind: "discuss", topic: "chronic", normalAge: opts.age },
      source: opts.discussSource,
    };
  }
  // Verschiebt die frühere Dosis den Termin, nennt die Begründung den Abstand.
  if (after && earliest !== null && earliest > birthday) {
    return {
      ...base,
      status: startStatus(earliest, ctx.today, ctx.leadMonths),
      dueDate: earliest,
      reason: { kind: "after_dose", ...after },
      source: opts.source,
      ...impreciseNote(after),
    };
  }
  return {
    ...base,
    status: startStatus(birthday, ctx.today, ctx.leadMonths),
    dueDate: birthday,
    reason: { kind: "age", age: opts.age },
    source: opts.source,
  };
}
