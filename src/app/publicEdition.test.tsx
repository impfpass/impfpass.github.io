import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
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
  "Deine Daten bleiben auf diesem Gerät. ImpfPass schickt nichts ins Internet. Daten verlassen das Gerät nur, wenn du es selbst auslöst, zum Beispiel beim Speichern einer Sicherung.";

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

it("die Info-Seite nennt den Datenschutz-Satz ohne GTD", async () => {
  await seedWithAddress();
  await show("#/einstellungen/info", "Info");
  expect(screen.getByText(PRIVACY)).toBeTruthy();
});

it("der Stummel liefert keine Erinnerungen und übergibt nichts", () => {
  expect(gtdFeature.available).toBe(false);
  expect(gtdFeature.Screen).toBeNull();
  expect(gtdFeature.SettingsSection).toBeNull();
  expect(gtdFeature.profileDeleteNote).toBeNull();
  expect(gtdFeature.pendingChangesAll([], [])).toEqual({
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

  it("bei Ziel Aus wertet die App nur das angezeigte Profil aus", async () => {
    await seed({
      persons,
      settings: { ...DEFAULT_SETTINGS, reminderTarget: "off" },
    });
    await show("#/", "Übersicht");
    expect(evaluated()).toContain("p1");
    expect(evaluated()).not.toContain("p2");
  });
});
