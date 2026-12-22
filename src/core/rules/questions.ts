import { addYears } from "../dates";
import type { Decision, ISODate, Person, Vaccination } from "../model";
import { ADULT_AGE } from "./ages";
import { dosesOf } from "./helpers";

/** Kinder-Impfstoffe gibt es ab 1 Jahr (S. 69, Tab. 12); vorher fragt niemand danach. */
const ASK_FROM_AGE = 1;

/**
 * Einmal nachfragen, wenn FSME-Impfungen eingetragen sind, die Frage aber nicht
 * mit Ja beantwortet ist (Spec 7.2), und bei Kindern ab 1 Jahr, solange die
 * Angabe fehlt.
 */
export function needsTbeQuestion(
  person: Person,
  vaccinations: Vaccination[],
  decisions: Decision[],
  today: ISODate,
): boolean {
  const { birthDate, answers } = person;
  if (answers.fsme === "yes") return false;
  const unansweredChild =
    answers.fsme === "open" &&
    today >= addYears(birthDate, ASK_FROM_AGE) &&
    today < addYears(birthDate, ADULT_AGE);
  if (!unansweredChild && dosesOf(vaccinations, "tbe").length === 0)
    return false;
  return !decisions.some(
    (d) => d.personId === person.id && d.recommendationId === "tbe",
  );
}
