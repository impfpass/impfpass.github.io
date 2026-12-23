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
import { holdPlace } from "./holdPlace";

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
  const nameId = useId();
  const cardRef = useRef<HTMLLIElement>(null);
  const answersRef = useRef<HTMLDivElement>(null);
  const confirmationRef = useRef<HTMLParagraphElement>(null);
  // Wo die Knöpfe zur Antwort beim Tippen auf dem Bildschirm standen.
  const tappedAt = useRef<number | null>(null);
  const answer = answered?.answer;

  // Mit der Antwort kommt oder geht auch etwas über und unter der Karte, etwa
  // der Hinweis auf Erinnerungen. Die Karte bleibt trotzdem unter dem Finger,
  // sonst träfe ein zweites Tippen eine andere. Der angetippte Knopf ist jetzt
  // weg, der Fokus fiele auf body.
  useLayoutEffect(() => {
    const element = cardRef.current;
    if (!element || !answersRef.current || tappedAt.current === null) return;
    holdPlace(element, answersRef.current, tappedAt.current);
    tappedAt.current = null;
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
    tappedAt.current = answersRef.current?.getBoundingClientRect().top ?? null;
    setFailed(false);
    actions.answerPractice(targets, value).catch(() => setFailed(true));
  };
  const reply = (value: PracticeAnswer) => {
    onAnswer(items);
    save(items, value);
  };
  // Beantwortet halten Frage und Knöpfe unsichtbar ihren Platz: So rückt nichts
  // nach, auch wenn sich die Breite ändert, und unter dem Finger ist es leer.
  const question = { visibility: answered ? "hidden" : undefined } as const;
  const error = failed && <ErrorAlert>{T.common.saveFailed}</ErrorAlert>;

  return (
    <li
      ref={cardRef}
      tabIndex={-1}
      className="flex flex-col gap-2 rounded-lg border p-4 outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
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
      <div className="grid *:col-start-1 *:row-start-1">
        <div style={question} className="flex flex-col gap-2">
          <p className="font-medium">{U.title}</p>
          <p>{P.rec.detail.reason.unclear(reason.cause)}</p>
        </div>
        {answered && (
          // Unten, dicht über den alten Knöpfen und damit beim Finger.
          <div
            role="group"
            aria-labelledby={nameId}
            className="relative flex flex-col items-start gap-2 self-end"
          >
            <p
              ref={confirmationRef}
              role="status"
              tabIndex={-1}
              className="font-medium outline-none"
            >
              {U.saved[answered.answer]}
            </p>
            <Button
              variant="outline"
              onClick={() => save(answered.items, null)}
            >
              {U.undo}
            </Button>
            {/* Auf der leeren Fläche der alten Knöpfe, damit nichts rückt. */}
            {error && (
              <div className="absolute inset-x-0 top-full pt-2">{error}</div>
            )}
          </div>
        )}
      </div>
      {items.length > 0 && (
        // Beide gleich: Die Antwort gibt die Praxis, die App legt keine nahe.
        <div
          ref={answersRef}
          style={question}
          role="group"
          aria-labelledby={nameId}
          className="flex flex-wrap gap-2"
        >
          {/* transition-all hielte die Knöpfe nach der Antwort noch kurz sichtbar. */}
          <Button
            variant="outline"
            className="transition-colors"
            onClick={() => reply("complete")}
          >
            {U.complete}
          </Button>
          <Button
            variant="outline"
            className="transition-colors"
            onClick={() => reply("another")}
          >
            {U.another}
          </Button>
        </div>
      )}
      {/* Ganz unten, damit die Meldung die Knöpfe nicht unter dem Finger verschiebt. */}
      {!answered && error}
    </li>
  );
}
