import { T } from "@/texts";
import { addDays, addMonths, addYears, formatDate } from "../dates";
import { sha256Hex } from "../formats/sha256";
import type { ISODate } from "../model";
import { audienceOf, rulesFor } from "../rules/audience";
import { beforeSecondBirthday } from "../rules/child/status";
import {
  cardName,
  combine,
  COMBINED_UNTIL_AGE,
  isUnclear,
  leading,
  partsOf,
  toCards,
  type Card,
} from "../rules/combine";
import { seasonLabel } from "../rules/season";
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
  /** Nur bei Profilen unter 18. */
  child?: { birthDate: ISODate; today: ISODate };
}

/** Status, die eine Erinnerung ergeben, sofern es einen nächsten Termin gibt. */
const ACTIVE: RecStatus[] = ["protected", "soon", "due", "overdue", "future"];
const SEASONS = 3;
/** Auffrischungen; `booster_age` und `booster_range` gibt es nur bei Kindern. */
const BOOSTERS: Reason["kind"][] = ["booster", "booster_age", "booster_range"];
/** Folgedosen und späte Saisontermine: 4 Wochen vorher (Spec 9.1). */
const EARLY_DAYS = 28;
/** So weit liegen die Termine höchstens auseinander, die ein Arzttermin abdeckt. */
const APPOINTMENT_DAYS = 28;

const date = (d: ISODate) => formatDate(d, "day");
const nameOf = (id: string) => T.rec.names[id] ?? id;
const cardOf = (rec: Recommendation): Card => ({ kind: "single", rec });
const byCardName = (a: Card, b: Card) =>
  cardName(a).localeCompare(cardName(b), "de");

/**
 * Die Bildung der ref darf sich nie ändern, sonst entstehen in der GTD-App
 * doppelte Aktionen und im Kalender doppelte Termine (`CLAUDE.md`). Die
 * zufällige Personen-Kennung macht sie undurchsichtig.
 */
function refOf(personId: string, key: (string | number | null)[]): string {
  return `ip-${sha256Hex(JSON.stringify([personId, ...key])).slice(0, 16)}`;
}

/** Saison, in die ein Datum fällt; zwischen April und Saison-Tag die kommende. */
function firstSeason(due: ISODate, seasonDay: string): number {
  const year = Number(due.slice(0, 4));
  if (due >= `${year}-${seasonDay}` || due > `${year}-03-31`) return year;
  return year - 1;
}

function ageOf(r: Recommendation): number | null {
  if (r.reason.kind === "age") return r.reason.age;
  if (r.reason.kind === "discuss") return r.reason.normalAge;
  return null;
}

function single(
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

type Child = NonNullable<RemindersInput["child"]>;
type Dated = Recommendation & { dueDate: ISODate };

/**
 * Passt noch eine Impfung, die an diesem Tag fällig wird, zu diesem Arzttermin?
 * Er rückt damit auf den Tag, und der muss für alle anderen gehen: nicht nach
 * dem spätesten Termin und nicht erst, wenn sie überfällig sind. Liegt er schon
 * auf dem Tag, passt sie immer, denn zwei Termine an einem Tag hätten dieselbe
 * Kennung.
 */
const fits = (group: Dated[], day: ISODate): boolean =>
  day === group[group.length - 1].dueDate ||
  (day <= addDays(group[0].dueDate, APPOINTMENT_DAYS) &&
    group.every(
      ({ latestDate, overdueFrom }) =>
        (!latestDate || day <= latestDate) &&
        (!overdueFrom || day < overdueFrom),
    ));

/**
 * Nächste Dosen, die vor dem 2. Geburtstag fällig werden oder wurden, je
 * Arzttermin eine Gruppe. Jährliche Impfungen bleiben eigene Erinnerungen.
 *
 * Die Einteilung hängt nur an den Terminen, sonst gäbe es täglich neue
 * Erinnerungen. Der heutige Tag wirkt nur mittelbar: Was abläuft oder unklar
 * wird, verlässt seine Gruppe. Verschiebt sich dadurch ihr Termin, gibt es für
 * das, was noch fehlt, einmal eine neue Erinnerung.
 */
function appointments(recs: Recommendation[], birthDate: ISODate): Dated[][] {
  const together = (r: Recommendation): r is Dated =>
    ACTIVE.includes(r.status) &&
    r.timing !== "season" &&
    r.seasonFrom === undefined &&
    r.dueDate !== null &&
    beforeSecondBirthday(r.dueDate, birthDate);
  const byDueDate = recs
    .filter(together)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const groups: Dated[][] = [];
  for (const r of byDueDate) {
    const group = groups.at(-1);
    if (group && fits(group, r.dueDate)) group.push(r);
    else groups.push([r]);
  }
  return groups;
}

/** Eine Erinnerung für alles, was bei einem Arzttermin fällig ist. */
function appointment(
  input: RemindersInput,
  child: Child,
  group: Dated[],
  I: ReminderTexts["items"],
): Reminder {
  const { personId, personName, recommendations } = input;
  const due = group[group.length - 1].dueDate;
  const own = new Set<Recommendation>(group);
  const inGroup = (r: Recommendation) => own.has(r);
  const lines = toCards(recommendations, child.birthDate, child.today)
    .flatMap((card) =>
      partsOf(card).every(inGroup)
        ? card
        : partsOf(card).filter(inGroup).map(cardOf),
    )
    .sort(byCardName)
    .map((card) => {
      const { dose, latestDate } = leading(card);
      return I.appointmentLine(
        cardName(card),
        dose?.number ?? null,
        latestDate && date(latestDate),
      );
    });
  const doctor = audienceOf(child.birthDate, child.today) === "doctor";
  return {
    ref: refOf(personId, ["appointment", due]),
    personId,
    day: addDays(due, -EARLY_DAYS),
    title: I.appointmentTitle(personName, doctor, date(due)),
    description: [
      I.appointmentDue(date(due)),
      ...lines,
      ...(I.appointmentNote ? [I.appointmentNote] : []),
    ].join("\n"),
    checklist: [...I.checklist],
  };
}

/**
 * Die offene Dosis der Sechsfach- oder Kombinationsimpfung, die ab dem 2. und
 * vor dem 5. Geburtstag fällig wird. Es zählt der Termin, nicht das Alter des
 * Kindes, sonst bekäme die Erinnerung am 5. Geburtstag eine neue Kennung. Sind
 * die Bestandteile geschützt, hat jeder seinen eigenen nächsten Termin.
 */
function combinedDose(
  { personId, personName, recommendations, leadMonths }: RemindersInput,
  { birthDate }: Child,
  I: ReminderTexts["items"],
): { parts: Recommendation[]; reminder: Reminder } | null {
  const card = combine(recommendations).find((c) => c.kind === "combined");
  if (!card) return null;
  const r = leading(card);
  if (
    !ACTIVE.includes(r.status) ||
    r.status === "protected" ||
    !r.dose ||
    !r.dueDate ||
    beforeSecondBirthday(r.dueDate, birthDate) ||
    r.dueDate >= addYears(birthDate, COMBINED_UNTIL_AGE)
  )
    return null;
  const { number } = r.dose;
  const one = single(personId, personName, r, r.source, leadMonths, I);
  return (
    one && {
      parts: card.parts,
      reminder: {
        ...one,
        ref: refOf(personId, ["combination", number, r.dueDate]),
        title: I.combinationTitle(personName, cardName(card), I.dose(number)),
      },
    }
  );
}

/**
 * Die Erinnerungen eines Kindes, die mehrere Empfehlungen zusammenfassen, und
 * die Empfehlungen, die damit erledigt sind.
 */
function bundled(
  input: RemindersInput,
  child: Child,
  I: ReminderTexts["items"],
): { reminders: Reminder[]; covered: Set<Recommendation> } {
  const groups = appointments(input.recommendations, child.birthDate);
  const combined = combinedDose(input, child, I);
  return {
    reminders: [
      ...groups.map((group) => appointment(input, child, group, I)),
      ...(combined ? [combined.reminder] : []),
    ],
    covered: new Set([...groups.flat(), ...(combined?.parts ?? [])]),
  };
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
