import { addMonths } from "../dates";
import type { Vaccination } from "../model";
import { toDose } from "./child/doses";
import { nextDoseStatus } from "./helpers";
import type { RuleContext, RuleResult } from "./types";

/**
 * Schnellschema: Liegt die 3. Dosis weniger als 4 Monate nach der 2., fehlt der
 * lange Abstand vor der letzten Dosis (Epid Bull 4/2026, S. 40), und die 4. Dosis
 * folgt 12 Monate nach der 1. (Twinrix 0, 7, 21 Tage; Hepatitis B 0, 1, 2 Monate).
 * `null` beim Standardschema 0, 1, 6 Monate und wenn ein nur bekanntes Jahr den
 * langen Abstand möglich macht, wie bei den Regeln für Kinder.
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
    const { to } = toDose(first, ctx.person.birthDate, ctx.today);
    if (to >= addMonths(third.date, 4)) return null;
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
