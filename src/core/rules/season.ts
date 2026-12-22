import { addMonths } from "../dates";
import type { ISODate, Vaccination } from "../model";
import { addInterval, type Interval } from "./helpers";
import type { Reason, RuleResult } from "./types";

// Auslegung: Die STIKO nennt keine Monate („Herbst/Winter“ bei Grippe, EB 4/2026, S. 14;
// „Spätsommer/Frühherbst“ bei COVID-19, EB 28/2026, S. 5). Saisonbeginn (Saison-Tag), das
// Vorziehen um einen Monat und das Saisonende am 31. März hat Claude festgelegt.

export type SeasonReason = Extract<Reason, { kind: "season" }>;

type SeasonResult = Pick<
  RuleResult,
  "status" | "latestDate" | "dose" | "timing"
> & { dueDate: ISODate; reason: SeasonReason };

export function seasonLabel(year: number): string {
  return `${year}/${String((year + 1) % 100).padStart(2, "0")}`;
}

export function seasonStart(year: number, seasonDay: string): ISODate {
  return `${year}-${seasonDay}`;
}

/** Letzter Tag, an dem in dieser Saison noch geimpft wird. */
export function seasonEnd(year: number): ISODate {
  return `${year + 1}-03-31`;
}

/** Eine Dosis zählt ab einem Monat vor Saisonbeginn. */
export function countsFrom(year: number, seasonDay: string): ISODate {
  return addMonths(seasonStart(year, seasonDay), -1);
}

/** Die Saison, für die eine Dosis an diesem Tag zählt. */
export function seasonOf(date: ISODate, seasonDay: string): number {
  let year = Number(date.slice(0, 4)) + 1;
  while (date < countsFrom(year, seasonDay)) year -= 1;
  return year;
}

/** Status einer Saison-Impfung (je Saison eine Dosis). */
export function seasonResult(
  doses: Vaccination[],
  today: ISODate,
  seasonDay: string,
  minGap?: Interval,
): SeasonResult {
  const start = (y: number) => seasonStart(y, seasonDay);
  const year = Number(today.slice(0, 4));
  const current = today >= start(year) ? year : year - 1;
  const counts = (y: number) =>
    doses.some((d) => seasonOf(d.date, seasonDay) === y);
  const base = { latestDate: null, dose: null, timing: "season" } as const;

  for (const y of [current + 1, current]) {
    if (counts(y)) {
      return {
        ...base,
        status: "protected",
        dueDate: start(y + 1),
        reason: { kind: "season", label: seasonLabel(y) },
      };
    }
  }
  if (today > seasonEnd(current)) {
    return {
      ...base,
      status: "future",
      dueDate: start(current + 1),
      reason: { kind: "season", label: seasonLabel(current + 1) },
    };
  }
  let dueDate = start(current);
  if (minGap && doses.length > 0) {
    const earliest = addInterval(
      doses.reduce((a, d) => (d.date > a ? d.date : a), doses[0].date),
      minGap,
    );
    if (earliest > dueDate) dueDate = earliest;
  }
  return {
    ...base,
    status: today >= dueDate ? "due" : "soon",
    dueDate,
    reason: { kind: "season", label: seasonLabel(current) },
  };
}
