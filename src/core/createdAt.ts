import { todayISO } from "./dates";
import type { Vaccination } from "./model";

/** Liegt der Zeitpunkt vor dem Tag, Monat oder Jahr, für das das Datum steht? */
const isBefore = (timestamp: string, { date }: Vaccination) =>
  todayISO(new Date(timestamp)) < date;

/**
 * `next` ersetzt den vorhandenen Eintrag `old`. `createdAt` bleibt, solange die
 * Dosis damals schon gegeben sein konnte. Sonst wurde das Datum berichtigt, und
 * es gilt der Tag der Berichtigung: jetzt, oder die letzte Änderung, wenn das
 * Datum schon vorher so da stand. Danach verschiebt kein Speichern ihn mehr.
 */
export function keepCreatedAt(
  old: Vaccination,
  next: Vaccination,
): Vaccination {
  if (!isBefore(old.createdAt, next))
    return { ...next, createdAt: old.createdAt };
  const sameDate =
    old.date === next.date && old.datePrecision === next.datePrecision;
  if (!sameDate) return { ...next, createdAt: next.updatedAt };
  const createdAt = isBefore(old.updatedAt, next)
    ? old.createdAt
    : old.updatedAt;
  return { ...next, createdAt };
}

/**
 * Zwei Einträge derselben Dosis werden einer mit dem Datum von `winner`: Es gilt
 * der frühere Zeitpunkt. Liegt er vor diesem Datum, gilt der andere, sonst
 * zählte die Dosis später, als sie auf beiden Handys gewesen sein kann. Bei drei
 * Handys und verschieden genauen Daten kann das Ergebnis von der Reihenfolge
 * abhängen, in der sie zusammengeführt werden.
 */
export function mergedCreatedAt(
  winner: Vaccination,
  other: Vaccination,
): string {
  const [earlier, later] =
    Date.parse(other.createdAt) < Date.parse(winner.createdAt)
      ? [other.createdAt, winner.createdAt]
      : [winner.createdAt, other.createdAt];
  return isBefore(earlier, winner) && !isBefore(later, winner)
    ? later
    : earlier;
}
