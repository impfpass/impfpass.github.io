import { eb4 } from "../recommendations/eb4";
import type { Rule } from "../types";
import { childDoses } from "./doses";
import { liveSeries } from "./liveSeries";
import { childMmrRule } from "./mmr";

export const childVaricellaRule: Rule = {
  id: "varicella",
  diseases: ["varicella"],
  source: eb4(8, "Tab. 1A"),
  evaluate: (ctx) =>
    liveSeries(childDoses(ctx, "varicella"), childDoses(ctx, "measles"), ctx, {
      other: "measles",
      // Auch nach einer Impfung nur gegen Mumps oder Röteln (S. 40)
      alsoAfter: childMmrRule.diseases.flatMap((disease) =>
        childDoses(ctx, disease),
      ),
    }),
};
