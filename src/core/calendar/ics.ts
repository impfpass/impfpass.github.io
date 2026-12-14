import { addDays } from "../dates";
import type { CalendarEvent, ISODate } from "../model";

export const ICS_FILE_NAME = "impfpass-erinnerungen.ics";
export const ICS_MIME = "text/calendar;charset=utf-8";

/** Höchstens so viele Oktette je Zeile, ohne das Zeilenende (RFC 5545, 3.1). */
const MAX_OCTETS = 75;
const encoder = new TextEncoder();

/**
 * Text-Wert nach RFC 5545, 3.3.11. Ein Tabulator wird zum Leerzeichen, andere
 * Steuerzeichen fallen weg: Ein Profilname kann alles enthalten.
 */
function escapeText(text: string): string {
  return (
    text
      .replace(/\r\n?/g, "\n")
      .replace(/\t/g, " ")
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, "")
      .replace(/\\/g, "\\\\")
      .replace(/;/g, "\\;")
      .replace(/,/g, "\\,")
      .replace(/\n/g, "\\n")
  );
}

/**
 * Bricht eine Zeile um: nach höchstens 75 Oktetten ein Zeilenende und ein
 * Leerzeichen, das zur Fortsetzung zählt. Gezählt wird je Zeichen, damit kein
 * UTF-8-Zeichen zerteilt wird.
 */
function fold(line: string): string {
  let result = "";
  let used = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (used + size > MAX_OCTETS) {
      result += "\r\n ";
      used = 1;
    }
    result += char;
    used += size;
  }
  return result;
}

const compact = (date: ISODate) => date.replace(/-/g, "");

/** `20261213T190000Z` */
function utcStamp(now: Date): string {
  return `${now.toISOString().slice(0, 19).replace(/[-:]/g, "")}Z`;
}

/**
 * Die Kalenderdatei mit ganztägigen Terminen und einem Alarm um 9 Uhr am Tag
 * selbst. Der Aufbau entspricht der Datei, die am 13.12.2026 mit dem
 * iPhone-Kalender geprüft wurde; wer ihn ändert, prüft dort neu.
 */
export function buildIcs(events: CalendarEvent[], now: Date): string {
  const stamp = utcStamp(now);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//ImpfPass//Erinnerungen//DE",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    ...events.flatMap((e) => {
      const title = escapeText(e.title);
      return [
        "BEGIN:VEVENT",
        `UID:${e.uid}@impfpass.github.io`,
        `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${compact(e.date)}`,
        // Das Ende eines ganztägigen Termins ist der Folgetag.
        `DTEND;VALUE=DATE:${compact(addDays(e.date, 1))}`,
        `SUMMARY:${title}`,
        `DESCRIPTION:${escapeText(e.notes)}`,
        // Der Termin blockiert keine Zeit.
        "TRANSP:TRANSPARENT",
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        `DESCRIPTION:${title}`,
        // 9 Stunden nach Beginn des Tages, also um 9 Uhr.
        "TRIGGER:PT9H",
        "END:VALARM",
        "END:VEVENT",
      ];
    }),
    "END:VCALENDAR",
  ];
  return `${lines.map(fold).join("\r\n")}\r\n`;
}
