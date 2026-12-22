import { eb4 } from "../recommendations/eb4";
import type { Rule } from "../types";
import { childDoses } from "./doses";
import { primaryResult, primarySeries, type PrimaryOptions } from "./series";
import { complete, withNotes } from "./status";

const OPTIONS: PrimaryOptions = {
  id: "hib",
  // Ab 12 Monaten ist nur noch eine Dosis nötig, ab 5 Jahren keine (S. 65).
  closeFromAge: { years: 1 },
  until: { age: { years: 5 }, cause: "hib", source: eb4(65, "Tab. 11B") },
};

export const childHibRule: Rule = {
  id: "hib",
  diseases: ["hib"],
  source: eb4(8, "Tab. 1A"),
  evaluate(ctx) {
    const doses = childDoses(ctx, "hib");
    const s = primarySeries(doses, ctx, OPTIONS);
    const result = primaryResult(doses, s, ctx, OPTIONS, () => complete());
    // Ohne gesunde Milz empfiehlt die STIKO eine Dosis auch später (S. 12).
    if (result.status !== "expired" || !ctx.person.answers.chronicIllness)
      return result;
    return {
      ...result,
      ...withNotes([...(result.notes ?? []), { kind: "spleen" }]),
    };
  },
};
