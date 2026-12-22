import { addYears } from "../../dates";
import { doctorRecommends } from "../ageOrDoctor";
import { eb4 } from "../recommendations/eb4";
import {
  hasPcv20,
  pneumococcalAfter,
  pneumococcalRule,
} from "../recommendations/pneumococcal";
import type { Rule, RuleContext, RuleResult } from "../types";
import { childDoses, type Dose } from "./doses";
import {
  CLOSING,
  FIRST,
  primaryResult,
  primarySeries,
  type PrimaryOptions,
  type Step,
} from "./series";
import { complete, withNotes } from "./status";

const INDICATION_SOURCE = eb4(17, "Tab. 2, Pneumokokken, Kategorie I");

/** Bis zu diesem Alter für alle Kinder empfohlen, danach bei Erkrankung (S. 65). */
const STANDARD_UNTIL_AGE = 2;

const FOUR_WEEKS = { days: 28 };
const EIGHT_WEEKS = { days: 56 };
/** Beginn ab 12 Monaten (S. 65 Tab. 11B). */
const FROM_FIRST_BIRTHDAY: Step[] = [FIRST, { gap: EIGHT_WEEKS }];

const OPTIONS: PrimaryOptions = {
  id: "pneumococcal",
  // Abstände in Wochen (S. 31), sonst wie die Sechsfach-Impfung.
  plan: {
    steps: {
      infant: [FIRST, { age: 4, gap: EIGHT_WEEKS }, CLOSING],
      preterm: [
        FIRST,
        { age: 3, gap: FOUR_WEEKS },
        { age: 4, gap: FOUR_WEEKS },
        CLOSING,
      ],
      toddler: FROM_FIRST_BIRTHDAY,
      older: FROM_FIRST_BIRTHDAY,
    },
    twoDoses: { fromAge: { years: 1 }, gap: EIGHT_WEEKS },
  },
  until: {
    age: { years: STANDARD_UNTIL_AGE },
    cause: "pneumococcal",
    source: eb4(65, "Tab. 11B"),
  },
};

/** Bei chronischer Erkrankung ab 2 Jahren eine Dosis PCV20 (S. 17, S. 32 Tab. 4). */
function indicationResult(doses: Dose[], ctx: RuleContext): RuleResult {
  const vaccinations = doses.map((dose) => dose.v);
  if (hasPcv20(vaccinations)) return complete(INDICATION_SOURCE);
  if (ctx.decision?.kind === "doctor_recommends") {
    const last = vaccinations.at(-1);
    return {
      ...doctorRecommends(
        ctx,
        pneumococcalAfter(vaccinations),
        INDICATION_SOURCE,
      ),
      overdueFrom: null,
      ...withNotes(
        last && last.datePrecision !== "day" ? [{ kind: "imprecise" }] : [],
      ),
    };
  }
  return {
    status: "discuss",
    dueDate: null,
    latestDate: null,
    dose: null,
    timing: "normal",
    reason: { kind: "discuss", topic: "chronic", normalAge: null },
    source: INDICATION_SOURCE,
  };
}

function hasIndication(ctx: RuleContext): boolean {
  const { answers, birthDate } = ctx.person;
  const decision = ctx.decision?.kind;
  return (
    ctx.today >= addYears(birthDate, STANDARD_UNTIL_AGE) &&
    (decision === "doctor_recommends" ||
      (answers.chronicIllness && decision !== "doctor_not_applicable"))
  );
}

export const childPneumococcalRule: Rule = {
  id: "pneumococcal",
  diseases: ["pneumococcal"],
  source: eb4(8, "Tab. 1A"),
  discussTopic: pneumococcalRule.discussTopic,
  discussTargetGroup: pneumococcalRule.discussTargetGroup,
  evaluate(ctx) {
    const doses = childDoses(ctx, "pneumococcal");
    if (hasIndication(ctx)) return indicationResult(doses, ctx);
    const s = primarySeries(doses, ctx, OPTIONS);
    return primaryResult(doses, s, ctx, OPTIONS, () => complete());
  },
};
