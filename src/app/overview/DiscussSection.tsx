import { useState } from "react";
import type { Card } from "@/core/rules/combine";
import { useAppData } from "../data/AppData";
import { usePersonTexts } from "../usePersonTexts";
import {
  discussionEntries,
  entryKey,
  type AnsweredCard,
} from "./answeredCards";
import { DiscussCard } from "./DiscussCard";
import { UnclearCard } from "./UnclearCard";

/**
 * Karten, die man in der Praxis bespricht. Eine beantwortete bleibt mit
 * „Rückgängig“ stehen (`AnswerCard`). Der Zustand gehört zum Profil und zu
 * diesem Besuch der Übersicht.
 */
export function DiscussSection({ cards }: { cards: Card[] }) {
  const { vaccinations, decisions } = useAppData();
  const P = usePersonTexts();
  const [answeredCards, setAnsweredCards] = useState<AnsweredCard[]>([]);
  const entries = discussionEntries(
    cards,
    answeredCards,
    vaccinations,
    decisions,
  );
  if (entries.length === 0) return null;
  const onAnswer = (answered: AnsweredCard) =>
    setAnsweredCards((all) => [
      ...all.filter((a) => entryKey(a) !== entryKey(answered)),
      answered,
    ]);
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-semibold">{P.overview.discuss.title}</h2>
      <ul className="flex flex-col gap-3">
        {entries.map((entry) =>
          entry.kind === "unclear" ? (
            <UnclearCard key={entryKey(entry)} {...entry} onAnswer={onAnswer} />
          ) : (
            <DiscussCard key={entryKey(entry)} {...entry} onAnswer={onAnswer} />
          ),
        )}
      </ul>
    </section>
  );
}
