import { T } from "@/texts";
import { addDays, addMonths, formatDate } from "../dates";
import { sha256Hex } from "../formats/sha256";
import type { ISODate, Vaccination } from "../model";
import { cardName, type Card } from "../rules/combine";
import type {
  Reason,
  Recommendation,
  RecStatus,
  Rulebook,
  SourceRef,
} from "../rules/types";

/**
 * Eine Erinnerung „Termin beim Arzt ausmachen“ (Spec 9.1), gleich für jedes
 * Ziel. `day` ist der berechnete Erinnerungstag, bevor er vorgezogen wird;
 * `null` heißt sofort. Vorgezogen wird erst beim Erzeugen der Übergabe oder
 * des Kalendertermins, damit eine Erinnerung nicht als geändert gilt, nur weil
 * ihr Tag vorbei ist.
 */
export interface Reminder {
  ref: string;
  /** Zu wem die Erinnerung gehört; geht nicht in den Hash ein. */
  personId: string;
  day: ISODate | null;
  title: string;
  description: string;
  checklist: string[];
}

/**
 * Die Texte einer Erinnerung. Jedes Ziel bringt seine eigenen mit; die `ref`
 * hängt nicht an ihnen.
 */
export interface ReminderTexts {
  items: {
    title: (person: string, name: string, detail: string) => string;
    dose: (n: number) => string;
    booster: string;
    season: (label: string) => string;
    dueFrom: (date: string) => string;
    dueFromAge: (date: string, age: number) => string;
    dueNow: string;
    earliest: (date: string) => string;
    latest: (date: string) => string;
    seasonYearly: (label: string) => string;
    seasonEarliest: (date: string) => string;
    appointmentTitle: (person: string, doctor: boolean, date: string) => string;
    appointmentDue: (date: string) => string;
    appointmentLine: (
      name: string,
      dose: number | null,
      latest: string | null,
    ) => string;
    /** Letzte Zeile, wenn das Ziel spätere Änderungen an der Liste nicht übernimmt. */
    appointmentNote?: string;
    combinationTitle: (person: string, name: string, detail: string) => string;
    source: (edition: string) => string;
    checklist: readonly string[];
  };
  questions: {
    title: (person: string) => string;
    description: (person: string) => string;
    earlier: (name: string) => string;
    illness: (name: string) => string;
    serology: (name: string) => string;
    unclear: (name: string) => string;
    lateStart: (name: string) => string;
    unclearDescription: string;
    answer: string;
  };
}

export interface RemindersInput {
  personId: string;
  personName: string;
  recommendations: Recommendation[];
  leadMonths: number;
  seasonDay: string;
  rulebook: Rulebook;
  /** Nur bei Profilen unter 18. `vaccinations` sind alle dieses Profils. */
  child?: { birthDate: ISODate; today: ISODate; vaccinations: Vaccination[] };
}

/** Status, die eine Erinnerung ergeben, sofern es einen nächsten Termin gibt. */
export const ACTIVE: RecStatus[] = [
  "protected",
  "soon",
  "due",
  "overdue",
  "future",
];
/**
 * Auffrischungen; `booster_age` und `booster_range` gibt es nur bei Kindern,
 * `polio_booster` nur ab 18.
 */
const BOOSTERS: Reason["kind"][] = [
  "booster",
  "booster_age",
  "booster_range",
  "polio_booster",
];
/** Folgedosen und späte Saisontermine: 4 Wochen vorher (Spec 9.1). */
export const EARLY_DAYS = 28;

export const date = (d: ISODate) => formatDate(d, "day");
export const nameOf = (id: string) => T.rec.names[id] ?? id;
export const cardOf = (rec: Recommendation): Card => ({ kind: "single", rec });
export const byCardName = (a: Card, b: Card) =>
  cardName(a).localeCompare(cardName(b), "de");

/**
 * Die Bildung der ref darf sich nie ändern, sonst entstehen in der GTD-App
 * doppelte Aktionen und im Kalender doppelte Termine (`CLAUDE.md`). Die
 * zufällige Personen-Kennung macht sie undurchsichtig.
 */
export function refOf(
  personId: string,
  key: (string | number | null)[],
): string {
  return `ip-${sha256Hex(JSON.stringify([personId, ...key])).slice(0, 16)}`;
}

export function ageOf(r: Recommendation): number | null {
  if (r.reason.kind === "age") return r.reason.age;
  if (r.reason.kind === "discuss") return r.reason.normalAge;
  return null;
}

export function single(
  personId: string,
  personName: string,
  r: Recommendation,
  source: SourceRef,
  leadMonths: number,
  I: ReminderTexts["items"],
): Reminder | null {
  const dose = r.dose?.number ?? null;
  const detail =
    dose !== null
      ? I.dose(dose)
      : BOOSTERS.includes(r.reason.kind)
        ? I.booster
        : "";
  let day: ISODate | null;
  let start: string;
  if (r.timing === "follow_up" && r.dueDate) {
    day = addDays(r.dueDate, -EARLY_DAYS);
    start = I.earliest(date(r.dueDate));
  } else if (r.dueDate) {
    day = addMonths(r.dueDate, -leadMonths);
    const age = ageOf(r);
    start =
      age !== null
        ? I.dueFromAge(date(r.dueDate), age)
        : I.dueFrom(date(r.dueDate));
  } else if (r.status === "due" || r.status === "overdue") {
    day = null;
    start = I.dueNow;
  } else {
    return null;
  }
  const latest = r.latestDate ? I.latest(date(r.latestDate)) : "";
  return {
    ref: refOf(personId, [r.id, dose, r.dueDate]),
    personId,
    day,
    title: I.title(personName, nameOf(r.id), detail),
    description: start + latest + I.source(source.edition),
    checklist: [...I.checklist],
  };
}
