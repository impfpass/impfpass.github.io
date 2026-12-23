import { addDays } from "../dates";
import type { ISODate } from "../model";
import { rulesFor } from "../rules/audience";
import { cardName, isUnclear, leading, toCards } from "../rules/combine";
import { seasonLabel } from "../rules/season";
import type { Recommendation, SourceRef } from "../rules/types";
import { bundled } from "./child";
import {
  ACTIVE,
  ageOf,
  byCardName,
  cardOf,
  date,
  EARLY_DAYS,
  nameOf,
  refOf,
  single,
  type Reminder,
  type RemindersInput,
  type ReminderTexts,
} from "./common";

export type { Reminder, RemindersInput, ReminderTexts };

const SEASONS = 3;

/** Saison, in die ein Datum fällt; zwischen April und Saison-Tag die kommende. */
function firstSeason(due: ISODate, seasonDay: string): number {
  const year = Number(due.slice(0, 4));
  if (due >= `${year}-${seasonDay}` || due > `${year}-03-31`) return year;
  return year - 1;
}

function seasons(
  personId: string,
  personName: string,
  r: Recommendation,
  source: SourceRef,
  seasonDay: string,
  I: ReminderTexts["items"],
): Reminder[] {
  const due = r.dueDate;
  if (!due) return [];
  const first = firstSeason(due, seasonDay);
  return Array.from({ length: SEASONS }, (_, k) => {
    const year = first + k;
    const label = seasonLabel(year);
    const start: ISODate = `${year}-${seasonDay}`;
    const late = k === 0 && due > start;
    const early = addDays(due, -EARLY_DAYS);
    return {
      ref: refOf(personId, [r.id, null, label]),
      personId,
      day: late && early > start ? early : start,
      title: I.title(personName, nameOf(r.id), I.season(label)),
      description:
        I.seasonYearly(label) +
        (late ? I.seasonEarliest(date(due)) : "") +
        I.source(source.edition),
      checklist: [...I.checklist],
    };
  });
}

/** Rotaviren: Für die 1. Dosis ist es vielleicht schon zu spät. */
const isLateStart = ({ reason }: Recommendation): boolean =>
  reason.kind === "discuss" &&
  reason.topic === "unclear" &&
  reason.cause.kind === "rotavirus_start";

/** Sammelaktion; die ref hängt an der Menge der Fragen (Plan 4, Entscheidung 6). */
function questions(
  { personId, personName, recommendations, child }: RemindersInput,
  open: Recommendation[],
  Q: ReminderTexts["questions"],
): Reminder {
  const ids = open.map((r) => r.id as string).sort();
  // Was die App bei einem Kind nicht beurteilen kann, ist je Karte eine Frage.
  const cards = child
    ? toCards(recommendations, child.birthDate, child.today).filter(
        (card) => leading(card).status === "discuss",
      )
    : open.map(cardOf);
  const unclear = child ? cards.filter(isUnclear) : [];
  const asked = [...cards].sort(byCardName).map((card) => {
    const r = leading(card);
    const name = cardName(card);
    if (unclear.includes(card))
      return isLateStart(r) ? Q.lateStart(name) : Q.unclear(name);
    if (r.reason.kind === "discuss" && r.reason.topic === "serology")
      return Q.serology(name);
    return ageOf(r) !== null ? Q.earlier(name) : Q.illness(name);
  });
  return {
    ref: refOf(personId, ["doctor-questions", ids.join(",")]),
    personId,
    day: null,
    title: Q.title(personName),
    description: [
      ...(unclear.length < cards.length ? [Q.description(personName)] : []),
      ...(unclear.length > 0 ? [Q.unclearDescription] : []),
    ].join(" "),
    checklist: [...asked, Q.answer],
  };
}

/**
 * Alle bekannten Erinnerungen einer Person, sofort zuerst, dann nach Tag.
 * Der Name steht im Titel, bei den Arztfragen auch in der Beschreibung; die
 * ref hängt nicht an ihm.
 */
export function remindersFor(
  input: RemindersInput,
  texts: ReminderTexts,
): Reminder[] {
  const {
    personId,
    personName,
    recommendations,
    leadMonths,
    seasonDay,
    rulebook,
    child,
  } = input;
  const joint = child ? bundled(input, child, texts.items) : null;
  const rules = child
    ? rulesFor(rulebook, child.birthDate, child.today)
    : rulebook.rules;
  const result: Reminder[] = joint ? [...joint.reminders] : [];
  for (const r of recommendations) {
    if (joint?.covered.has(r)) continue;
    const byAge =
      r.status === "discuss" && ageOf(r) !== null && r.dueDate !== null;
    if (!ACTIVE.includes(r.status) && !byAge) continue;
    // Bei offener Karte trägt die Empfehlung die Fundstelle der Karte; die
    // Erinnerung nach Alter nennt die der Regel nach Alter, damit das
    // Umschalten der Grunderkrankung sie nicht ändert.
    const source = byAge
      ? (rules.find((rule) => rule.id === r.id)?.source ?? r.source)
      : r.source;
    if (r.timing === "season")
      result.push(
        ...seasons(personId, personName, r, source, seasonDay, texts.items),
      );
    else {
      const one = single(
        personId,
        personName,
        r,
        source,
        leadMonths,
        texts.items,
      );
      if (one) result.push(one);
      // Die 2. Grippedosis in der ersten Saison; die nächsten Saisons bleiben.
      if (child && r.seasonFrom)
        result.push(
          ...seasons(
            personId,
            personName,
            { ...r, dueDate: r.seasonFrom },
            source,
            seasonDay,
            texts.items,
          ),
        );
    }
  }
  const open = recommendations.filter((r) => r.status === "discuss");
  if (open.length > 0) result.push(questions(input, open, texts.questions));
  return result.sort((a, b) => {
    if (a.day !== b.day) {
      if (a.day === null) return -1;
      if (b.day === null) return 1;
      return a.day < b.day ? -1 : 1;
    }
    return a.ref < b.ref ? -1 : a.ref > b.ref ? 1 : 0;
  });
}
