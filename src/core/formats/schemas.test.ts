import { describe, expect, it } from "vitest";
import { z } from "zod";
import { DEFAULT_SETTINGS } from "../model";
import {
  calendarStateSchema,
  gtdConnectionSchema,
  gtdSentSchema,
  gtdStateSchema,
  personSchema,
  ruleStateSchema,
  settingsSchema,
} from "./schemas";

it("zod prüft ohne eval, sonst meldet die strikte CSP einen Verstoß", () => {
  // zod 4 probiert sonst beim Anlegen von Objekt-Schemata `new Function("")`.
  expect(personSchema).toBeDefined();
  expect(z.config().jitless).toBe(true);
});

describe("ruleStateSchema", () => {
  const valid = {
    personId: "p1",
    seenVersion: "2026-12-01.1",
    snapshot: [{ id: "a", dueDate: "2027-01-01", dose: null, season: false }],
    notices: [
      {
        kind: "new",
        recommendationId: "a",
        text: null,
        validSince: "2027-01-15",
      },
    ],
  };
  it("akzeptiert einen gültigen Stand", () => {
    expect(ruleStateSchema.parse(valid)).toEqual(valid);
  });
  it("lehnt eine falsche Form ab", () => {
    expect(ruleStateSchema.safeParse({ personId: "p1" }).success).toBe(false);
    expect(
      ruleStateSchema.safeParse({
        ...valid,
        notices: [{ ...valid.notices[0], kind: "gone" }],
      }).success,
    ).toBe(false);
  });
});

describe("gtdStateSchema", () => {
  const valid = {
    personId: "p1",
    handedOver: [
      {
        ref: "ip-0123456789abcdef",
        contentHash: "fedcba9876543210",
        at: "2026-11-28T12:00:00.000Z",
      },
    ],
  };
  it("akzeptiert einen gültigen Stand", () => {
    expect(gtdStateSchema.parse(valid)).toEqual(valid);
  });
  it("lehnt eine ref ohne ip- und eine falsche Form ab", () => {
    const badRef = {
      ...valid,
      handedOver: [{ ...valid.handedOver[0], ref: "0123456789abcdef" }],
    };
    expect(gtdStateSchema.safeParse(badRef).success).toBe(false);
    expect(
      gtdStateSchema.safeParse({ personId: "p1", handedOver: "kaputt" })
        .success,
    ).toBe(false);
  });
});

describe("settingsSchema", () => {
  it.each(["off", "calendar", "gtd"] as const)(
    "Einstellungen nehmen reminderTarget %s an",
    (reminderTarget) => {
      expect(
        settingsSchema.parse({ ...DEFAULT_SETTINGS, reminderTarget })
          .reminderTarget,
      ).toBe(reminderTarget);
    },
  );

  it("ohne reminderTarget bleibt das Feld weg", () => {
    expect(
      "reminderTarget" in settingsSchema.parse({ ...DEFAULT_SETTINGS }),
    ).toBe(false);
  });

  it("ein unbekanntes reminderTarget fällt weg, statt zu scheitern", () => {
    expect(
      settingsSchema.parse({ ...DEFAULT_SETTINGS, reminderTarget: "sms" })
        .reminderTarget,
    ).toBeUndefined();
  });

  it.each(["all", "shown"] as const)(
    "Einstellungen nehmen dotScope %s an",
    (dotScope) => {
      expect(
        settingsSchema.parse({ ...DEFAULT_SETTINGS, dotScope }).dotScope,
      ).toBe(dotScope);
    },
  );

  it("ein unbekanntes dotScope fällt weg, statt zu scheitern", () => {
    expect(
      settingsSchema.parse({ ...DEFAULT_SETTINGS, dotScope: "family" })
        .dotScope,
    ).toBeUndefined();
  });
});

describe("calendarStateSchema", () => {
  const valid = {
    personId: "p1",
    exported: [
      {
        uid: "0123456789abcdef01234567",
        title: "Anna: Impfung gegen Grippe, Termin beim Arzt ausmachen",
        date: "2027-09-01",
        at: "2026-12-13T19:00:00.000Z",
      },
    ],
  };
  const withEntry = (entry: object) => ({
    ...valid,
    exported: [{ ...valid.exported[0], ...entry }],
  });

  it("nimmt einen gültigen Stand an", () => {
    expect(calendarStateSchema.parse(valid)).toEqual(valid);
    expect(
      calendarStateSchema.safeParse({ ...valid, exported: [] }).success,
    ).toBe(true);
  });

  it.each([
    ["eine uid mit falscher Länge", { uid: "0123456789abcdef" }],
    ["eine uid mit anderen Zeichen", { uid: "0123456789abcdef0123456Z" }],
    ["einen leeren Titel", { title: "" }],
    ["einen Tag, den es nicht gibt", { date: "2027-02-30" }],
    ["einen Zeitstempel ohne Uhrzeit", { at: "2026-12-13" }],
  ])("lehnt %s ab", (_name, entry) => {
    expect(calendarStateSchema.safeParse(withEntry(entry)).success).toBe(false);
  });

  it("lehnt einen Stand ohne Person ab", () => {
    expect(
      calendarStateSchema.safeParse({ ...valid, personId: "" }).success,
    ).toBe(false);
  });
});

it("der Regel-Stand behält, ob er für ein Kind berechnet wurde", () => {
  const state = {
    personId: "p1",
    seenVersion: "2026-12-22.1",
    snapshot: [],
    notices: [],
    child: true,
  };
  expect(ruleStateSchema.parse(state)).toEqual(state);
});

describe("gtdSentSchema", () => {
  const ref = "ip-0123456789abcdef";
  it.each(["unconfirmed", "sent", "withdrawn"] as const)(
    "akzeptiert den Stand %s",
    (state) => {
      expect(gtdSentSchema.parse({ ref, state })).toEqual({ ref, state });
    },
  );
  it("lehnt eine falsche Kennung und einen unbekannten Stand ab", () => {
    expect(
      gtdSentSchema.safeParse({ ref: "0123456789abcdef", state: "sent" })
        .success,
    ).toBe(false);
    expect(gtdSentSchema.safeParse({ ref, state: "weg" }).success).toBe(false);
  });
});

describe("gtdConnectionSchema", () => {
  const valid = {
    url: "https://gtd.example/api/impfpass",
    token: "t",
    key: "k",
    connectedAt: "2026-12-28T10:00:00.000Z",
    revoked: false,
  };
  it("akzeptiert eine Verbindung", () => {
    expect(gtdConnectionSchema.parse(valid)).toEqual(valid);
  });
  it.each(["url", "token", "key"] as const)(
    "lehnt ein leeres %s ab",
    (name) => {
      expect(
        gtdConnectionSchema.safeParse({ ...valid, [name]: "" }).success,
      ).toBe(false);
    },
  );
  it("lehnt einen falschen Zeitpunkt ab", () => {
    expect(
      gtdConnectionSchema.safeParse({ ...valid, connectedAt: "gestern" })
        .success,
    ).toBe(false);
  });
});
