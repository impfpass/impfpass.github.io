import type { PracticeAnswer, Vaccination } from "@/core/model";
import { isUnclear, partsOf, type Card } from "@/core/rules/combine";
import { byName } from "./lights";

/** Zu welcher Empfehlung und welcher Dosis eine Antwort gehört. */
export interface AnswerItem {
  recommendationId: string;
  vaccinationId: string;
}

/** Eine unklare Karte, die man in dieser Übersicht beantwortet hat. */
export interface AnsweredCard {
  /** Die Karte, wie sie gefragt hat. */
  card: Card;
  /** Dafür gilt die Antwort. */
  items: AnswerItem[];
}

/** Karte im Bereich zum Besprechen; mit `answered` steht dort die Bestätigung. */
export interface DiscussEntry {
  card: Card;
  answered?: { answer: PracticeAnswer; items: AnswerItem[] };
}

/** Die gespeicherte Antwort; keine, solange sie nicht oder nicht mehr gilt. */
const savedAnswer = (
  { recommendationId, vaccinationId }: AnswerItem,
  vaccinations: Vaccination[],
) =>
  vaccinations.find((v) => v.id === vaccinationId)?.practice?.[
    recommendationId
  ];

/**
 * Die Karten zum Besprechen, dazu die schon beantworteten an ihrer alten
 * Stelle. Fragt die App bei einer Empfehlung nach der Antwort weiter, etwa zu
 * einer anderen Dosis, gilt die Frage.
 */
export function discussEntries(
  cards: Card[],
  answeredCards: AnsweredCard[],
  vaccinations: Vaccination[],
): DiscussEntry[] {
  const asking = new Set(
    cards.filter(isUnclear).flatMap((card) => partsOf(card).map((r) => r.id)),
  );
  // Eine spätere Antwort zu derselben Empfehlung löst die frühere ab.
  const latest = new Map(
    answeredCards.flatMap((a) =>
      partsOf(a.card).map((r) => [r.id, a] as const),
    ),
  );
  const confirmed = answeredCards.flatMap((a): DiscussEntry[] => {
    const { card, items } = a;
    const answer = savedAnswer(items[0], vaccinations);
    const parts = partsOf(card).filter(
      ({ id }) => !asking.has(id) && latest.get(id) === a,
    );
    if (!answer || parts.length === 0) return [];
    return [
      {
        card: card.kind === "combined" ? { ...card, parts } : card,
        answered: { answer, items },
      },
    ];
  });
  // Bei gleichem Namen steht die Bestätigung vor der neuen Karte.
  return [...confirmed, ...cards.map((card) => ({ card }))].sort((a, b) =>
    byName(a.card, b.card),
  );
}
