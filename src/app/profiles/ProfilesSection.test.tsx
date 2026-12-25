import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DEFAULT_SETTINGS } from "@/core/model";
import { openRepository } from "@/core/storage/repository";
import {
  renderWithData,
  seed,
  testPerson,
  testVaccination,
} from "@/test/helpers";
import { App } from "../App";
import { SettingsScreen } from "../settings/SettingsScreen";

const ben = testPerson({
  id: "p2",
  name: "Ben",
  birthDate: "1970-02-01",
  createdAt: "2026-11-28T10:00:00.000Z",
});

const section = () => screen.getByRole("region", { name: "Profile" });
const row = (name: string) =>
  within(section())
    .getAllByRole("listitem")
    .find((li) => li.textContent?.startsWith(name))!;

it("der Abschnitt Profile listet alle Profile und markiert das angezeigte", async () => {
  await seed({ persons: [testPerson(), ben] });
  await renderWithData(<SettingsScreen />, "/einstellungen");

  const headings = screen.getAllByRole("heading", { level: 2 });
  expect(headings[0].textContent).toBe("Profile");
  const items = within(section()).getAllByRole("listitem");
  expect(items).toHaveLength(2);
  expect(within(row("Christa")).getByText("angezeigt")).toBeTruthy();
  expect(
    within(row("Christa")).queryByRole("button", { name: "Anzeigen" }),
  ).toBeNull();
  expect(
    within(row("Ben")).getByRole("button", { name: "Anzeigen" }),
  ).toBeTruthy();
  const links = within(section())
    .getAllByRole("link")
    .map((a) => [a.textContent, a.getAttribute("href")]);
  expect(links).toEqual([
    ["Profil hinzufügen", "#/profile/neu"],
    ["Profile weitergeben", "#/profile/weitergeben"],
    ["Profile übernehmen", "#/profile/uebernehmen"],
  ]);
});

it("„Anzeigen“ wechselt das Profil, und die Formulare zeigen dessen Angaben", async () => {
  await seed({ persons: [testPerson(), ben] });
  const user = userEvent.setup();
  const { data } = await renderWithData(<SettingsScreen />, "/einstellungen");

  await user.click(
    within(row("Ben")).getByRole("button", { name: "Anzeigen" }),
  );

  await waitFor(() => expect(data().person?.id).toBe("p2"));
  expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe("Ben");
  expect(
    screen.getByRole("heading", { level: 1, name: "Einstellungen" }),
  ).toBeTruthy();
  expect(within(row("Ben")).getByText("angezeigt")).toBeTruthy();
});

it("bei nur einem Profil gibt es kein „Löschen“", async () => {
  await seed({});
  await renderWithData(<SettingsScreen />, "/einstellungen");
  expect(
    within(section()).queryByRole("button", { name: "Löschen" }),
  ).toBeNull();
});

it("Löschen fragt nach, nennt Name und Zahl der Impfungen und löscht erst nach Bestätigung", async () => {
  await seed({
    persons: [testPerson(), ben],
    vaccinations: [testVaccination(), testVaccination({ id: "v2" })],
  });
  const user = userEvent.setup();
  const { data } = await renderWithData(<SettingsScreen />, "/einstellungen");

  await user.click(
    within(row("Christa")).getByRole("button", { name: "Löschen" }),
  );
  let dialog = await screen.findByRole("alertdialog", {
    name: "Profil von Christa löschen?",
  });
  expect(
    within(dialog).getByText(
      "Christa und 2 Impfungen werden von diesem Gerät gelöscht. Zurückholen lässt sich das nur mit einer Sicherung.",
    ),
  ).toBeTruthy();
  await user.click(within(dialog).getByRole("button", { name: "Abbrechen" }));
  expect(data().persons).toHaveLength(2);

  await user.click(
    within(row("Christa")).getByRole("button", { name: "Löschen" }),
  );
  dialog = await screen.findByRole("alertdialog");
  await user.click(within(dialog).getByRole("button", { name: "Löschen" }));

  await waitFor(() => expect(data().persons.map((p) => p.id)).toEqual(["p2"]));
  expect(data().person?.id).toBe("p2");
  const repo = await openRepository();
  expect((await repo.getPersons()).map((p) => p.id)).toEqual(["p2"]);
  expect(await repo.getVaccinations("p1")).toEqual([]);
});

const WITH_ADDRESS = {
  ...DEFAULT_SETTINGS,
  gtdUrl: "https://gtd.example/impfpass",
};
const GTD_NOTE =
  "Die Erinnerungen dieses Profils zieht die nächste GTD-Übergabe zurück.";
const CALENDAR_NOTE =
  "Die Kalender-Termine dieses Profils nennt ImpfPass danach zum Löschen.";

it("bei Ziel Kalender nennt die Rückfrage die Kalender-Termine", async () => {
  await seed({
    persons: [testPerson(), ben],
    settings: { ...WITH_ADDRESS, reminderTarget: "calendar" },
  });
  const user = userEvent.setup();
  await renderWithData(<SettingsScreen />, "/einstellungen");

  await user.click(within(row("Ben")).getByRole("button", { name: "Löschen" }));
  const dialog = await screen.findByRole("alertdialog");
  const description = document.getElementById(
    dialog.getAttribute("aria-describedby")!,
  )!;
  expect(description.textContent).toContain(CALENDAR_NOTE);
  expect(description.textContent).not.toContain(GTD_NOTE);
});

it.each([
  ["ohne Wahl", DEFAULT_SETTINGS],
  ["bei Aus", { ...WITH_ADDRESS, reminderTarget: "off" as const }],
])(
  "%s hat die Rückfrage keinen Zusatz zu Erinnerungen",
  async (_name, settings) => {
    await seed({ persons: [testPerson(), ben], settings });
    const user = userEvent.setup();
    await renderWithData(<SettingsScreen />, "/einstellungen");

    await user.click(
      within(row("Ben")).getByRole("button", { name: "Löschen" }),
    );
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog.textContent).toContain("Das Profil von Ben wird");
    expect(dialog.textContent).not.toContain(GTD_NOTE);
    expect(dialog.textContent).not.toContain(CALENDAR_NOTE);
  },
);

it("in der eigenen Fassung nennt die Rückfrage den Rückzug der Erinnerungen", async () => {
  await seed({ persons: [testPerson(), ben], settings: WITH_ADDRESS });
  const user = userEvent.setup();
  await renderWithData(<SettingsScreen />, "/einstellungen");

  await user.click(within(row("Ben")).getByRole("button", { name: "Löschen" }));
  const dialog = await screen.findByRole("alertdialog");
  expect(
    within(dialog).getByText(
      "Die Erinnerungen dieses Profils zieht die nächste GTD-Übergabe zurück.",
    ),
  ).toBeTruthy();
  expect(
    within(dialog).getByText(
      "Das Profil von Ben wird von diesem Gerät gelöscht. Zurückholen lässt sich das nur mit einer Sicherung.",
    ),
  ).toBeTruthy();
});

it("den GTD-Hinweis lesen Screenreader mit der Rückfrage vor", async () => {
  await seed({ persons: [testPerson(), ben], settings: WITH_ADDRESS });
  const user = userEvent.setup();
  await renderWithData(<SettingsScreen />, "/einstellungen");

  await user.click(within(row("Ben")).getByRole("button", { name: "Löschen" }));
  const dialog = await screen.findByRole("alertdialog");
  const description = document.getElementById(
    dialog.getAttribute("aria-describedby")!,
  )!;
  expect(description.textContent).toContain(
    "Das Profil von Ben wird von diesem Gerät gelöscht.",
  );
  expect(description.textContent).toContain(
    "Die Erinnerungen dieses Profils zieht die nächste GTD-Übergabe zurück.",
  );
});

it("die Zahl der Impfungen in der Rückfrage liest die Datenbank nicht erneut", async () => {
  await seed({
    persons: [testPerson(), ben],
    vaccinations: [testVaccination({ id: "b1", personId: "p2" })],
  });
  const user = userEvent.setup();
  let reads = 0;
  await renderWithData(<SettingsScreen />, "/einstellungen", {
    open: async () => {
      const repo = await openRepository();
      return {
        ...repo,
        exportAll: () => {
          reads += 1;
          return repo.exportAll();
        },
      };
    },
  });

  await user.click(within(row("Ben")).getByRole("button", { name: "Löschen" }));
  const dialog = await screen.findByRole("alertdialog");
  expect(
    within(dialog).getByText(
      "Ben und 1 Impfung werden von diesem Gerät gelöscht. Zurückholen lässt sich das nur mit einer Sicherung.",
    ),
  ).toBeTruthy();
  // Einmal beim Laden der App. Liest künftig ein anderer Abschnitt der
  // Einstellungen beim Öffnen, zählt das hier mit.
  expect(reads).toBe(1);
});

describe("Fokus nach dem Löschen", () => {
  /**
   * Löscht Ben; fertig ist es, wenn das Ergebnis läuft. `closing`: Der Dialog
   * ist dann noch dabei, sich zu schließen.
   */
  async function deleteBen({ closing = false } = {}) {
    await seed({ persons: [testPerson(), ben] });
    let finish = () => {};
    const held = new Promise<void>((resolve) => (finish = resolve));
    await renderWithData(<SettingsScreen />, "/einstellungen", {
      open: async () => {
        const repo = await openRepository();
        return {
          ...repo,
          deletePerson: (id) => held.then(() => repo.deletePerson(id)),
        };
      },
    });
    await userEvent.click(
      within(row("Ben")).getByRole("button", { name: "Löschen" }),
    );
    const dialog = await screen.findByRole("alertdialog");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Löschen" }),
    );
    if (closing) {
      expect(dialog.dataset.state).toBe("closed");
      expect(dialog.contains(document.activeElement)).toBe(true);
    } else {
      await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    }
    return async () => {
      await act(async () => finish());
      await waitFor(() => expect(row("Ben")).toBeUndefined());
    };
  }
  const heading = () => within(section()).getByRole("heading");

  it("liegt er noch in der Zeile, geht er auf die Überschrift", async () => {
    const finish = await deleteBen();
    await waitFor(() =>
      expect(row("Ben").contains(document.activeElement)).toBe(true),
    );
    await finish();
    expect(document.activeElement).toBe(heading());
  });

  it("liegt er noch im Dialog, der sich gerade schließt, ebenso", async () => {
    // Im Browser bleibt der Dialog da, bis er ausgeblendet ist. Radix liest das
    // an einem Stil ab, der sich mit dem Element ändert; in jsdom tut er es nicht.
    const read = window.getComputedStyle;
    const styles = vi
      .spyOn(window, "getComputedStyle")
      .mockImplementation((element) => {
        const style = read(element);
        Object.defineProperty(style, "animationName", {
          get: () => element.getAttribute("data-state") ?? "none",
        });
        return style;
      });
    onTestFinished(() => styles.mockRestore());
    const finish = await deleteBen({ closing: true });
    await finish();
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(document.activeElement).toBe(heading());
  });

  it("ist er verloren, ebenso", async () => {
    const finish = await deleteBen();
    act(() => (document.activeElement as HTMLElement).blur());
    await finish();
    expect(document.activeElement).toBe(heading());
  });

  it("ist man inzwischen woanders, bleibt er dort", async () => {
    const finish = await deleteBen();
    const link = screen.getByRole("link", { name: "Profil hinzufügen" });
    act(() => link.focus());
    await finish();
    expect(document.activeElement).toBe(link);
  });
});

it("scheitert das Löschen, bleibt das Profil mit einem Hinweis", async () => {
  await seed({ persons: [testPerson(), ben] });
  const user = userEvent.setup();
  window.location.hash = "#/einstellungen";
  render(
    <App
      tourOnStart={false}
      open={async () => ({
        ...(await openRepository()),
        deletePerson: () => Promise.reject(new Error("kaputt")),
      })}
    />,
  );
  await screen.findByRole("heading", { level: 1, name: "Einstellungen" });

  await user.click(within(row("Ben")).getByRole("button", { name: "Löschen" }));
  const dialog = await screen.findByRole("alertdialog");
  await user.click(within(dialog).getByRole("button", { name: "Löschen" }));

  expect((await screen.findByRole("alert")).textContent).toBe(
    "Das Löschen hat nicht geklappt. Das Profil ist unverändert.",
  );
  expect(within(section()).getAllByRole("listitem")).toHaveLength(2);
});

describe("Punkt neben dem Namen", () => {
  const choice = () =>
    within(section()).getByRole("radiogroup", {
      name: "Punkt neben dem Namen",
    });
  const option = (name: string) =>
    within(choice()).getByRole("radio", { name });
  const help = () =>
    document.getElementById(choice().getAttribute("aria-describedby")!)
      ?.textContent;

  it("ohne Wahl gilt „Alle Profile“, und ein Tipp auf „Nur dieses Profil“ wird gespeichert", async () => {
    await seed({ persons: [testPerson(), ben] });
    const user = userEvent.setup();
    const { data } = await renderWithData(<SettingsScreen />, "/einstellungen");

    expect(option("Alle Profile").getAttribute("aria-checked")).toBe("true");
    expect(help()).toBe(
      "Der Punkt zeigt das Dringendste aus allen Profilen. Bei wem es ansteht, siehst du nach einem Tipp auf den Namen.",
    );

    await user.click(option("Nur dieses Profil"));

    await waitFor(() => expect(data().settings.dotScope).toBe("shown"));
    expect(option("Nur dieses Profil").getAttribute("aria-checked")).toBe(
      "true",
    );
    expect(help()).toBe(
      "Der Punkt zeigt nur, was beim angezeigten Profil ansteht. Wie es bei den anderen aussieht, siehst du nach einem Tipp auf den Namen.",
    );
    expect((await (await openRepository()).getSettings()).dotScope).toBe(
      "shown",
    );
  });

  it("bei nur einem Profil gibt es die Wahl nicht", async () => {
    await seed({});
    await renderWithData(<SettingsScreen />, "/einstellungen");
    expect(within(section()).queryByRole("radiogroup")).toBeNull();
  });

  it("scheitert das Speichern, bleibt die Wahl mit einem Hinweis", async () => {
    await seed({ persons: [testPerson(), ben] });
    const user = userEvent.setup();
    window.location.hash = "#/einstellungen";
    render(
      <App
        tourOnStart={false}
        open={async () => ({
          ...(await openRepository()),
          saveSettings: () => Promise.reject(new Error("kaputt")),
        })}
      />,
    );
    await screen.findByRole("heading", { level: 1, name: "Einstellungen" });

    await user.click(option("Nur dieses Profil"));

    expect((await within(section()).findByRole("alert")).textContent).toBe(
      "Speichern hat nicht geklappt. Bitte versuche es noch einmal.",
    );
    expect(option("Alle Profile").getAttribute("aria-checked")).toBe("true");
  });
});
