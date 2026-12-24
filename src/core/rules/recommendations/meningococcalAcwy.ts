import { addDays, addYears } from "../../dates";
import type { DiseaseId } from "../../model";
import { ADULT_AGE } from "../ages";
import { ageReached, childDoses, reaches } from "../child/doses";
import {
  afterDoctor,
  childStatus,
  complete,
  NOT_APPLICABLE,
  withNotes,
} from "../child/status";
import type { Rule, RuleContext, RuleResult } from "../types";
import { eb4 } from "./eb4";

const DISEASES: DiseaseId[] = ["meningococcal_acwy"];

const ADULT_SOURCE = eb4(16, "Tab. 2, Meningokokken, Kategorie S");
const COMPLETE_SOURCE = eb4(29, "Kap. 3.2 Meningokokken");
/** Gilt auch für Meningokokken B. */
export const MENINGOCOCCAL_INDICATION = eb4(
  16,
  "Tab. 2, Meningokokken, Kategorie I",
);

/** Empfohlen von 12 bis 14 Jahren, nachzuholen bis zum 25. Geburtstag (S. 29). */
const FROM_AGE = 12;
const OVERDUE_AGE = 15;
const UNTIL_AGE = 25;

/**
 * Nur eine Dosis ab dem 12. Geburtstag zählt, „unabhängig vom Impfstatus“ (S. 29).
 * `discussed`: Die Praxis hat die Impfung davor schon empfohlen und gegeben.
 */
function openResult(ctx: RuleContext, discussed: boolean): RuleResult {
  const { person, today } = ctx;
  const birthday = (age: number) => addYears(person.birthDate, age);
  const earlier = [
    ...childDoses(ctx, "meningococcal_acwy"),
    ...childDoses(ctx, "meningococcal_c"),
  ].some((dose) => !ageReached(dose, person.birthDate, { years: FROM_AGE }));
  const base = {
    latestDate: null,
    dose: null,
    timing: "normal",
    reason: { kind: "acwy" },
    ...withNotes(earlier ? [{ kind: "acwy_earlier" }] : []),
  } as const;

  if (today >= birthday(ADULT_AGE))
    return {
      ...base,
      status: "due",
      dueDate: null,
      latestDate: addDays(birthday(UNTIL_AGE), -1),
      source: ADULT_SOURCE,
    };
  const dueDate = birthday(FROM_AGE);
  if (
    today < dueDate &&
    !discussed &&
    person.answers.chronicIllness &&
    ctx.decision?.kind !== "doctor_not_applicable"
  )
    return {
      ...base,
      status: "discuss",
      dueDate,
      reason: { kind: "discuss", topic: "chronic", normalAge: FROM_AGE },
      source: MENINGOCOCCAL_INDICATION,
    };
  const overdueFrom = birthday(OVERDUE_AGE);
  return {
    ...base,
    status: childStatus(dueDate, overdueFrom, ctx),
    dueDate,
    overdueFrom,
    recommendedUntilAge: OVERDUE_AGE,
  };
}

export const meningococcalAcwyRule: Rule = {
  id: "meningococcal_acwy",
  diseases: DISEASES,
  source: eb4(8, "Tab. 1B"),
  discussTopic: "chronic",
  discussEarlierUntil: FROM_AGE,
  discussTargetGroup:
    "Gesundheitlich gefährdete Personen mit angeborener oder erworbener Immundefizienz",
  evaluate(ctx) {
    const { birthDate } = ctx.person;
    const doses = childDoses(ctx, "meningococcal_acwy");
    if (doses.some((dose) => reaches(dose, addYears(birthDate, FROM_AGE))))
      return complete(COMPLETE_SOURCE);
    if (ctx.today >= addYears(birthDate, UNTIL_AGE)) return NOT_APPLICABLE;
    const recommended =
      ctx.today < addYears(birthDate, FROM_AGE)
        ? afterDoctor(ctx, DISEASES, { source: MENINGOCOCCAL_INDICATION })
        : null;
    if (!recommended) return openResult(ctx, false);
    if (recommended.status !== "protected") return recommended;
    // Die Dosis der Praxis ersetzt die mit 12 nicht: Ihr Termin steht schon da,
    // sonst wäre sie am 12. Geburtstag ohne Vorwarnung fällig.
    const planned = openResult(ctx, true);
    return {
      ...planned,
      notes: [
        ...(planned.notes ?? []),
        { kind: "practice_open", beforeNext: true },
      ],
    };
  },
};
