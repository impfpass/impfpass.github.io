import { addYears } from "../../dates";
import {
  addInterval,
  boosterStatus,
  dosesOf,
  impreciseNote,
  precisionOf,
  startStatus,
} from "../helpers";
import { afterAnother, countingFor } from "../practiceAnswer";
import type { Rule, RuleResult } from "../types";
import { eb4 } from "./eb4";
import { tdNext } from "./td";

const SOURCE = eb4(16, "Tab. 2, Pertussis");
const JOB_SOURCE = eb4(17, "Tab. 2, Pertussis, Kategorie B");

export const pertussisRule: Rule = {
  id: "pertussis",
  diseases: ["pertussis"],
  source: SOURCE,
  // Den Termin für Td bestimmen auch Dosen, die hier nicht zählen.
  readsPractice: true,
  evaluate(ctx): RuleResult {
    const answered = afterAnother("pertussis", ctx);
    if (answered) return answered;
    const doses = dosesOf(countingFor(pertussisRule, ctx), "pertussis");

    // Personal im Gesundheitsdienst und in Gemeinschaftseinrichtungen: alle 10 Jahre 1 Dosis.
    const { patients, communityFacility } = ctx.person.answers.job;
    if (patients || communityFacility) {
      const reason = { kind: "indication", indication: "job" } as const;
      const last = doses.at(-1);
      if (!last) {
        return {
          status: "due",
          dueDate: null,
          latestDate: null,
          dose: null,
          timing: "normal",
          reason,
          source: JOB_SOURCE,
        };
      }
      const dueDate = addInterval(last.date, { years: 10 });
      return {
        status: boosterStatus(dueDate, ctx.today, ctx.leadMonths),
        dueDate,
        latestDate: null,
        dose: null,
        timing: "normal",
        reason,
        source: JOB_SOURCE,
        ...impreciseNote(precisionOf(last)),
      };
    }

    // „Als Erwachsener“ heißt: Dosis ab dem 18. Geburtstag (Auslegung, S. 8, Tab. 1B).
    const adultFrom = addYears(ctx.person.birthDate, 18);
    if (doses.some((d) => d.date >= adultFrom)) {
      return {
        status: "protected",
        dueDate: null,
        latestDate: null,
        dose: null,
        timing: "normal",
        reason: { kind: "complete" },
      };
    }

    const { dueDate, notes } = tdNext(ctx);
    return {
      status: startStatus(dueDate, ctx.today, ctx.leadMonths),
      dueDate,
      latestDate: null,
      dose: null,
      timing: "normal",
      reason: { kind: "with_td" },
      ...(notes && { notes }),
    };
  },
};
