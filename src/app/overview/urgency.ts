import type { ISODate } from "@/core/model";
import { leading, toCards } from "@/core/rules/combine";
import type { Recommendation } from "@/core/rules/types";
import { lightOf } from "./lights";

/** Wie dringend ein Profil ist: Farbe und Zahl der Karten in dieser Farbe. */
export interface Urgency {
  light: "red" | "orange" | null;
  count: number;
}

/**
 * Zählt die überfälligen Karten, ohne solche die fälligen. Die Karten sind die
 * der Übersicht, die Sechsfach-Impfung zählt also einmal.
 */
export function urgencyOf(
  recs: Recommendation[],
  birthDate: ISODate,
  today: ISODate,
): Urgency {
  const lights = toCards(recs, birthDate, today).map((card) =>
    lightOf(leading(card)),
  );
  for (const light of ["red", "orange"] as const) {
    const count = lights.filter((l) => l === light).length;
    if (count > 0) return { light, count };
  }
  return { light: null, count: 0 };
}
