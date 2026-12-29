import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import {
  createBackup,
  parseBackup,
  serializeBackup,
} from "@/core/formats/backup";
import { DEFAULT_SETTINGS } from "@/core/model";
import { evaluate } from "@/core/rules/evaluate";
import { renderWithData, seed, testPerson } from "@/test/helpers";
import { App } from "./App";
import { gtdFeature } from "./gtd/feature";

// Wie im öffentlichen Build: Statt der echten Übergabe läuft der Stummel.
vi.mock(
  "@/app/gtd/feature",
  async () => await import("@/app/gtd/feature.public"),
);

// Zählt mit, für wen die App Empfehlungen auswertet.
vi.mock("@/core/rules/evaluate", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/core/rules/evaluate")>();
  return { ...actual, evaluate: vi.fn(actual.evaluate) };
});

const PRIVACY =
  "Deine Daten bleiben auf diesem Gerät. ImpfPass schickt nichts ins Internet. Daten verlassen das Gerät nur, wenn du es selbst auslöst, zum Beispiel beim Speichern einer Sicherung oder einer Kalenderdatei.";

async function seedWithAddress() {
  // Etwa aus einer Sicherung der eigenen Fassung: Die Adresse steht drin.
  await seed({
    persons: [testPerson()],
    settings: { ...DEFAULT_SETTINGS, gtdUrl: "https://gtd.example/impfpass" },
  });
}

async function show(hash: string, heading: string) {
  window.location.hash = hash;
  render(<App tourOnStart={false} />);
  await screen.findByRole("heading", { level: 1, name: heading });
}

it("die öffentliche Fassung zeigt nirgends GTD, auch mit gespeicherter Adresse", async () => {
  await seedWithAddress();
  const pages: [string, string][] = [
    ["#/", "Übersicht"],
    ["#/einstellungen", "Einstellungen"],
    ["#/einstellungen/info", "Info"],
    ["#/impfungen/neu", "Neue Impfung"],
  ];
  for (const [hash, heading] of pages) {
    await show(hash, heading);
    expect(document.body.textContent).not.toMatch(/\bGTD\b/);
    cleanup();
  }
});

it("#/gtd zeigt in der öffentlichen Fassung die Übersicht", async () => {
  await seedWithAddress();
  await show("#/gtd", "Übersicht");
  expect(document.body.textContent).not.toMatch(/\bGTD\b/);
});

it("die Info-Seite nennt den Datenschutz-Satz mit der Kalenderdatei und ohne GTD", async () => {
  await seedWithAddress();
  await show("#/einstellungen/info", "Info");
  expect(screen.getByText(PRIVACY)).toBeTruthy();
});

it("die erste Karte der Tour bleibt in der öffentlichen Fassung ohne GTD", async () => {
  render(<App />);
  const card = await screen.findByRole("dialog", {
    name: "Dein Impfpass auf dem Handy",
  });
  expect(card.textContent).toContain(
    "Deine Daten bleiben auf diesem Gerät, es gibt keinen Server.",
  );
  expect(card.textContent).not.toMatch(/\bGTD\b/);
});

it("der Stummel liefert keine Erinnerungen und übergibt nichts", () => {
  expect(gtdFeature.available).toBe(false);
  expect(gtdFeature.sentNote).toBeNull();
  expect(gtdFeature.targetLabel).toBeNull();
  expect(gtdFeature.Screen).toBeNull();
  expect(gtdFeature.SettingsSection).toBeNull();
  expect(gtdFeature.profileDeleteNote).toBeNull();
  expect(gtdFeature.pendingChangesAll([], [], [])).toEqual({
    upserts: [],
    cancels: [],
  });
  expect(() =>
    gtdFeature.applyHandoverAll(
      [],
      { upserts: [], cancels: [] },
      "2026-12-05T10:00:00.000Z",
    ),
  ).toThrow("handover unavailable");
});

it("öffentliche Fassung: der Provider der Übergabe zeigt nur seine Kinder", () => {
  const fetchStub = vi.fn();
  vi.stubGlobal("fetch", fetchStub);
  const { Provider } = gtdFeature;
  // Ohne AppDataProvider: Er liest nichts und schickt nichts.
  const { container } = render(
    <Provider>
      <p>Inhalt</p>
    </Provider>,
  );
  expect(container.innerHTML).toBe("<p>Inhalt</p>");
  expect(fetchStub).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
});

it("öffentliche Fassung: allRefs ist leer", () => {
  expect(
    gtdFeature.allRefs([], [], [{ ref: "ip-0123456789abcdef", state: "sent" }]),
  ).toEqual([]);
});

it("in der öffentlichen Fassung fehlt der Satz zum Rückzug der Erinnerungen", async () => {
  await seed({
    persons: [
      testPerson(),
      testPerson({
        id: "p2",
        name: "Ben",
        createdAt: "2026-11-28T10:00:00.000Z",
      }),
    ],
  });
  const user = userEvent.setup();
  await show("#/einstellungen", "Einstellungen");
  const section = screen.getByRole("region", { name: "Profile" });
  const [, benRow] = within(section).getAllByRole("listitem");
  await user.click(within(benRow).getByRole("button", { name: "Löschen" }));

  const dialog = await screen.findByRole("alertdialog");
  expect(dialog.textContent).toContain("Das Profil von Ben wird");
  expect(dialog.textContent).not.toMatch(/\bGTD\b/);
  expect(dialog.textContent).not.toContain("Erinnerungen");
});

it("die öffentliche Fassung bietet nur Aus und Kalender an", async () => {
  await seed({ persons: [testPerson()] });
  await show("#/einstellungen", "Einstellungen");
  const section = screen.getByRole("region", { name: "Erinnerungen" });
  expect(
    within(section)
      .getAllByRole("radio")
      .map((r) => r.textContent),
  ).toEqual(["Aus", "Kalender"]);
  expect(within(section).getByLabelText("Vorlauf")).toBeTruthy();
});

it("eine wiederhergestellte Sicherung mit Ziel gtd zeigt kein GTD und bietet Erinnerungen wieder an", async () => {
  // Review Focus 5: So stehen die Einstellungen nach dem Wiederherstellen
  // einer Sicherung der eigenen Fassung da.
  await seed({
    persons: [testPerson()],
    settings: {
      ...DEFAULT_SETTINGS,
      reminderTarget: "gtd",
      gtdUrl: "https://gtd.example/impfpass",
    },
  });
  await show("#/", "Übersicht");
  expect(
    screen
      .getByRole("link", { name: "An Impfungen erinnern lassen?" })
      .getAttribute("href"),
  ).toBe("#/einstellungen");
  expect(document.body.textContent).not.toMatch(/\bGTD\b/);
  cleanup();

  await show("#/einstellungen", "Einstellungen");
  const section = screen.getByRole("region", { name: "Erinnerungen" });
  expect(
    within(section)
      .getAllByRole("radio")
      .map((r) => r.getAttribute("aria-checked")),
  ).toEqual(["false", "false"]);
  expect(document.body.textContent).not.toMatch(/\bGTD\b/);
});

it("das Wiederherstellen einer Sicherung mit Ziel gtd ersetzt die Wahl des Geräts durch „nicht gewählt“", async () => {
  // Review Focus 5 über den echten Weg: Datei lesen und wiederherstellen.
  await seed({
    persons: [testPerson()],
    settings: { ...DEFAULT_SETTINGS, reminderTarget: "calendar" },
  });
  const { data } = await renderWithData(null);
  expect(data().reminderTarget).toBe("calendar");
  const backup = parseBackup(
    serializeBackup(
      createBackup(
        {
          persons: [testPerson()],
          vaccinations: [],
          decisions: [],
          settings: {
            ...DEFAULT_SETTINGS,
            reminderTarget: "gtd",
            gtdUrl: "https://gtd.example/impfpass",
          },
        },
        new Date("2026-12-13T10:00:00Z"),
      ),
    ),
  );

  await act(() => data().actions.restore(backup));

  expect(data().settings.reminderTarget).toBe("gtd");
  expect(data().reminderTarget).toBeNull();
  expect(data().gtd.changes).toEqual({ upserts: [], cancels: [] });
  expect(data().calendar.changes).toEqual({ add: [], remove: [], expired: [] });
  // Die Termine stehen bereit, damit die Übersicht Erinnerungen anbietet.
  expect(data().calendar.events.length).toBeGreaterThan(0);
});

it("#/kalender gibt es auch in der öffentlichen Fassung", async () => {
  await seed({
    persons: [testPerson()],
    settings: { ...DEFAULT_SETTINGS, reminderTarget: "calendar" },
  });
  await show("#/kalender", "In den Kalender übernehmen");
  expect(
    screen.getByRole("button", { name: "Kalenderdatei speichern" }),
  ).toBeTruthy();
  expect(document.body.textContent).not.toMatch(/\bGTD\b|, Stand /);
});

it("in der öffentlichen Fassung nennt die Rückfrage bei Ziel Kalender die Termine, nicht GTD", async () => {
  await seed({
    persons: [
      testPerson(),
      testPerson({
        id: "p2",
        name: "Ben",
        createdAt: "2026-11-28T10:00:00.000Z",
      }),
    ],
    settings: { ...DEFAULT_SETTINGS, reminderTarget: "calendar" },
  });
  const user = userEvent.setup();
  await show("#/einstellungen", "Einstellungen");
  const section = screen.getByRole("region", { name: "Profile" });
  const [, benRow] = within(section).getAllByRole("listitem");
  await user.click(within(benRow).getByRole("button", { name: "Löschen" }));

  const dialog = await screen.findByRole("alertdialog");
  expect(dialog.textContent).toContain(
    "Die Kalender-Termine dieses Profils nennt ImpfPass danach zum Löschen.",
  );
  expect(dialog.textContent).not.toMatch(/\bGTD\b/);
});

describe("Erinnerungen in der öffentlichen Fassung", () => {
  const DAY = "2026-12-13";
  const persons = [
    testPerson(),
    testPerson({
      id: "p2",
      name: "Ben",
      createdAt: "2026-11-28T10:00:00.000Z",
    }),
  ];
  /** Für wen die App Empfehlungen ausgewertet hat. */
  const evaluated = () => vi.mocked(evaluate).mock.calls.map(([p]) => p.id);

  beforeEach(() => {
    vi.stubEnv("VITE_EDITION", "public");
    vi.mocked(evaluate).mockClear();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("in der öffentlichen Fassung zählt reminderTarget gtd als nicht gewählt", async () => {
    // Review Focus 5: etwa aus einer Sicherung der eigenen Fassung.
    await seed({
      persons,
      settings: {
        ...DEFAULT_SETTINGS,
        reminderTarget: "gtd",
        gtdUrl: "https://gtd.example/impfpass",
      },
    });
    const { data } = await renderWithData(null, "/", { today: DAY });
    expect(data().reminderTarget).toBeNull();
    expect(data().gtd.reminders).toEqual([]);
    expect(data().gtd.changes).toEqual({ upserts: [], cancels: [] });
    expect(data().calendar.changes.add).toEqual([]);
    // Es gäbe etwas anzubieten.
    expect(data().calendar.events.length).toBeGreaterThan(0);
  });

  it("die öffentliche Fassung berechnet bei Ziel Kalender Termine für alle Profile", async () => {
    await seed({
      persons,
      settings: { ...DEFAULT_SETTINGS, reminderTarget: "calendar" },
    });
    const { data } = await renderWithData(null, "/", { today: DAY });
    const titles = data().calendar.changes.add.map((e) => e.title);
    expect(titles.some((t) => t.startsWith("Christa: "))).toBe(true);
    expect(titles.some((t) => t.startsWith("Ben: "))).toBe(true);
    expect(JSON.stringify(data().calendar.events)).not.toMatch(
      /\bGTD\b|, Stand /,
    );
    expect(evaluated()).toContain("p2");
  });

  it("bei Ziel Aus wertet die App alle Profile aus, für die Dringlichkeit", async () => {
    await seed({
      persons,
      settings: { ...DEFAULT_SETTINGS, reminderTarget: "off" },
    });
    const { data } = await renderWithData(null, "/", { today: DAY });
    expect(evaluated()).toContain("p1");
    expect(evaluated()).toContain("p2");
    // Alle auszuwerten erzeugt bei „Aus“ nichts für den Kalender.
    expect(data().calendar.events).toEqual([]);
    expect(data().calendar.changes).toEqual({
      add: [],
      remove: [],
      expired: [],
    });
  });
});
