import { addYears } from "../../dates";
import type { ISODate } from "../../model";
import { precisionOf } from "../helpers";
import { eb4 } from "../recommendations/eb4";
import type { Reason, RuleContext, RuleResult, SourceRef } from "../types";
import type { Dose } from "./doses";
import { primarySource } from "./series";
import { childStatus, complete, laterOf, overdueAfter } from "./status";

/** Impfkalender ab 5 Jahren mit den Auffrischungen nach Alter. */
const CALENDAR = eb4(8, "Tab. 1B");
const POLIO_COMPLETE = eb4(18, "Tab. 2, Poliomyelitis");

/** Als Auffrischung zählt eine Dosis ab diesem Alter (Zulassung von Boostrix, S. 70). */
const BOOSTER_FROM_AGE = 4;
/** Abstand der 1. Auffrischung zum Abschluss (S. 65), als Festlegung auch der 2. zur 1. */
const MIN_GAP_YEARS = 2;

/**
 * Die erste Dosis, die an diesem Tag oder danach gewesen sein kann. Ihr `from`
 * liegt nicht davor, damit die nächsten Abstände von einem möglichen Tag aus
 * rechnen.
 */
function firstFrom(doses: Dose[], day: ISODate): Dose | null {
  const dose = doses.find((d) => d.to >= day);
  return dose ? { ...dose, from: laterOf(dose.from, day) } : null;
}

/** Bei ungenauem Datum entscheidet der früheste mögliche Tag. */
const closedBefore5 = (closing: Dose, birthDate: ISODate) =>
  closing.from < addYears(birthDate, 5);

/** Wie viele Auffrischungen zählen und welche Dosis die letzte zählende ist. */
function countedBoosters(
  doses: Dose[],
  closing: Dose,
  ctx: RuleContext,
): { count: 0 | 1 | 2; last: Dose } {
  const birthday = (age: number) => addYears(ctx.person.birthDate, age);
  const early = closedBefore5(closing, ctx.person.birthDate);

  const first = firstFrom(
    doses,
    early
      ? laterOf(
          birthday(BOOSTER_FROM_AGE),
          addYears(closing.from, MIN_GAP_YEARS),
        )
      : addYears(closing.from, 5),
  );
  if (!first) return { count: 0, last: closing };
  // Ab dem 9. Geburtstag gilt sie als 2., die 1. wird nicht mehr verlangt.
  if (early && first.to >= birthday(9))
    return {
      count: 2,
      last: { ...first, from: laterOf(first.from, birthday(9)) },
    };

  const second = firstFrom(
    doses,
    early
      ? laterOf(birthday(9), addYears(first.from, MIN_GAP_YEARS))
      : addYears(first.from, 5),
  );
  return second ? { count: 2, last: second } : { count: 1, last: first };
}

/** Zählende Auffrischungen gegen Tetanus, Diphtherie oder Keuchhusten, höchstens 2. */
export function tdBoosterCount(
  doses: Dose[],
  closing: Dose,
  ctx: RuleContext,
): number {
  return countedBoosters(doses, closing, ctx).count;
}

/** Geplant wird ab der letzten eingetragenen Dosis, ob sie zählt oder nicht. */
function lastOf(counted: Dose, doses: Dose[]) {
  const { from, v } = doses.reduce(
    (a, b) => (b.from > a.from ? b : a),
    counted,
  );
  return { lastDate: from, ...precisionOf(v) };
}

function booster(
  ctx: RuleContext,
  dueDate: ISODate,
  overdueFrom: ISODate,
  reason: Reason,
  source: SourceRef,
  /** Alter, mit dem der empfohlene Zeitraum endet. */
  untilAge?: number,
): RuleResult {
  const status = childStatus(dueDate, overdueFrom, ctx);
  return {
    // Bis zur Auffrischung schützt die Grundimmunisierung.
    status: status === "future" ? "protected" : status,
    dueDate,
    latestDate: null,
    overdueFrom,
    dose: null,
    timing: "normal",
    reason,
    source,
    // Verschiebt eine späte Dosis das Ende, stimmt das Alter nicht mehr.
    ...(untilAge !== undefined &&
      overdueFrom === addYears(ctx.person.birthDate, untilAge) && {
        recommendedUntilAge: untilAge,
      }),
  };
}

/** Nach spätem Abschluss 5 bis 10 Jahre nach der letzten Dosis (S. 66, S. 67). */
function boosterInRange(
  ctx: RuleContext,
  last: ReturnType<typeof lastOf>,
): RuleResult {
  return booster(
    ctx,
    addYears(last.lastDate, 5),
    addYears(last.lastDate, 10),
    { kind: "booster_range", ...last },
    primarySource("older", ctx),
  );
}

/** Auffrischungen gegen Tetanus/Diphtherie und Keuchhusten (S. 8 Tab. 1B, S. 65 bis 67). */
export function tdBoosters(
  doses: Dose[],
  closing: Dose,
  ctx: RuleContext,
): RuleResult {
  const { birthDate } = ctx.person;
  const birthday = (age: number) => addYears(birthDate, age);
  const { count, last: counted } = countedBoosters(doses, closing, ctx);
  const last = lastOf(counted, doses);
  const { lastDate } = last;

  if (count === 2) {
    const due = addYears(lastDate, 10);
    return booster(
      ctx,
      due,
      overdueAfter(due, birthDate),
      { kind: "booster", ...last, intervalYears: 10 },
      CALENDAR,
    );
  }
  if (!closedBefore5(closing, birthDate)) return boosterInRange(ctx, last);
  if (count === 1)
    return booster(
      ctx,
      laterOf(birthday(9), addYears(lastDate, 5)),
      birthday(17),
      { kind: "booster_age", from: 9, to: 16 },
      CALENDAR,
      17,
    );
  const due = laterOf(birthday(5), addYears(lastDate, MIN_GAP_YEARS));
  return booster(
    ctx,
    due,
    laterOf(birthday(7), addYears(due, 1)),
    { kind: "booster_age", from: 5, to: 6 },
    CALENDAR,
    7,
  );
}

/**
 * Ab diesem Tag zählt eine Dosis als Auffrischung gegen Polio, auch bei
 * Erwachsenen. `completed` ist der Tag, an dem die Grundimmunisierung fertig war.
 */
export function polioBoosterFrom(
  birthDate: ISODate,
  completed: ISODate,
): ISODate {
  return laterOf(
    addYears(birthDate, BOOSTER_FROM_AGE),
    addYears(completed, MIN_GAP_YEARS),
  );
}

/** Die einmalige Auffrischung gegen Polio (S. 8 Tab. 1B, S. 18, S. 67). */
export function polioBooster(
  doses: Dose[],
  closing: Dose,
  ctx: RuleContext,
): RuleResult {
  const birthday = (age: number) => addYears(ctx.person.birthDate, age);
  const given = firstFrom(
    doses,
    polioBoosterFrom(ctx.person.birthDate, closing.from),
  );
  if (given) return complete(POLIO_COMPLETE);

  const last = lastOf(closing, doses);
  const { lastDate } = last;
  if (addYears(lastDate, 10) > birthday(17)) return boosterInRange(ctx, last);
  return booster(
    ctx,
    laterOf(birthday(9), addYears(lastDate, 5)),
    birthday(17),
    { kind: "booster_age", from: 9, to: 16 },
    CALENDAR,
    17,
  );
}
