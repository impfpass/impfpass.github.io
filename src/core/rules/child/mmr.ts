import { addMonths } from "../../dates";
import type { DiseaseId } from "../../model";
import { eb4 } from "../recommendations/eb4";
import type { Note, Reason, Rule, RuleResult } from "../types";
import { childDoses, type Dose } from "./doses";
import {
  FIRST_AGE,
  liveSeries,
  notCountedNotes,
  uncountedDoses,
} from "./liveSeries";

const DISEASES: DiseaseId[] = ["measles", "mumps", "rubella"];

/**
 * Die Krankheit mit den wenigsten Dosen entscheidet (S. 16), bei Gleichstand der
 * spätere Termin und dann der längere Zeitraum.
 */
function leastAdvanced(a: RuleResult, b: RuleResult): RuleResult {
  const next = (r: RuleResult) => r.dose?.number ?? Infinity;
  if (next(a) !== next(b)) return next(a) < next(b) ? a : b;
  const dates = (r: RuleResult) => `${r.dueDate} ${r.overdueFrom}`;
  return dates(b) > dates(a) ? b : a;
}

/**
 * Zu wenig Abstand und nicht zählende Dosen gehören auch dann auf die Seite, wenn
 * sie eine andere Krankheit betreffen als die, die entscheidet.
 */
function mergedNotes(
  selected: RuleResult,
  all: RuleResult[],
  notCounted: Note[],
): Note[] {
  const pick = (kind: Note["kind"]): Note[] =>
    [selected, ...all]
      .map((r) => (r.notes ?? []).filter((note) => note.kind === kind))
      .find((notes) => notes.length > 0) ?? [];
  return [
    ...pick("mmr_varicella_gap"),
    ...notCounted,
    ...pick("too_close"),
    ...(selected.notes ?? []).filter((note) => note.kind === "imprecise"),
  ];
}

/**
 * Die Dosen gegen die Krankheit, die entscheidet, und alle aus den Hinweisen. Aus
 * deren Zahlen folgt das nicht: Eine Dosis kann gegen Masern zählen und gegen
 * Mumps nicht, oder gegen beide aus verschiedenen Gründen nicht.
 */
function withEntered(
  reason: Reason,
  deciding: Dose[],
  uncounted: string[],
): Reason {
  if (reason.kind !== "schedule" || uncounted.length === 0) return reason;
  const ids = new Set([...deciding.map(({ v }) => v.id), ...uncounted]);
  return { ...reason, entered: ids.size };
}

export const childMmrRule: Rule = {
  id: "mmr",
  diseases: DISEASES,
  source: eb4(8, "Tab. 1A"),
  evaluate(ctx) {
    const components = DISEASES.map((disease) => childDoses(ctx, disease));
    const all = components.flat();
    const varicella = childDoses(ctx, "varicella");
    const results = components.map((own) =>
      liveSeries(own, varicella, ctx, {
        other: "varicella",
        alsoAfter: all,
      }),
    );
    const result = results.reduce(leastAdvanced);
    const uncounted = components.flatMap((own) =>
      uncountedDoses(own, ctx.person.birthDate),
    );
    // Vor dem ersten Termin, etwa für die Kita (S. 27)
    const canStartEarly =
      all.length === 0 &&
      ctx.today < addMonths(ctx.person.birthDate, FIRST_AGE);
    return {
      ...result,
      reason: withEntered(
        result.reason,
        components[results.indexOf(result)],
        uncounted.map(({ id }) => id),
      ),
      notes: [
        ...mergedNotes(result, results, notCountedNotes(uncounted)),
        { kind: "measles_proof" },
        ...(canStartEarly ? [{ kind: "early_daycare" } as const] : []),
      ],
    };
  },
};
