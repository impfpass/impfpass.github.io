import { T } from "@/texts";
import { addYears } from "../dates";
import type { ISODate } from "../model";
import type { Recommendation, RecommendationId, UnclearCause } from "./types";

/** Eine Karte der Übersicht: eine Empfehlung oder mehrere, die gleich weit sind. */
export type Card =
  | { kind: "single"; rec: Recommendation }
  | {
      kind: "combined";
      name: "six" | "combination";
      parts: Recommendation[];
    };

/** Bestandteile der Sechsfach-Impfung, in der Reihenfolge der Anzeige. */
export const COMBINED_IDS: readonly RecommendationId[] = [
  "td",
  "pertussis",
  "polio",
  "hib",
  "hepatitis_b",
];

/** Bis zu diesem Geburtstag zeigt die App zusammengefasste Karten. */
export const COMBINED_UNTIL_AGE = 5;

const single = (rec: Recommendation): Card => ({ kind: "single", rec });

const unclearCause = ({ reason }: Recommendation): UnclearCause | null =>
  reason.kind === "discuss" && reason.topic === "unclear" ? reason.cause : null;

const gapMonths = (cause: UnclearCause) =>
  cause.kind === "last_gap" ? cause.months : null;

function sameStage(a: Recommendation, b: Recommendation): boolean {
  if (a.status !== b.status) return false;
  switch (a.status) {
    case "protected":
    case "declined":
    case "not_needed":
      return true;
    case "discuss": {
      const [x, y] = [unclearCause(a), unclearCause(b)];
      return (
        x !== null &&
        y !== null &&
        x.kind === y.kind &&
        gapMonths(x) === gapMonths(y)
      );
    }
    default:
      // `dose.of` darf abweichen: Hib braucht ab dem 1. Geburtstag nur eine.
      return (
        a.dose?.number === b.dose?.number &&
        a.dueDate === b.dueDate &&
        a.latestDate === b.latestDate &&
        a.overdueFrom === b.overdueFrom
      );
  }
}

/**
 * Fasst die Bestandteile der Sechsfach-Impfung zusammen, wenn mindestens vier
 * gleich weit sind, ohne Blick auf das Alter. `recs` sind alle Empfehlungen
 * eines Profils. Fehlt ein Bestandteil, bleibt alles einzeln, so immer bei
 * Erwachsenen, für die es keine Hib-Empfehlung gibt.
 */
export function combine(recs: Recommendation[]): Card[] {
  const all = COMBINED_IDS.flatMap(
    (id) => recs.find((rec) => rec.id === id) ?? [],
  );
  const parts =
    all.length === COMBINED_IDS.length
      ? all
          .map((a) => all.filter((b) => sameStage(a, b)))
          .find((group) => group.length >= 4)
      : undefined;
  if (!parts) return recs.map(single);
  return [
    {
      kind: "combined",
      name: parts.length === COMBINED_IDS.length ? "six" : "combination",
      parts,
    },
    ...recs.filter((rec) => !parts.includes(rec)).map(single),
  ];
}

/** Die Karten für die Anzeige; ab dem 5. Geburtstag ist jede Empfehlung eine eigene. */
export function toCards(
  recs: Recommendation[],
  birthDate: ISODate,
  today: ISODate,
): Card[] {
  return today < addYears(birthDate, COMBINED_UNTIL_AGE)
    ? combine(recs)
    : recs.map(single);
}

export const partsOf = (card: Card): Recommendation[] =>
  card.kind === "single" ? [card.rec] : card.parts;

/** Der angezeigte Name einer Karte, in Übersicht und Erinnerungen derselbe. */
export const cardName = (card: Card): string =>
  card.kind === "combined"
    ? T.rec.combined[card.name]
    : (T.rec.names[card.rec.id] ?? card.rec.id);

/**
 * Die Empfehlung, nach der sich Farbe und Statuszeile einer Karte richten. Nur
 * bei „geschützt“ und „ausgeblendet“ unterscheiden sich die Termine der
 * Bestandteile, dann gilt der früheste. `dose.of` kann immer abweichen.
 */
export function leading(card: Card): Recommendation {
  return partsOf(card).reduce((a, b) =>
    b.dueDate !== null && (a.dueDate === null || b.dueDate < a.dueDate) ? b : a,
  );
}

/** Ein Fall, den die App nicht beurteilen kann; für alle Bestandteile derselbe. */
export const isUnclear = (card: Card): boolean =>
  unclearCause(leading(card)) !== null;
