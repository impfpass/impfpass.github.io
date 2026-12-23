import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { leading, type Card } from "@/core/rules/combine";
import { enteredDoses } from "@/core/rules/enteredDoses";
import type { Recommendation } from "@/core/rules/types";
import type { PersonTexts } from "@/texts";
import { noteExpiredOpen, wasExpiredOpen } from "../historyEntry";
import { usePersonTexts } from "../usePersonTexts";
import { CardRow } from "./CardRow";
import { cardKey } from "./cardText";

function reasonText(rec: Recommendation, P: PersonTexts): string {
  const { reason, notes = [] } = rec;
  if (reason.kind !== "expired") return "";
  const D = P.rec.detail;
  const text = D.reason.expired(reason.cause, enteredDoses(rec));
  // Bei chronischer Erkrankung gehört der Satz bei Hib zum Grund.
  return notes.some((note) => note.kind === "spleen")
    ? `${text} ${D.notes.spleen}`
    : text;
}

/**
 * „Nicht mehr vorgesehen“; das gibt es nur in Profilen unter 18. Zugeklappt,
 * außer man kommt im Verlauf zurück und hatte es aufgeklappt.
 */
export function ExpiredSection({
  cards,
  personId,
}: {
  cards: Card[];
  personId: string;
}) {
  const P = usePersonTexts();
  const [wasOpen] = useState(() => wasExpiredOpen(personId));
  return (
    <section>
      <details
        className="group"
        open={wasOpen}
        onToggle={(e) =>
          noteExpiredOpen(e.currentTarget.open ? personId : null)
        }
      >
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-md hover:bg-accent [&::-webkit-details-marker]:hidden">
          <ChevronRight
            aria-hidden="true"
            className="size-5 shrink-0 group-open:rotate-90"
          />
          <h2 className="min-w-0 text-xl font-semibold">
            {P.overview.expiredTitle(cards.length)}
          </h2>
        </summary>
        <ul className="flex flex-col divide-y pt-2">
          {cards.map((card) => (
            <CardRow
              key={cardKey(card)}
              card={card}
              text={reasonText(leading(card), P)}
            />
          ))}
        </ul>
      </details>
    </section>
  );
}
