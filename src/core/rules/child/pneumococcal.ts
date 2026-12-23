import { addDays, addYears } from "../../dates";
import { doctorRecommends, latestAfter } from "../ageOrDoctor";
import { preferKnownProduct } from "../helpers";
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
import {
  complete,
  DISCUSS_CHRONIC,
  earlierOf,
  maybeIndicated,
  withNotes,
} from "./status";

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
    age: STANDARD_UNTIL_AGE,
    cause: "pneumococcal",
    source: eb4(65, "Tab. 11B"),
    unlessIll: true,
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

/** Ohne Impfstoff kann es ab dem 2. Geburtstag PPSV23 gewesen sein, davor nicht. */
const maybePpsv23 = ({ v, from }: Dose, ctx: RuleContext) =>
  v.productId === null && from >= secondBirthday(ctx);

/** Wie viele Jahre nach dieser Dosis PCV20 frühestens kommt. */
function intervalYears(dose: Dose, ctx: RuleContext): number {
  const { v } = dose;
  const conjugate =
    hasPcv20([v]) || (v.productId === null && !maybePpsv23(dose, ctx));
  return conjugate ? 1 : pcv20IntervalYears(v);
}

/** Die Praxis empfiehlt PCV20: Jede frühere Dosis verlangt ihren Abstand (S. 17). */
function recommendedResult(ctx: RuleContext): RuleResult {
  const vaccinations = preferKnownProduct(ctx.vaccinations, "pneumococcal");
  const latest = latestAfter(
    childDoses({ ...ctx, vaccinations }, "pneumococcal", {
      // Am selben Tag entscheidet PPSV23 mit dem längeren Abstand.
      prefer: (v) => v.productId === PPSV23,
    }).map((dose) => ({
      dose,
      lastDate: dose.from,
      intervalYears: intervalYears(dose, ctx),
    })),
  );
  const result = doctorRecommends(ctx, latest, INDICATION_SOURCE);
  // Die Indikation gilt erst ab dem 2. Geburtstag, früher ist nichts fällig.
  const birthday = secondBirthday(ctx);
  return {
    ...result,
    ...(result.dueDate !== null &&
      result.dueDate < birthday && {
        dueDate: birthday,
      }),
    overdueFrom: null,
    ...withNotes(
      doseNotes(latest ? [latest.dose] : [], 0, {
        others:
          latest && maybePpsv23(latest.dose, ctx)
            ? [{ kind: "pneumococcal_product" }]
            : [],
      }),
    ),
  };
}

/** Bei chronischer Erkrankung ab 2 Jahren eine Dosis PCV20 (S. 17, S. 32 Tab. 4). */
function indicationResult(ctx: RuleContext): RuleResult {
  if (closedByPcv20(ctx)) return complete(INDICATION_SOURCE);
  if (ctx.decision?.kind === "doctor_recommends") return recommendedResult(ctx);
  return { ...DISCUSS_CHRONIC, source: INDICATION_SOURCE };
}

export const childPneumococcalRule: Rule = {
  id: "pneumococcal",
  diseases: ["pneumococcal"],
  source: eb4(8, "Tab. 1A"),
  discussTopic: pneumococcalRule.discussTopic,
  discussTargetGroup: pneumococcalRule.discussTargetGroup,
  evaluate(ctx) {
    if (ctx.today >= secondBirthday(ctx) && maybeIndicated(ctx))
      return indicationResult(ctx);
    const doses = seriesDoses(ctx);
    const s = primarySeries(doses, ctx, OPTIONS);
    return primaryResult(doses, s, ctx, OPTIONS, () => complete());
  },
};
