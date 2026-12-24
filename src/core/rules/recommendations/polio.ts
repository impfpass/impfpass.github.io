import type { Vaccination } from "../../model";
import { polioBoosterFrom } from "../child/boosters";
import {
  childDoses,
  enteredOrder,
  gapAfter,
  reaches,
  type Dose,
} from "../child/doses";
import {
  PRIMARY_PLAN,
  primarySeries,
  type PlanRow,
  type SeriesPlan,
} from "../child/series";
import {
  addInterval,
  boosterStatus,
  impreciseNote,
  nextInSeries,
  precisionOf,
} from "../helpers";
import { afterAnother, countingFor, LONG_GAP } from "../practiceAnswer";
import type { Rule, RuleContext, RuleResult } from "../types";
import { eb4 } from "./eb4";

const SOURCE = eb4(18, "Tab. 2, Poliomyelitis");
const BOOSTER_SOURCE = eb4(68, "Tab. 11E");

/** Nachholschema N1, N2 (mindestens 1 Monat), N3 (mindestens 6 Monate), ohne Höchstabstand. */
const STEPS = [{ min: { months: 1 } }, { min: { months: 6 } }];
const PRIMARY_DOSES = STEPS.length + 1;

const isInjected = ({ productId }: Vaccination) =>
  productId !== null && productId !== "polio-oral";

const isAnswered = (dose: Dose, answer: "another" | "complete") =>
  dose.v.practice?.polio === answer;

/** Bei Erwachsenen zählt jede Dosis, gleich wie kurz sie nach der vorigen kam. */
const everyDoseCounts = (row: PlanRow): PlanRow => ({ ...row, counts: {} });

/**
 * Der lange Abstand vor der letzten Dosis (S. 32) kommt aus der Tabelle für
 * Kinder, damit am 18. Geburtstag dasselbe gilt wie am Tag davor: 6 Monate, bei
 * Beginn ab dem 5. Geburtstag 5.
 */
const PLAN: SeriesPlan = {
  rows: {
    infant: everyDoseCounts(PRIMARY_PLAN.rows.infant),
    toddler: everyDoseCounts(PRIMARY_PLAN.rows.toddler),
    older: everyDoseCounts(PRIMARY_PLAN.rows.older),
  },
};

const withoutAnswer = (dose: Dose): Dose => ({
  ...dose,
  v: { ...dose.v, practice: undefined },
});

/** Der Abschluss mit dem langen Abstand oder durch „Keine weitere Dosis nötig“. */
function closingByGap(doses: Dose[], ctx: RuleContext): Dose | null {
  const state = primarySeries(
    // Die App fragt erst ab der 3. Dosis, davor schließt keine Antwort ab. Bei
    // ungenauem Datum sagt die Stelle in der Liste nicht, die wievielte es war.
    doses.map((dose, i) =>
      i < PRIMARY_DOSES - 1 &&
      dose.v.datePrecision === "day" &&
      isAnswered(dose, "complete")
        ? withoutAnswer(dose)
        : dose,
    ),
    ctx,
    { id: "polio", plan: PLAN },
  );
  return state.state === "complete" ? state.closing : null;
}

/**
 * Für die Schluckimpfung nennt die STIKO keinen langen Abstand, und ein Eintrag
 * ohne Impfstoff kann eine gewesen sein. Ist eine dabei, schließt schon die
 * 3. Dosis ab, nach „Noch eine Dosis nötig“ erst die verlangte.
 */
function closingWithoutGap(doses: Dose[]): Dose | null {
  const { doses: order } = enteredOrder(doses, "polio");
  const closes = (dose: Dose, i: number) =>
    i >= PRIMARY_DOSES - 1 &&
    !order.slice(0, i + 1).every(({ v }) => isInjected(v)) &&
    !isAnswered(dose, "another") &&
    order
      .slice(0, i)
      .every(
        (asked) =>
          !isAnswered(asked, "another") || gapAfter(asked, dose, LONG_GAP),
      );
  return order.find(closes) ?? null;
}

/** Die Dosis, die die Grundimmunisierung abschließt; `from` ist der früheste Tag dafür. */
function closingDose(doses: Dose[], ctx: RuleContext): Dose | null {
  const byGap = closingByGap(doses, ctx);
  const other = closingWithoutGap(doses);
  if (!byGap || !other) return byGap ?? other;
  return other.from < byGap.from ? other : byGap;
}

/** Von zwei Einträgen eines Tages zählt der mit IPV. */
const polioDoses = (ctx: RuleContext): Dose[] =>
  childDoses(ctx, "polio", { prefer: isInjected });

export const polioRule: Rule = {
  id: "polio",
  diseases: ["polio"],
  source: SOURCE,
  // Welche Dosis abschließt, hängt auch an Antworten bei Dosen, die nicht zählen.
  readsPractice: true,
  evaluate(ctx): RuleResult {
    const answered = afterAnother("polio", ctx);
    if (answered) return answered;
    const doses = polioDoses({
      ...ctx,
      vaccinations: countingFor(polioRule, ctx),
    });
    const last = doses.at(-1);
    if (!last || doses.length < PRIMARY_DOSES) {
      return {
        ...nextInSeries(
          doses.map(({ v }) => v),
          STEPS,
          ctx.today,
          ctx.leadMonths,
        ),
        reason: {
          kind: "catch_up",
          given: doses.length,
          total: PRIMARY_DOSES,
        },
      };
    }
    // Mehr als drei Dosen können auch nur die Grundimmunisierung sein: Früher
    // bekamen Babys vier im 1. Lebensjahr. Ob eine spätere die Auffrischung ist,
    // entscheidet bei ungenauem Datum der späteste mögliche Tag.
    const boostedAfter = ({ from }: Dose) => {
      const boosterFrom = polioBoosterFrom(ctx.person.birthDate, from);
      return doses.some((dose) => reaches(dose, boosterFrom));
    };
    const closing = closingDose(polioDoses(ctx), ctx);
    if (!closing || !boostedAfter(closing)) {
      const primary = doses.slice(0, PRIMARY_DOSES).map(withoutAnswer);
      const lateClosing =
        !closingDose(primary, ctx) && boostedAfter(primary[PRIMARY_DOSES - 1]);
      // offen: Die Stelle (Tab. 11E, A1 in der Spalte „Impfintervall alle 10 Jahre“) nennt den
      // Abstand der einmaligen Auffrischung zur letzten Dosis nicht ausdrücklich; umgesetzt sind 10 Jahre.
      const dueDate = addInterval(last.v.date, { years: 10 });
      return {
        status: boosterStatus(dueDate, ctx.today, ctx.leadMonths),
        dueDate,
        latestDate: null,
        dose: null,
        timing: "normal",
        reason:
          doses.length === PRIMARY_DOSES
            ? {
                kind: "series",
                given: PRIMARY_DOSES,
                total: PRIMARY_DOSES + 1,
              }
            : { kind: "polio_booster", ...(lateClosing && { lateClosing }) },
        source: BOOSTER_SOURCE,
        ...impreciseNote(precisionOf(last.v)),
      };
    }
    return {
      status: "protected",
      dueDate: null,
      latestDate: null,
      dose: null,
      timing: "normal",
      reason: { kind: "complete" },
    };
  },
};
