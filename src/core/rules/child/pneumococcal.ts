import { addDays, addYears } from "../../dates";
import { doctorRecommends } from "../ageOrDoctor";
import { startStatus } from "../helpers";
import { eb4 } from "../recommendations/eb4";
import {
  hasPcv20,
  pcv20IntervalYears,
  pneumococcalRule,
} from "../recommendations/pneumococcal";
import type { Rule, RuleContext, RuleResult } from "../types";
import { childDoses, doseNotes, reaches, type Dose } from "./doses";
import {
  CLOSING,
  EIGHT_WEEKS,
  FIRST,
  FOUR_WEEKS,
  primaryResult,
  primarySeries,
  SIX_MONTHS,
  type PlanRow,
  type PrimaryOptions,
} from "./series";
import { complete, DISCUSS_CHRONIC, earlierOf, withNotes } from "./status";

const INDICATION_SOURCE = eb4(17, "Tab. 2, Pneumokokken, Kategorie I");

/** Bis zu diesem Alter für alle Kinder empfohlen, danach bei Erkrankung (S. 65). */
const STANDARD_UNTIL_AGE = 2;

/** Beginn ab 12 Monaten (S. 65 Tab. 11B). */
const FROM_FIRST_BIRTHDAY: PlanRow = {
  steps: [FIRST, { gap: EIGHT_WEEKS }],
  counts: EIGHT_WEEKS,
};

const OPTIONS: PrimaryOptions = {
  id: "pneumococcal",
  // Abstände in Wochen (S. 31), sonst wie die Sechsfach-Impfung.
  plan: {
    rows: {
      infant: {
        steps: [FIRST, { age: 4, gap: EIGHT_WEEKS }, CLOSING],
        counts: EIGHT_WEEKS,
        closing: SIX_MONTHS,
      },
      preterm: {
        steps: [
          FIRST,
          { age: 3, gap: FOUR_WEEKS },
          { age: 4, gap: FOUR_WEEKS },
          CLOSING,
        ],
        counts: FOUR_WEEKS,
        closing: SIX_MONTHS,
      },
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

const PPSV23 = "pneumovax-23";

/** PPSV23 gehört nie zur Serie, es ist erst ab 2 Jahren zugelassen (S. 70 Tab. 12). */
const seriesDoses = (ctx: RuleContext) =>
  childDoses(ctx, "pneumococcal", {
    exclude: [PPSV23],
    // Ab 2 Jahren genügt PCV20, ein Eintrag ohne Impfstoff nicht.
    prefer: (v) => hasPcv20([v]),
  });

/** Eine Dosis PCV20 genügt ab 2 Jahren, davor nur in einer vollständigen Serie. */
function closedByPcv20(ctx: RuleContext): boolean {
  const birthday = secondBirthday(ctx);
  const doses = seriesDoses(ctx);
  const isPcv20 = (dose: Dose) => hasPcv20([dose.v]);
  if (doses.some((dose) => isPcv20(dose) && reaches(dose, birthday)))
    return true;
  // Die Serie des Babys endet am Tag vor dem Geburtstag, auch ungenaue Einträge.
  const lastDay = addDays(birthday, -1);
  const asBaby = doses
    .filter((dose) => dose.from <= lastDay)
    .map((dose) => ({ ...dose, to: earlierOf(dose.to, lastDay) }));
  return (
    asBaby.some(isPcv20) &&
    primarySeries(asBaby, ctx, OPTIONS).state === "complete"
  );
}

/** Wie viele Jahre nach dieser Dosis PCV20 frühestens kommt. */
function intervalYears({ v, from }: Dose, ctx: RuleContext): number {
  // Vor dem 2. Geburtstag kann eine Dosis ohne Impfstoff nicht PPSV23 gewesen sein.
  const conjugate =
    hasPcv20([v]) || (v.productId === null && from < secondBirthday(ctx));
  return conjugate ? 1 : pcv20IntervalYears(v);
}

/** Die Praxis empfiehlt PCV20: Jede frühere Dosis verlangt ihren Abstand (S. 17). */
function recommendedResult(ctx: RuleContext): RuleResult {
  const latest = childDoses(ctx, "pneumococcal", {
    // Am selben Tag entscheidet PPSV23 mit dem längeren Abstand.
    prefer: (v) => v.productId === PPSV23,
  })
    .map((dose) => {
      const years = intervalYears(dose, ctx);
      return { dose, years, earliest: addYears(dose.from, years) };
    })
    .sort((a, b) => b.earliest.localeCompare(a.earliest))
    .at(0);
  const after = latest
    ? { lastDate: latest.dose.from, intervalYears: latest.years }
    : null;
  const result = doctorRecommends(ctx, after, INDICATION_SOURCE);
  // Die Indikation gilt erst ab dem 2. Geburtstag, früher ist nichts fällig.
  const birthday = secondBirthday(ctx);
  return {
    ...result,
    ...(result.dueDate !== null &&
      result.dueDate < birthday && {
        dueDate: birthday,
        status: startStatus(birthday, ctx.today, ctx.leadMonths),
      }),
    overdueFrom: null,
    ...withNotes(doseNotes(latest ? [latest.dose] : [], 0)),
  };
}

/** Bei chronischer Erkrankung ab 2 Jahren eine Dosis PCV20 (S. 17, S. 32 Tab. 4). */
function indicationResult(ctx: RuleContext): RuleResult {
  if (closedByPcv20(ctx)) return complete(INDICATION_SOURCE);
  if (ctx.decision?.kind === "doctor_recommends") return recommendedResult(ctx);
  return { ...DISCUSS_CHRONIC, source: INDICATION_SOURCE };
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
    if (hasIndication(ctx)) return indicationResult(ctx);
    const doses = seriesDoses(ctx);
    const s = primarySeries(doses, ctx, OPTIONS);
    return primaryResult(doses, s, ctx, OPTIONS, () => complete());
  },
};
