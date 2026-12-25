import { addDays, addMonths } from "../../dates";
import type { Rule, RuleContext, RuleResult } from "../types";
import type { Dose } from "./doses";
import {
  dosesOfRule,
  exactCases,
  isExact,
  MAX_CASES,
  type DaysOf,
} from "./exactCases";

/** Ab diesen Abständen und Altersgrenzen kann eine Dosis zählen oder abschließen. */
const GAPS_IN_DAYS = [1, 28, 56];
const GAPS_IN_MONTHS = [5, 6];
const AGES_IN_MONTHS = [9, 11, 12, 60];

const isComplete = ({ dose, reason }: RuleResult) =>
  dose === null && reason.kind !== "discuss";

/**
 * Einzeln geimpft wird jede Krankheit für sich gerechnet und legt eine gemeinsame
 * Dosis mit ungenauem Datum auf den Tag, der ihr passt. Vollständig sind sie nur,
 * wenn ein Tag für alle passt, sonst gilt der erste mögliche Fall. Er gilt auch,
 * wenn es zu viele Fälle zu prüfen gibt: lieber eine Dosis zu viel als falscher
 * Schutz.
 */
export function completeTogether(
  rule: Rule,
  ctx: RuleContext,
  result: RuleResult,
): RuleResult {
  const { diseases } = rule;
  const doses = dosesOfRule(rule, ctx);
  const against = ({ v }: Dose) =>
    diseases.filter((disease) => v.diseases.includes(disease)).length;
  if (
    !isComplete(result) ||
    doses.every((dose) => against(dose) === diseases.length) ||
    !doses.some((dose) => against(dose) > 1 && !isExact(dose))
  )
    return result;

  const ages = AGES_IN_MONTHS.map((n) => addMonths(ctx.person.birthDate, n));
  const fittingDays: DaysOf = ({ from, to }, given) => {
    const gaps = given.flatMap((day) => [
      ...GAPS_IN_DAYS.map((n) => addDays(day, n)),
      ...GAPS_IN_MONTHS.map((n) => addMonths(day, n)),
    ]);
    return [...new Set([from, ...ages, ...gaps])].filter(
      (day) => day >= from && day <= to && day > (given.at(-1) ?? ""),
    );
  };
  let first: RuleResult | undefined;
  let checked = 0;
  for (const vaccinations of exactCases(rule, ctx, fittingDays)) {
    checked += 1;
    if (checked > MAX_CASES) break;
    const exact = rule.evaluate({ ...ctx, vaccinations });
    if (isComplete(exact)) return result;
    first ??= exact;
  }
  if (!first) return result;
  // Welche Dosis nicht zählt und warum, hängt vom Tag ab.
  const notes = (first.notes ?? []).map((note) =>
    note.kind === "not_counted"
      ? { ...note, because: "unknown" as const }
      : note,
  );
  return { ...first, notes: [...notes, { kind: "imprecise" }] };
}
