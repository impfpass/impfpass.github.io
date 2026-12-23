import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { formatDate } from "@/core/dates";
import {
  DEFAULT_SETTINGS,
  type CalendarState,
  type Settings,
} from "@/core/model";
import { RULEBOOK } from "@/core/rules/rulebook";
import { openRepository, type DatabaseEvents } from "@/core/storage/repository";
import { saveFile } from "@/lib/saveFile";
import { renderWithData, seed } from "@/test/helpers";
import { CalendarScreen } from "./CalendarScreen";

vi.mock("@/lib/saveFile", () => ({
  saveFile: vi.fn(() => Promise.resolve("downloaded")),
}));

const DAY = "2026-12-13";
const CALENDAR: Settings = { ...DEFAULT_SETTINGS, reminderTarget: "calendar" };
const NOTHING = { add: [], remove: [], expired: [] };
/** Regelwerk ohne Regeln: So gibt es für niemanden eine Erinnerung. */
const NO_RULES = { ...RULEBOOK, rules: [], childRules: [] };
/** Ein Termin im Kalender, zu dem es keine Erinnerung mehr gibt. */
const stale: CalendarState = {
  personId: "p1",
  exported: [
    {
      uid: "b".repeat(24),
      title:
        "Christa: Impfung gegen Tetanus, Auffrischung, Termin beim Arzt ausmachen",
      date: "2027-03-01",
      at: "2026-10-01T10:00:00.000Z",
    },
  ],
};

const show = (today = DAY, rulebook = RULEBOOK) =>
  renderWithData(<CalendarScreen />, "/kalender", { today, rulebook });

function readText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error ?? new Error("lesen"));
    reader.readAsText(file);
  });
}

/** Die Kennungen der Termine in der zuletzt ausgegebenen Datei. */
async function savedUids(): Promise<string[]> {
  const [file] = vi.mocked(saveFile).mock.calls.at(-1)!;
  const text = await readText(file);
  return [
    ...text.matchAll(/^UID:([0-9a-f]{24})@impfpass\.github\.io\r$/gm),
  ].map((m) => m[1]);
}

beforeEach(() => {
  vi.mocked(saveFile).mockClear();
});

it("listet neue Termine mit Titel und Tag", async () => {
  await seed({ settings: CALENDAR });
  const { data } = await show();
  expect(
    screen.getByRole("heading", {
      level: 1,
      name: "In den Kalender übernehmen",
    }),
  ).toBeTruthy();
  const section = screen.getByRole("region", {
    name: "Neu für deinen Kalender",
  });
  const items = within(section).getAllByRole("listitem");
  const { add } = data().calendar.changes;
  expect(add.length).toBeGreaterThan(1);
  expect(items).toHaveLength(add.length);
  const later = add.findIndex((e) => e.date > "2026-12-14");
  expect(later).toBeGreaterThan(-1);
  expect(items[later].textContent).toContain(add[later].title);
  expect(items[later].textContent).toContain(
    formatDate(add[later].date, "day"),
  );
  expect(screen.queryByText("Nicht mehr nötig")).toBeNull();
  expect(screen.getByText(/Tippe dort auf „Alle hinzufügen“/)).toBeTruthy();
});

it("ein Termin von morgen heißt morgen", async () => {
  await seed({ settings: CALENDAR });
  const { data } = await show();
  const index = data().calendar.changes.add.findIndex((e) =>
    e.title.includes("Tetanus"),
  );
  expect(data().calendar.changes.add[index].date).toBe("2026-12-14");
  const item = screen.getAllByRole("listitem")[index];
  expect(item.textContent).toContain("Tetanus");
  expect(item.textContent).toContain("morgen");
  expect(item.textContent).not.toContain("14.12.2026");
});

it("Speichern gibt eine Datei mit genau den neuen Terminen als Download aus", async () => {
  // Ein Termin ist schon im Kalender und darf nicht noch einmal in die Datei.
  await seed({ settings: CALENDAR });
  const { data } = await show();
  const first = data().calendar.changes.add[0];
  await act(() => data().actions.markCalendarExported([first]));
  const expected = data().calendar.changes.add.map((e) => e.uid);
  expect(expected).not.toContain(first.uid);
  const user = userEvent.setup();

  await user.click(
    screen.getByRole("button", { name: "Kalenderdatei speichern" }),
  );

  await waitFor(() => expect(saveFile).toHaveBeenCalledTimes(1));
  const [file, options] = vi.mocked(saveFile).mock.calls[0];
  expect(file.name).toBe("impfpass-erinnerungen.ics");
  expect(file.type).toBe("text/calendar;charset=utf-8");
  expect(options).toEqual({ preferShare: false, revokeAfterMs: 60_000 });
  expect(await savedUids()).toEqual(expected);
});

it("nach dem Speichern steht die Bestätigung da, und die Liste ist leer", async () => {
  await seed({ settings: CALENDAR });
  const { data } = await show();
  const user = userEvent.setup();
  await user.click(
    screen.getByRole("button", { name: "Kalenderdatei speichern" }),
  );

  const status = await screen.findByRole("status");
  expect(status.textContent).toBe(
    "Die Datei ist gespeichert. Die Termine gelten jetzt als übernommen.",
  );
  // Die Bestätigung steht vor dem Angebot, alles noch einmal zu speichern.
  const again = screen.getByRole("button", {
    name: "Alle noch einmal speichern",
  });
  expect(
    status.compareDocumentPosition(again) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(data().calendar.changes).toEqual(NOTHING);
  expect(screen.queryByText("Neu für deinen Kalender")).toBeNull();
  expect(
    screen.queryByRole("button", { name: "Kalenderdatei speichern" }),
  ).toBeNull();
});

it("geht die Datei hinaus und scheitert nur das Merken, sagt die Seite genau das, und die Termine bleiben neu", async () => {
  await seed({ settings: CALENDAR });
  const open = async (events?: DatabaseEvents) => ({
    ...(await openRepository(events)),
    updateCalendarStates: () =>
      Promise.reject(new Error("Speichern fehlgeschlagen")),
  });
  const { data } = await renderWithData(<CalendarScreen />, "/kalender", {
    today: DAY,
    open,
  });
  const before = data().calendar.changes.add;
  const user = userEvent.setup();
  await user.click(
    screen.getByRole("button", { name: "Kalenderdatei speichern" }),
  );

  expect((await screen.findByRole("alert")).textContent).toBe(
    "Die Datei ist gespeichert, aber ImpfPass konnte sich das nicht merken. Die Termine gelten deshalb weiter als neu. Speichere sie später noch einmal; das iPhone legt vorhandene Termine nicht doppelt an.",
  );
  expect(saveFile).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("status")).toBeNull();
  expect(data().calendar.changes.add).toEqual(before);
  expect(
    screen.getByRole("button", { name: "Kalenderdatei speichern" }),
  ).toBeTruthy();
});

it("scheitert schon die Ausgabe der Datei, bleibt es bei der allgemeinen Meldung, und nichts gilt als übernommen", async () => {
  await seed({ settings: CALENDAR });
  vi.mocked(saveFile).mockRejectedValueOnce(new Error("kein Download"));
  const { data } = await show();
  const before = data().calendar.changes.add;
  const user = userEvent.setup();
  await user.click(
    screen.getByRole("button", { name: "Kalenderdatei speichern" }),
  );

  expect((await screen.findByRole("alert")).textContent).toBe(
    "Speichern hat nicht geklappt. Bitte versuche es noch einmal.",
  );
  expect(screen.queryByRole("status")).toBeNull();
  expect(data().calendar.changes.add).toEqual(before);
  expect(await (await openRepository()).getAllCalendarStates()).toEqual([]);
});

it("listet Termine, die nicht mehr nötig sind, und nimmt sie nach der Bestätigung heraus", async () => {
  await seed({ settings: CALENDAR, calendarStates: [stale] });
  const { data } = await show();
  const section = screen.getByRole("region", { name: "Nicht mehr nötig" });
  expect(
    within(section).getByText(
      "Diese Termine sind erledigt oder haben einen neuen Tag. Lösche sie in deinem Kalender.",
    ),
  ).toBeTruthy();
  const items = within(section).getAllByRole("listitem");
  expect(items).toHaveLength(1);
  expect(items[0].textContent).toContain(stale.exported[0].title);
  expect(items[0].textContent).toContain("01.03.2027");
  // Neues gibt es daneben auch.
  expect(
    screen.getByRole("region", { name: "Neu für deinen Kalender" }),
  ).toBeTruthy();
  const added = data().calendar.changes.add;
  const user = userEvent.setup();

  await user.click(
    within(section).getByRole("button", { name: "Im Kalender gelöscht" }),
  );

  expect((await screen.findByRole("status")).textContent).toBe(
    "Gemerkt. Diese Termine nennt ImpfPass nicht mehr.",
  );
  expect(screen.queryByText("Nicht mehr nötig")).toBeNull();
  expect(data().calendar.changes.remove).toEqual([]);
  expect(data().calendar.changes.add).toEqual(added);
  expect(saveFile).not.toHaveBeenCalled();
});

it("gibt es nur Wegfallendes, fehlt der Knopf zum Speichern", async () => {
  await seed({ settings: CALENDAR, calendarStates: [stale] });
  await show(DAY, NO_RULES);
  expect(screen.getByRole("region", { name: "Nicht mehr nötig" })).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "Im Kalender gelöscht" }),
  ).toBeTruthy();
  expect(screen.queryByText("Neu für deinen Kalender")).toBeNull();
  expect(
    screen.queryByRole("button", { name: "Kalenderdatei speichern" }),
  ).toBeNull();
  expect(
    screen.queryByRole("button", { name: "Alle noch einmal speichern" }),
  ).toBeNull();
  expect(
    screen.queryByText("Für deinen Kalender gibt es keine neuen Termine."),
  ).toBeNull();
});

it("ist alles übernommen, lässt sich alles noch einmal speichern", async () => {
  // Am 1.12. übernommen: Der fällige Termin lag damals auf dem 2.12.
  await seed({ settings: CALENDAR });
  const earlier = await show("2026-12-01");
  await act(() =>
    earlier
      .data()
      .actions.markCalendarExported(earlier.data().calendar.changes.add),
  );
  earlier.unmount();

  const { data } = await show();
  expect(data().calendar.changes).toEqual(NOTHING);
  expect(
    screen.getByText("Für deinen Kalender gibt es keine neuen Termine."),
  ).toBeTruthy();
  expect(
    screen.getByText(/Hat die Übernahme im Kalender nicht geklappt\?/),
  ).toBeTruthy();
  expect(screen.getByText(/Tippe dort auf „Alle hinzufügen“/)).toBeTruthy();
  const user = userEvent.setup();

  await user.click(
    screen.getByRole("button", { name: "Alle noch einmal speichern" }),
  );

  await screen.findByRole("status");
  const all = data().calendar.events;
  expect(await savedUids()).toEqual(all.map((e) => e.uid));
  expect(data().calendar.changes).toEqual(NOTHING);
  // Im Gedächtnis steht der Tag, auf dem der Termin jetzt im Kalender liegt.
  const tetanus = all.find((e) => e.title.includes("Tetanus"))!;
  const [state] = await (await openRepository()).getAllCalendarStates();
  expect(state.exported.find((e) => e.uid === tetanus.uid)?.date).toBe(
    "2026-12-14",
  );
});

it("ohne Erinnerungen steht nur da, dass es keine neuen Termine gibt", async () => {
  await seed({ settings: CALENDAR });
  await show(DAY, NO_RULES);
  expect(
    screen.getByText("Für deinen Kalender gibt es keine neuen Termine."),
  ).toBeTruthy();
  expect(screen.queryByRole("button")).toBeNull();
  expect(screen.queryByText(/Alle hinzufügen/)).toBeNull();
});

it.each<[string, Settings]>([
  ["ohne Wahl", DEFAULT_SETTINGS],
  ["bei Aus", { ...DEFAULT_SETTINGS, reminderTarget: "off" }],
  ["bei GTD", { ...DEFAULT_SETTINGS, gtdUrl: "https://gtd.example/x" }],
])("%s führt die Seite zu den Einstellungen", async (_name, settings) => {
  await seed({ settings, calendarStates: [stale] });
  await show();
  expect(
    screen.getByText(
      "Erinnerungen gehen im Moment nicht in den Kalender. Das stellst du in den Einstellungen um.",
    ),
  ).toBeTruthy();
  expect(
    screen
      .getByRole("link", { name: "Zu den Einstellungen" })
      .getAttribute("href"),
  ).toBe("#/einstellungen");
  expect(screen.queryByText("Nicht mehr nötig")).toBeNull();
  // Der Termin von ImpfPass steht noch im Kalender und wird genannt.
  const section = screen.getByRole("region", {
    name: "Noch in deinem Kalender",
  });
  expect(within(section).getAllByRole("listitem")).toHaveLength(1);
});

describe("Termine, die nach dem Wechsel des Ziels im Kalender bleiben", () => {
  const OFF: Settings = { ...DEFAULT_SETTINGS, reminderTarget: "off" };
  /** Ein Termin von gestern und einer in der Zukunft, im selben Profil. */
  const twoEntries: CalendarState = {
    personId: "p1",
    exported: [
      {
        uid: "a".repeat(24),
        title: "Christa: Impfung gegen Grippe, Termin beim Arzt ausmachen",
        date: "2026-12-12",
        at: "2026-10-01T10:00:00.000Z",
      },
      stale.exported[0],
    ],
  };

  it("listet die Termine von heute an mit Titel und Tag", async () => {
    await seed({ settings: OFF, calendarStates: [twoEntries] });
    await show();
    const section = screen.getByRole("region", {
      name: "Noch in deinem Kalender",
    });
    expect(
      within(section).getByText(
        "Diese Termine von ImpfPass stehen noch in deinem Kalender. Lösche sie dort, wenn du sie nicht mehr brauchst.",
      ),
    ).toBeTruthy();
    const items = within(section).getAllByRole("listitem");
    expect(items).toHaveLength(1);
    expect(items[0].textContent).toContain(stale.exported[0].title);
    expect(items[0].textContent).toContain("01.03.2027");
  });

  it("nach der Bestätigung vergisst ImpfPass genau diese Termine, und die Liste ist weg", async () => {
    await seed({ settings: OFF, calendarStates: [twoEntries] });
    const { data } = await show();
    const user = userEvent.setup();

    await user.click(
      screen.getByRole("button", { name: "Im Kalender gelöscht" }),
    );

    expect((await screen.findByRole("status")).textContent).toBe(
      "Gemerkt. Diese Termine nennt ImpfPass nicht mehr.",
    );
    expect(screen.queryByText("Noch in deinem Kalender")).toBeNull();
    expect(data().calendar.remaining).toEqual([]);
    // Der Termin von gestern stand nicht in der Liste und bleibt gemerkt.
    const db = await openRepository();
    expect(
      (await db.getAllCalendarStates()).flatMap((s) =>
        s.exported.map((e) => e.uid),
      ),
    ).toEqual(["a".repeat(24)]);
    expect(saveFile).not.toHaveBeenCalled();
  });

  it("ohne Termine von heute an gibt es weder Liste noch Knopf", async () => {
    await seed({
      settings: OFF,
      calendarStates: [{ ...twoEntries, exported: [twoEntries.exported[0]] }],
    });
    await show();
    expect(screen.queryByText("Noch in deinem Kalender")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
