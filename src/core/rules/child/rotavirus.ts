import { addDays } from "../../dates";
import type { Vaccination } from "../../model";
import { addInterval, sameDay } from "../helpers";
import { eb4 } from "../recommendations/eb4";
import type { ExpiredCause, Rule, UnclearCause } from "../types";
import {
  childDoses,
  countNext,
  doseNotes,
  limitToOrder,
  NO_DOSES,
  possibleOrders,
  type Count,
  type Dose,
} from "./doses";
import { FOUR_WEEKS } from "./series";
import {
  childStatus,
  complete,
  expired,
  laterOf,
  unclear,
  withNotes,
} from "./status";

/** Ab diesem Alter in Wochen wird geimpft (S. 34). */
const FROM_AGE = 6;
/** So viele Tage nach dem Termin ist eine weitere Dosis überfällig. */
const OVERDUE_DAYS = 14;

type Vaccine = "none" | "rotarix" | "rotateq" | "unknown" | "mixed";

interface Plan {
  /** So viele zählende Dosen sind vollständig; gemischt nie. */
  total: number;
  /** Spätestes Alter in Wochen für die Dosis mit dieser Nummer (S. 34). */
  latest: Partial<Record<number, number>>;
  /**
   * Was gilt, wenn keine Dosis mehr geplant werden kann, und bis zu welchem Alter
   * in Wochen, je nach Nummer der Dosis, die fehlt.
   */
  unclear?: { cause: UnclearCause; untilAge: (number: number) => number };
  expired: ExpiredCause;
}

const PLANS: Record<Vaccine, Plan> = {
  // Nach 24 Wochen passen drei Dosen nicht mehr.
  none: {
    total: 3,
    latest: { 1: 12 },
    unclear: { cause: { kind: "rotavirus_start" }, untilAge: () => 24 },
    expired: "rotavirus",
  },
  rotarix: { total: 2, latest: { 2: 24 }, expired: "rotarix" },
  // Die 2. Dosis mit höchstens 28 Wochen, damit die 3. noch passt.
  rotateq: { total: 3, latest: { 2: 28, 3: 32 }, expired: "rotavirus" },
  // Vorsichtig die frühere Grenze und die größere Zahl.
  unknown: {
    total: 3,
    latest: { 2: 24 },
    unclear: {
      cause: { kind: "rotavirus_product" },
      // Fehlt die 2. Dosis, schließt danach auch RotaTeq die Serie nicht mehr
      // ab. Nach zwei Dosen wäre sie mit Rotarix fertig.
      untilAge: (number) => (number === 2 ? 28 : 32),
    },
    expired: "rotavirus",
  },
  mixed: {
    total: Infinity,
    latest: {},
    unclear: { cause: { kind: "rotavirus_mixed" }, untilAge: () => 32 },
    expired: "rotavirus",
  },
};

/** Auch eine Dosis, die nicht zählt, kann die Serie gemischt machen. */
function vaccineOf(doses: Dose[]): Vaccine {
  if (doses.length === 0) return "none";
  const products = new Set(doses.map((dose) => dose.v.productId));
  const rotarix = products.has("rotarix");
  const rotateq = products.has("rotateq");
  if (rotarix && rotateq) return "mixed";
  if (products.size > 1 || !(rotarix || rotateq)) return "unknown";
  return rotarix ? "rotarix" : "rotateq";
}

/** Zählt in dieser Reihenfolge, bis die Serie vollständig ist. */
function count(order: Dose[]): Count & { complete: boolean } {
  let counts = [NO_DOSES];
  for (const [i, dose] of limitToOrder(order).entries()) {
    counts = countNext(counts, dose, FOUR_WEEKS);
    if (counts[0].counted === PLANS[vaccineOf(order.slice(0, i + 1))].total)
      return { ...counts[0], complete: true };
  }
  return { ...counts[0], complete: false };
}

/**
 * Eine vollständige Reihenfolge, möglichst ohne eine Dosis, die nicht zählt;
 * sonst die mit den meisten zählenden Dosen.
 */
function bestCount(doses: Dose[]): ReturnType<typeof count> {
  const counts = possibleOrders(doses, {
    kindOf: (dose) => dose.v.productId,
  }).map(count);
  const complete = counts.filter((c) => c.complete);
  return (
    complete.find((c) => c.notCounted === 0) ??
    complete.at(0) ??
    counts.reduce((a, b) => (b.counted > a.counted ? b : a))
  );
}

export const childRotavirusRule: Rule = {
  id: "rotavirus",
  diseases: ["rotavirus"],
  source: eb4(34, "Kap. 3.2 Rotaviren"),
  evaluate(ctx) {
    const { today } = ctx;
    // Es zählt das Alter seit der Geburt, auch bei Frühgeborenen (S. 34).
    const age = (weeks: number) => addDays(ctx.person.birthDate, weeks * 7);
    const start = age(FROM_AGE);
    // Von zwei Impfstoffen an einem Tag zählt der, der mehr Dosen braucht.
    const besideRotateq = (v: Vaccination) =>
      ctx.vaccinations.some(
        (other) => other.productId === "rotateq" && sameDay(other, v),
      );
    const doses = childDoses(ctx, "rotavirus", {
      prefer: (v) =>
        v.productId === "rotateq" ||
        (v.productId !== null && !besideRotateq(v)),
    }).map((dose) =>
      // Vorher wird nicht geimpft. Reicht der Zeitraum nicht so weit, gilt er
      // wie eingetragen.
      dose.from < start && start <= dose.to ? { ...dose, from: start } : dose,
    );
    const series = bestCount(doses);
    const notes = doseNotes(doses, series.notCounted);
    if (series.complete) return complete(undefined, withNotes(notes));

    const { counted, last } = series;
    // Geplant wird ab der letzten Dosis, ob sie zählt oder nicht.
    const due = last ? laterOf(start, addInterval(last, FOUR_WEEKS)) : start;
    const plan = PLANS[vaccineOf(doses)];
    const number = counted + 1;
    const latest = plan.latest[number];
    // Ohne Grenze ist offen, ob noch eine Dosis nötig ist; dann zählt nur der
    // heutige Tag. Sonst muss auch ihr Termin noch passen.
    const nextDay = latest === undefined ? today : laterOf(today, due);
    if (latest !== undefined && nextDay <= age(latest)) {
      const overdueFrom = last ? addDays(due, OVERDUE_DAYS) : null;
      return {
        status: childStatus(due, overdueFrom, ctx),
        dueDate: due,
        latestDate: age(latest),
        overdueFrom,
        dose: { number, of: plan.total },
        timing: last ? "follow_up" : "normal",
        reason: { kind: "rotavirus" },
        ...withNotes(notes),
      };
    }
    if (plan.unclear && nextDay <= age(plan.unclear.untilAge(number)))
      return unclear(plan.unclear.cause, null, notes);
    return expired(plan.expired, counted, notes);
  },
};
