import { unclear } from "@/core/rules/child/status";
import { RULEBOOK } from "@/core/rules/rulebook";
import type { Rule, Rulebook } from "@/core/rules/types";

/** Fragt bei Tetanus und Diphtherie nach der letzten Dosis, danach nach der davor. */
const td: Rule = {
  ...RULEBOOK.childRules.find((rule) => rule.id === "td")!,
  evaluate({ vaccinations }) {
    const asked = vaccinations
      .filter((v) => v.diseases.includes("tetanus"))
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 2)
      .find((v) => !v.practice?.td);
    if (asked) return unclear({ kind: "last_gap", months: 6 }, asked.id);
    return {
      status: "protected",
      dueDate: null,
      latestDate: null,
      dose: null,
      timing: "normal",
      reason: { kind: "complete" },
    };
  },
};

/**
 * Regelwerk, in dem dieselbe Empfehlung nach der Antwort zu einer anderen Dosis
 * weiterfragt. Mit den echten Regeln hängt das an seltenen Impfpässen.
 */
export const ASKING_PER_DOSE: Rulebook = {
  ...RULEBOOK,
  childRules: RULEBOOK.childRules.map((rule) => (rule.id === "td" ? td : rule)),
};
