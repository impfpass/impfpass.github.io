import { covid19Rule } from "../recommendations/covid19";
import { eb28 } from "../recommendations/eb28";
import type { Rule } from "../types";
import { childDoses } from "./doses";
import { childSeasonResult } from "./season";

/** Wie viele Dosen ein Kind braucht, legt die Praxis fest; gerechnet wird mit einer je Saison. */
export const childCovid19Rule: Rule = {
  id: "covid19",
  diseases: ["covid19"],
  source: eb28(3, "Beschluss"),
  discussTopic: covid19Rule.discussTopic,
  discussTargetGroup: covid19Rule.discussTargetGroup,
  evaluate: (ctx) =>
    childSeasonResult(ctx, childDoses(ctx, "covid19"), {
      jobSource: eb28(5, "Auszug Tab. 2, Kategorie B"),
      // Möglichst 6 Monate Abstand zur letzten Impfung (Epid Bull 28/2026, S. 4).
      minGap: { months: 6 },
    }),
};
