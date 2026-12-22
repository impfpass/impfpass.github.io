import { act, screen } from "@testing-library/react";
import {
  DEFAULT_SETTINGS,
  type CalendarState,
  type Settings,
} from "@/core/model";
import { RULEBOOK } from "@/core/rules/rulebook";
import { renderWithData, seed } from "@/test/helpers";
import { ReminderBanner } from "./ReminderBanner";

const DAY = "2026-12-13";
const CALENDAR: Settings = { ...DEFAULT_SETTINGS, reminderTarget: "calendar" };
const WITH_ADDRESS: Settings = {
  ...DEFAULT_SETTINGS,
  gtdUrl: "https://gtd.example/impfpass",
};
/** Regelwerk ohne Regeln: So gibt es für niemanden eine Erinnerung. */
const NO_RULES = { ...RULEBOOK, rules: [], childRules: [] };
const stale: CalendarState = {
  personId: "p1",
  exported: [
    {
      uid: "b".repeat(24),
      title: "Christa: alter Termin",
      date: "2027-03-01",
      at: "2026-10-01T10:00:00.000Z",
    },
  ],
};

const show = (offer = false, rulebook = RULEBOOK) =>
  renderWithData(<ReminderBanner offer={offer} />, "/", {
    today: DAY,
    rulebook,
  });

const OFFER = "An Impfungen erinnern lassen?";

it("Ziel Kalender zählt neue und wegfallende Termine zusammen", async () => {
  await seed({ settings: CALENDAR, calendarStates: [stale] });
  const { data } = await show(true);
  const { add, remove } = data().calendar.changes;
  expect(add.length).toBeGreaterThan(1);
  expect(remove).toHaveLength(1);
  expect(
    screen.getByText(`${add.length + 1} Änderungen für deinen Kalender`),
  ).toBeTruthy();
  expect(
    screen
      .getByRole("link", { name: "In den Kalender übernehmen" })
      .getAttribute("href"),
  ).toBe("#/kalender");
  expect(screen.queryByText(OFFER)).toBeNull();
});

it("Ziel Kalender mit einer einzigen Änderung: 1 Änderung für deinen Kalender", async () => {
  await seed({ settings: CALENDAR, calendarStates: [stale] });
  await show(false, NO_RULES);
  expect(screen.getByText("1 Änderung für deinen Kalender")).toBeTruthy();
});

it("Ziel Kalender ohne Änderungen: nichts", async () => {
  await seed({ settings: CALENDAR });
  const { data, container } = await show(true);
  expect(screen.getByText(/Änderungen für deinen Kalender/)).toBeTruthy();
  await act(() =>
    data().actions.markCalendarExported(data().calendar.changes.add),
  );
  expect(container.textContent).toBe("");
});

it("Ziel GTD: der GTD-Hinweis wie bisher", async () => {
  await seed({ settings: WITH_ADDRESS });
  const { data } = await show(true);
  const n = data().gtd.changes.upserts.length;
  expect(n).toBeGreaterThan(1);
  expect(screen.getByText(`${n} Erinnerungen noch nicht im GTD`)).toBeTruthy();
  expect(
    screen
      .getByRole("link", { name: "Ins GTD übernehmen" })
      .getAttribute("href"),
  ).toBe("#/gtd");
  expect(screen.queryByText(/für deinen Kalender/)).toBeNull();
  expect(screen.queryByText(OFFER)).toBeNull();
});

it("Aus: nichts", async () => {
  await seed({
    settings: { ...WITH_ADDRESS, reminderTarget: "off" },
    calendarStates: [stale],
  });
  const { container } = await show(true);
  expect(container.textContent).toBe("");
});

it("ohne Wahl und mit offer: die Zeile An Impfungen erinnern lassen? führt zu den Einstellungen", async () => {
  await seed({});
  await show(true);
  const link = screen.getByRole("link", { name: OFFER });
  expect(link.getAttribute("href")).toBe("#/einstellungen");
  expect(link.className).toContain("min-h-11");
  expect(screen.queryByText(/für deinen Kalender/)).toBeNull();
});

it("ohne Wahl und ohne offer: nichts", async () => {
  await seed({});
  const { container } = await show(false);
  expect(container.textContent).toBe("");
});

it("ohne Wahl und ohne Erinnerungen: nichts", async () => {
  await seed({});
  const { container } = await show(true, NO_RULES);
  expect(container.textContent).toBe("");
});
