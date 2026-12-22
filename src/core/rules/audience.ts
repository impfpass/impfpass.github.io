import { addYears } from "../dates";
import type { ISODate } from "../model";
import { ADULT_AGE, JOB_FROM_AGE } from "./ages";
import type { Rule, Rulebook } from "./types";

export function isChild(birthDate: ISODate, today: ISODate): boolean {
  return today < addYears(birthDate, ADULT_AGE);
}

/** Die Regelliste für das Alter am Tag `today`. */
export function rulesFor(
  rulebook: Rulebook,
  birthDate: ISODate,
  today: ISODate,
): Rule[] {
  return isChild(birthDate, today) ? rulebook.childRules : rulebook.rules;
}

/**
 * Wen die Texte ansprechen: Erwachsene selbst, sonst die Eltern, unter 15 mit
 * der Kinderarztpraxis (`pediatric`), danach mit der Arztpraxis (`doctor`).
 */
export type Audience = "adult" | "pediatric" | "doctor";

export function audienceOf(birthDate: ISODate, today: ISODate): Audience {
  if (!isChild(birthDate, today)) return "adult";
  return today < addYears(birthDate, JOB_FROM_AGE) ? "pediatric" : "doctor";
}
