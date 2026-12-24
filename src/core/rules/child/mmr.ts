import { addMonths } from "../../dates";
import type { DiseaseId, Vaccination } from "../../model";
import { sameDay } from "../helpers";
import { eb4 } from "../recommendations/eb4";
import type { Note, Rule, RuleResult } from "../types";
import { childDoses } from "./doses";
import {
  FIRST_AGE,
  liveSeries,
  notCountedNotes,
  uncountedDoses,
  type Uncounted,
} from "./liveSeries";
import { completeTogether } from "./sharedDoses";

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
 * Alle Einträge gegen dieselbe Krankheit am Tag einer Dosis, die nicht zählt. Von
 * ihnen kennt die Serie nur einen, und welcher das ist, hängt an der Liste.
 */
const allOfDay = (
  { v, reason }: Uncounted,
  disease: DiseaseId,
  entries: Vaccination[],
): Uncounted[] =>
  entries
    .filter(
      (other) =>
        other.id === v.id ||
        (sameDay(other, v) && other.diseases.includes(disease)),
    )
    .map((other) => ({ v: other, reason }));

export const childMmrRule: Rule = {
  id: "mmr",
  diseases: DISEASES,
  source: eb4(8, "Tab. 1A"),
  evaluate(ctx) {
    const entries = ctx.vaccinations.filter((v) =>
      v.diseases.some((disease) => DISEASES.includes(disease)),
    );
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
    const uncounted = components.flatMap((own, i) =>
      uncountedDoses(own, ctx.person.birthDate).flatMap((dose) =>
        allOfDay(dose, DISEASES[i], entries),
      ),
    );
    // Vor dem ersten Termin, etwa für die Kita (S. 27)
    const canStartEarly =
      all.length === 0 &&
      ctx.today < addMonths(ctx.person.birthDate, FIRST_AGE);
    return completeTogether(childMmrRule, ctx, {
      ...result,
      reason:
        result.reason.kind === "schedule"
          ? // Einzeln geimpft sind es mehr, als gegen eine der drei zählen.
            { ...result.reason, entered: entries.length }
          : result.reason,
      notes: [
        ...mergedNotes(result, results, notCountedNotes(uncounted)),
        { kind: "measles_proof" },
        ...(canStartEarly ? [{ kind: "early_daycare" } as const] : []),
      ],
    });
  },
};
