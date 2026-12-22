import type { Recommendation } from "@/core/rules/types";
import { partName } from "../overview/cardText";

/** Eine Angabe; `prefix` nennt die Bestandteile, wenn sie nicht für alle gilt. */
export interface PartItem<X> {
  key: string;
  item: X;
  prefix: string;
}

/**
 * Sammelt Angaben zu allen Empfehlungen einer Seite: Was für alle gleich ist,
 * steht einmal, das Übrige mit den Namen davor, etwa „Hib: “. `keyOf` sagt,
 * welche Angaben gleich sind.
 */
export function perPart<X>(
  recs: Recommendation[],
  itemsOf: (rec: Recommendation) => X[],
  keyOf: (item: X) => string,
): PartItem<X>[] {
  const groups = new Map<string, { item: X; names: string[] }>();
  for (const rec of recs)
    for (const item of itemsOf(rec)) {
      const group = groups.get(keyOf(item));
      if (group) group.names.push(partName(rec.id));
      else groups.set(keyOf(item), { item, names: [partName(rec.id)] });
    }
  return [...groups].map(([key, { item, names }]) => ({
    key,
    item,
    prefix: names.length === recs.length ? "" : `${names.join(", ")}: `,
  }));
}
