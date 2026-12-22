import type { Decision, ISODate, Person, Vaccination } from "../model";
import { isChild, rulesFor } from "./audience";
import { afterAnother, countingFor } from "./practiceAnswer";
import type {
  Recommendation,
  Rule,
  Rulebook,
  RuleContext,
  RuleResult,
} from "./types";

/** Anders als die Regeln für Kinder werten die für Erwachsene die Antwort der Praxis meist nicht selbst aus. */
function adultResult(rule: Rule, ctx: RuleContext): RuleResult {
  if (rule.readsPractice) return rule.evaluate(ctx);
  const vaccinations = countingFor(rule.id, ctx.vaccinations);
  const result = rule.evaluate({ ...ctx, vaccinations });
  if (result.status === "not_applicable") return result;
  return afterAnother(rule.id, ctx) ?? result;
}

/** Die Regelliste richtet sich nach dem Alter am Tag `today`. */
export function evaluate(
  person: Person,
  vaccinations: Vaccination[],
  decisions: Decision[],
  today: ISODate,
  rulebook: Rulebook,
  options: { leadMonths: number; seasonDay: string },
): Recommendation[] {
  const child = isChild(person.birthDate, today);
  const own = vaccinations.filter(
    (v) => v.personId === person.id && v.date <= today,
  );
  return rulesFor(rulebook, person.birthDate, today).map((rule) => {
    const decision = decisions.find(
      (d) => d.personId === person.id && d.recommendationId === rule.id,
    );
    const ctx: RuleContext = {
      person,
      vaccinations: own,
      decision,
      today,
      leadMonths: options.leadMonths,
      seasonDay: options.seasonDay,
    };
    const result = child ? rule.evaluate(ctx) : adultResult(rule, ctx);
    let status = result.status;
    if (status !== "not_applicable") {
      if (decision?.kind === "declined") status = "declined";
      else if (decision?.kind === "not_needed") status = "not_needed";
    }
    return {
      ...result,
      id: rule.id,
      diseases: rule.diseases,
      source: result.source ?? rule.source,
      status,
    };
  });
}
