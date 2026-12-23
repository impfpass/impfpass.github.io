import { useId, useLayoutEffect, useRef, useState } from "react";
import { ChevronRight } from "lucide-react";
import { Link } from "wouter";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Button } from "@/components/ui/button";
import type { PracticeAnswer } from "@/core/model";
import { leading, partsOf, type Card } from "@/core/rules/combine";
import { T } from "@/texts";
import { useAppData } from "../data/AppData";
import { usePersonTexts } from "../usePersonTexts";
import type { AnswerItem, DiscussEntry } from "./answeredCards";
import { CardName } from "./CardRow";
import { cardHref } from "./cardText";

/**
 * Karte zu einem Fall, den die App nicht beurteilen kann, mit der Frage an die
 * Praxis. Ist sie beantwortet, steht dort die Bestätigung mit „Rückgängig“.
 */
export function UnclearCard({
  card,
  answered,
  onAnswer,
}: {
  card: Card;
  answered: DiscussEntry["answered"];
  /** Kommt beim Tippen, noch vor dem Speichern. */
  onAnswer: (items: AnswerItem[]) => void;
}) {
  const { actions } = useAppData();
  const P = usePersonTexts();
  const U = P.overview.unclear;
  const [failed, setFailed] = useState(false);
  const [minHeight, setMinHeight] = useState<number>();
  const nameId = useId();
  const cardRef = useRef<HTMLLIElement>(null);
  const confirmationRef = useRef<HTMLParagraphElement>(null);
  // Wo die Karte beim Tippen auf dem Bildschirm stand.
  const tappedAt = useRef<number | null>(null);
  const answer = answered?.answer;

  // Der angetippte Knopf ist jetzt weg, der Fokus fiele auf body. Kam oder ging
  // mit der Antwort etwas über der Karte, etwa der Hinweis auf Erinnerungen,
  // rollt die Seite mit: Sonst läge eine andere Karte unter dem Finger.
  useLayoutEffect(() => {
    const element = cardRef.current;
    if (!element || tappedAt.current === null) return;
    const moved = element.getBoundingClientRect().top - tappedAt.current;
    tappedAt.current = null;
    if (Math.abs(moved) > 1) window.scrollTo(0, window.scrollY + moved);
    (confirmationRef.current ?? element).focus({ preventScroll: true });
  }, [answer]);

  const { reason } = leading(card);
  if (reason.kind !== "discuss" || reason.topic !== "unclear") return null;

  // Jeder Bestandteil hat seine eigene letzte Dosis, die Antwort gilt für alle.
  const items = partsOf(card).flatMap(({ id, reason: r }) =>
    r.kind === "discuss" && r.topic === "unclear" && r.answerFor !== null
      ? [{ recommendationId: id, vaccinationId: r.answerFor }]
      : [],
  );
  const save = (targets: AnswerItem[], value: PracticeAnswer | null) => {
    tappedAt.current = cardRef.current?.getBoundingClientRect().top ?? null;
    setFailed(false);
    actions.answerPractice(targets, value).catch(() => setFailed(true));
  };
  const reply = (value: PracticeAnswer) => {
    // So hoch bleibt die Karte, damit die nächste nicht nachrückt.
    setMinHeight(cardRef.current?.getBoundingClientRect().height);
    onAnswer(items);
    save(items, value);
  };

  return (
    <li
      ref={cardRef}
      tabIndex={-1}
      style={{ minHeight }}
      className="flex flex-col gap-2 rounded-lg border p-4 outline-none"
    >
      <Link
        href={cardHref(card)}
        className="flex min-h-11 items-center gap-3 rounded-md hover:bg-accent"
      >
        <span className="flex min-w-0 flex-1 flex-col">
          <CardName card={card} id={nameId} />
        </span>
        <ChevronRight aria-hidden="true" className="size-5 shrink-0" />
      </Link>
      {answered ? (
        <p
          ref={confirmationRef}
          role="status"
          tabIndex={-1}
          className="font-medium outline-none"
        >
          {U.saved[answered.answer]}
        </p>
      ) : (
        <>
          <p className="font-medium">{U.title}</p>
          <p>{P.rec.detail.reason.unclear(reason.cause)}</p>
        </>
      )}
      {failed && <ErrorAlert>{T.common.saveFailed}</ErrorAlert>}
      {items.length > 0 && (
        <div
          role="group"
          aria-labelledby={nameId}
          className="flex flex-wrap gap-2"
        >
          {answered ? (
            <Button
              variant="outline"
              onClick={() => save(answered.items, null)}
            >
              {U.undo}
            </Button>
          ) : (
            // Beide gleich: Die Antwort gibt die Praxis, die App legt keine nahe.
            <>
              <Button variant="outline" onClick={() => reply("complete")}>
                {U.complete}
              </Button>
              <Button variant="outline" onClick={() => reply("another")}>
                {U.another}
              </Button>
            </>
          )}
        </div>
      )}
    </li>
  );
}
