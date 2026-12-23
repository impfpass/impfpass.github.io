import { useId } from "react";
import { leading } from "@/core/rules/combine";
import { T } from "@/texts";
import { useAppData } from "../data/AppData";
import { ReasonSentence } from "../recommendation/ReasonSentence";
import { usePersonTexts } from "../usePersonTexts";
import { AnswerCard } from "./AnswerCard";
import type {
  AnsweredCard,
  DiscussEntry,
  DoctorDecision,
} from "./answeredCards";

/** Karte zu einer Impfung, die nur die Praxis empfehlen kann. */
export function DiscussCard({
  card,
  answered,
  onAnswer,
}: DiscussEntry & {
  /** Kommt beim Tippen, noch vor dem Speichern. */
  onAnswer: (answered: AnsweredCard) => void;
}) {
  const { actions } = useAppData();
  const D = usePersonTexts().overview.discuss;
  const nameId = useId();
  const rec = leading(card);

  const decide = (kind: DoctorDecision) => {
    onAnswer({ kind: "discuss", card });
    return actions.saveDecisions([rec.id], { kind });
  };

  return (
    <AnswerCard
      nameId={nameId}
      name={
        <p id={nameId} className="font-medium">
          {T.rec.names[rec.id] ?? rec.id}
        </p>
      }
      question={<ReasonSentence recs={[rec]} />}
      questionKey={rec.id}
      choices={[
        {
          label: D.doctorRecommends,
          variant: "default",
          save: () => decide("doctor_recommends"),
        },
        {
          label: D.notApplicable,
          variant: "outline",
          save: () => decide("doctor_not_applicable"),
        },
      ]}
      answered={
        answered && {
          text: D.saved[answered.decision],
          undo: () => actions.deleteDecisions([rec.id]),
        }
      }
    />
  );
}
