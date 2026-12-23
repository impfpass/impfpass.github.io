import type { Recommendation } from "./types";

/**
 * Wie viele Dosen eingetragen sind, für „Eingetragen sind 2 Dosen.“ Der Grund
 * nennt nur die, die zählen; die übrigen stehen im Hinweis `not_counted`.
 */
export function enteredDoses({ reason, notes = [] }: Recommendation): number {
  if (reason.kind === "schedule" && reason.entered !== undefined)
    return reason.entered;
  const counted = "given" in reason ? reason.given : 0;
  return notes.reduce(
    (sum, note) => (note.kind === "not_counted" ? sum + note.count : sum),
    counted,
  );
}
