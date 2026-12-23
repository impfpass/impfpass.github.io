import type { DiseaseId, Vaccination } from "../../model";
import { eb4 } from "../recommendations/eb4";
import type { Note, Rule, RuleContext, RuleResult } from "../types";
import { tdBoosterCount, tdBoosters } from "./boosters";
import { childDoses } from "./doses";
import { primaryResult, primarySeries, type PrimaryOptions } from "./series";
import { withNotes } from "./status";

const DISEASES: DiseaseId[] = ["tetanus", "diphtheria"];

const coversBoth = (v: Vaccination) =>
  DISEASES.every((disease) => v.diseases.includes(disease));

/** Wie weit die Impfung gegen eine der beiden Krankheiten ist. */
interface Progress {
  /** Zählende Dosen der Grundimmunisierung; vollständig ist mehr als jede Zahl. */
  primary: number;
  boosters: number;
  unclear: boolean;
  /** Ist die letzte Dosis, zu der die Frage gehört, gegen beide? */
  lastCoversBoth: boolean;
  result: RuleResult;
}

function progressOf(disease: DiseaseId, ctx: RuleContext): Progress {
  const doses = childDoses(ctx, disease);
  const last = doses.at(-1);
  // Die Antwort an der letzten Dosis gegen beide gilt auch dann für beide, wenn
  // danach noch eine gegen nur eine der Krankheiten kam.
  const shared = doses.findLast((dose) => coversBoth(dose.v));
  const opts: PrimaryOptions = {
    id: "td",
    boosterFollows: true,
    another: shared?.v.practice?.td === "another",
  };
  const s = primarySeries(doses, ctx, opts);
  const complete = s.state === "complete";
  return {
    primary: complete ? Infinity : s.given,
    boosters: complete ? tdBoosterCount(doses, s.closing, ctx) : 0,
    unclear: s.state === "unclear",
    lastCoversBoth: last !== undefined && coversBoth(last.v),
    result: primaryResult(doses, s, ctx, opts, (closing) =>
      tdBoosters(doses, closing, ctx),
    ),
  };
}

const isEarlyBooster = (note: Note) => note.kind === "early_booster";

function withoutEarlyBooster({
  notes = [],
  ...result
}: RuleResult): RuleResult {
  return {
    ...result,
    ...withNotes(notes.filter((note) => !isEarlyBooster(note))),
  };
}

/** Die Krankheit mit den wenigsten Dosen entscheidet (S. 16). */
function leastAdvanced(a: Progress, b: Progress): Progress {
  // Beide unklar: Die Antwort an einer Dosis gegen beide klärt auch beide, an
  // einer anderen Dosis käme die Frage danach noch einmal.
  if (a.unclear && b.unclear && a.lastCoversBoth !== b.lastCoversBoth)
    return a.lastCoversBoth ? a : b;
  if (a.primary !== b.primary) return a.primary < b.primary ? a : b;
  if (a.boosters !== b.boosters) return a.boosters < b.boosters ? a : b;
  // Bei Gleichstand der spätere Termin; ein unklarer Fall ohne Termin geht vor.
  if (a.result.dueDate === null) return a;
  if (b.result.dueDate === null) return b;
  if (b.result.dueDate !== a.result.dueDate)
    return b.result.dueDate > a.result.dueDate ? b : a;
  // Derselbe Termin: Zählt die letzte Dosis für eine der beiden, kam sie nicht
  // zu früh, ohne sie wäre es nicht eher so weit.
  return b.result.notes?.some(isEarlyBooster)
    ? a
    : { ...a, result: withoutEarlyBooster(a.result) };
}

/**
 * Der Stand, wenn die letzte Dosis „Noch eine Dosis nötig“ trägt. War sie gegen
 * nur eine der Krankheiten, kann die andere für sich unklar sein und keinen
 * Termin haben. Dann entscheidet die, zu der die Antwort gehört.
 */
export function tdAfterAnother(ctx: RuleContext): RuleResult {
  const both = DISEASES.map((disease) => progressOf(disease, ctx));
  const clear = both.filter(({ unclear }) => !unclear);
  return (clear.length > 0 ? clear : both).reduce(leastAdvanced).result;
}

export const childTdRule: Rule = {
  id: "td",
  diseases: DISEASES,
  source: eb4(8, "Tab. 1A und 1B"),
  evaluate: (ctx) =>
    leastAdvanced(progressOf("tetanus", ctx), progressOf("diphtheria", ctx))
      .result,
};
