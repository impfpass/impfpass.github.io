import type { DiseaseId } from "@/core/catalog/diseases";
import type { Vaccination } from "@/core/model";
import { cardName, leading, partsOf, type Card } from "@/core/rules/combine";
import type { Recommendation } from "@/core/rules/types";
import { lastByDisease } from "./lastByDisease";

export type Light = "red" | "orange" | "yellow" | "green" | "grey";

export function lightOf(r: Recommendation): Light | null {
  switch (r.status) {
    case "overdue":
      return "red";
    case "due":
      // Auch die 2. Grippedosis: Jährliche Impfungen bleiben gelb.
      return r.timing === "season" || r.reason.kind === "season"
        ? "yellow"
        : "orange";
    case "soon":
      return "yellow";
    case "protected":
      return "green";
    case "future":
      return "grey";
    default:
      return null;
  }
}

export interface OverviewGroups {
  red: Card[];
  orange: Card[];
  yellow: Card[];
  green: Card[];
  grey: Card[];
  discuss: Card[];
  /** declined, not_needed */
  hidden: Card[];
  /** Nicht mehr vorgesehen. */
  expired: Card[];
  /** Krankheiten mit Einträgen ohne angezeigte Empfehlung. */
  others: { disease: DiseaseId; last: Vaccination }[];
}

/** Reihenfolge in jeder Gruppe der Übersicht. */
export const byName = (a: Card, b: Card) =>
  cardName(a).localeCompare(cardName(b), "de");

export function groupForOverview(
  cards: Card[],
  vaccinations: Vaccination[],
): OverviewGroups {
  const groups: OverviewGroups = {
    red: [],
    orange: [],
    yellow: [],
    green: [],
    grey: [],
    discuss: [],
    hidden: [],
    expired: [],
    others: [],
  };
  const covered = new Set<DiseaseId>();
  for (const card of cards) {
    const rec = leading(card);
    const light = lightOf(rec);
    if (light) groups[light].push(card);
    else if (rec.status === "discuss") groups.discuss.push(card);
    else if (rec.status === "declined" || rec.status === "not_needed")
      groups.hidden.push(card);
    else if (rec.status === "expired") groups.expired.push(card);
    else continue;
    for (const part of partsOf(card))
      for (const d of part.diseases) covered.add(d);
  }
  for (const key of [
    "red",
    "orange",
    "yellow",
    "green",
    "grey",
    "discuss",
    "hidden",
    "expired",
  ] as const)
    groups[key].sort(byName);
  groups.others = lastByDisease(vaccinations).filter(
    (o) => !covered.has(o.disease),
  );
  return groups;
}
