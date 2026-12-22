import { addDays } from "../../dates";
import type { ISODate } from "../../model";
import { addInterval } from "../helpers";
import { eb4 } from "../recommendations/eb4";
import type { ExpiredCause, Note, Rule, UnclearCause } from "../types";
import { childDoses, limitToOrder, possibleOrders, type Dose } from "./doses";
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
  /** Was gilt, wenn keine Dosis mehr geplant werden kann, und bis zu welchem Alter. */
  unclear?: { cause: UnclearCause; untilAge: number };
  expired: ExpiredCause;
}

const PLANS: Record<Vaccine, Plan> = {
  // Nach 24 Wochen passen drei Dosen nicht mehr.
  none: {
    total: 3,
    latest: { 1: 12 },
    unclear: { cause: { kind: "rotavirus_start" }, untilAge: 24 },
    expired: "rotavirus",
  },
  rotarix: { total: 2, latest: { 2: 24 }, expired: "rotarix" },
  // Die 2. Dosis mit höchstens 28 Wochen, damit die 3. noch passt.
  rotateq: { total: 3, latest: { 2: 28, 3: 32 }, expired: "rotavirus" },
  // Vorsichtig die frühere Grenze und die größere Zahl.
  unknown: {
    total: 3,
    latest: { 2: 24 },
    unclear: { cause: { kind: "rotavirus_product" }, untilAge: 32 },
    expired: "rotavirus",
  },
  mixed: {
    total: Infinity,
    latest: {},
    unclear: { cause: { kind: "rotavirus_mixed" }, untilAge: 32 },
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

interface Count {
  complete: boolean;
  counted: number;
  notCounted: number;
  /** Frühester Tag, an dem die letzte zählende Dosis gewesen sein kann. */
  lastDay: ISODate | null;
}

/**
 * Zählt in dieser Reihenfolge, bis die Serie vollständig ist. Jede Dosis liegt
 * dabei so früh wie möglich, damit alle Abstände zusammen aufgehen.
 */
function count(order: Dose[]): Count {
  let counted = 0;
  let notCounted = 0;
  let lastDay: ISODate | null = null;
  for (const [i, dose] of limitToOrder(order).entries()) {
    const day: ISODate = lastDay
      ? laterOf(dose.from, addInterval(lastDay, FOUR_WEEKS))
      : dose.from;
    if (day > dose.to) {
      notCounted += 1;
      continue;
    }
    counted += 1;
    lastDay = day;
    if (counted === PLANS[vaccineOf(order.slice(0, i + 1))].total)
      return { complete: true, counted, notCounted, lastDay };
  }
  return { complete: false, counted, notCounted, lastDay };
}

/** Eine vollständige Reihenfolge, sonst die mit den meisten zählenden Dosen. */
function bestCount(doses: Dose[]): Count {
  const counts = possibleOrders(doses).map(count);
  return (
    counts.find((c) => c.complete) ??
    counts.reduce((a, b) => (b.counted > a.counted ? b : a))
  );
}

function notesFor(doses: Dose[], notCounted: number): Note[] {
  const notes: Note[] = [];
  if (notCounted > 0) notes.push({ kind: "not_counted", count: notCounted });
  if (doses.some((dose) => dose.v.datePrecision !== "day"))
    notes.push({ kind: "imprecise" });
  return notes;
}

export const childRotavirusRule: Rule = {
  id: "rotavirus",
  diseases: ["rotavirus"],
  source: eb4(34, "Kap. 3.2 Rotaviren"),
  evaluate(ctx) {
    const { today } = ctx;
    // Es zählt das Alter seit der Geburt, auch bei Frühgeborenen (S. 34).
    const age = (weeks: number) => addDays(ctx.person.birthDate, weeks * 7);
    const doses = childDoses(ctx, "rotavirus");
    const series = bestCount(doses);
    const notes = notesFor(doses, series.notCounted);
    if (series.complete) return complete(undefined, withNotes(notes));

    const { counted, lastDay } = series;
    // Geplant wird ab der letzten eingetragenen Dosis, ob sie zählt oder nicht.
    const due = lastDay
      ? laterOf(
          age(FROM_AGE),
          addInterval(
            laterOf(lastDay, ...doses.map((dose) => dose.from)),
            FOUR_WEEKS,
          ),
        )
      : age(FROM_AGE);
    const plan = PLANS[vaccineOf(doses)];
    const number = counted + 1;
    const latest = plan.latest[number];
    // Ohne Grenze ist offen, ob noch eine Dosis nötig ist; dann zählt nur der
    // heutige Tag. Sonst muss auch ihr Termin noch passen.
    const nextDay = latest === undefined ? today : laterOf(today, due);
    if (latest !== undefined && nextDay <= age(latest)) {
      const overdueFrom = lastDay ? addDays(due, OVERDUE_DAYS) : null;
      return {
        status: childStatus(due, overdueFrom, ctx),
        dueDate: due,
        latestDate: age(latest),
        overdueFrom,
        dose: { number, of: plan.total },
        timing: lastDay ? "follow_up" : "normal",
        reason: { kind: "rotavirus" },
        ...withNotes(notes),
      };
    }
    if (plan.unclear && nextDay <= age(plan.unclear.untilAge))
      return unclear(plan.unclear.cause, null, notes);
    return expired(plan.expired, counted, notes);
  },
};
