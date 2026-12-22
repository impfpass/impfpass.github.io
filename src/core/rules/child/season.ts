import type { ISODate, Vaccination } from "../../model";
import { addInterval, type Interval } from "../helpers";
import { countsFrom, seasonOf, seasonResult } from "../season";
import type { RuleContext, RuleResult, SourceRef } from "../types";
import { doseNotes, type Dose } from "./doses";
import { DISCUSS_CHRONIC, laterOf, NOT_APPLICABLE, withNotes } from "./status";

/** Ab diesem Alter empfohlen (Grippe S. 14, COVID-19 Epid Bull 28/2026, S. 5). */
const FROM_AGE: Interval = { months: 6 };
/** Vorher zählen Angaben zum Beruf nicht, auch wenn sie gespeichert sind. */
const JOB_FROM_AGE: Interval = { years: 15 };

/**
 * Frühester Tag der Dosis in der spätesten Saison, in die sie fallen kann. Ein
 * Eintrag „2027“ gilt so im Herbst 2027 als Impfung für diese Saison.
 */
export function seasonDate(dose: Dose, seasonDay: string): ISODate {
  return laterOf(
    dose.from,
    countsFrom(seasonOf(dose.to, seasonDay), seasonDay),
  );
}

/** Jährliche Impfung bei Kindern: wegen einer Angabe oder weil die Praxis sie empfiehlt. */
export function childSeasonResult(
  ctx: RuleContext,
  doses: Dose[],
  opts: {
    /** Empfohlen wegen einer Angabe, die ab 6 Monaten zählt. */
    indicated?: boolean;
    /** Fundstelle, wenn die Arbeit mit Patienten der Grund ist. */
    jobSource: SourceRef;
    minGap?: Interval;
  },
): RuleResult {
  const { person, decision, today, seasonDay } = ctx;
  const { job, chronicIllness } = person.answers;
  const from = addInterval(person.birthDate, FROM_AGE);
  if (today < from) return NOT_APPLICABLE;

  const byJob =
    job.patients && today >= addInterval(person.birthDate, JOB_FROM_AGE);
  if (byJob || opts.indicated || decision?.kind === "doctor_recommends") {
    const dated: Vaccination[] = doses.map((dose) => ({
      ...dose.v,
      date: seasonDate(dose, seasonDay),
    }));
    const result = seasonResult(dated, today, seasonDay, opts.minGap);
    // Nur der Mindestabstand macht den Termin von einer Dosis abhängig.
    const afterDose = !result.dueDate.endsWith(seasonDay);
    return {
      ...result,
      dueDate: laterOf(result.dueDate, from),
      overdueFrom: null,
      ...(byJob && { source: opts.jobSource }),
      ...withNotes(afterDose ? doseNotes(doses, 0) : []),
    };
  }
  if (chronicIllness && decision?.kind !== "doctor_not_applicable")
    return DISCUSS_CHRONIC;
  return NOT_APPLICABLE;
}
