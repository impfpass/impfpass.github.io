import { eb4 } from "../recommendations/eb4";
import type { Rule } from "../types";
import { childDoses } from "./doses";
import { liveSeries } from "./liveSeries";

export const childVaricellaRule: Rule = {
  id: "varicella",
  diseases: ["varicella"],
  source: eb4(8, "Tab. 1A"),
  evaluate: (ctx) =>
    liveSeries(childDoses(ctx, "varicella"), childDoses(ctx, "measles"), ctx, {
      other: "measles",
    }),
};
