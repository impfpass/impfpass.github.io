import { ChevronRight } from "lucide-react";
import { Link } from "wouter";
import { cardName, type Card } from "@/core/rules/combine";
import { cardHref, cardParts } from "./cardText";

/**
 * Name einer Karte, bei einer zusammengefassten darunter die Bestandteile.
 * `id` bekommt nur der Name.
 */
export function CardName({ card, id }: { card: Card; id?: string }) {
  const parts = cardParts(card);
  return (
    <>
      <span id={id} className="font-medium hyphens-auto">
        {cardName(card)}
      </span>
      {parts && (
        <span className="text-muted-foreground hyphens-auto">{parts}</span>
      )}
    </>
  );
}

/** Zeile ohne Farbe mit Link auf die Detailseite. */
export function CardRow({ card, text }: { card: Card; text: string }) {
  return (
    <li>
      <Link
        href={cardHref(card)}
        className="flex min-h-14 items-center gap-3 rounded-md px-2 py-2 hover:bg-accent"
      >
        <span className="flex min-w-0 flex-1 flex-col">
          <CardName card={card} />
          <span className="text-muted-foreground">{text}</span>
        </span>
        <ChevronRight aria-hidden="true" className="size-5 shrink-0" />
      </Link>
    </li>
  );
}
