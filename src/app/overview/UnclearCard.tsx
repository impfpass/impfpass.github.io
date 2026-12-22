import { useId, useState } from "react";
import { ChevronRight } from "lucide-react";
import { Link } from "wouter";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Button } from "@/components/ui/button";
import type { PracticeAnswer } from "@/core/model";
import { leading, partsOf, type Card } from "@/core/rules/combine";
import { T } from "@/texts";
import { useAppData } from "../data/AppData";
import { usePersonTexts } from "../usePersonTexts";
import { CardName } from "./CardRow";
import { cardHref } from "./cardText";

/** Karte zu einem Fall, den die App nicht beurteilen kann, mit der Frage an die Praxis. */
export function UnclearCard({ card }: { card: Card }) {
  const { actions } = useAppData();
  const P = usePersonTexts();
  const U = P.overview.unclear;
  const [failed, setFailed] = useState(false);
  const nameId = useId();
  const { reason } = leading(card);
  if (reason.kind !== "discuss" || reason.topic !== "unclear") return null;

  // Jeder Bestandteil hat seine eigene letzte Dosis, die Antwort gilt für alle.
  const items = partsOf(card).flatMap(({ id, reason: r }) =>
    r.kind === "discuss" && r.topic === "unclear" && r.answerFor !== null
      ? [{ recommendationId: id, vaccinationId: r.answerFor }]
      : [],
  );
  const answer = (value: PracticeAnswer) => {
    setFailed(false);
    actions.answerPractice(items, value).catch(() => setFailed(true));
  };

  return (
    <li className="flex flex-col gap-2 rounded-lg border p-4">
      <Link
        href={cardHref(card)}
        className="flex min-h-11 items-center gap-3 rounded-md hover:bg-accent"
      >
        <span className="flex min-w-0 flex-1 flex-col">
          <CardName card={card} id={nameId} />
        </span>
        <ChevronRight aria-hidden="true" className="size-5 shrink-0" />
      </Link>
      <p className="font-medium">{U.title}</p>
      <p>{P.rec.detail.reason.unclear(reason.cause)}</p>
      {failed && <ErrorAlert>{T.common.saveFailed}</ErrorAlert>}
      {items.length > 0 && (
        // Beide gleich: Die Antwort gibt die Praxis, die App legt keine nahe.
        <div
          role="group"
          aria-labelledby={nameId}
          className="flex flex-wrap gap-2"
        >
          <Button variant="outline" onClick={() => answer("complete")}>
            {U.complete}
          </Button>
          <Button variant="outline" onClick={() => answer("another")}>
            {U.another}
          </Button>
        </div>
      )}
    </li>
  );
}
