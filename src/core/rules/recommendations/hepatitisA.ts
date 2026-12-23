import type { Vaccination } from "../../model";
import { childStatus } from "../child/status";
import { dosesOf, nextInSeries, preferKnownProduct } from "../helpers";
import { rapidFourthDose } from "../rapidFourthDose";
import type { Rule, RuleContext, RuleResult } from "../types";
import { eb27 } from "./eb27";
import { eb4 } from "./eb4";

const SOURCE = eb27(61, "Kap. 5.6 Hepatitis A, Tab. 5");
// Eine unvollständige Serie wird komplettiert, nicht neu begonnen („Jede Impfung zählt!“).
const STARTED_SOURCE = eb4(40, "Kap. 4.5 Impfabstände");
const RAPID_SOURCE = eb27(62, "Kap. 5.6.6 Impfschemata, Tab. 6");

// Einzelimpfstoff (Havrix, Vaqta): 2. Dosis frühestens 6 Monate nach der 1. (27/2026, Tab. 5).
const SINGLE_STEPS = [{ min: { months: 6 } }];
// Twinrix: 0, 1, 6 Monate (27/2026, Tab. 6).
const COMBINED_STEPS = [{ min: { months: 1 } }, { min: { months: 5 } }];

// offen: Gemischte Serien aus Einzelimpfstoff und Twinrix regeln die Quellen nicht. ImpfPass
// zählt sie als vollständig ab 2 Dosen Einzelimpfstoff oder 3 Dosen insgesamt, sonst gilt der
// Twinrix-Abstand. Kein spätester Termin, weil fehlende Dosen nachgeholt werden (4/2026, S. 40).
// In den 1990er-Jahren waren Havrix 720 (Erwachsene) und Havrix 360 (Kinder) niedriger dosiert
// und brauchten 3 Dosen (27/2026, S. 61, Hinweis); sie zählen wie Twinrix. Die Grenze 2000 und
// die Erkennung am Namen im Pass sind eine Festlegung von ImpfPass.
const isOldLowDose = (v: Vaccination) =>
  v.date < "2000-01-01" && /\b(720|360)\b/.test(v.label);
const isSingle = (v: Vaccination) =>
  !v.diseases.includes("hepatitis_b") && !isOldLowDose(v);

const LONG_PROTECTION: RuleResult = {
  status: "protected",
  dueDate: null,
  latestDate: null,
  dose: null,
  timing: "normal",
  reason: { kind: "long_protection" },
};

/**
 * Die Regel gilt auch für Kinder: Liegt der Termin vor dem 2. Geburtstag,
 * beginnt „bald“ wie bei ihren anderen Impfungen 4 Wochen vorher. Bei
 * Erwachsenen ist so ein Termin längst da, für sie ändert sich nichts.
 */
function withLead<R extends Pick<RuleResult, "status" | "dueDate">>(
  next: R,
  ctx: RuleContext,
): R {
  const { dueDate } = next;
  // Ohne spätesten Termin wird nichts überfällig.
  return dueDate ? { ...next, status: childStatus(dueDate, null, ctx) } : next;
}

export const hepatitisARule: Rule = {
  id: "hepatitis_a",
  diseases: ["hepatitis_a"],
  source: SOURCE,
  evaluate(ctx): RuleResult {
    // Einzelimpfstoff zuerst: Stehen Twinrix und Havrix am selben Tag, zählt der Tag als
    // Einzelimpfstoff, unabhängig von der Reihenfolge der Einträge (sort ist stabil).
    // Ein Eintrag ohne Impfstoff meint die Dosis mit Impfstoff vom selben Tag.
    const ordered = preferKnownProduct(ctx.vaccinations, "hepatitis_a").sort(
      (a, b) => Number(isSingle(b)) - Number(isSingle(a)),
    );
    const doses = dosesOf(ordered, "hepatitis_a");
    if (doses.length === 0) {
      return {
        status: "not_applicable",
        dueDate: null,
        latestDate: null,
        dose: null,
        timing: "normal",
        reason: { kind: "none" },
      };
    }
    const singles = doses.filter(isSingle).length;
    if (singles >= 2 || doses.length >= 4) return LONG_PROTECTION;
    if (doses.length === 3) {
      const rapid = rapidFourthDose(doses, ctx);
      if (!rapid) return LONG_PROTECTION;
      return {
        ...withLead(rapid, ctx),
        reason: { kind: "rapid" },
        source: RAPID_SOURCE,
      };
    }
    const steps =
      doses.length === 1 && singles === 1 ? SINGLE_STEPS : COMBINED_STEPS;
    return {
      ...withLead(nextInSeries(doses, steps, ctx.today, ctx.leadMonths), ctx),
      reason: {
        kind: "started",
        given: doses.length,
        total: steps.length + 1,
      },
      source: STARTED_SOURCE,
    };
  },
};
