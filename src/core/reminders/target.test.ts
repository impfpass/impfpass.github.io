import { expect, it } from "vitest";
import { DEFAULT_SETTINGS, type ReminderTarget, type Settings } from "../model";
import { reminderTarget } from "./target";

const URL = "https://x.example/a";

it.each<
  [
    ReminderTarget | undefined,
    string | undefined,
    boolean,
    ReminderTarget | null,
  ]
>([
  [undefined, undefined, true, null],
  [undefined, URL, true, "gtd"],
  [undefined, URL, false, null],
  ["off", URL, true, "off"],
  ["calendar", URL, true, "calendar"],
  ["calendar", undefined, false, "calendar"],
  ["off", undefined, false, "off"],
  ["gtd", undefined, true, "gtd"],
  ["gtd", URL, false, null],
])(
  "gespeichert %s, Adresse %s, GTD verfügbar %s: es gilt %s",
  (stored, gtdUrl, gtdAvailable, expected) => {
    const settings: Settings = { ...DEFAULT_SETTINGS };
    if (stored) settings.reminderTarget = stored;
    if (gtdUrl) settings.gtdUrl = gtdUrl;
    expect(reminderTarget(settings, gtdAvailable)).toBe(expected);
  },
);

it("eine leere Adresse zählt nicht als eingetragen", () => {
  expect(
    reminderTarget({ ...DEFAULT_SETTINGS, gtdUrl: "  " }, true),
  ).toBeNull();
});
