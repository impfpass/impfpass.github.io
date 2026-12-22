import { addMonths } from "../../dates";
import type { DiseaseId } from "../../model";
import { eb4 } from "../recommendations/eb4";
import type { Rule, RuleResult } from "../types";
import { childDoses } from "./doses";
import { FIRST_AGE, liveSeries } from "./liveSeries";

const DISEASES: DiseaseId[] = ["measles", "mumps", "rubella"];

/** Eine Masernimpfung davor zählt nicht mit (S. 27). */
const MIN_AGE_MONTHS = 9;

/** Die Krankheit mit den wenigsten Dosen entscheidet (S. 16), bei Gleichstand der spätere Termin. */
function leastAdvanced(a: RuleResult, b: RuleResult): RuleResult {
  const next = (r: RuleResult) => r.dose?.number ?? Infinity;
  if (next(a) !== next(b)) return next(a) < next(b) ? a : b;
  return (b.dueDate ?? "") > (a.dueDate ?? "") ? b : a;
}

export const childMmrRule: Rule = {
  id: "mmr",
  diseases: DISEASES,
  source: eb4(8, "Tab. 1A"),
  evaluate(ctx) {
    const components = DISEASES.map((disease) => childDoses(ctx, disease));
    const all = components.flat();
    const varicella = childDoses(ctx, "varicella");
    const result = components
      .map((own) =>
        liveSeries(own, varicella, ctx, {
          other: "varicella",
          minAgeMonths: MIN_AGE_MONTHS,
          alsoAfter: all,
        }),
      )
      .reduce(leastAdvanced);
    // Vor dem ersten Termin, etwa für die Kita (S. 27)
    const canStartEarly =
      all.length === 0 &&
      ctx.today < addMonths(ctx.person.birthDate, FIRST_AGE);
    return {
      ...result,
      notes: [
        ...(result.notes ?? []),
        { kind: "measles_proof" },
        ...(canStartEarly ? [{ kind: "early_daycare" } as const] : []),
      ],
    };
  },
};
