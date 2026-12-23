import { addDays, addYears } from "../dates";
import type { ISODate } from "../model";
import { audienceOf } from "../rules/audience";
import { beforeSecondBirthday } from "../rules/child/status";
import {
  cardName,
  combine,
  COMBINED_UNTIL_AGE,
  leading,
  partsOf,
  toCards,
} from "../rules/combine";
import type { Recommendation, RecommendationId } from "../rules/types";
import {
  ACTIVE,
  byCardName,
  cardOf,
  date,
  EARLY_DAYS,
  refOf,
  single,
  type Reminder,
  type RemindersInput,
  type ReminderTexts,
} from "./common";

/** So weit liegen die Termine höchstens auseinander, die ein Arzttermin abdeckt. */
const APPOINTMENT_DAYS = 28;

/**
 * Diese Empfehlungen stehen nie in einer gemeinsamen Erinnerung: jährliche und
 * solche, die erst ab 9 oder 12 Jahren gelten.
 */
const NEVER_JOINT: readonly RecommendationId[] = [
  "influenza",
  "covid19",
  "hpv",
  "meningococcal_acwy",
];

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

/**
 * Der Tag der ersten Impfung seit `from`, null ohne eine. `from` ist der
 * früheste Termin von dem, was noch aussteht: An diesem Impftag war etwas davon
 * schon möglich, das Kind hat also nur einen Teil bekommen. Mit dem Tag in der
 * Kennung ist der Rest eine neue Erinnerung, auch bei gleichem Termin. Sonst
 * fehlte er im GTD, wenn die Aktion dort abgehakt ist.
 *
 * Gespeichert ist der früheste mögliche Tag. Ein Eintrag nur mit Monat oder
 * Jahr zählt deshalb erst, wenn sein ganzer Zeitraum nicht vor `from` liegt.
 *
 * Bewusste Grenzen: Fehlt nach einem zweiten Impftag noch dasselbe, bleibt die
 * Kennung. Ein Impftag vor `from` ändert sie nicht. Wird die gezählte Impfung
 * berichtigt oder gelöscht, gilt wieder die frühere Kennung, ebenso, wenn nur
 * noch fehlt, was an ihrem Tag nicht möglich war.
 */
function firstGiven(
  recs: Recommendation[],
  { vaccinations, today }: Child,
  from: ISODate,
): ISODate | null {
  const diseases = new Set(
    recs.filter((r) => !NEVER_JOINT.includes(r.id)).flatMap((r) => r.diseases),
  );
  const given = vaccinations
    .filter(
      (v) =>
        v.date >= from &&
        v.date <= today &&
        v.diseases.some((disease) => diseases.has(disease)),
    )
    .map((v) => v.date);
  return given.sort().at(0) ?? null;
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
  const given = firstGiven(recommendations, child, group[0].dueDate);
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
    ref: refOf(personId, ["appointment", due, ...(given ? [given] : [])]),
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
export function bundled(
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
