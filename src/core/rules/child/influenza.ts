import { addYears } from "../../dates";
import { addInterval } from "../helpers";
import { eb4 } from "../recommendations/eb4";
import { influenzaRule } from "../recommendations/influenza";
import {
  seasonEnd,
  seasonLabel,
  seasonOf,
  seasonStart,
  type SeasonReason,
} from "../season";
import type { Rule, RuleContext, RuleResult } from "../types";
import { childDoses, countDoses, doseNotes, type Dose } from "./doses";
import { childSeasonResult, seasonDate } from "./season";
import { FOUR_WEEKS } from "./series";
import { childStatus, earlierOf, laterOf } from "./status";

/** Wer bei der ersten Impfung jünger ist, bekommt in dieser Saison zwei Dosen (S. 14). */
const ONE_DOSE_FROM_AGE = 10;

/** Die 2. Dosis in der ersten Saison; null, wenn keine nötig ist oder keine mehr passt. */
function secondDose(
  ctx: RuleContext,
  doses: Dose[],
  reason: SeasonReason,
): RuleResult | null {
  const { person, today, seasonDay } = ctx;
  if (doses.length === 0) return null;
  // Spätestens an diesem Tag war die 1. Dosis, welche der Einträge es auch ist.
  const firstBy = earlierOf(...doses.map((dose) => dose.to));
  if (firstBy >= addYears(person.birthDate, ONE_DOSE_FROM_AGE)) return null;
  const { counted, notCounted } = countDoses(doses, FOUR_WEEKS);
  if (counted.length > 1) return null;

  const season = seasonOf(firstBy, seasonDay);
  const dates = doses.map((dose) => seasonDate(dose, seasonDay));
  const dueDate = addInterval(laterOf(...dates), FOUR_WEEKS);
  if (laterOf(today, dueDate) > seasonEnd(season)) return null;
  return {
    status: childStatus(dueDate, null, ctx),
    dueDate,
    latestDate: seasonEnd(season),
    overdueFrom: null,
    dose: { number: 2, of: 2 },
    timing: "follow_up",
    reason: { ...reason, label: seasonLabel(season) },
    seasonFrom: seasonStart(season + 1, seasonDay),
    notes: [
      { kind: "influenza_two_doses" },
      ...doseNotes(doses, notCounted.length),
    ],
  };
}

export const childInfluenzaRule: Rule = {
  id: "influenza",
  diseases: ["influenza"],
  source: eb4(14, "Tab. 2, Influenza, Kategorie I"),
  discussTopic: influenzaRule.discussTopic,
  discussTargetGroup: influenzaRule.discussTargetGroup,
  evaluate(ctx) {
    const doses = childDoses(ctx, "influenza");
    const result = childSeasonResult(ctx, doses, {
      animals: ctx.person.answers.job.animalContact,
      jobSource: eb4(15, "Tab. 2, Influenza, Kategorie B"),
    });
    return result.reason.kind === "season"
      ? (secondDose(ctx, doses, result.reason) ?? result)
      : result;
  },
};
