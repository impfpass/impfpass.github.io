import { useState } from "react";
import { isUnclear, leading, type Card } from "@/core/rules/combine";
import { useAppData } from "../data/AppData";
import { usePersonTexts } from "../usePersonTexts";
import { discussEntries, type AnsweredCard } from "./answeredCards";
import { cardKey } from "./cardText";
import { DiscussCard } from "./DiscussCard";
import { UnclearCard } from "./UnclearCard";

/**
 * Karten, die man in der Praxis bespricht. Eine beantwortete unklare Karte
 * bleibt mit „Rückgängig“ stehen, sonst rückte die nächste unter den Finger und
 * ein zweites Tippen beantwortete sie. Der Zustand gehört zum Profil und zu
 * diesem Besuch der Übersicht.
 */
export function DiscussSection({ cards }: { cards: Card[] }) {
  const { vaccinations } = useAppData();
  const P = usePersonTexts();
  const [answeredCards, setAnsweredCards] = useState<AnsweredCard[]>([]);
  const entries = discussEntries(cards, answeredCards, vaccinations);
  if (entries.length === 0) return null;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-semibold">{P.overview.discuss.title}</h2>
      <ul className="flex flex-col gap-3">
        {entries.map(({ card, answered }) => {
          const key = cardKey(card);
          return isUnclear(card) ? (
            <UnclearCard
              key={key}
              card={card}
              answered={answered}
              onAnswer={(items) =>
                setAnsweredCards((all) => [
                  ...all.filter((a) => cardKey(a.card) !== key),
                  { card, items },
                ])
              }
            />
          ) : (
            // Dieselbe Empfehlung kann darüber noch als beantwortet stehen.
            <DiscussCard key={`discuss-${key}`} rec={leading(card)} />
          );
        })}
      </ul>
    </section>
  );
}
