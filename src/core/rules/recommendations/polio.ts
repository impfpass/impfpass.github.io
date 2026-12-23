import type { Vaccination } from "../../model";
import { polioBoosterFrom } from "../child/boosters";
import { gapAfter, reaches, toDose } from "../child/doses";
import {
  addInterval,
  boosterStatus,
  dosesOf,
  impreciseNote,
  nextInSeries,
  precisionOf,
} from "../helpers";
import { followsUp, LONG_GAP } from "../practiceAnswer";
import type { Rule, RuleContext, RuleResult } from "../types";
import { eb4 } from "./eb4";

const SOURCE = eb4(18, "Tab. 2, Poliomyelitis");
const BOOSTER_SOURCE = eb4(68, "Tab. 11E");

/** Nachholschema N1, N2 (mindestens 1 Monat), N3 (mindestens 6 Monate), ohne Höchstabstand. */
const STEPS = [{ min: { months: 1 } }, { min: { months: 6 } }];
const PRIMARY_DOSES = STEPS.length + 1;

const isInjected = ({ productId }: Vaccination) =>
  productId !== null && productId !== "polio-oral";

/**
 * Kann die letzte dieser Dosen mit langem Abstand nach den anderen gekommen sein
 * (S. 32)? Bei ungenauem Datum kann jede die letzte gewesen sein. Verlangt wird
 * er nur bei IPV: Für die Schluckimpfung nennt die STIKO keinen, und ein Eintrag
 * ohne Impfstoff kann eine gewesen sein.
 */
function longGapPossible(doses: Vaccination[], ctx: RuleContext): boolean {
  if (!doses.every(isInjected)) return true;
  const periods = doses.map((v) => toDose(v, ctx.person.birthDate, ctx.today));
  return periods.some((last) =>
    periods.every((dose) => dose === last || gapAfter(dose, last, LONG_GAP)),
  );
}

export const polioRule: Rule = {
  id: "polio",
  diseases: ["polio"],
  source: SOURCE,
  evaluate(ctx): RuleResult {
    // IPV zuerst: Von zwei Einträgen eines Tages zählt der erste.
    const injectedFirst = ctx.vaccinations.toSorted(
      (a, b) => Number(isInjected(b)) - Number(isInjected(a)),
    );
    const doses = dosesOf(injectedFirst, "polio");
    const last = doses.at(-1);
    if (!last || doses.length < PRIMARY_DOSES) {
      return {
        ...nextInSeries(doses, STEPS, ctx.today, ctx.leadMonths),
        reason: {
          kind: "catch_up",
          given: doses.length,
          total: PRIMARY_DOSES,
        },
        ...(last && impreciseNote(precisionOf(last))),
      };
    }
    // Mehr als drei Dosen können auch nur die Grundimmunisierung sein: Früher
    // bekamen Babys vier im 1. Lebensjahr. Ob eine spätere die Auffrischung ist,
    // entscheidet bei ungenauem Datum der späteste mögliche Tag.
    const { birthDate } = ctx.person;
    // Was die Praxis geantwortet hat, geht dem Abstand vor. Nach „Noch eine Dosis
    // nötig“ schließt erst die verlangte die Serie ab.
    const asksForMore = (v: Vaccination) => v.practice?.polio === "another";
    const closes = (v: Vaccination, i: number) =>
      v.practice?.polio === "complete" ||
      (!asksForMore(v) &&
        longGapPossible(doses.slice(0, i + 1), ctx) &&
        doses
          .slice(0, i)
          .every((d) => !asksForMore(d) || followsUp(v, d, ["polio"], ctx)));
    const closing = doses.find(
      (v, i) => i >= PRIMARY_DOSES - 1 && closes(v, i),
    );
    const boostedAfter = ({ date }: Vaccination) => {
      const boosterFrom = polioBoosterFrom(birthDate, date);
      return doses.some((v) =>
        reaches(toDose(v, birthDate, ctx.today), boosterFrom),
      );
    };
    if (!closing || !boostedAfter(closing)) {
      const primary = doses.slice(0, PRIMARY_DOSES);
      const lateClosing =
        !longGapPossible(primary, ctx) &&
        boostedAfter(primary[PRIMARY_DOSES - 1]);
      // offen: Die Stelle (Tab. 11E, A1 in der Spalte „Impfintervall alle 10 Jahre“) nennt den
      // Abstand der einmaligen Auffrischung zur letzten Dosis nicht ausdrücklich; umgesetzt sind 10 Jahre.
      const dueDate = addInterval(last.date, { years: 10 });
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
        ...impreciseNote(precisionOf(last)),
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
