import type { Vaccination } from "../../model";
import { polioBoosterFrom } from "../child/boosters";
import { reaches, toDose } from "../child/doses";
import {
  addInterval,
  boosterStatus,
  dosesOf,
  impreciseNote,
  nextInSeries,
  precisionOf,
} from "../helpers";
import { followsUp } from "../practiceAnswer";
import type { Rule, RuleResult } from "../types";
import { eb4 } from "./eb4";

const SOURCE = eb4(18, "Tab. 2, Poliomyelitis");
const BOOSTER_SOURCE = eb4(68, "Tab. 11E");

/** Nachholschema N1, N2 (mindestens 1 Monat), N3 (mindestens 6 Monate), ohne Höchstabstand. */
const STEPS = [{ min: { months: 1 } }, { min: { months: 6 } }];
const PRIMARY_DOSES = STEPS.length + 1;

export const polioRule: Rule = {
  id: "polio",
  diseases: ["polio"],
  source: SOURCE,
  evaluate(ctx): RuleResult {
    const doses = dosesOf(ctx.vaccinations, "polio");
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
    // Nach „Noch eine Dosis nötig“ schließt erst die verlangte die Serie ab.
    const asksForMore = (v: Vaccination) => v.practice?.polio === "another";
    const closing =
      doses.find(
        (v, i) =>
          i >= PRIMARY_DOSES - 1 &&
          !asksForMore(v) &&
          doses
            .slice(0, i)
            .every((d) => !asksForMore(d) || followsUp(v, d, ["polio"], ctx)),
      ) ?? doses[PRIMARY_DOSES - 1];
    const boosterFrom = polioBoosterFrom(birthDate, closing.date);
    const boosted = doses.some((v) =>
      reaches(toDose(v, birthDate, ctx.today), boosterFrom),
    );
    if (!boosted) {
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
            : { kind: "polio_booster" },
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
