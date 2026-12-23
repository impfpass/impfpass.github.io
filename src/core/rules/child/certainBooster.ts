import { addDays, addMonths } from "../../dates";
import type { ISODate, Vaccination } from "../../model";
import type { Rule, RuleContext, RuleResult } from "../types";
import {
  childDoses,
  enteredOrder,
  limitToOrder,
  possibleOrders,
  type Dose,
} from "./doses";
import { withNotes } from "./status";

/** So viele Fälle werden höchstens geprüft; sind es mehr, entfällt der Hinweis. */
const MAX_CASES = 60;

const isExact = ({ from, to }: Dose) => from === to;

/** Die Abstände in Monaten, mit denen eine Dosis die Grundimmunisierung abschließt. */
const CLOSING_GAPS = [5, 6];

/**
 * Die Tage, an denen sich zeigt, ob es auch anders gewesen sein kann: der erste,
 * der letzte und die um den Tag, ab dem die Dosis als Abschluss zählt.
 */
function decisiveDays({ from, to }: Dose, previous?: ISODate): ISODate[] {
  const closing = previous
    ? CLOSING_GAPS.map((gap) => addMonths(previous, gap))
    : [];
  const before = closing.map((day) => addDays(day, -1));
  return [...new Set([from, to, ...before, ...closing])].filter(
    (day) => day >= from && day <= to && day > (previous ?? ""),
  );
}

/** Die Einträge der Regel mit genauen Tagen, in jeder möglichen Reihenfolge. */
function* exactCases(doses: Dose[], id: string): Generator<Vaccination[]> {
  // Einzeln gegen Tetanus und Diphtherie am selben Tag: Das ist ein Termin.
  const sameDay = (dose: Dose) =>
    doses.filter((d) => isExact(d) && isExact(dose) && d.from === dose.from);
  const visits = doses.filter((dose) => (sameDay(dose)[0] ?? dose) === dose);
  const others = doses.filter((d) => !visits.includes(d)).map(({ v }) => v);

  const { doses: entered, isFixed } = enteredOrder(visits, id);
  // Bei Tetanus und Diphtherie zählt auch, wogegen die Dosis war.
  const kindOf = (dose: Dose) =>
    [dose, ...sameDay(dose)].flatMap(({ v }) => v.diseases).join();
  for (const order of possibleOrders(entered, { kindOf, isFixed })) {
    let cases: Vaccination[][] = [[]];
    for (const dose of limitToOrder(order))
      cases = cases.flatMap((given) =>
        decisiveDays(dose, given.at(-1)?.date).map((date) => [
          ...given,
          { ...dose.v, date, datePrecision: "day" as const },
        ]),
      );
    for (const given of cases) yield [...given, ...others];
  }
}

/**
 * „Die letzte Impfung zählt nicht als Auffrischung, weil sie zu früh war“ steht
 * bei ungenauem Datum nur da, wenn es an jedem möglichen Tag stimmt. Sonst kann
 * gerade diese Dosis die Grundimmunisierung abgeschlossen haben.
 */
export function onlyCertainEarlyBooster(
  rule: Rule,
  ctx: RuleContext,
  result: RuleResult,
): RuleResult {
  const isEarly = ({ notes = [] }: RuleResult) =>
    notes.some(({ kind }) => kind === "early_booster");
  if (!isEarly(result)) return result;
  // Bei Tetanus und Diphtherie kann das ungenaue Datum das der anderen sein.
  const byId = new Map(
    rule.diseases
      .flatMap((disease) => childDoses(ctx, disease))
      .map((dose) => [dose.v.id, dose]),
  );
  const doses = [...byId.values()].sort((a, b) => a.from.localeCompare(b.from));
  if (doses.every(isExact)) return result;

  const isCertain = () => {
    let checked = 0;
    for (const vaccinations of exactCases(doses, rule.id)) {
      checked += 1;
      if (checked > MAX_CASES) return false;
      if (!isEarly(rule.evaluate({ ...ctx, vaccinations }))) return false;
    }
    return checked > 0;
  };
  if (isCertain()) return result;
  const { notes = [], ...rest } = result;
  return {
    ...rest,
    ...withNotes(notes.filter(({ kind }) => kind !== "early_booster")),
  };
}
