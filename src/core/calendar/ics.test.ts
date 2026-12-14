import { describe, expect, it } from "vitest";
import type { CalendarEvent } from "../model";
import { buildIcs, ICS_FILE_NAME, ICS_MIME } from "./ics";

const NOW = new Date("2026-12-13T19:00:00Z");
const TITLE =
  "Anna: Impfung gegen Grippe, Saison 2027/28, Termin beim Arzt ausmachen";

function event(overrides: Partial<CalendarEvent> = {}): CalendarEvent {
  return {
    uid: "0123456789abcdef01234567",
    personId: "p1",
    title: TITLE,
    date: "2027-09-01",
    notes: "Zeile 1\n\n- a",
    ...overrides,
  };
}

/** Macht den Umbruch nach RFC 5545 rückgängig. */
const unfold = (ics: string) => ics.replace(/\r\n /g, "");
const lines = (ics: string) => ics.split("\r\n");
const octets = (line: string) => new TextEncoder().encode(line).length;

describe("buildIcs", () => {
  it("heißt impfpass-erinnerungen.ics und ist eine Kalenderdatei in UTF-8", () => {
    expect(ICS_FILE_NAME).toBe("impfpass-erinnerungen.ics");
    expect(ICS_MIME).toBe("text/calendar;charset=utf-8");
  });

  it("erzeugt für einen Termin genau diese Datei", () => {
    const escaped =
      "Anna: Impfung gegen Grippe\\, Saison 2027/28\\, Termin beim Arzt ausmachen";
    expect(unfold(buildIcs([event()], NOW))).toBe(
      [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//ImpfPass//Erinnerungen//DE",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        "BEGIN:VEVENT",
        "UID:0123456789abcdef01234567@impfpass.github.io",
        "DTSTAMP:20261213T190000Z",
        "DTSTART;VALUE=DATE:20270901",
        "DTEND;VALUE=DATE:20270902",
        `SUMMARY:${escaped}`,
        "DESCRIPTION:Zeile 1\\n\\n- a",
        "TRANSP:TRANSPARENT",
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        `DESCRIPTION:${escaped}`,
        "TRIGGER:PT9H",
        "END:VALARM",
        "END:VEVENT",
        "END:VCALENDAR",
        "",
      ].join("\r\n"),
    );
  });

  it("bricht den langen Titel nach 75 Oktetten um", () => {
    const all = lines(buildIcs([event()], NOW));
    const at = all.findIndex((l) => l.startsWith("SUMMARY:"));
    expect(all[at]).toBe(
      "SUMMARY:Anna: Impfung gegen Grippe\\, Saison 2027/28\\, Termin beim Arzt ausm",
    );
    expect(all[at + 1]).toBe(" achen");
  });

  it("maskiert Backslash, Semikolon, Komma und Zeilenumbruch", () => {
    const ics = unfold(
      buildIcs([event({ title: "a\\b;c,d", notes: "a\\b;c,d\ne\r\nf" })], NOW),
    );
    expect(ics).toContain("SUMMARY:a\\\\b\\;c\\,d\r\n");
    expect(ics).toContain("DESCRIPTION:a\\\\b\\;c\\,d\\ne\\nf\r\n");
  });

  it("keine Zeile ist länger als 75 Oktette, Fortsetzungen beginnen mit einem Leerzeichen", () => {
    const notes = `${"Ärztin oder Arzt fragen, ob die Impfung jetzt schon möglich ist. ".repeat(6)}\n- ${"ö".repeat(90)}`;
    const ics = buildIcs([event({ notes })], NOW);
    for (const line of lines(ics)) expect(octets(line)).toBeLessThanOrEqual(75);
    const at = lines(ics).findIndex((l) => l.startsWith("DESCRIPTION:Ä"));
    expect(lines(ics)[at + 1].startsWith(" ")).toBe(true);
    // Die erste Zeile ist so voll, wie es geht: Das nächste Zeichen hätte nicht mehr gepasst.
    expect(octets(lines(ics)[at])).toBeGreaterThanOrEqual(74);
    expect(unfold(ics)).toContain(
      `DESCRIPTION:${notes.replace(/,/g, "\\,").replace(/\n/g, "\\n")}\r\n`,
    );
  });

  it("der Umbruch zerteilt kein UTF-8-Zeichen", () => {
    const title = "ä".repeat(60);
    const ics = buildIcs([event({ title: `${title}😀${title}` })], NOW);
    const bytes = new TextEncoder().encode(ics);
    // Jede Zeile lässt sich für sich als UTF-8 lesen.
    let start = 0;
    for (let i = 0; i < bytes.length - 1; i++) {
      if (bytes[i] !== 13 || bytes[i + 1] !== 10) continue;
      const line = bytes.slice(start, i);
      expect(line.length).toBeLessThanOrEqual(75);
      expect(() =>
        new TextDecoder("utf-8", { fatal: true }).decode(line),
      ).not.toThrow();
      start = i + 2;
    }
    expect(unfold(ics)).toContain(`SUMMARY:${title}😀${title}\r\n`);
  });

  it.each([
    ["2026-12-31", "20261231", "20270101"],
    ["2027-02-28", "20270228", "20270301"],
    ["2028-02-28", "20280228", "20280229"],
  ])("DTEND ist der Folgetag von %s", (date, start, end) => {
    const ics = buildIcs([event({ date })], NOW);
    expect(ics).toContain(`DTSTART;VALUE=DATE:${start}\r\n`);
    expect(ics).toContain(`DTEND;VALUE=DATE:${end}\r\n`);
  });

  it("mehrere Termine stehen in der übergebenen Reihenfolge", () => {
    const ics = buildIcs(
      [
        event({ uid: "b".repeat(24), title: "B" }),
        event({ uid: "a".repeat(24), title: "A" }),
      ],
      NOW,
    );
    expect(ics.match(/^UID:.*$/gm)?.map((l) => l.trim())).toEqual([
      `UID:${"b".repeat(24)}@impfpass.github.io`,
      `UID:${"a".repeat(24)}@impfpass.github.io`,
    ]);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(ics.match(/BEGIN:VCALENDAR/g)).toHaveLength(1);
  });

  // Ohne VEVENT ist das nach RFC 5545 kein gültiger Kalender; die Seite gibt
  // deshalb nie eine leere Liste aus.
  it("ohne Termine bleibt nur der Rahmen des Kalenders", () => {
    expect(buildIcs([], NOW)).toBe(
      "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//ImpfPass//Erinnerungen//DE\r\nCALSCALE:GREGORIAN\r\nMETHOD:PUBLISH\r\nEND:VCALENDAR\r\n",
    );
  });

  it("die Datei enthält nur die Steuerzeichen CR und LF", () => {
    const ics = buildIcs(
      [event({ title: "Anna\tMaria\u0000\u007f: x", notes: "a\u0001b\tc" })],
      NOW,
    );
    // eslint-disable-next-line no-control-regex
    expect(ics.replace(/\r\n/g, "")).not.toMatch(/[\u0000-\u001f\u007f]/);
    expect(ics).toContain("SUMMARY:Anna Maria: x\r\n");
    expect(ics).toContain("DESCRIPTION:ab c\r\n");
  });

  it("DTSTAMP ist die übergebene Zeit in UTC", () => {
    const ics = buildIcs([event()], new Date("2027-01-02T03:04:05+01:00"));
    expect(ics).toContain("DTSTAMP:20270102T020405Z\r\n");
  });
});
