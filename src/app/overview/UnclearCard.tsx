import { useId } from "react";
import { ChevronRight } from "lucide-react";
import { Link } from "wouter";
import { formatDate } from "@/core/dates";
import type { PracticeAnswer } from "@/core/model";
import { leading, partsOf } from "@/core/rules/combine";
import { useAppData } from "../data/AppData";
import { vaccinationName } from "../format";
import { perPart } from "../recommendation/perPart";
import { usePersonTexts } from "../usePersonTexts";
import { AnswerCard } from "./AnswerCard";
import type { AnsweredCard, UnclearEntry } from "./answeredCards";
import { CardName } from "./CardRow";
import { cardHref } from "./cardText";

/**
 * Karte zu einem Fall, den die App nicht beurteilen kann, mit der Frage an die
 * Praxis. Sie nennt die Dosis, damit man merkt, wenn sie nach der Antwort gleich
 * nach einer anderen fragt.
 */
export function UnclearCard({
  card,
  answered,
  onAnswer,
}: UnclearEntry & {
  /** Kommt beim Tippen, noch vor dem Speichern. */
  onAnswer: (answered: AnsweredCard) => void;
}) {
  const { vaccinations, actions } = useAppData();
  const P = usePersonTexts();
  const U = P.overview.unclear;
  const nameId = useId();

  const { reason } = leading(card);
  if (reason.kind !== "discuss" || reason.topic !== "unclear") return null;

  // Jeder Bestandteil hat seine eigene letzte Dosis, die Antwort gilt für alle.
  const items = partsOf(card).flatMap(({ id, reason: r }) =>
    r.kind === "discuss" && r.topic === "unclear" && r.answerFor !== null
      ? [{ recommendationId: id, vaccinationId: r.answerFor }]
      : [],
  );
  const doses = perPart(
    partsOf(card),
    ({ id }) =>
      vaccinations.filter((v) =>
        items.some(
          (i) => i.recommendationId === id && i.vaccinationId === v.id,
        ),
      ),
    (v) => v.id,
  );
  // Beide gleich: Die Antwort gibt die Praxis, die App legt keine nahe.
  const choice = (value: PracticeAnswer) => ({
    label: U[value],
    variant: "outline" as const,
    save: () => {
      onAnswer({ kind: "unclear", card, items });
      return actions.answerPractice(items, value);
    },
  });

  return (
    <AnswerCard
      nameId={nameId}
      name={
        <Link
          href={cardHref(card)}
          className="flex min-h-11 items-center gap-3 rounded-md hover:bg-accent"
        >
          <span className="flex min-w-0 flex-1 flex-col">
            <CardName card={card} id={nameId} />
          </span>
          <ChevronRight aria-hidden="true" className="size-5 shrink-0" />
        </Link>
      }
      question={
        <>
          <p className="font-medium">{U.title}</p>
          <p>{P.rec.detail.reason.unclear(reason.cause)}</p>
          {doses.map(({ key, item, prefix }) => (
            <p key={key}>
              {U.about(
                prefix,
                `${vaccinationName(item)}, ${formatDate(item.date, item.datePrecision)}`,
              )}
            </p>
          ))}
        </>
      }
      questionKey={doses.map((dose) => dose.key).join()}
      choices={items.length > 0 ? [choice("complete"), choice("another")] : []}
      answered={
        answered && {
          text: U.saved[answered.answer],
          undo: () => actions.answerPractice(answered.items, null),
        }
      }
    />
  );
}
