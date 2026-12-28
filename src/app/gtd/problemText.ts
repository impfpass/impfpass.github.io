import { T, TG } from "@/texts";
import type { LinkProblem } from "./GtdLink";

export function problemText(problem: LinkProblem): string {
  return problem === "storage" ? T.common.saveFailed : TG.problems[problem];
}
