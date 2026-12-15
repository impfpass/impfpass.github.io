import { describe, expect, it } from "vitest";
import type { CalendarEvent, CalendarState } from "../model";
import type { Reminder } from "../reminders/reminders";
import {
  applyCalendarChanges,
  calendarEvents,
  calendarUid,
  pendingCalendarChanges,
  remainingInCalendar,
} from "./events";

const TODAY = "2026-12-13";
const AT = "2026-12-13T19:00:00.000Z";

function reminder(overrides: Partial<Reminder> = {}): Reminder {
  return {
    ref: "ip-0123456789abcdef",
    personId: "p1",
    day: "2027-09-01",
    title: "Anna: Impfung gegen Grippe, Termin beim Arzt ausmachen",
    description: "Jetzt fällig laut STIKO (Epid Bull 4/2026).",
    checklist: ["a", "b"],
    ...overrides,
  };
}

/** Der Stand, als wären diese Termine schon übernommen. */
function exported(events: CalendarEvent[]): CalendarState[] {
  return applyCalendarChanges([], { add: events, drop: [] }, AT).put;
}

describe("calendarUid", () => {
  it("hat 24 Hex-Zeichen und bleibt für dieselbe ref und denselben Tag gleich", () => {
    const uid = calendarUid(reminder());
    expect(uid).toMatch(/^[0-9a-f]{24}$/);
    expect(calendarUid(reminder())).toBe(uid);
  });

  it("ändert sich mit dem Tag, nicht mit Titel, Beschreibung oder Checkliste", () => {
    const uid = calendarUid(reminder());
    expect(calendarUid(reminder({ day: "2027-09-02" }))).not.toBe(uid);
    expect(calendarUid(reminder({ day: null }))).not.toBe(uid);
    expect(calendarUid(reminder({ ref: "ip-fedcba9876543210" }))).not.toBe(uid);
    expect(
      calendarUid(
        reminder({ title: "Anne: x", description: "y", checklist: ["z"] }),
      ),
    ).toBe(uid);
  });

  // Die Bildung darf sich nie ändern (CLAUDE.md). Die Werte sind unabhängig
  // mit SHA-256 über JSON.stringify([ref, day]) nachgerechnet.
  it("ist für die feste Eingabe ref ip-0123456789abcdef, Tag 2027-09-01 genau 7a93fe1d326cd256f38650da", () => {
    expect(calendarUid(reminder())).toBe("7a93fe1d326cd256f38650da");
    expect(calendarUid(reminder({ day: null }))).toBe(
      "70d66457dd025c2126f9fca1",
    );
  });
});

describe("calendarEvents", () => {
  it("ein Termin liegt auf dem Erinnerungstag", () => {
    expect(calendarEvents([reminder()], TODAY)).toEqual([
      {
        uid: "7a93fe1d326cd256f38650da",
        personId: "p1",
        title: "Anna: Impfung gegen Grippe, Termin beim Arzt ausmachen",
        date: "2027-09-01",
        notes: "Jetzt fällig laut STIKO (Epid Bull 4/2026).\n\n- a\n- b",
      },
    ]);
  });

  it("Fälliges, Verstrichenes und heute landen auf morgen", () => {
    const events = calendarEvents(
      [
        reminder({ ref: "ip-1", day: null }),
        reminder({ ref: "ip-2", day: "2026-11-01" }),
        reminder({ ref: "ip-3", day: TODAY }),
        reminder({ ref: "ip-4", day: "2026-12-14" }),
        reminder({ ref: "ip-5", day: "2026-12-15" }),
      ],
      TODAY,
    );
    expect(events.map((e) => e.date)).toEqual([
      "2026-12-14",
      "2026-12-14",
      "2026-12-14",
      "2026-12-14",
      "2026-12-15",
    ]);
  });

  it("morgen ist über das Jahresende hinweg der 1. Januar", () => {
    expect(
      calendarEvents([reminder({ day: null })], "2026-12-31")[0].date,
    ).toBe("2027-01-01");
  });

  it("die uid entsteht aus dem Tag vor dem Verschieben", () => {
    const r = reminder({ day: "2026-11-01" });
    expect(calendarEvents([r], TODAY)[0].uid).toBe(calendarUid(r));
    expect(calendarEvents([r], "2026-12-20")[0].uid).toBe(calendarUid(r));
  });

  it("die Notizen sind Beschreibung, Leerzeile, Checkliste mit Spiegelstrichen", () => {
    expect(calendarEvents([reminder()], TODAY)[0].notes).toBe(
      "Jetzt fällig laut STIKO (Epid Bull 4/2026).\n\n- a\n- b",
    );
  });

  it("sortiert nach Tag, dann nach uid", () => {
    const a = reminder({ ref: "ip-a", day: "2027-09-01" });
    const b = reminder({ ref: "ip-b", day: "2027-09-01" });
    const c = reminder({ ref: "ip-c", day: "2027-03-01" });
    const events = calendarEvents([a, b, c], TODAY);
    expect(events[0].uid).toBe(calendarUid(c));
    expect(events.slice(1).map((e) => e.uid)).toEqual(
      [calendarUid(a), calendarUid(b)].sort(),
    );
  });
});

describe("pendingCalendarChanges", () => {
  const flu = reminder({ ref: "ip-flu", day: "2027-09-01", title: "Grippe" });
  const zoster = reminder({
    ref: "ip-zoster",
    day: "2027-03-01",
    title: "Gürtelrose",
  });

  it("neu ist, was in keinem Stand steht", () => {
    const events = calendarEvents([flu, zoster], TODAY);
    expect(pendingCalendarChanges(events, [], TODAY)).toEqual({
      add: events,
      remove: [],
      expired: [],
    });
    const known = exported(calendarEvents([flu], TODAY));
    expect(pendingCalendarChanges(events, known, TODAY).add).toEqual(
      calendarEvents([zoster], TODAY),
    );
  });

  it("ist alles übernommen, steht nichts an", () => {
    const events = calendarEvents([flu, zoster], TODAY);
    expect(pendingCalendarChanges(events, exported(events), TODAY)).toEqual({
      add: [],
      remove: [],
      expired: [],
    });
  });

  it("nicht mehr nötig ist ein Eintrag ohne aktuelle Erinnerung, dessen Tag heute oder später liegt", () => {
    const today = reminder({ ref: "ip-today", day: "2026-12-12" });
    // Der Termin von gestern liegt auf heute, weil er gestern auf „morgen“ kam.
    const states = exported([
      ...calendarEvents([flu], TODAY),
      ...calendarEvents([today], "2026-12-12"),
    ]);
    const changes = pendingCalendarChanges([], states, TODAY);
    expect(changes.add).toEqual([]);
    expect(changes.expired).toEqual([]);
    expect(changes.remove).toEqual([
      {
        uid: calendarUid(today),
        title: today.title,
        date: "2026-12-13",
        at: AT,
      },
      { uid: calendarUid(flu), title: "Grippe", date: "2027-09-01", at: AT },
    ]);
  });

  it("ein weggefallener Eintrag mit verstrichenem Tag steht unter expired, nicht unter remove", () => {
    const past = reminder({ ref: "ip-past", day: "2026-11-01" });
    const states = exported(calendarEvents([past], "2026-11-01"));
    expect(states[0].exported[0].date).toBe("2026-11-02");
    expect(pendingCalendarChanges([], states, TODAY)).toEqual({
      add: [],
      remove: [],
      expired: [calendarUid(past)],
    });
  });

  it("eine fällige Erinnerung, deren Termin verstrichen ist, ist weder neu noch weggefallen", () => {
    const past = reminder({ ref: "ip-past", day: "2026-11-01" });
    const states = exported(calendarEvents([past], "2026-11-01"));
    expect(
      pendingCalendarChanges(calendarEvents([past], TODAY), states, TODAY),
    ).toEqual({ add: [], remove: [], expired: [] });
  });

  it("ein geänderter Tag bringt den alten Termin unter remove und den neuen unter add", () => {
    const states = exported(calendarEvents([flu], TODAY));
    const moved = { ...flu, day: "2027-10-01" };
    const changes = pendingCalendarChanges(
      calendarEvents([moved], TODAY),
      states,
      TODAY,
    );
    expect(changes.add.map((e) => e.date)).toEqual(["2027-10-01"]);
    expect(changes.remove.map((e) => e.date)).toEqual(["2027-09-01"]);
    expect(changes.remove[0].uid).not.toBe(changes.add[0].uid);
  });

  it("ein anderer Titel oder eine andere Beschreibung ändert nichts", () => {
    const states = exported(calendarEvents([flu], TODAY));
    const renamed = { ...flu, title: "Anne: Grippe", description: "neu" };
    expect(
      pendingCalendarChanges(calendarEvents([renamed], TODAY), states, TODAY),
    ).toEqual({ add: [], remove: [], expired: [] });
  });

  it("der Stand eines gelöschten Profils ergibt remove für alle seine künftigen Termine", () => {
    const other = reminder({ ref: "ip-ben", personId: "p2", title: "Ben" });
    const gone = reminder({
      ref: "ip-ben-past",
      personId: "p2",
      day: "2026-10-01",
    });
    const states = exported([
      ...calendarEvents([flu, other], TODAY),
      ...calendarEvents([gone], "2026-10-01"),
    ]);
    const changes = pendingCalendarChanges(
      calendarEvents([flu], TODAY),
      states,
      TODAY,
    );
    expect(changes.add).toEqual([]);
    expect(changes.remove.map((e) => e.title)).toEqual(["Ben"]);
    expect(changes.expired).toEqual([calendarUid(gone)]);
  });

  it("remove ist nach Tag sortiert", () => {
    const states = exported(calendarEvents([flu, zoster], TODAY));
    expect(
      pendingCalendarChanges([], states, TODAY).remove.map((e) => e.date),
    ).toEqual(["2027-03-01", "2027-09-01"]);
  });
});

describe("applyCalendarChanges", () => {
  const anna = reminder({ ref: "ip-anna", day: "2027-09-01", title: "Anna" });
  const ben = reminder({
    ref: "ip-ben",
    personId: "p2",
    day: "2027-03-01",
    title: "Ben",
  });
  const events = calendarEvents([anna, ben], TODAY);

  it("trägt add beim Stand der Person ein und entfernt drop", () => {
    const first = applyCalendarChanges([], { add: events, drop: [] }, AT);
    expect(first.remove).toEqual([]);
    // Je Person ein Stand, nach Person sortiert.
    expect(first.put).toEqual([
      {
        personId: "p1",
        exported: [
          { uid: calendarUid(anna), title: "Anna", date: "2027-09-01", at: AT },
        ],
      },
      {
        personId: "p2",
        exported: [
          { uid: calendarUid(ben), title: "Ben", date: "2027-03-01", at: AT },
        ],
      },
    ]);
    const more = reminder({ ref: "ip-anna-2", day: "2028-09-01", title: "A2" });
    const second = applyCalendarChanges(
      first.put,
      { add: calendarEvents([more], TODAY), drop: [calendarUid(anna)] },
      "2026-12-14T08:00:00.000Z",
    );
    // Nur der geänderte Stand wird geschrieben.
    expect(second.put).toEqual([
      {
        personId: "p1",
        exported: [
          {
            uid: calendarUid(more),
            title: "A2",
            date: "2028-09-01",
            at: "2026-12-14T08:00:00.000Z",
          },
        ],
      },
    ]);
    expect(second.remove).toEqual([]);
  });

  it("überschreibt einen vorhandenen Eintrag mit neuem Tag", () => {
    const due = reminder({ ref: "ip-due", day: null, title: "Fällig" });
    const before = exported(calendarEvents([due], "2026-12-01"));
    expect(before[0].exported[0].date).toBe("2026-12-02");
    const after = applyCalendarChanges(
      before,
      { add: calendarEvents([due], TODAY), drop: [] },
      AT,
    );
    expect(after.put).toEqual([
      {
        personId: "p1",
        exported: [
          {
            uid: calendarUid(due),
            title: "Fällig",
            date: "2026-12-14",
            at: AT,
          },
        ],
      },
    ]);
  });

  it("meldet einen leer gewordenen Stand unter remove", () => {
    const states = exported(events);
    expect(
      applyCalendarChanges(states, { add: [], drop: [calendarUid(ben)] }, AT),
    ).toEqual({ put: [], remove: ["p2"] });
  });

  it("ohne Änderung schreibt es nichts", () => {
    expect(
      applyCalendarChanges(exported(events), { add: [], drop: ["x"] }, AT),
    ).toEqual({ put: [], remove: [] });
  });
});

describe("remainingInCalendar", () => {
  it("nennt nur Einträge von heute an, über alle Profile nach Tag sortiert", () => {
    const states: CalendarState[] = [
      {
        personId: "p1",
        exported: [
          { uid: "a", title: "A", date: "2026-12-12", at: AT },
          { uid: "b", title: "B", date: "2026-12-13", at: AT },
        ],
      },
      {
        personId: "p2",
        exported: [{ uid: "c", title: "C", date: "2027-01-01", at: AT }],
      },
    ];
    expect(remainingInCalendar(states, TODAY).map((e) => e.uid)).toEqual([
      "b",
      "c",
    ]);
    expect(remainingInCalendar([], TODAY)).toEqual([]);
  });
});
