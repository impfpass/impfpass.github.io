import { addMonths } from "../dates";
import type { Vaccination } from "../model";
import { gapPossible, toDose } from "./child/doses";
import { FOUR_WEEKS } from "./child/series";
import { nextDoseStatus } from "./helpers";
import type { RuleContext, RuleResult } from "./types";

/**
 * Schnellschema: Liegt die 3. Dosis weniger als 4 Monate nach der 2., fehlt der
 * lange Abstand vor der letzten Dosis (Epid Bull 4/2026, S. 40), und die 4. Dosis
 * folgt 12 Monate nach der 1. (Twinrix 0, 7, 21 Tage; Hepatitis B 0, 1, 2 Monate).
 * `null` beim Standardschema 0, 1, 6 Monate und wenn die 2. oder 3. Dosis nur
 * mit dem Jahr bekannt ist. Ist es die 1., kommt es darauf an, ob sie auch die
 * letzte gewesen sein kann. Liegen die beiden anderen keine 28 Tage auseinander,
 * passt das nur zu einem Schnellschema, und sie war die erste.
 */
export function rapidFourthDose(
  doses: Vaccination[],
  ctx: RuleContext,
): Pick<
  RuleResult,
  "status" | "dueDate" | "latestDate" | "dose" | "timing"
> | null {
  if (doses.length !== 3) return null;
  const [first, second, third] = doses;
  // Mit nur bekanntem Jahr ist der Abstand zwischen 2. und 3. Dosis offen.
  if (second.datePrecision === "year" || third.datePrecision === "year")
    return null;
  if (third.date >= addMonths(second.date, 4)) return null;
  // Eine Dosis „2009“ steht am 1. Januar, kann aber die letzte gewesen sein.
  if (first.datePrecision === "year") {
    const possible = (v: Vaccination) =>
      toDose(v, ctx.person.birthDate, ctx.today);
    if (
      possible(first).to >= addMonths(third.date, 4) &&
      gapPossible(possible(second), possible(third), FOUR_WEEKS)
    )
      return null;
  }
  const due = addMonths(first.date, 12);
  return {
    status: nextDoseStatus(due, null, ctx.today, ctx.leadMonths),
    dueDate: due,
    latestDate: null,
    dose: { number: 4, of: 4 },
    timing: "follow_up",
  };
}
