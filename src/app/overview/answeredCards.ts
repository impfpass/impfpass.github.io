import type { Decision, PracticeAnswer, Vaccination } from "@/core/model";
import { isUnclear, leading, partsOf, type Card } from "@/core/rules/combine";
import { cardKey } from "./cardText";
import { byName } from "./lights";

/** Zu welcher Empfehlung und welcher Dosis eine Antwort gehört. */
export interface AnswerItem {
  recommendationId: string;
  vaccinationId: string;
}

/** Was die Praxis zu einer Impfung gesagt hat, die nur sie empfehlen kann. */
export type DoctorDecision = Extract<
  Decision["kind"],
  "doctor_recommends" | "doctor_not_applicable"
>;

/** Eine Karte, die man in dieser Übersicht beantwortet hat, wie sie gefragt hat. */
export type AnsweredCard =
  | {
      kind: "unclear";
      card: Card;
      /** Dafür gilt die Antwort. */
      items: AnswerItem[];
    }
  | { kind: "discuss"; card: Card };

/** Ein unklarer Fall; mit `answered` steht dort die Bestätigung. */
export interface UnclearEntry {
  kind: "unclear";
  card: Card;
  answered?: { answer: PracticeAnswer; items: AnswerItem[] };
}

/** Eine Impfung zum Besprechen; mit `answered` steht dort die Bestätigung. */
export interface DiscussEntry {
  kind: "discuss";
  card: Card;
  answered?: { decision: DoctorDecision };
}

type Entry = UnclearEntry | DiscussEntry;

/**
 * Schlüssel einer Karte. Dieselbe Empfehlung kann als unklarer Fall beantwortet
 * sein und danach zum Besprechen fragen, das sind zwei.
 */
export const entryKey = ({ kind, card }: Pick<Entry, "kind" | "card">) =>
  `${kind}-${cardKey(card)}`;

/** Die gespeicherte Antwort; keine, solange sie nicht oder nicht mehr gilt. */
const savedAnswer = (
  { recommendationId, vaccinationId }: AnswerItem,
  vaccinations: Vaccination[],
) =>
  vaccinations.find((v) => v.id === vaccinationId)?.practice?.[
    recommendationId
  ];

function savedDecision(
  card: Card,
  decisions: Decision[],
): DoctorDecision | undefined {
  const { id } = leading(card);
  const kind = decisions.find((d) => d.recommendationId === id)?.kind;
  return kind === "doctor_recommends" || kind === "doctor_not_applicable"
    ? kind
    : undefined;
}

/**
 * Die Karten zum Besprechen, dazu die schon beantworteten an ihrer alten
 * Stelle. Fragt die App bei einer Empfehlung nach der Antwort weiter, etwa zu
 * einer anderen Dosis, gilt die Frage.
 */
export function discussionEntries(
  cards: Card[],
  answeredCards: AnsweredCard[],
  vaccinations: Vaccination[],
  decisions: Decision[],
): Entry[] {
  const open = cards.map((card): Entry => ({
    kind: isUnclear(card) ? "unclear" : "discuss",
    card,
  }));
  const topics = ({ kind, card }: Pick<Entry, "kind" | "card">) =>
    partsOf(card).map(({ id }) => `${kind}-${id}`);
  const asking = new Set(open.flatMap(topics));
  // Eine spätere Antwort zu derselben Empfehlung löst die frühere ab.
  const latest = new Map(
    answeredCards.flatMap((a) => topics(a).map((topic) => [topic, a] as const)),
  );
  const confirmed = answeredCards.flatMap((a): Entry[] => {
    const { kind, card } = a;
    const parts = partsOf(card).filter(({ id }) => {
      const topic = `${kind}-${id}`;
      return !asking.has(topic) && latest.get(topic) === a;
    });
    if (parts.length === 0) return [];
    if (kind === "discuss") {
      const decision = savedDecision(card, decisions);
      return decision ? [{ kind, card, answered: { decision } }] : [];
    }
    const answer = savedAnswer(a.items[0], vaccinations);
    if (!answer) return [];
    return [
      {
        kind,
        card: card.kind === "combined" ? { ...card, parts } : card,
        answered: { answer, items: a.items },
      },
    ];
  });
  // Bei gleichem Namen steht die Bestätigung vor der neuen Karte.
  return [...confirmed, ...open].sort((a, b) => byName(a.card, b.card));
}
