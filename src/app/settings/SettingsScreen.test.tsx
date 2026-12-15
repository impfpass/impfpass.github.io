import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Router } from "wouter";
import { useHashLocation } from "wouter/use-hash-location";
import { AppDataProvider } from "@/app/data/AppData";
import { createBackup } from "@/core/formats/backup";
import {
  DEFAULT_ANSWERS,
  DEFAULT_SETTINGS,
  type CalendarState,
} from "@/core/model";
import { openRepository } from "@/core/storage/repository";
import { renderWithData, seed, testPerson } from "@/test/helpers";
import { InfoScreen } from "./InfoScreen";
import { SettingsScreen } from "./SettingsScreen";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("Profil ändern speichert Name und Geburtsdatum", async () => {
  await seed({ persons: [testPerson()] });
  const user = userEvent.setup();
  const { data } = await renderWithData(<SettingsScreen />, "/einstellungen");

  const name = screen.getByLabelText("Name");
  await user.clear(name);
  await user.type(name, "Christa M.");
  await user.click(screen.getByRole("button", { name: "Profil speichern" }));

  await waitFor(() => expect(data().person?.name).toBe("Christa M."));
  expect(data().person?.birthDate).toBe("1967-03-15");
  expect(await screen.findByText("Gespeichert.")).toBeTruthy();
});

it("Profil: Geburtsdatum in der Zukunft wird abgelehnt", async () => {
  await seed({ persons: [testPerson()] });
  const user = userEvent.setup();
  const { data } = await renderWithData(<SettingsScreen />, "/einstellungen");

  const birth = screen.getByLabelText("Geburtsdatum");
  await user.clear(birth);
  await user.type(birth, "2999-01-01");
  await user.click(screen.getByRole("button", { name: "Profil speichern" }));

  expect(
    await screen.findByText("Das Geburtsdatum liegt in der Zukunft."),
  ).toBeTruthy();
  expect(data().person?.birthDate).toBe("1967-03-15");
  expect(document.activeElement).toBe(birth);
});

it("Sicherung speichern merkt sich das Datum der letzten Sicherung", async () => {
  await seed({});
  vi.stubGlobal("navigator", {
    canShare: () => true,
    share: vi.fn().mockResolvedValue(undefined),
  });
  const user = userEvent.setup();
  const { data } = await renderWithData(<SettingsScreen />, "/einstellungen");

  expect(screen.getByText("Noch keine Sicherung gespeichert.")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Sicherung speichern" }));

  await waitFor(() => expect(data().settings.lastBackupAt).toBeDefined());
  expect(
    screen.getByText(/Letzte Sicherung: \d{2}\.\d{2}\.\d{4}/),
  ).toBeTruthy();
});

it("abgebrochene Sicherung ändert das Datum nicht", async () => {
  await seed({});
  vi.stubGlobal("navigator", {
    canShare: () => true,
    share: vi.fn().mockRejectedValue(new DOMException("", "AbortError")),
  });
  const user = userEvent.setup();
  const { data } = await renderWithData(<SettingsScreen />, "/einstellungen");

  await user.click(screen.getByRole("button", { name: "Sicherung speichern" }));
  await waitFor(() =>
    expect(
      (
        screen.getByRole("button", {
          name: "Sicherung speichern",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false),
  );
  expect(data().settings.lastBackupAt).toBeUndefined();
});

it("verlinkt die Info-Seite", async () => {
  await seed({});
  await renderWithData(<SettingsScreen />, "/einstellungen");
  expect(screen.getByRole("link", { name: /Info/ }).getAttribute("href")).toBe(
    "#/einstellungen/info",
  );
});

it("verlinkt „Impfungen übernehmen“", async () => {
  await seed({});
  await renderWithData(<SettingsScreen />, "/einstellungen");
  expect(
    screen.getByRole("heading", { name: "Impfungen übernehmen" }),
  ).toBeTruthy();
  expect(
    screen.getByText(
      "Alte Impfungen vom PC holen, per QR-Code, Datei oder Text.",
    ),
  ).toBeTruthy();
  expect(
    screen
      .getByRole("link", { name: "Impfungen übernehmen" })
      .getAttribute("href"),
  ).toBe("#/uebernehmen");
});

it("die Abschnitte nennen den Namen des angezeigten Profils", async () => {
  await seed({});
  await renderWithData(<SettingsScreen />, "/einstellungen");
  expect(
    screen.getByRole("heading", { level: 2, name: "Profil von Christa" }),
  ).toBeTruthy();
  expect(
    screen.getByRole("heading", { level: 2, name: "Angaben von Christa" }),
  ).toBeTruthy();
});

it("die Übertragung vom PC nennt das Profil", async () => {
  await seed({});
  await renderWithData(<SettingsScreen />, "/einstellungen");
  expect(
    screen.getByText("Die Impfungen kommen zum Profil von Christa."),
  ).toBeTruthy();
});

it("Info nennt Hinweis, Datenschutz und Version", async () => {
  await seed({});
  await renderWithData(<InfoScreen />, "/einstellungen/info");
  expect(
    screen.getByText(/ImpfPass ersetzt keine ärztliche Beratung\./),
  ).toBeTruthy();
  expect(
    screen.getByText(/ImpfPass schickt nichts ins Internet\./),
  ).toBeTruthy();
  expect(
    screen.getByText(
      "Die Sicherung enthält deine Impfdaten. Bewahre sie sicher auf.",
    ),
  ).toBeTruthy();
  expect(screen.getByText(/Version \d+\.\d+\.\d+/)).toBeTruthy();
});

it("Vorlauf und Saison-Tag werden sofort gespeichert", async () => {
  await seed({});
  const user = userEvent.setup();
  const { data } = await renderWithData(<SettingsScreen />, "/einstellungen");

  await user.selectOptions(screen.getByLabelText("Vorlauf"), "3");
  await waitFor(() => expect(data().settings.leadMonths).toBe(3));
  await user.selectOptions(screen.getByLabelText("Saison-Tag"), "1. Oktober");
  await waitFor(() => expect(data().settings.seasonDay).toBe("10-01"));
  expect(data().settings.leadMonths).toBe(3);
});

it("geänderte Angaben werden sofort gespeichert, ohne Knopf", async () => {
  await seed({});
  const user = userEvent.setup();
  const { data } = await renderWithData(<SettingsScreen />, "/einstellungen");
  expect(
    screen.queryByRole("button", { name: "Angaben speichern" }),
  ).toBeNull();

  await user.click(
    screen.getByRole("switch", { name: "Ich habe eine chronische Erkrankung" }),
  );
  await waitFor(() => expect(data().person?.answers.chronicIllness).toBe(true));
  await user.click(screen.getByRole("radio", { name: "Nein" }));
  await waitFor(() => expect(data().person?.answers.fsme).toBe("no"));
  await user.click(
    screen.getByRole("checkbox", {
      name: "Ich arbeite in einer Kita, Schule oder anderen Gemeinschaftseinrichtung.",
    }),
  );
  await waitFor(() =>
    expect(data().person?.answers.job.communityFacility).toBe(true),
  );
  expect(data().person?.answers.chronicIllness).toBe(true);
  expect(data().person?.answers.fsme).toBe("no");
});

it("Angaben: scheitert das Speichern, erscheint ein Hinweis und der Schalter springt zurück", async () => {
  await seed({ persons: [testPerson()] });
  window.location.hash = "/einstellungen";
  render(
    <AppDataProvider
      today="2026-11-27"
      open={async (events) => ({
        ...(await openRepository(events)),
        savePerson: () => Promise.reject(new Error("kaputt")),
      })}
    >
      <Router hook={useHashLocation}>
        <SettingsScreen />
      </Router>
    </AppDataProvider>,
  );
  const user = userEvent.setup();
  const chronic = await screen.findByRole("switch", {
    name: "Ich habe eine chronische Erkrankung",
  });

  await user.click(chronic);

  expect((await screen.findByRole("alert")).textContent).toBe(
    "Speichern hat nicht geklappt. Bitte versuche es noch einmal.",
  );
  expect(chronic.getAttribute("aria-checked")).toBe("false");
});

it("Angaben: eigener Einleitungssatz ohne Verweis auf die Einstellungen", async () => {
  await seed({});
  await renderWithData(<SettingsScreen />, "/einstellungen");
  expect(
    screen.getByText(
      "Manche Impfungen empfiehlt die STIKO nur bestimmten Menschen. Diese Angaben bleiben auf diesem Gerät.",
    ),
  ).toBeTruthy();
  expect(screen.queryByText(/später in den Einstellungen/)).toBeNull();
});

it("FSME auf „Ja“ hebt ein früheres „Nein“ zur FSME-Nachfrage auf", async () => {
  await seed({
    decisions: [
      {
        personId: "p1",
        recommendationId: "tbe",
        kind: "declined",
        at: "2026-11-20T10:00:00.000Z",
      },
    ],
  });
  const user = userEvent.setup();
  const { data } = await renderWithData(<SettingsScreen />, "/einstellungen");
  expect(data().decisions).toHaveLength(1);

  await user.click(screen.getByRole("radio", { name: "Ja" }));

  await waitFor(() => expect(data().person?.answers.fsme).toBe("yes"));
  await waitFor(() => expect(data().decisions).toEqual([]));
});

it("Profil speichert Blutgruppe, Rhesusfaktor und Rhesusformel", async () => {
  await seed({ persons: [testPerson()] });
  const user = userEvent.setup();
  const { data } = await renderWithData(<SettingsScreen />, "/einstellungen");

  expect(
    screen.getByText(/Vor einer Bluttransfusion bestimmt die Klinik/),
  ).toBeTruthy();
  await user.click(screen.getByRole("radio", { name: "A" }));
  await user.click(screen.getByRole("radio", { name: "negativ" }));
  await user.type(screen.getByLabelText("Rhesusformel"), "CcD.ee");
  await user.click(screen.getByRole("button", { name: "Profil speichern" }));

  await waitFor(() => expect(data().person?.bloodGroup).toBe("A"));
  expect(data().person?.rhesus).toBe("negative");
  expect(data().person?.rhesusFormula).toBe("CcD.ee");
});

it("gespeicherte Blutgruppe ist ausgewählt und lässt sich entfernen", async () => {
  await seed({
    persons: [
      testPerson({
        bloodGroup: "B",
        rhesus: "positive",
        rhesusFormula: "CCD.ee",
      }),
    ],
  });
  const user = userEvent.setup();
  const { data } = await renderWithData(<SettingsScreen />, "/einstellungen");

  const b = screen.getByRole("radio", { name: "B" });
  expect(b.getAttribute("aria-checked")).toBe("true");
  expect(
    screen.getByRole("radio", { name: "positiv" }).getAttribute("aria-checked"),
  ).toBe("true");
  const formula = screen.getByLabelText("Rhesusformel");
  expect((formula as HTMLInputElement).value).toBe("CCD.ee");

  await user.click(b);
  await user.clear(formula);
  await user.type(formula, "   ");
  await user.click(screen.getByRole("button", { name: "Profil speichern" }));

  await waitFor(() => expect(data().person?.bloodGroup).toBeUndefined());
  expect(data().person?.rhesusFormula).toBeUndefined();
  expect(data().person?.rhesus).toBe("positive");
});

it("Name ändern lässt die Blutgruppe unverändert", async () => {
  await seed({
    persons: [
      testPerson({
        bloodGroup: "AB",
        rhesus: "negative",
        rhesusFormula: "ccddee",
      }),
    ],
  });
  const user = userEvent.setup();
  const { data } = await renderWithData(<SettingsScreen />, "/einstellungen");

  const name = screen.getByLabelText("Name");
  await user.clear(name);
  await user.type(name, "Christa M.");
  await user.click(screen.getByRole("button", { name: "Profil speichern" }));

  await waitFor(() => expect(data().person?.name).toBe("Christa M."));
  expect(data().person?.bloodGroup).toBe("AB");
  expect(data().person?.rhesus).toBe("negative");
  expect(data().person?.rhesusFormula).toBe("ccddee");
});

it("die Rhesusformel nimmt höchstens 20 Zeichen auf", async () => {
  await seed({ persons: [testPerson()] });
  const user = userEvent.setup();
  await renderWithData(<SettingsScreen />, "/einstellungen");
  const formula = screen.getByLabelText<HTMLInputElement>("Rhesusformel");
  await user.type(formula, "CcD.ee".repeat(5));
  expect(formula.value).toBe("CcD.ee".repeat(5).slice(0, 20));
});

it("Blutgruppe: Hinweis zum Aufheben der Auswahl, Hinweis bezieht sich auf die Blutgruppe", async () => {
  await seed({ persons: [testPerson()] });
  await renderWithData(<SettingsScreen />, "/einstellungen");
  expect(
    screen.getByText("Noch einmal tippen hebt die Auswahl auf."),
  ).toBeTruthy();
  expect(
    screen.getByText(/Die Angaben zur Blutgruppe sind zum Nachschauen/),
  ).toBeTruthy();
  expect(
    screen
      .getByRole("radiogroup", { name: "Blutgruppe" })
      .getAttribute("aria-describedby"),
  ).toBeTruthy();
});

it("nach dem Wiederherstellen derselben Person zeigen die Formulare die Angaben aus der Sicherung", async () => {
  await seed({ persons: [testPerson({ bloodGroup: "B" })] });
  const { data } = await renderWithData(<SettingsScreen />, "/einstellungen");
  expect(
    screen.getByRole("radio", { name: "B" }).getAttribute("aria-checked"),
  ).toBe("true");

  const backup = createBackup(
    {
      persons: [
        testPerson({
          name: "Christa M.",
          bloodGroup: "A",
          rhesusFormula: "CcD.ee",
          answers: { ...DEFAULT_ANSWERS, fsme: "yes" },
        }),
      ],
      vaccinations: [],
      decisions: [],
      settings: DEFAULT_SETTINGS,
    },
    new Date("2026-11-20T09:00:00Z"),
  );
  await act(() => data().actions.restore(backup));

  expect(screen.getByLabelText<HTMLInputElement>("Name").value).toBe(
    "Christa M.",
  );
  expect(
    screen.getByRole("radio", { name: "A" }).getAttribute("aria-checked"),
  ).toBe("true");
  expect(screen.getByLabelText<HTMLInputElement>("Rhesusformel").value).toBe(
    "CcD.ee",
  );
  expect(
    screen.getByRole("radio", { name: "Ja" }).getAttribute("aria-checked"),
  ).toBe("true");
});

it("eine Angabe zur Person lässt einen noch nicht gespeicherten Namen stehen", async () => {
  await seed({ persons: [testPerson()] });
  const user = userEvent.setup();
  const { data } = await renderWithData(<SettingsScreen />, "/einstellungen");
  const name = screen.getByLabelText<HTMLInputElement>("Name");
  await user.clear(name);
  await user.type(name, "Christa M.");
  await user.click(screen.getByRole("radio", { name: "Ja" }));
  await waitFor(() => expect(data().person?.answers.fsme).toBe("yes"));
  expect(screen.getByLabelText<HTMLInputElement>("Name").value).toBe(
    "Christa M.",
  );
});

describe("GTD-Übergabe", () => {
  it("speichert die Adresse ohne Leerzeichen und verlinkt dann die Übergabe", async () => {
    await seed({ settings: { ...DEFAULT_SETTINGS, reminderTarget: "gtd" } });
    const user = userEvent.setup();
    const { data } = await renderWithData(<SettingsScreen />, "/einstellungen");
    expect(
      screen.queryByRole("link", { name: "Ins GTD übernehmen" }),
    ).toBeNull();

    await user.type(
      screen.getByLabelText("Adresse der Übernahmeseite"),
      "  https://gtd.example/de/impfpass ",
    );
    await user.click(screen.getByRole("button", { name: "Adresse speichern" }));

    await waitFor(() =>
      expect(data().settings.gtdUrl).toBe("https://gtd.example/de/impfpass"),
    );
    expect(
      screen
        .getByRole("link", { name: "Ins GTD übernehmen" })
        .getAttribute("href"),
    ).toBe("#/gtd");
  });

  it("Review Focus 3: eine unvollständige Adresse wird nicht gespeichert", async () => {
    await seed({ settings: { ...DEFAULT_SETTINGS, reminderTarget: "gtd" } });
    const user = userEvent.setup();
    const { data } = await renderWithData(<SettingsScreen />, "/einstellungen");

    const field = screen.getByLabelText("Adresse der Übernahmeseite");
    await user.type(field, "gtd.example");
    await user.click(screen.getByRole("button", { name: "Adresse speichern" }));

    const error = await screen.findByText(
      "Bitte gib eine vollständige Adresse ein, die mit https:// beginnt.",
    );
    expect(field.getAttribute("aria-invalid")).toBe("true");
    expect(field.getAttribute("aria-describedby")).toBe(error.id);
    expect(data().settings.gtdUrl).toBeUndefined();
  });

  it("ein leeres Feld schaltet die Übergabe aus", async () => {
    await seed({
      settings: { ...DEFAULT_SETTINGS, gtdUrl: "https://gtd.example/x" },
    });
    const user = userEvent.setup();
    const { data } = await renderWithData(<SettingsScreen />, "/einstellungen");

    const field = screen.getByLabelText("Adresse der Übernahmeseite");
    expect((field as HTMLInputElement).value).toBe("https://gtd.example/x");
    await user.clear(field);
    await user.click(screen.getByRole("button", { name: "Adresse speichern" }));

    await waitFor(() => expect("gtdUrl" in data().settings).toBe(false));
    expect(await screen.findByText("Gespeichert.")).toBeTruthy();
    // „GTD“ bleibt gewählt, das Adressfeld verschwindet nicht unter den Fingern.
    expect(data().reminderTarget).toBe("gtd");
    expect(screen.getByLabelText("Adresse der Übernahmeseite")).toBeTruthy();
  });
});

describe("Ziel der Erinnerungen", () => {
  const QUESTION = "Wohin sollen Erinnerungen gehen?";
  const CALENDAR_HELP =
    "Die Erinnerungen kommen als Kalenderdatei (.ics) in den Kalender deines Handys. ImpfPass merkt sich, was schon drin ist.";
  const region = () => screen.getByRole("region", { name: "Erinnerungen" });
  const choice = (name: string) =>
    within(region()).getByRole("radio", { name });
  const chosen = () =>
    within(region())
      .getAllByRole("radio")
      .filter((r) => r.getAttribute("aria-checked") === "true")
      .map((r) => r.textContent);
  const show = (today = "2026-12-13") =>
    renderWithData(<SettingsScreen />, "/einstellungen", { today });
  const inCalendar = (dates: string[]): CalendarState[] => [
    {
      personId: "p1",
      exported: dates.map((date, i) => ({
        uid: String(i).repeat(24),
        title: `Termin ${i}`,
        date,
        at: "2026-12-01T10:00:00.000Z",
      })),
    },
  ];

  it("ohne Wahl ist keine Möglichkeit markiert, Vorlauf und Saison-Tag sind da", async () => {
    await seed({});
    await show();
    expect(
      within(region()).getByRole("radiogroup", { name: QUESTION }),
    ).toBeTruthy();
    expect(
      within(region())
        .getAllByRole("radio")
        .map((r) => r.textContent),
    ).toEqual(["Aus", "Kalender", "GTD"]);
    expect(chosen()).toEqual([]);
    expect(within(region()).getByLabelText("Vorlauf")).toBeTruthy();
    expect(within(region()).getByLabelText("Saison-Tag")).toBeTruthy();
    expect(screen.queryByLabelText("Adresse der Übernahmeseite")).toBeNull();
    expect(screen.queryByText(CALENDAR_HELP)).toBeNull();
    expect(
      screen.queryByRole("link", { name: "In den Kalender übernehmen" }),
    ).toBeNull();
  });

  it("ein Tipp auf Kalender speichert das Ziel und zeigt Erklärung und Link", async () => {
    await seed({});
    const user = userEvent.setup();
    const { data } = await show();

    await user.click(choice("Kalender"));

    await waitFor(() =>
      expect(data().settings.reminderTarget).toBe("calendar"),
    );
    expect((await (await openRepository()).getSettings()).reminderTarget).toBe(
      "calendar",
    );
    expect(chosen()).toEqual(["Kalender"]);
    expect(within(region()).getByText(CALENDAR_HELP)).toBeTruthy();
    expect(
      within(region())
        .getByRole("link", { name: "In den Kalender übernehmen" })
        .getAttribute("href"),
    ).toBe("#/kalender");
    expect(screen.queryByLabelText("Adresse der Übernahmeseite")).toBeNull();
    expect(within(region()).getByLabelText("Vorlauf")).toBeTruthy();
  });

  it("bei GTD stehen Adressfeld und Link unter der Wahl, ohne eigene Überschrift", async () => {
    await seed({});
    const user = userEvent.setup();
    const { data } = await show();

    await user.click(choice("GTD"));

    await waitFor(() => expect(data().settings.reminderTarget).toBe("gtd"));
    expect(chosen()).toEqual(["GTD"]);
    expect(
      within(region()).getByLabelText("Adresse der Übernahmeseite"),
    ).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "GTD-Übergabe" })).toBeNull();
    expect(screen.queryByText(CALENDAR_HELP)).toBeNull();

    await user.type(
      screen.getByLabelText("Adresse der Übernahmeseite"),
      "https://gtd.example/x",
    );
    await user.click(screen.getByRole("button", { name: "Adresse speichern" }));
    expect(
      (
        await within(region()).findByRole("link", {
          name: "Ins GTD übernehmen",
        })
      ).getAttribute("href"),
    ).toBe("#/gtd");
  });

  it("mit gespeicherter Adresse und ohne Wahl ist GTD markiert", async () => {
    await seed({
      settings: { ...DEFAULT_SETTINGS, gtdUrl: "https://gtd.example/x" },
    });
    const { data } = await show();
    expect(chosen()).toEqual(["GTD"]);
    expect(
      (
        within(region()).getByLabelText(
          "Adresse der Übernahmeseite",
        ) as HTMLInputElement
      ).value,
    ).toBe("https://gtd.example/x");
    expect(
      within(region()).getByRole("link", { name: "Ins GTD übernehmen" }),
    ).toBeTruthy();
    // Das Update schreibt nichts um.
    expect("reminderTarget" in data().settings).toBe(false);
  });

  it("bei Aus steht nur die Wahl mit Vorlauf und Saison-Tag da", async () => {
    await seed({
      settings: {
        ...DEFAULT_SETTINGS,
        gtdUrl: "https://gtd.example/x",
        reminderTarget: "off",
      },
    });
    await show();
    expect(chosen()).toEqual(["Aus"]);
    expect(within(region()).getByLabelText("Vorlauf")).toBeTruthy();
    expect(within(region()).getByLabelText("Saison-Tag")).toBeTruthy();
    expect(screen.queryByLabelText("Adresse der Übernahmeseite")).toBeNull();
    expect(screen.queryByText(CALENDAR_HELP)).toBeNull();
    expect(within(region()).queryByRole("link")).toBeNull();
  });

  it("ein zweiter Tipp auf die gewählte Möglichkeit hebt die Wahl nicht auf", async () => {
    await seed({
      settings: { ...DEFAULT_SETTINGS, reminderTarget: "calendar" },
    });
    const user = userEvent.setup();
    const { data } = await show();

    await user.click(choice("Kalender"));

    expect(chosen()).toEqual(["Kalender"]);
    expect(data().settings.reminderTarget).toBe("calendar");
  });

  it("nach dem Wechsel weg vom Kalender nennt der Abschnitt die Termine, die dort bleiben", async () => {
    // Zwei Termine von heute an, einer ist vorbei.
    await seed({
      settings: { ...DEFAULT_SETTINGS, reminderTarget: "calendar" },
      calendarStates: inCalendar(["2026-12-01", "2026-12-13", "2027-09-01"]),
    });
    const user = userEvent.setup();
    await show();
    expect(screen.queryByText(/In deinem Kalender steh/)).toBeNull();

    await user.click(choice("Aus"));

    expect(
      await within(region()).findByText(
        "In deinem Kalender stehen noch 2 Termine von ImpfPass. Sie bleiben dort, bis du sie löschst.",
      ),
    ).toBeTruthy();
    expect(
      within(region())
        .getByRole("link", { name: "Termine ansehen" })
        .getAttribute("href"),
    ).toBe("#/kalender");

    await user.click(choice("Kalender"));
    await waitFor(() =>
      expect(screen.queryByText(/In deinem Kalender steh/)).toBeNull(),
    );
  });

  it("ein einzelner Termin im Kalender steht in der Einzahl da", async () => {
    await seed({
      settings: { ...DEFAULT_SETTINGS, reminderTarget: "off" },
      calendarStates: inCalendar(["2027-09-01"]),
    });
    await show();
    expect(
      within(region()).getByText(
        "In deinem Kalender steht noch 1 Termin von ImpfPass. Er bleibt dort, bis du ihn löschst.",
      ),
    ).toBeTruthy();
  });

  it("scheitert das Speichern der Wahl, erscheint die Fehlermeldung", async () => {
    await seed({});
    const open = async () => ({
      ...(await openRepository()),
      saveSettings: () => Promise.reject(new Error("Speichern fehlgeschlagen")),
    });
    const user = userEvent.setup();
    const { data } = await renderWithData(
      <SettingsScreen />,
      "/einstellungen",
      { open },
    );

    await user.click(choice("Kalender"));

    expect((await within(region()).findByRole("alert")).textContent).toBe(
      "Speichern hat nicht geklappt. Bitte versuche es noch einmal.",
    );
    expect(chosen()).toEqual([]);
    expect(data().reminderTarget).toBeNull();
  });
});
