import { addMonths } from "../dates";
import type { Vaccination } from "../model";
import {
  limitToOrder,
  possibleOrders,
  reaches,
  toDose,
  type Dose,
} from "./child/doses";
import { FOUR_WEEKS } from "./child/series";
import { laterOf } from "./child/status";
import {
  addInterval,
  impreciseNote,
  nextDoseStatus,
  precisionOf,
} from "./helpers";
import type { RuleContext, RuleResult } from "./types";

const LONG_GAP_MONTHS = 4;

/**
 * Passt das Standardschema 0, 1, 6 Monate in diese Reihenfolge? Liegen die ersten
 * beiden keine 28 Tage auseinander, war es ein Schnellschema.
 */
function fitsStandard(order: Dose[]): boolean {
  const [first, second, third] = limitToOrder(order);
  const earliest = laterOf(second.from, addInterval(first.from, FOUR_WEEKS));
  return (
    reaches(second, earliest) &&
    reaches(third, addMonths(earliest, LONG_GAP_MONTHS))
  );
}

/**
 * Schnellschema: Liegt die 3. Dosis weniger als 4 Monate nach der 2., fehlt der
 * lange Abstand vor der letzten Dosis (Epid Bull 4/2026, S. 40), und die 4. Dosis
 * folgt 12 Monate nach der 1. (Twinrix 0, 7, 21 Tage; Hepatitis B 0, 1, 2 Monate).
 * `null` beim Standardschema. Bei ungenauem Datum genügt es, dass eine
 * Reihenfolge dazu passt: Eine Dosis „2009“ steht am 1. Januar, kann aber die
 * letzte gewesen sein.
 */
export function rapidFourthDose(
  doses: Vaccination[],
  ctx: RuleContext,
): Pick<
  RuleResult,
  "status" | "dueDate" | "latestDate" | "dose" | "timing" | "notes"
> | null {
  if (doses.length !== 3) return null;
  const periods = doses.map((v) => toDose(v, ctx.person.birthDate, ctx.today));
  // Ab dem ersten möglichen Tag: „2008“ beginnt im Geburtsjahr mit der Geburt.
  const [, second, third] = periods;
  if (third.from >= addMonths(second.from, LONG_GAP_MONTHS)) return null;
  if (possibleOrders(periods).some(fitsStandard)) return null;
  const [first] = doses;
  const due = addMonths(first.date, 12);
  return {
    status: nextDoseStatus(due, null, ctx.today, ctx.leadMonths),
    dueDate: due,
    latestDate: null,
    dose: { number: 4, of: 4 },
    timing: "follow_up",
    ...impreciseNote(precisionOf(first)),
  };
}
