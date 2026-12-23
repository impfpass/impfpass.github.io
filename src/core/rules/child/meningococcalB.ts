import { addYears } from "../../dates";
import type { DiseaseId } from "../../model";
import { eb4 } from "../recommendations/eb4";
import {
  MENINGOCOCCAL_INDICATION,
  meningococcalAcwyRule,
} from "../recommendations/meningococcalAcwy";
import type { Rule, RuleContext, RuleResult } from "../types";
import { childDoses, type Dose } from "./doses";
import {
  EIGHT_WEEKS,
  FIRST,
  FOUR_WEEKS,
  primaryResult,
  primarySeries,
  type PrimaryOptions,
  type PrimaryState,
  type Step,
} from "./series";
import {
  afterDoctor,
  complete,
  DISCUSS_CHRONIC,
  enteredAfter,
  maybeIndicated,
  withNotes,
} from "./status";

const DISEASES: DiseaseId[] = ["meningococcal_b"];

/** Nachgeholt wird bis zu diesem Geburtstag (S. 28). */
const UNTIL_AGE = 5;
/** Beginnt die Serie ab diesem Alter, genügen zwei Dosen (S. 28). */
const TWO_DOSES_FROM_AGE = 2;

/** 12 bis 23 Monate nach der vorigen Dosis (S. 28). */
const AFTER_A_YEAR: Step = { gap: { months: 12 }, latest: { months: 24 } };

const OPTIONS: PrimaryOptions = {
  id: "meningococcal_b",
  plan: {
    // Frühgeborene bekommen dieselben Termine (S. 28).
    rows: {
      infant: {
        steps: [
          FIRST,
          { age: 4, gap: { months: 2 } },
          { age: 12, gap: { months: 6 } },
        ],
        counts: EIGHT_WEEKS,
        closing: { months: 6, source: eb4(64, "Tab. 11A") },
      },
      toddler: {
        steps: [FIRST, { gap: { months: 2 } }, AFTER_A_YEAR],
        counts: EIGHT_WEEKS,
        closing: { months: 12, source: eb4(65, "Tab. 11B") },
        extra: AFTER_A_YEAR,
      },
      older: {
        steps: [FIRST, { gap: { months: 1 } }],
        counts: FOUR_WEEKS,
      },
    },
    olderFromAge: { years: TWO_DOSES_FROM_AGE },
  },
  until: {
    age: UNTIL_AGE,
    cause: "meningococcal_b",
    source: eb4(28, "Kap. 3.2 Meningokokken"),
    unlessIll: true,
  },
};

/**
 * Im 1. Lebensjahr begonnen und noch offen: Ab 2 Jahren könnten zwei Dosen
 * reichen (S. 65), die App bleibt vorsichtig bei drei und sagt es.
 */
const isContinued = (s: PrimaryState, ctx: RuleContext) =>
  s.state === "open" &&
  s.start === "infant" &&
  s.basis === "start" &&
  ctx.today >= addYears(ctx.person.birthDate, TWO_DOSES_FROM_AGE);

/** Was der Kalender zu diesen Dosen sagt. */
function byCalendar(doses: Dose[], ctx: RuleContext) {
  const s = primarySeries(doses, ctx, OPTIONS);
  return { s, result: primaryResult(doses, s, ctx, OPTIONS, () => complete()) };
}

/**
 * War der Kalender schon abgelaufen, bevor eine der Dosen seit der Empfehlung
 * der Praxis eingetragen wurde? Dann gab es diese nur wegen der Empfehlung.
 */
function onlyRecommended(doses: Dose[], ctx: RuleContext): boolean {
  const { decision } = ctx;
  if (decision?.kind !== "doctor_recommends") return false;
  return doses.some(({ v }) => {
    if (!enteredAfter(v, decision.at)) return false;
    const before = doses.filter((dose) => enteredAfter(v, dose.v.createdAt));
    return byCalendar(before, ctx).result.status === "expired";
  });
}

/** Was gilt, wenn die Praxis die Impfung empfohlen hat, sonst null. */
const afterRecommendation = (ctx: RuleContext) =>
  afterDoctor(ctx, DISEASES, { source: MENINGOCOCCAL_INDICATION });

/** Nach dem Zeitfenster geht es nur bei einer Erkrankung weiter (S. 16, S. 29). */
function afterWindow(ctx: RuleContext, result: RuleResult): RuleResult {
  const recommended = afterRecommendation(ctx);
  // Wie viele Dosen dann nötig sind, sagt die Praxis, nicht die Serie.
  if (recommended?.status === "protected") return recommended;
  if (result.status === "protected") return result;
  if (recommended) return recommended;
  return maybeIndicated(ctx)
    ? { ...DISCUSS_CHRONIC, source: MENINGOCOCCAL_INDICATION }
    : result;
}

export const childMeningococcalBRule: Rule = {
  id: "meningococcal_b",
  diseases: DISEASES,
  source: eb4(8, "Tab. 1A"),
  discussTopic: meningococcalAcwyRule.discussTopic,
  discussTargetGroup: meningococcalAcwyRule.discussTargetGroup,
  evaluate(ctx) {
    const doses = childDoses(ctx, "meningococcal_b");
    const { s, result } = byCalendar(doses, ctx);
    if (
      result.status === "expired" ||
      ctx.today >= addYears(ctx.person.birthDate, UNTIL_AGE) ||
      onlyRecommended(doses, ctx)
    )
      return afterWindow(ctx, result);
    // Schließt eine empfohlene Dosis die Serie ab, entscheidet trotzdem die Praxis
    // über weitere. Das steht von da an da, nicht erst ab dem 5. Geburtstag.
    const recommended = afterRecommendation(ctx);
    if (result.status === "protected" && recommended?.status === "protected")
      return {
        ...result,
        ...withNotes([...(result.notes ?? []), ...(recommended.notes ?? [])]),
      };
    if (!isContinued(s, ctx)) return result;
    return {
      ...result,
      ...withNotes([...(result.notes ?? []), { kind: "menb_continued" }]),
    };
  },
};
