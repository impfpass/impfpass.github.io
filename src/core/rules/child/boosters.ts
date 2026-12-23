import { addYears } from "../../dates";
import type { ISODate } from "../../model";
import { precisionOf } from "../helpers";
import { eb4 } from "../recommendations/eb4";
import type {
  LastPrecision,
  Reason,
  RuleContext,
  RuleResult,
  SourceRef,
} from "../types";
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

/** Zählt die letzte eingetragene Dosis, als Abschluss oder als Auffrischung? */
export function lastDoseCounts(
  doses: Dose[],
  closing: Dose,
  ctx: RuleContext,
): boolean {
  const { count, last } = countedBoosters(doses, closing, ctx);
  // Nach zweien ist jede weitere Dosis schon die nächste Auffrischung.
  return count === 2 || doses.every((dose) => dose.from <= last.from);
}

/** Die Dosis, ab der geplant wird. */
type Last = { lastDate: ISODate } & LastPrecision;

const lastFrom = ({ from, v }: Dose): Last => ({
  lastDate: from,
  ...precisionOf(v),
});

/** Geplant wird ab der letzten eingetragenen Dosis, ob sie zählt oder nicht. */
const lastOf = (counted: Dose, doses: Dose[]): Last =>
  lastFrom(doses.reduce((a, b) => (b.from > a.from ? b : a), counted));

type Planned = RuleResult & { dueDate: ISODate };

/**
 * Der Termin nach `plan`. Verschiebt ihn eine Dosis, die nach der letzten
 * zählenden kam und selbst nicht zählt, sagt das ein Hinweis.
 */
function planned(
  counted: Dose,
  doses: Dose[],
  plan: (last: Last) => Planned,
): RuleResult {
  const result = plan(lastOf(counted, doses));
  return result.dueDate > plan(lastFrom(counted)).dueDate
    ? { ...result, notes: [{ kind: "early_booster" }] }
    : result;
}

function booster(
  ctx: RuleContext,
  dueDate: ISODate,
  overdueFrom: ISODate,
  reason: Reason,
  source: SourceRef,
  /** Alter, mit dem der empfohlene Zeitraum endet. */
  untilAge?: number,
): Planned {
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
function boosterInRange(ctx: RuleContext, last: Last): Planned {
  return booster(
    ctx,
    addYears(last.lastDate, 5),
    addYears(last.lastDate, 10),
    { kind: "booster_range", ...last },
    primarySource("older", ctx),
  );
}

/** Mit 9 bis 16 Jahren, frühestens 5 Jahre nach der letzten Dosis (S. 8 Tab. 1B). */
function boosterFrom9(ctx: RuleContext, last: Last): Planned {
  const birthday = (age: number) => addYears(ctx.person.birthDate, age);
  return booster(
    ctx,
    laterOf(birthday(9), addYears(last.lastDate, 5)),
    birthday(17),
    { kind: "booster_age", from: 9, to: 16 },
    CALENDAR,
    17,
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

  if (count === 2) {
    // Jede weitere Dosis ist schon die nächste Auffrischung.
    const last = lastOf(counted, doses);
    const due = addYears(last.lastDate, 10);
    return booster(
      ctx,
      due,
      overdueAfter(due, birthDate),
      { kind: "booster", ...last, intervalYears: 10 },
      CALENDAR,
    );
  }
  return planned(counted, doses, (last) => {
    if (!closedBefore5(closing, birthDate)) return boosterInRange(ctx, last);
    if (count === 1) return boosterFrom9(ctx, last);
    const due = laterOf(birthday(5), addYears(last.lastDate, MIN_GAP_YEARS));
    return booster(
      ctx,
      due,
      laterOf(birthday(7), addYears(due, 1)),
      { kind: "booster_age", from: 5, to: 6 },
      CALENDAR,
      7,
    );
  });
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
  const { birthDate } = ctx.person;
  const given = firstFrom(doses, polioBoosterFrom(birthDate, closing.from));
  if (given) return complete(POLIO_COMPLETE);

  return planned(closing, doses, (last) =>
    addYears(last.lastDate, 10) > addYears(birthDate, 17)
      ? boosterInRange(ctx, last)
      : boosterFrom9(ctx, last),
  );
}
