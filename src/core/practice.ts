import { keepCreatedAt } from "./createdAt";
import type { DiseaseId, PracticeAnswer, Vaccination } from "./model";

const sameSet = (a: readonly string[], b: readonly string[]) =>
  a.every((x) => b.includes(x)) && b.every((x) => a.includes(x));

/**
 * `next` mit der Antwort der Praxis von `old`. Die Antwort gehört zur
 * eingetragenen Dosis: Ändern sich Datum, Genauigkeit oder Krankheiten,
 * entfällt sie und die App fragt neu.
 */
export function keepPractice(old: Vaccination, next: Vaccination): Vaccination {
  const result = { ...next };
  delete result.practice;
  if (
    old.practice !== undefined &&
    old.date === next.date &&
    old.datePrecision === next.datePrecision &&
    sameSet(old.diseases, next.diseases)
  ) {
    result.practice = old.practice;
  }
  return result;
}

/**
 * `newer` ersetzt den älteren Eintrag derselben Dosis von einem anderen Handy.
 * Kennt er keine Antwort der Praxis, gilt die des älteren, sofern sie zu ihm
 * passt. Hat er eine oder ist seine zurückgenommen, bleibt es dabei: Sonst
 * stünde hier weiter „geschützt“, obwohl jemand die Antwort berichtigt hat.
 */
export const inheritPractice = (
  older: Vaccination,
  newer: Vaccination,
): Vaccination =>
  newer.practice === undefined ? keepPractice(older, newer) : newer;

/** Zu welcher Empfehlung und welcher eingetragenen Dosis eine Antwort gehört. */
export interface AnswerTarget {
  recommendationId: string;
  vaccinationId: string;
  /** Krankheiten der Empfehlung. */
  diseases: readonly DiseaseId[];
}

/**
 * Die Impfungen, an denen sich mit dieser Antwort etwas ändert; `null` nimmt
 * sie zurück, nach der letzten bleibt ein leeres `practice`. Taggenaue Einträge
 * eines Tages sind eine Dosis, und die Regeln sehen nur einen davon. Deshalb
 * steht die Antwort an jedem, der gegen eine Krankheit der Empfehlung ist.
 */
export function withAnswer(
  vaccinations: Vaccination[],
  targets: AnswerTarget[],
  answer: PracticeAnswer | null,
  now: string,
): Vaccination[] {
  const sameDose = (v: Vaccination, target: AnswerTarget) => {
    if (v.id === target.vaccinationId) return true;
    const dose = vaccinations.find((x) => x.id === target.vaccinationId);
    return (
      dose?.datePrecision === "day" &&
      v.datePrecision === "day" &&
      v.date === dose.date &&
      v.personId === dose.personId &&
      v.diseases.some((d) => target.diseases.includes(d))
    );
  };
  return vaccinations.flatMap((v) => {
    const ids = targets
      .filter((target) => sameDose(v, target))
      .map((target) => target.recommendationId)
      .filter((id) => (v.practice?.[id] ?? null) !== answer);
    if (ids.length === 0) return [];
    const practice = { ...v.practice };
    for (const id of ids) {
      if (answer === null) delete practice[id];
      else practice[id] = answer;
    }
    return [keepCreatedAt(v, { ...v, practice, updatedAt: now })];
  });
}
