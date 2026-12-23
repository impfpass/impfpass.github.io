import type { Vaccination } from "../model";
import { childHepatitisBRule } from "./child/hepatitisB";
import { childPertussisRule } from "./child/pertussis";
import { childPolioRule } from "./child/polio";
import { childTdRule, tdAfterAnother } from "./child/td";
import { nextDoseStatus } from "./helpers";
import type { RecommendationId, Rule, RuleContext, RuleResult } from "./types";

/** Diese Serien gehen mit 18 weiter. HPV wertet die Antwort selbst aus. */
const CHILD_RULES: Rule[] = [
  { ...childTdRule, evaluate: tdAfterAnother },
  childPertussisRule,
  childPolioRule,
  childHepatitisBRule,
];

/**
 * Taggenaue Einträge eines Tages sind eine Dosis: Die erste Antwort in der
 * Liste gilt für alle, auch wenn sie nur an einem davon steht.
 */
function withDayAnswers(
  vaccinations: Vaccination[],
  id: RecommendationId,
): Vaccination[] {
  const answered = vaccinations.filter(
    (v) => v.datePrecision === "day" && v.practice?.[id],
  );
  return vaccinations.map((v) => {
    if (v.datePrecision !== "day") return v;
    const answer = answered.find((other) => other.date === v.date)?.practice?.[
      id
    ];
    return answer ? { ...v, practice: { ...v.practice, [id]: answer } } : v;
  });
}

/** Mit „Noch eine Dosis nötig“ zählt eine Dosis bei Erwachsenen nicht. */
export function countingFor(
  id: RecommendationId,
  vaccinations: Vaccination[],
): Vaccination[] {
  return withDayAnswers(vaccinations, id).filter(
    (v) => v.practice?.[id] !== "another",
  );
}

/**
 * Trägt die letzte Dosis „Noch eine Dosis nötig“, fehlt auch bei Erwachsenen
 * noch eine: dieselbe, die die Regel für Kinder nennt, 6 Monate nach der
 * letzten. Sonst null. `ctx` enthält alle Impfungen, auch die mit der Antwort.
 */
export function afterAnother(
  id: RecommendationId,
  ctx: RuleContext,
): RuleResult | null {
  const child = CHILD_RULES.find((rule) => rule.id === id);
  if (!child) return null;
  const vaccinations = withDayAnswers(ctx.vaccinations, id);
  const last = vaccinations
    .filter((v) => v.diseases.some((d) => child.diseases.includes(d)))
    .toSorted((a, b) => a.date.localeCompare(b.date))
    .at(-1);
  if (last?.practice?.[id] !== "another") return null;

  const { dueDate, dose, timing, source } = child.evaluate({
    ...ctx,
    vaccinations,
  });
  // Ohne nächste Dosis hatte schon eine frühere die Serie abgeschlossen.
  if (!dueDate || !dose) return null;
  return {
    status: nextDoseStatus(dueDate, null, ctx.today, ctx.leadMonths),
    dueDate,
    latestDate: null,
    dose,
    timing,
    reason: { kind: "catch_up", given: dose.number - 1, total: dose.of },
    source,
  };
}
