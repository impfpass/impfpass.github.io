import { addDays } from "../dates";
import { sha256Hex } from "../formats/sha256";
import type {
  CalendarChanges,
  CalendarEvent,
  CalendarExported,
  CalendarState,
  ISODate,
} from "../model";
import type { Reminder } from "../reminders/reminders";

/**
 * Kennung des Kalendertermins einer Erinnerung. Die Bildung darf sich nie
 * ändern, sonst gelten alle Termine im Kalender als weggefallen und alle
 * Erinnerungen als neu (`CLAUDE.md`).
 *
 * Der Tag geht ein, weil der Kalender einen Termin mit bekannter Kennung nicht
 * ändert: Eine Erinnerung mit neuem Tag muss ein neuer Termin sein. Es ist der
 * Tag vor dem Verschieben auf morgen, damit ein verstrichener Tag nichts
 * ändert. Titel, Beschreibung und Checkliste gehen nicht ein.
 */
export function calendarUid(r: Reminder): string {
  return sha256Hex(JSON.stringify([r.ref, r.day])).slice(0, 24);
}

const byDateThenUid = (
  a: { date: ISODate; uid: string },
  b: { date: ISODate; uid: string },
) =>
  a.date !== b.date
    ? a.date < b.date
      ? -1
      : 1
    : a.uid < b.uid
      ? -1
      : a.uid > b.uid
        ? 1
        : 0;

/**
 * Die Termine zu den Erinnerungen, nach Tag sortiert. Was sofort, heute oder
 * schon vorbei ist, landet auf morgen: Der Alarm um 9 Uhr wäre heute meist
 * schon vorbei.
 */
export function calendarEvents(
  reminders: Reminder[],
  today: ISODate,
): CalendarEvent[] {
  const tomorrow = addDays(today, 1);
  return reminders
    .map((r) => ({
      uid: calendarUid(r),
      personId: r.personId,
      title: r.title,
      date: r.day !== null && r.day > tomorrow ? r.day : tomorrow,
      notes: [r.description, "", ...r.checklist.map((c) => `- ${c}`)].join(
        "\n",
      ),
    }))
    .sort(byDateThenUid);
}

/**
 * Vergleicht die aktuellen Termine mit allen Ständen, auch denen gelöschter
 * Profile. Ein Eintrag, dessen Erinnerung es noch gibt, bleibt unberührt,
 * auch wenn sein Tag vorbei ist: Sonst gälte die Erinnerung wieder als neu.
 */
export function pendingCalendarChanges(
  events: CalendarEvent[],
  states: CalendarState[],
  today: ISODate,
): CalendarChanges {
  const known = states.flatMap((s) => s.exported);
  const knownUids = new Set(known.map((e) => e.uid));
  const current = new Set(events.map((e) => e.uid));
  const gone = known.filter((e) => !current.has(e.uid));
  return {
    add: events.filter((e) => !knownUids.has(e.uid)),
    remove: gone.filter((e) => e.date >= today).sort(byDateThenUid),
    expired: gone
      .filter((e) => e.date < today)
      .map((e) => e.uid)
      .sort(),
  };
}

/**
 * Die Stände nach dem Speichern einer Datei (`add`) oder nachdem Termine als
 * gelöscht gelten (`drop`). `put` nennt nur geänderte Stände mit Einträgen,
 * nach Person sortiert, `remove` die Personen, deren Stand dabei leer
 * geworden ist.
 */
export function applyCalendarChanges(
  states: CalendarState[],
  change: { add: CalendarEvent[]; drop: string[] },
  at: string,
): { put: CalendarState[]; remove: string[] } {
  const entries = new Map(
    states.map((s) => [
      s.personId,
      new Map<string, CalendarExported>(s.exported.map((e) => [e.uid, e])),
    ]),
  );
  const touched = new Set<string>();
  const dropped = new Set(change.drop);
  for (const [personId, byUid] of entries) {
    for (const uid of [...byUid.keys()]) {
      if (!dropped.has(uid)) continue;
      byUid.delete(uid);
      touched.add(personId);
    }
  }
  for (const e of change.add) {
    let own = entries.get(e.personId);
    if (!own) {
      own = new Map();
      entries.set(e.personId, own);
    }
    // Auch ein schon gemerkter Termin bekommt Titel und Tag aus der neuen
    // Datei. „Alle noch einmal speichern“ ist für den Fall da, dass die
    // Übernahme nicht geklappt hat: Dann steht der Termin erst jetzt im
    // Kalender, und zwar auf dem neuen Tag.
    own.set(e.uid, { uid: e.uid, title: e.title, date: e.date, at });
    touched.add(e.personId);
  }
  const put: CalendarState[] = [];
  const remove: string[] = [];
  for (const personId of [...touched].sort()) {
    const exported = [...entries.get(personId)!.values()].sort(byDateThenUid);
    if (exported.length > 0) put.push({ personId, exported });
    else if (states.some((s) => s.personId === personId)) remove.push(personId);
  }
  return { put, remove };
}

/** Die Termine von heute an, die im Kalender stehen, nach Tag sortiert. */
export function remainingInCalendar(
  states: CalendarState[],
  today: ISODate,
): CalendarExported[] {
  return states
    .flatMap((s) => s.exported)
    .filter((e) => e.date >= today)
    .sort(byDateThenUid);
}
