import type { ISODate, Vaccination } from "../../model";
import type { Rule, RuleContext } from "../types";
import {
  childDoses,
  enteredOrder,
  isPossibleOrder,
  limitToOrder,
  possibleOrders,
  type Dose,
} from "./doses";

/**
 * So viele Fälle werden höchstens geprüft. Übliche Impfpässe kommen auch mit
 * vielen ungenauen Daten nicht an diese Grenze.
 */
export const MAX_CASES = 600;

/** Die Tage einer Dosis, die zu prüfen sind; `given` sind die Tage der Dosen davor. */
export type DaysOf = (dose: Dose, given: ISODate[]) => ISODate[];

export const isExact = ({ from, to }: Dose) => from === to;

/** Die Dosen gegen alle Krankheiten der Regel, jede einmal. */
export function dosesOfRule(rule: Rule, ctx: RuleContext): Dose[] {
  const byId = new Map(
    rule.diseases
      .flatMap((disease) => childDoses(ctx, disease))
      .map((dose) => [dose.v.id, dose]),
  );
  // Die Reihenfolge in der Liste soll keine Rolle spielen, auch an der Grenze
  // von `MAX_CASES` nicht.
  return [...byId.values()].sort(
    (a, b) =>
      a.from.localeCompare(b.from) ||
      a.v.createdAt.localeCompare(b.v.createdAt) ||
      a.v.id.localeCompare(b.v.id),
  );
}

/**
 * Für jede Dosis einer der Tage von `daysOf`, ein Fall nach dem anderen. Alle auf
 * einmal wären bei vielen ungenauen Einträgen zu viele für den Speicher.
 */
function* onExactDays(
  [dose, ...later]: Dose[],
  daysOf: DaysOf,
  given: ISODate[] = [],
): Generator<ISODate[]> {
  if (!dose) {
    yield given;
    return;
  }
  for (const day of daysOf(dose, given))
    yield* onExactDays(later, daysOf, [...given, day]);
}

/** Alle Einträge, die der Regel mit genauen Tagen, in jeder möglichen Reihenfolge. */
export function* exactCases(
  rule: Rule,
  ctx: RuleContext,
  daysOf: DaysOf,
): Generator<Vaccination[]> {
  const doses = dosesOfRule(rule, ctx);
  // Einzeln gegen Tetanus und Diphtherie am selben Tag: Das ist ein Termin.
  const sameDay = (dose: Dose) =>
    doses.filter((d) => isExact(d) && isExact(dose) && d.from === dose.from);
  const visits = doses.filter((dose) => (sameDay(dose)[0] ?? dose) === dose);

  const entered = enteredOrder(visits, rule.id);
  // Bei Tetanus und Diphtherie zählt auch, wogegen die Dosis war.
  const kindOf = (dose: Dose) =>
    [dose, ...sameDay(dose)].flatMap(({ v }) => v.diseases).join();
  for (const order of possibleOrders(entered.doses, { ...entered, kindOf })) {
    // Widersprechen sich die Einträge, gibt es keine Tage dafür.
    if (!isPossibleOrder(order)) continue;
    for (const days of onExactDays(limitToOrder(order), daysOf)) {
      const dayOf = new Map(order.map(({ v }, i) => [v.id, days[i]]));
      yield ctx.vaccinations.map((v) => {
        const date = dayOf.get(v.id);
        return date ? { ...v, date, datePrecision: "day" } : v;
      });
    }
  }
}
