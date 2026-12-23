import { eb4 } from "../recommendations/eb4";
import type { Rule } from "../types";
import { tdBoosters } from "./boosters";
import { onlyCertainEarlyBooster } from "./certainBooster";
import { childDoses } from "./doses";
import { primaryResult, primarySeries, type PrimaryOptions } from "./series";

/** Ab dem 11. Geburtstag schließt eine einzige Dosis ab (S. 67, Tab. 11D). */
const OPTIONS: PrimaryOptions = {
  id: "pertussis",
  boosterFollows: true,
  closeFromAge: { years: 11 },
};

export const childPertussisRule: Rule = {
  id: "pertussis",
  diseases: ["pertussis"],
  source: eb4(8, "Tab. 1A und 1B"),
  evaluate(ctx) {
    const doses = childDoses(ctx, "pertussis");
    const s = primarySeries(doses, ctx, OPTIONS);
    const result = primaryResult(doses, s, ctx, OPTIONS, (closing) =>
      tdBoosters(doses, closing, ctx),
    );
    return onlyCertainEarlyBooster(childPertussisRule, ctx, result);
  },
};
