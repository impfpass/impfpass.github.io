import type { ISODate } from "@/core/model";
import { leading, toCards } from "@/core/rules/combine";
import type { Recommendation } from "@/core/rules/types";
import { lightOf } from "./lights";

/** Wie dringend ein Profil ist: Farbe und Zahl der Karten in dieser Farbe. */
export interface Urgency {
  light: "red" | "orange" | "yellow" | null;
  count: number;
}

const LIGHTS = ["red", "orange", "yellow"] as const;

/**
 * Zählt die überfälligen Karten, ohne solche die fälligen und ohne beide die
 * bald fälligen. Die Karten und Farben sind die der Übersicht: Die
 * Sechsfach-Impfung zählt einmal, jährliche Impfungen sind gelb.
 */
export function urgencyOf(
  recs: Recommendation[],
  birthDate: ISODate,
  today: ISODate,
): Urgency {
  const lights = toCards(recs, birthDate, today).map((card) =>
    lightOf(leading(card)),
  );
  for (const light of LIGHTS) {
    const count = lights.filter((l) => l === light).length;
    if (count > 0) return { light, count };
  }
  return { light: null, count: 0 };
}

/** Die dringendste Farbe mehrerer Profile und die Zahl ihrer Karten darin. */
export function mostUrgent(urgencies: Urgency[]): Urgency {
  for (const light of LIGHTS) {
    const count = urgencies
      .filter((u) => u.light === light)
      .reduce((sum, u) => sum + u.count, 0);
    if (count > 0) return { light, count };
  }
  return { light: null, count: 0 };
}
