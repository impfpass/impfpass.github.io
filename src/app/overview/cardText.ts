import type { Card } from "@/core/rules/combine";
import { T } from "@/texts";

const C = T.rec.combined;
const PART_NAMES: Record<string, string> = C.parts;

/** Kurzer Name eines Bestandteils der Sechsfach-Impfung. */
export const partName = (id: string): string => PART_NAMES[id] ?? id;

/** Der angezeigte Name einer Karte. */
export const cardName = (card: Card): string =>
  card.kind === "combined"
    ? C[card.name]
    : (T.rec.names[card.rec.id] ?? card.rec.id);

/** Die Zeile unter dem Namen einer zusammengefassten Karte, sonst null. */
export const cardParts = (card: Card): string | null =>
  card.kind === "combined"
    ? card.parts.map((r) => partName(r.id)).join(", ")
    : null;

/** Die Detailseite der Karte. */
export const cardHref = (card: Card): string =>
  `/empfehlungen/${card.kind === "combined" ? "sechsfach" : card.rec.id}`;

/** Schlüssel in einer Liste; es gibt höchstens eine zusammengefasste Karte. */
export const cardKey = (card: Card): string =>
  card.kind === "combined" ? card.name : card.rec.id;
