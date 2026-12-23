import { addDays, addYears } from "../../dates";
import type { ISODate } from "../../model";
import {
  FI_ENCEPUR,
  FI_ENCEPUR_KINDER,
  FI_FSME_IMMUN,
  FI_FSME_IMMUN_JUNIOR,
} from "../recommendations/fachinfo";
import { tbeRule } from "../recommendations/tbe";
import type { Rule, RuleContext, RuleResult, SourceRef } from "../types";
import { childDoses, doseNotes, precisionOf } from "./doses";
import { childStatus, NOT_APPLICABLE, withNotes } from "./status";

/** Zugelassen ab diesem Alter (S. 69, Tab. 12). */
const FROM_AGE = 1;

/** Impfstoffe für Kinder und das Alter, ab dem der für Erwachsene gilt (S. 69). */
const CHILD_PRODUCTS = new Map([
  [FI_FSME_IMMUN, { source: FI_FSME_IMMUN_JUNIOR, untilAge: 16 }],
  [FI_ENCEPUR, { source: FI_ENCEPUR_KINDER, untilAge: 12 }],
]);

/** Die Abstände sind gleich, stehen aber in einer eigenen Fachinformation. */
function childSource(
  adult: SourceRef | undefined,
  lastDate: ISODate | undefined,
  birthDate: ISODate,
): SourceRef | undefined {
  const child = adult && CHILD_PRODUCTS.get(adult);
  return child && lastDate && lastDate < addYears(birthDate, child.untilAge)
    ? child.source
    : adult;
}

/** Ab wann überfällig ist und wann „bald“ beginnt, richtet sich nach den Kinderregeln. */
function childDates(
  { dueDate, latestDate }: RuleResult,
  ctx: RuleContext,
): Partial<RuleResult> {
  // Die 1. Dosis hat kein Datum, eine Auffrischung ist ab ihrem Termin überfällig.
  if (dueDate === null || latestDate === null) return { overdueFrom: dueDate };
  const overdueFrom = addDays(latestDate, 1);
  return { overdueFrom, status: childStatus(dueDate, overdueFrom, ctx) };
}

export const childTbeRule: Rule = {
  id: "tbe",
  diseases: ["tbe"],
  source: tbeRule.source,
  evaluate(ctx) {
    const { birthDate } = ctx.person;
    if (ctx.today < addYears(birthDate, FROM_AGE)) return NOT_APPLICABLE;
    const result = tbeRule.evaluate(ctx);
    if (result.status === "not_applicable") return result;
    const doses = childDoses(ctx, "tbe");
    const last = doses.at(-1)?.v;
    const lastDate = last?.date;
    // Der Termin zählt ab der letzten Dosis. Kann es eine ungenaue gewesen sein?
    const deciding = doses.filter((dose) => lastDate && dose.to >= lastDate);
    return {
      ...result,
      ...childDates(result, ctx),
      ...(last &&
        result.reason.kind === "booster" && {
          reason: { ...result.reason, ...precisionOf(last) },
        }),
      source: childSource(result.source, lastDate, birthDate),
      ...withNotes(doseNotes(deciding, 0)),
    };
  },
};
