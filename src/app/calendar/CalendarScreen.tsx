import { useId, useState } from "react";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Button } from "@/components/ui/button";
import { buildIcs, ICS_FILE_NAME, ICS_MIME } from "@/core/calendar/ics";
import { addDays, formatDate } from "@/core/dates";
import type { CalendarEvent } from "@/core/model";
import { saveFile } from "@/lib/saveFile";
import { T } from "@/texts";
import { useAppData } from "../data/AppData";
import { ReturnLink } from "../BackLink";

/**
 * So lange bleibt die Adresse der Datei gültig. Die Vorschau des
 * iPhone-Kalenders kann offen bleiben, bevor jemand „Alle hinzufügen“ tippt;
 * mit 60 Sekunden ist der Weg am 13.12.2026 geprüft.
 */
const KEEP_FILE_MS = 60_000;

/** Die Datei ist draußen, nur das Merken hat nicht geklappt. */
class NotRemembered extends Error {}

/**
 * Erinnerungen als Kalenderdatei (.ics) ausgeben. Als übernommen gilt, was
 * gespeichert wurde; eine Rückmeldung des Kalenders gibt es nicht. Weil der
 * Kalender vorhandene Termine nicht ändert, nennt die Seite weggefallene zum
 * Löschen von Hand.
 */
export function CalendarScreen() {
  const { reminderTarget, calendar, today, actions } = useAppData();
  const S = T.calendar.screen;
  const { events, changes, remaining } = calendar;
  const [message, setMessage] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const addId = useId();
  const removeId = useId();
  const leftId = useId();
  const tomorrow = addDays(today, 1);

  /** Führt eine der Aktionen aus und zeigt danach Bestätigung oder Fehler. */
  async function run(action: () => Promise<void>, confirmation: string) {
    setMessage(null);
    setProblem(null);
    setBusy(true);
    try {
      await action();
      setMessage(confirmation);
    } catch (e) {
      setProblem(
        e instanceof NotRemembered ? S.rememberFailed : T.common.saveFailed,
      );
    } finally {
      setBusy(false);
    }
  }

  /** Gibt die Datei aus; danach gelten genau diese Termine als im Kalender. */
  const save = (list: CalendarEvent[]) =>
    run(async () => {
      const file = new File([buildIcs(list, new Date())], ICS_FILE_NAME, {
        type: ICS_MIME,
      });
      // Als Download: Nur so öffnet das iPhone die Vorschau des Kalenders.
      await saveFile(file, { preferShare: false, revokeAfterMs: KEEP_FILE_MS });
      try {
        await actions.markCalendarExported(list);
      } catch {
        throw new NotRemembered();
      }
    }, S.saved);

  /** Diese Termine gelten danach als im Kalender gelöscht. */
  const remove = (list: { uid: string }[]) =>
    run(
      () => actions.markCalendarRemoved(list.map((e) => e.uid)),
      S.removedDone,
    );

  let body;
  if (reminderTarget !== "calendar") {
    body = (
      <>
        <p>{S.notTarget}</p>
        <ReturnLink
          href="/einstellungen"
          className="flex min-h-11 items-center self-start underline"
        >
          {S.toSettings}
        </ReturnLink>
        {/* Nach dem Wechsel weg vom Kalender: Was dort noch steht, lässt sich
            hier abhaken, sonst bliebe der Hinweis in den Einstellungen. */}
        {remaining.length > 0 && (
          <section aria-labelledby={leftId} className="flex flex-col gap-3">
            <h2 id={leftId} className="text-xl font-semibold">
              {S.left}
            </h2>
            <p>{S.leftIntro}</p>
            <EventList
              items={remaining}
              dayOf={(date) => formatDate(date, "day")}
            />
            <Button
              type="button"
              variant="outline"
              className="self-start"
              disabled={busy}
              onClick={() => void remove(remaining)}
            >
              {S.removed}
            </Button>
          </section>
        )}
      </>
    );
  } else {
    const upToDate = changes.add.length === 0 && changes.remove.length === 0;
    body = (
      <>
        {changes.add.length > 0 && (
          <section aria-labelledby={addId} className="flex flex-col gap-3">
            <h2 id={addId} className="text-xl font-semibold">
              {S.add}
            </h2>
            <EventList
              items={changes.add}
              dayOf={(date) =>
                date === tomorrow ? S.tomorrow : formatDate(date, "day")
              }
            />
            <Button
              type="button"
              className="self-start"
              disabled={busy}
              onClick={() => void save(changes.add)}
            >
              {S.save}
            </Button>
            <p className="text-muted-foreground">{S.help}</p>
          </section>
        )}
        {changes.remove.length > 0 && (
          <section aria-labelledby={removeId} className="flex flex-col gap-3">
            <h2 id={removeId} className="text-xl font-semibold">
              {S.remove}
            </h2>
            <p>{S.removeIntro}</p>
            <EventList
              items={changes.remove}
              dayOf={(date) => formatDate(date, "day")}
            />
            <Button
              type="button"
              variant="outline"
              className="self-start"
              disabled={busy}
              onClick={() => void remove(changes.remove)}
            >
              {S.removed}
            </Button>
          </section>
        )}
        {upToDate && <p>{S.upToDate}</p>}
        {upToDate && events.length > 0 && (
          <>
            <p>{S.resend}</p>
            <Button
              type="button"
              variant="outline"
              className="self-start"
              disabled={busy}
              onClick={() => void save(events)}
            >
              {S.resendSave}
            </Button>
            <p className="text-muted-foreground">{S.help}</p>
          </>
        )}
      </>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-semibold">{S.title}</h1>
      {/* Oben, damit die Bestätigung vor dem steht, was als Nächstes geht. */}
      {message && <p role="status">{message}</p>}
      {problem && <ErrorAlert>{problem}</ErrorAlert>}
      {body}
    </div>
  );
}

function EventList(props: {
  items: { uid: string; title: string; date: string }[];
  dayOf: (date: string) => string;
}) {
  return (
    <ul className="flex flex-col divide-y">
      {props.items.map((e) => (
        <li key={e.uid} className="flex flex-col py-2">
          <span className="font-medium">{e.title}</span>
          <span className="text-muted-foreground">{props.dayOf(e.date)}</span>
        </li>
      ))}
    </ul>
  );
}
