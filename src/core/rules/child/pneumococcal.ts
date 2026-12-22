import { addYears } from "../../dates";
import { doctorRecommends } from "../ageOrDoctor";
import { eb4 } from "../recommendations/eb4";
import {
  hasPcv20,
  pcv20IntervalYears,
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

/** Der 2. Geburtstag: Bis dahin gilt der Kalender, danach nur die Indikation. */
const secondBirthday = (ctx: RuleContext) =>
  addYears(ctx.person.birthDate, STANDARD_UNTIL_AGE);

/** Eine Dosis PCV20 genügt ab 2 Jahren, davor nur in einer vollständigen Serie. */
function closedByPcv20(doses: Dose[], ctx: RuleContext): boolean {
  const birthday = secondBirthday(ctx);
  const pcv20 = doses.filter((dose) => hasPcv20([dose.v]));
  if (pcv20.some((dose) => dose.to >= birthday)) return true;
  const asBaby = doses.filter((dose) => dose.from < birthday);
  return (
    pcv20.length > 0 && primarySeries(asBaby, ctx, OPTIONS).state === "complete"
  );
}

/** Wie viele Jahre nach dieser Dosis PCV20 frühestens kommt. */
function intervalYears({ v, from }: Dose, ctx: RuleContext): number {
  // PPSV23 ist erst ab 2 Jahren zugelassen (S. 70 Tab. 12). Ohne Impfstoff war
  // eine frühere Dosis deshalb ein Konjugat-Impfstoff.
  const conjugate =
    hasPcv20([v]) || (v.productId === null && from < secondBirthday(ctx));
  return conjugate ? 1 : pcv20IntervalYears(v);
}

/** Die Praxis empfiehlt PCV20: Jede frühere Dosis verlangt ihren Abstand (S. 17). */
function recommendedResult(doses: Dose[], ctx: RuleContext): RuleResult {
  const latest = doses
    .map((dose) => {
      const years = intervalYears(dose, ctx);
      return { dose, years, earliest: addYears(dose.from, years) };
    })
    .sort((a, b) => b.earliest.localeCompare(a.earliest))
    .at(0);
  const after = latest
    ? { lastDate: latest.dose.from, intervalYears: latest.years }
    : null;
  const imprecise = latest && latest.dose.v.datePrecision !== "day";
  return {
    ...doctorRecommends(ctx, after, INDICATION_SOURCE),
    overdueFrom: null,
    ...withNotes(imprecise ? [{ kind: "imprecise" }] : []),
  };
}

/** Bei chronischer Erkrankung ab 2 Jahren eine Dosis PCV20 (S. 17, S. 32 Tab. 4). */
function indicationResult(doses: Dose[], ctx: RuleContext): RuleResult {
  if (closedByPcv20(doses, ctx)) return complete(INDICATION_SOURCE);
  if (ctx.decision?.kind === "doctor_recommends")
    return recommendedResult(doses, ctx);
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
  const { chronicIllness } = ctx.person.answers;
  const decision = ctx.decision?.kind;
  return (
    ctx.today >= secondBirthday(ctx) &&
    (decision === "doctor_recommends" ||
      (chronicIllness && decision !== "doctor_not_applicable"))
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
