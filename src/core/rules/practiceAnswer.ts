import type { ISODate, PracticeAnswer, Vaccination } from "../model";
import { reaches, toDose } from "./child/doses";
import { childHepatitisBRule } from "./child/hepatitisB";
import { childPertussisRule } from "./child/pertussis";
import { childPolioRule } from "./child/polio";
import { childTdRule, tdAfterAnother } from "./child/td";
import {
  addInterval,
  compareDoses,
  impreciseNote,
  nextDoseStatus,
  precisionOf,
  type Interval,
} from "./helpers";
import type { RecommendationId, Rule, RuleContext, RuleResult } from "./types";

/** Diese Serien gehen mit 18 weiter. HPV wertet die Antwort selbst aus. */
const CHILD_RULES: Rule[] = [
  { ...childTdRule, evaluate: tdAfterAnother },
  childPertussisRule,
  childPolioRule,
  childHepatitisBRule,
];

/**
 * Taggenaue Einträge eines Tages sind eine Dosis: Die Antwort gilt für alle, auch
 * wenn sie nur an einem davon steht. Widersprechen sich zwei, fehlt noch eine
 * Dosis: Eine Nachfrage zu viel ist besser als falscher Schutz.
 */
function withDayAnswers(
  vaccinations: Vaccination[],
  id: RecommendationId,
): Vaccination[] {
  const answers = new Map<ISODate, PracticeAnswer>();
  for (const v of vaccinations) {
    const answer = v.practice?.[id];
    if (
      v.datePrecision === "day" &&
      answer &&
      answers.get(v.date) !== "another"
    )
      answers.set(v.date, answer);
  }
  return vaccinations.map((v) => {
    const answer = v.datePrecision === "day" && answers.get(v.date);
    return answer ? { ...v, practice: { ...v.practice, [id]: answer } } : v;
  });
}

/** Der lange Abstand vor der letzten Dosis beim Schema 0, 1, 6 Monate (S. 67). */
const LONG_GAP: Interval = { months: 5 };

/**
 * Die Impfungen, die bei Erwachsenen für die Empfehlung zählen. Eine Dosis mit
 * „Noch eine Dosis nötig“ zählt erst, wenn die verlangte gegeben ist: eine
 * spätere gegen dieselben Krankheiten, die den langen Abstand gehabt haben kann.
 * Sonst schlösse eine Dosis die Serie ab, obwohl der Abstand weiter fehlt.
 */
export function countingFor(
  { id, diseases }: Pick<Rule, "id" | "diseases">,
  { person, vaccinations, today }: RuleContext,
): Vaccination[] {
  const all = withDayAnswers(vaccinations, id);
  const asksForMore = (v: Vaccination) => v.practice?.[id] === "another";
  const followed = (dose: Vaccination) =>
    all.some(
      (v) =>
        !asksForMore(v) &&
        compareDoses(dose, v) < 0 &&
        dose.diseases.every(
          (d) => !diseases.includes(d) || v.diseases.includes(d),
        ) &&
        reaches(
          toDose(v, person.birthDate, today),
          addInterval(dose.date, LONG_GAP),
        ),
    );
  return all.filter((v) => !asksForMore(v) || followed(v));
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
  const doses = vaccinations
    .filter((v) => v.diseases.some((d) => child.diseases.includes(d)))
    .toSorted(compareDoses);
  const last = doses.at(-1);
  if (!last) return null;
  // „2024“ und der 1. Januar 2024 sind verschiedene Dosen mit demselben Datum.
  // Welche die letzte war, ist offen: Die Antwort an einer von beiden genügt.
  const answered = doses.find(
    (v) => v.date === last.date && v.practice?.[id] === "another",
  );
  if (!answered) return null;

  const { dueDate, dose, timing, source } = child.evaluate({
    ...ctx,
    vaccinations: vaccinations.map((v) =>
      v === last ? { ...v, practice: answered.practice } : v,
    ),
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
    ...impreciseNote(precisionOf(last)),
  };
}
