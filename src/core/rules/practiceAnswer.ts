import type { DiseaseId, ISODate, PracticeAnswer, Vaccination } from "../model";
import { byEnteredDate, reaches, toDose } from "./child/doses";
import { childHepatitisBRule } from "./child/hepatitisB";
import { childPertussisRule } from "./child/pertussis";
import { childPolioRule } from "./child/polio";
import { enteredAfter } from "./child/status";
import { childTdRule, tdAfterAnother } from "./child/td";
import {
  addInterval,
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
export const LONG_GAP: Interval = { months: 5 };

/**
 * Kam `next` nach der beantworteten `dose`? Eine „2024“, die erst nach der
 * Antwort eingetragen ist, kam danach, auch wenn ihr Datum davor steht.
 */
export const cameAfter = (
  next: Vaccination,
  dose: Vaccination,
  { person, today }: RuleContext,
): boolean =>
  byEnteredDate(dose, next) < 0 ||
  (enteredAfter(next, dose.updatedAt) &&
    toDose(next, person.birthDate, today).to > dose.date);

/**
 * Kann `next` die Dosis sein, die die Praxis nach `dose` verlangt hat? Sie kam
 * später, gegen dieselben Krankheiten und mit dem langen Abstand.
 */
export function followsUp(
  next: Vaccination,
  dose: Vaccination,
  diseases: DiseaseId[],
  ctx: RuleContext,
): boolean {
  return (
    cameAfter(next, dose, ctx) &&
    dose.diseases.every(
      (d) => !diseases.includes(d) || next.diseases.includes(d),
    ) &&
    reaches(
      toDose(next, ctx.person.birthDate, ctx.today),
      addInterval(dose.date, LONG_GAP),
    )
  );
}

/**
 * Die Impfungen, die bei Erwachsenen für die Empfehlung zählen. Eine Dosis mit
 * „Noch eine Dosis nötig“ zählt erst, wenn die verlangte gegeben ist. Sonst
 * schlösse eine Dosis die Serie ab, obwohl der lange Abstand weiter fehlt.
 */
export function countingFor(
  { id, diseases }: Pick<Rule, "id" | "diseases">,
  ctx: RuleContext,
): Vaccination[] {
  const all = withDayAnswers(ctx.vaccinations, id);
  const asksForMore = (v: Vaccination) => v.practice?.[id] === "another";
  return all.filter(
    (v) =>
      !asksForMore(v) ||
      all.some(
        (next) => !asksForMore(next) && followsUp(next, v, diseases, ctx),
      ),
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
  const doses = vaccinations
    .filter((v) => v.diseases.some((d) => child.diseases.includes(d)))
    .toSorted(byEnteredDate);
  const last = doses.at(-1);
  if (!last) return null;
  // Welche von zwei Dosen „2024“ die letzte war, ist offen: Die Antwort an einer
  // von beiden genügt. Erst nach der Antwort eingetragen, ist es die verlangte.
  const answered = doses.find(
    (v) =>
      byEnteredDate(v, last) === 0 &&
      v.practice?.[id] === "another" &&
      !enteredAfter(last, v.updatedAt),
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
