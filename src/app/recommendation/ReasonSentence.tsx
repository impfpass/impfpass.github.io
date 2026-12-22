import { rulesFor } from "@/core/rules/audience";
import type { Recommendation } from "@/core/rules/types";
import { useAppData } from "../data/AppData";
import { usePersonTexts } from "../usePersonTexts";
import { perPart } from "./perPart";
import { reasonTexts } from "./reasonTexts";

/** Begründung einer Empfehlung oder aller Bestandteile einer Karte. */
export function ReasonSentence({ recs }: { recs: Recommendation[] }) {
  const { person, rulebook, today } = useAppData();
  const P = usePersonTexts();
  const rules = person ? rulesFor(rulebook, person.birthDate, today) : [];
  const sentences = perPart(
    recs,
    (rec) =>
      reasonTexts(
        rec,
        P,
        rules.find((rule) => rule.id === rec.id)?.discussTargetGroup,
      ),
    (text) => text,
  );
  return sentences.map(({ key, item, prefix }) => (
    <p key={key}>
      {prefix}
      {item}
    </p>
  ));
}
