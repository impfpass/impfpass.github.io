import { addDays, addYears } from "../../dates";
import type { ISODate } from "../../model";
import { eb4 } from "../recommendations/eb4";
import { hepatitisBRule } from "../recommendations/hepatitisB";
import type { Rule, RuleContext, RuleResult } from "../types";
import { childDoses, type Dose } from "./doses";
import { primaryResult, primarySeries, type PrimaryOptions } from "./series";
import { complete } from "./status";

const COMPLETE_SOURCE = eb4(13, "Tab. 2, Hepatitis B, Anmerkungen");
const DISCUSS_SOURCE = eb4(13, "Tab. 2, Hepatitis B, Nr. 1");

/** Berufsangaben zählen erst ab diesem Alter. */
const JOB_FROM_AGE = 15;

/**
 * Liegt eine Dosis in der ersten Lebenswoche? Nur ein taggenaues Datum zählt,
 * sonst machte ein Eintrag „2027“ die Serie eines 2027 geborenen Kindes unklar.
 */
function hasBirthDose(doses: Dose[], birthDate: ISODate): boolean {
  const lastDay = addDays(birthDate, 6);
  return doses.some(
    ({ v }) =>
      v.datePrecision === "day" && v.date >= birthDate && v.date <= lastDay,
  );
}

/** Keine Auffrischung; bei Erkrankung sieht die STIKO aber Kontrollen vor (S. 13). */
function afterSeries(ctx: RuleContext): RuleResult {
  const decision = ctx.decision?.kind;
  if (
    !ctx.person.answers.chronicIllness ||
    decision === "doctor_recommends" ||
    decision === "doctor_not_applicable"
  )
    return complete(COMPLETE_SOURCE);
  return {
    status: "discuss",
    dueDate: null,
    latestDate: null,
    dose: null,
    timing: "normal",
    reason: {
      kind: "discuss",
      topic: "chronic",
      normalAge: null,
      complete: true,
    },
    source: DISCUSS_SOURCE,
  };
}

/** Arbeit mit Patienten oder Blut: vielleicht eine weitere Dosis mit Blutkontrolle (S. 13). */
function hasJobRisk(ctx: RuleContext): boolean {
  const { answers, birthDate } = ctx.person;
  return (
    (answers.job.patients || answers.job.bloodContact) &&
    ctx.today >= addYears(birthDate, JOB_FROM_AGE)
  );
}

export const childHepatitisBRule: Rule = {
  id: "hepatitis_b",
  diseases: ["hepatitis_b"],
  source: eb4(8, "Tab. 1A und 1B"),
  discussTopic: hepatitisBRule.discussTopic,
  discussTargetGroup: hepatitisBRule.discussTargetGroup,
  evaluate(ctx) {
    const doses = childDoses(ctx, "hepatitis_b");
    const opts: PrimaryOptions = {
      id: "hepatitis_b",
      birthDose: hasBirthDose(doses, ctx.person.birthDate),
    };
    const s = primarySeries(doses, ctx, opts);
    const result = primaryResult(doses, s, ctx, opts, () => afterSeries(ctx));
    if (!hasJobRisk(ctx)) return result;
    return {
      ...result,
      notes: [...(result.notes ?? []), { kind: "hepb_job" }],
    };
  },
};
