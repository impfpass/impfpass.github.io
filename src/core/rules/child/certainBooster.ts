import { addDays, addMonths } from "../../dates";
import type { ISODate } from "../../model";
import type { Rule, RuleContext, RuleResult } from "../types";
import type { Dose } from "./doses";
import { dosesOfRule, exactCases, isExact, MAX_CASES } from "./exactCases";
import { withNotes } from "./status";

/** Die Abstände in Tagen, ab denen eine Dosis nach der vorigen zählt. */
const COUNTING_GAPS = [28, 56];
/** Die Abstände in Monaten, mit denen eine Dosis die Grundimmunisierung abschließt. */
const CLOSING_GAPS = [5, 6];

/**
 * Die Tage, an denen sich meist zeigt, ob es auch anders gewesen sein kann: der
 * erste, der letzte, der, ab dem die Dosis zählt, und die um den Tag, ab dem sie
 * als Abschluss zählt. Gemessen wird ab der vorigen Dosis. Zählt die nicht mit,
 * kann ein Tag fehlen, auf den es ankommt; das kommt erst ab fünf Dosen vor.
 */
function decisiveDays({ from, to }: Dose, given: ISODate[]): ISODate[] {
  const previous = given.at(-1);
  const counting = previous
    ? COUNTING_GAPS.map((gap) => addDays(previous, gap))
    : [];
  const closing = previous
    ? CLOSING_GAPS.map((gap) => addMonths(previous, gap))
    : [];
  const before = closing.map((day) => addDays(day, -1));
  return [...new Set([from, to, ...counting, ...before, ...closing])].filter(
    (day) => day >= from && day <= to && day > (previous ?? ""),
  );
}

/**
 * „Die letzte Impfung zählt nicht als Auffrischung, weil sie zu früh war“ steht
 * bei ungenauem Datum nur da, wenn es an jedem geprüften Tag stimmt. Sonst kann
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
  if (dosesOfRule(rule, ctx).every(isExact)) return result;

  const isCertain = () => {
    let checked = 0;
    for (const vaccinations of exactCases(rule, ctx, decisiveDays)) {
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
