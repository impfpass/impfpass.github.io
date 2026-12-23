import { eb4 } from "../recommendations/eb4";
import type { Rule } from "../types";
import { polioBooster } from "./boosters";
import { onlyCertainEarlyBooster } from "./certainBooster";
import { childDoses } from "./doses";
import { primaryResult, primarySeries, type PrimaryOptions } from "./series";

const OPTIONS: PrimaryOptions = { id: "polio", boosterFollows: true };

export const childPolioRule: Rule = {
  id: "polio",
  diseases: ["polio"],
  source: eb4(8, "Tab. 1A und 1B"),
  evaluate(ctx) {
    const doses = childDoses(ctx, "polio");
    const s = primarySeries(doses, ctx, OPTIONS);
    const result = primaryResult(doses, s, ctx, OPTIONS, (closing) =>
      polioBooster(doses, closing, ctx),
    );
    return onlyCertainEarlyBooster(childPolioRule, ctx, result);
  },
};
