import type { DiseaseId } from "../../model";
import { eb4 } from "../recommendations/eb4";
import type { Rule, RuleContext, RuleResult } from "../types";
import { tdBoosterCount, tdBoosters } from "./boosters";
import { childDoses } from "./doses";
import { primaryResult, primarySeries, type PrimaryOptions } from "./series";

const OPTIONS: PrimaryOptions = { id: "td" };

/** Wie weit die Impfung gegen eine der beiden Krankheiten ist. */
interface Progress {
  /** Zählende Dosen der Grundimmunisierung; vollständig ist mehr als jede Zahl. */
  primary: number;
  boosters: number;
  result: RuleResult;
}

function progressOf(disease: DiseaseId, ctx: RuleContext): Progress {
  const doses = childDoses(ctx, disease);
  const s = primarySeries(doses, ctx, OPTIONS);
  const complete = s.state === "complete";
  return {
    primary: complete ? Infinity : s.given,
    boosters: complete ? tdBoosterCount(doses, s.closing, ctx) : 0,
    result: primaryResult(doses, s, ctx, OPTIONS, (closing) =>
      tdBoosters(doses, closing, ctx),
    ),
  };
}

/** Die Krankheit mit den wenigsten Dosen entscheidet (S. 16). */
function leastAdvanced(a: Progress, b: Progress): Progress {
  if (a.primary !== b.primary) return a.primary < b.primary ? a : b;
  if (a.boosters !== b.boosters) return a.boosters < b.boosters ? a : b;
  // Bei Gleichstand der spätere Termin; ein unklarer Fall ohne Termin geht vor.
  if (a.result.dueDate === null) return a;
  if (b.result.dueDate === null) return b;
  return b.result.dueDate > a.result.dueDate ? b : a;
}

export const childTdRule: Rule = {
  id: "td",
  diseases: ["tetanus", "diphtheria"],
  source: eb4(8, "Tab. 1A und 1B"),
  evaluate: (ctx) =>
    leastAdvanced(progressOf("tetanus", ctx), progressOf("diphtheria", ctx))
      .result,
};
