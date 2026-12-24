import type { DiseaseId, ISODate, Vaccination } from "../../model";
import { eb4 } from "../recommendations/eb4";
import type { Note, Rule, RuleContext, RuleResult } from "../types";
import { lastDoseCounts, tdBoosterCount, tdBoosters } from "./boosters";
import { onlyCertainEarlyBooster } from "./certainBooster";
import { childDoses, enteredOrder, type Dose } from "./doses";
import { primaryResult, primarySeries, type PrimaryOptions } from "./series";
import { completeTogether } from "./sharedDoses";
import { enteredAfter, withNotes } from "./status";

const DISEASES: DiseaseId[] = ["tetanus", "diphtheria"];

const OPTIONS: PrimaryOptions = { id: "td", boosterFollows: true };

const coversBoth = (v: Vaccination) =>
  DISEASES.every((disease) => v.diseases.includes(disease));

/**
 * Die Dosen je Krankheit. Die Karte fragt für beide: Waren damals beide unklar,
 * gilt die Antwort an der Dosis, nach der sie fragte, auch für die letzte Dosis
 * gegen die andere Krankheit. Sonst käme dieselbe Frage gleich noch einmal.
 * `shared`: Eine Antwort gilt so für beide.
 */
function dosesOfBoth(ctx: RuleContext): { both: Dose[][]; shared: boolean } {
  let shared = false;
  let both = DISEASES.map((disease) => childDoses(ctx, disease));
  const answered = both
    .flat()
    .filter(({ v }) => v.practice?.td)
    .sort((x, y) => Date.parse(x.v.updatedAt) - Date.parse(y.v.updatedAt));
  for (const { v } of answered) {
    const asked = both.map((doses) => {
      const known = doses.filter((dose) => !enteredAfter(dose.v, v.updatedAt));
      const unanswered = known.map((dose) =>
        dose.v.id === v.id ? { ...dose, v: { ...v, practice: {} } } : dose,
      );
      const s = primarySeries(unanswered, ctx, OPTIONS);
      return s.state === "unclear"
        ? known.find((dose) => dose.v.id === s.answerFor)?.v
        : undefined;
    });
    // Gefragt wird möglichst nach einer Dosis gegen beide (`leastAdvanced`).
    const named = asked.some((dose) => dose && coversBoth(dose))
      ? asked.filter((dose) => dose && coversBoth(dose))
      : asked;
    if (asked.includes(undefined) || !named.some((dose) => dose?.id === v.id))
      continue;
    shared = true;
    const { practice, updatedAt } = v;
    both = both.map((doses) =>
      doses.map((dose) =>
        asked.some((other) => other?.id === dose.v.id)
          ? { ...dose, v: { ...dose.v, practice, updatedAt } }
          : dose,
      ),
    );
  }
  return { both, shared };
}

/** Wie weit die Impfung gegen eine der beiden Krankheiten ist. */
interface Progress {
  /** Zählende Dosen der Grundimmunisierung; vollständig ist mehr als jede Zahl. */
  primary: number;
  boosters: number;
  unclear: boolean;
  /** Nach „Noch eine Dosis nötig“ fehlt genau eine. */
  another: boolean;
  /** Ist die letzte Dosis, zu der die Frage gehört, gegen beide? */
  lastCoversBoth: boolean;
  /** Der Tag der letzten Dosis und ob sie zählt; leer ohne Dosis. */
  lastDay: ISODate | "";
  lastCounts: boolean;
  result: RuleResult;
}

function progressOf(doses: Dose[], ctx: RuleContext): Progress {
  const entered = enteredOrder(doses, OPTIONS.id).doses;
  const last = entered.at(-1);
  // Die Antwort an der letzten Dosis gegen beide gilt auch dann für beide, wenn
  // danach noch eine gegen nur eine der Krankheiten kam.
  const shared = entered.findLast((dose) => coversBoth(dose.v));
  const opts: PrimaryOptions = {
    ...OPTIONS,
    another: shared?.v.practice?.td === "another",
  };
  const s = primarySeries(doses, ctx, opts);
  const complete = s.state === "complete";
  return {
    primary: complete ? Infinity : s.given,
    boosters: complete ? tdBoosterCount(doses, s.closing, ctx) : 0,
    unclear: s.state === "unclear",
    another: s.state === "open" && s.basis === "practice",
    lastCoversBoth: last !== undefined && coversBoth(last.v),
    lastDay: last?.from ?? "",
    lastCounts: !complete || lastDoseCounts(doses, s.closing, ctx),
    result: primaryResult(doses, s, ctx, opts, (closing) =>
      tdBoosters(doses, closing, ctx),
    ),
  };
}

/** Die Krankheit mit den wenigsten Dosen entscheidet (S. 16). */
function leastAdvanced(a: Progress, b: Progress): Progress {
  // Beide unklar: Die Frage gehört möglichst zu einer Dosis gegen beide.
  if (a.unclear && b.unclear && a.lastCoversBoth !== b.lastCoversBoth)
    return a.lastCoversBoth ? a : b;
  if (a.primary !== b.primary) return a.primary < b.primary ? a : b;
  if (a.boosters !== b.boosters) return a.boosters < b.boosters ? a : b;
  // Bei Gleichstand der spätere Termin; ein unklarer Fall ohne Termin geht vor.
  if (a.result.dueDate === null) return a;
  if (b.result.dueDate === null) return b;
  return b.result.dueDate > a.result.dueDate ? b : a;
}

/**
 * „Die letzte Impfung zählt nicht als Auffrischung“ liest man als den neuesten
 * Eintrag gegen eine der beiden Krankheiten. Der Hinweis steht deshalb nur da,
 * wenn die letzte Dosis der entscheidenden das ist und auch für die andere nicht
 * zählt.
 */
function shownNotes(deciding: Progress, other: Progress): Note[] {
  const { notes = [] } = deciding.result;
  const uncounted =
    other.lastDay < deciding.lastDay ||
    (other.lastDay === deciding.lastDay && !other.lastCounts);
  return uncounted
    ? notes
    : notes.filter(({ kind }) => kind !== "early_booster");
}

/**
 * Das Ergebnis der Krankheit, die weniger weit ist. Waren beide unklar und fehlt nach
 * „Noch eine Dosis nötig“ beiden eine, gilt der spätere Termin: Davor käme sie
 * für die andere zu früh, und deren Serie wäre wieder unklar.
 */
function combined(a: Progress, b: Progress, shared: boolean): RuleResult {
  const deciding = leastAdvanced(a, b);
  const other = deciding === a ? b : a;
  const result = { ...deciding.result };
  delete result.notes;
  const notes = shownNotes(deciding, other);
  const [due, later] = [result.dueDate, other.result.dueDate];
  const missOne = shared && deciding.another && other.another;
  if (!missOne || !due || !later || later <= due)
    return { ...result, ...withNotes(notes) };
  const { status, dueDate, overdueFrom } = other.result;
  return {
    ...result,
    status,
    dueDate,
    overdueFrom,
    // Ob der Termin ungefähr ist, sagt die Krankheit, von der er kommt.
    ...withNotes([
      ...notes.filter(({ kind }) => kind !== "imprecise"),
      ...(other.result.notes ?? []).filter(({ kind }) => kind === "imprecise"),
    ]),
  };
}

function judge(ctx: RuleContext) {
  const { both, shared } = dosesOfBoth(ctx);
  const [tetanus, diphtheria] = both.map((doses) => progressOf(doses, ctx));
  return { tetanus, diphtheria, shared };
}

/**
 * Der Stand, wenn die letzte Dosis „Noch eine Dosis nötig“ trägt. Ist eine der
 * Krankheiten für sich unklar, weil ihre letzte Dosis erst nach der Antwort
 * eingetragen wurde, hat sie keinen Termin. Dann entscheidet die andere.
 */
export function tdAfterAnother(ctx: RuleContext): RuleResult {
  const { tetanus, diphtheria, shared } = judge(ctx);
  if (tetanus.unclear !== diphtheria.unclear)
    return (tetanus.unclear ? diphtheria : tetanus).result;
  return combined(tetanus, diphtheria, shared);
}

export const childTdRule: Rule = {
  id: "td",
  diseases: DISEASES,
  source: eb4(8, "Tab. 1A und 1B"),
  evaluate(ctx) {
    const { tetanus, diphtheria, shared } = judge(ctx);
    const result = completeTogether(
      childTdRule,
      ctx,
      combined(tetanus, diphtheria, shared),
    );
    return onlyCertainEarlyBooster(childTdRule, ctx, result);
  },
};
