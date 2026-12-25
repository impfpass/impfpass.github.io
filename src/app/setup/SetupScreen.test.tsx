import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  createProfileFile,
  serializeProfileFile,
} from "@/core/formats/profiles";
import { DEFAULT_SETTINGS } from "@/core/model";
import { openRepository } from "@/core/storage/repository";
import { seed, testPerson, testVaccination } from "@/test/helpers";
import { App } from "../App";

it("scheitert das Anlegen in Schritt 3, bleibt die Wahl mit einem Hinweis", async () => {
  const savePerson = vi.fn().mockRejectedValue(new Error("kaputt"));
  const user = userEvent.setup();
  render(
    <App
      tourOnStart={false}
      open={async () => ({ ...(await openRepository()), savePerson })}
    />,
  );
  await user.type(await screen.findByLabelText("Name"), "Christa");
  await user.type(screen.getByLabelText("Geburtsdatum"), "1967-03-01");
  await user.click(screen.getByRole("button", { name: "Weiter" }));
  await user.click(await screen.findByRole("button", { name: "Weiter" }));
  await screen.findByRole("heading", { name: "Wie möchtest du anfangen?" });

  await user.click(
    screen.getByRole("button", { name: "Einträge selbst eingeben" }),
  );

  expect((await screen.findByRole("alert")).textContent).toBe(
    "Speichern hat nicht geklappt. Bitte versuche es noch einmal.",
  );
  expect(savePerson).toHaveBeenCalledOnce();
  expect(savePerson.mock.calls[0][0]).toMatchObject({
    name: "Christa",
    birthDate: "1967-03-01",
  });
  expect(
    screen.getByRole("heading", { name: "Wie möchtest du anfangen?" }),
  ).toBeTruthy();
  expect(await (await openRepository()).getPersons()).toEqual([]);
  // Nach dem Fehler lässt sich jede Wahl wieder treffen.
  await waitFor(() =>
    expect(
      (
        screen.getByRole("button", {
          name: "Einträge selbst eingeben",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false),
  );
  for (const name of ["Alte Impfungen vom PC übernehmen", "Zurück"]) {
    expect(
      (screen.getByRole("button", { name }) as HTMLButtonElement).disabled,
    ).toBe(false);
  }

  // Ein zweiter Versuch ruft das Anlegen erneut auf.
  savePerson.mockResolvedValueOnce(undefined);
  await user.click(
    screen.getByRole("button", { name: "Alte Impfungen vom PC übernehmen" }),
  );
  expect(
    await screen.findByRole("heading", { name: "Impfungen übernehmen" }),
  ).toBeTruthy();
  expect(savePerson).toHaveBeenCalledTimes(2);
});

it("bei der Einrichtung führt „Profile übernehmen“ zur Seite, danach zeigt die App die Übersicht", async () => {
  await seed({ persons: [] });
  const user = userEvent.setup();
  window.location.hash = "#/";
  render(<App tourOnStart={false} />);
  expect(
    await screen.findByText("Du hast Profile von einem anderen Handy?"),
  ).toBeTruthy();

  await user.click(screen.getByRole("link", { name: "Profile übernehmen" }));
  await screen.findByRole("heading", { level: 1, name: "Profile übernehmen" });
  const file = createProfileFile(
    {
      persons: [testPerson()],
      vaccinations: [testVaccination()],
      decisions: [],
      settings: DEFAULT_SETTINGS,
    },
    ["p1"],
    new Date("2026-12-01T10:00:00.000Z"),
  );
  await user.upload(
    document.querySelector<HTMLInputElement>('input[type="file"]')!,
    new File([serializeProfileFile(file)], "impfpass-profile.json", {
      type: "application/json",
    }),
  );
  await user.click(await screen.findByRole("button", { name: "Übernehmen" }));

  await screen.findByRole("heading", { level: 1, name: "Übersicht" });
  expect(window.location.hash).toBe("#/");
  expect(
    screen.getByRole("button", {
      name: /^Profil wechseln, angezeigt: Christa/,
    }),
  ).toBeTruthy();
});

it("bei der Einrichtung führt „Zurück zur Einrichtung“ von „Profile übernehmen“ zurück", async () => {
  await seed({ persons: [] });
  const user = userEvent.setup();
  window.location.hash = "#/";
  render(<App tourOnStart={false} />);
  await user.click(
    await screen.findByRole("link", { name: "Profile übernehmen" }),
  );
  await screen.findByRole("heading", { level: 1, name: "Profile übernehmen" });

  await user.click(
    screen.getByRole("link", { name: "Zurück zur Einrichtung" }),
  );

  expect(
    await screen.findByText("Du hast Profile von einem anderen Handy?"),
  ).toBeTruthy();
  expect(window.location.hash).toBe("#/");
});

it("nach der Übernahme aus der Einrichtung kommt die Tour nicht noch einmal", async () => {
  await seed({ persons: [] });
  const user = userEvent.setup();
  window.location.hash = "#/";
  render(<App />);
  await screen.findByRole("dialog", { name: "Dein Impfpass auf dem Handy" });
  await user.click(screen.getByRole("button", { name: "Überspringen" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

  await user.click(screen.getByRole("link", { name: "Profile übernehmen" }));
  await screen.findByRole("heading", { level: 1, name: "Profile übernehmen" });
  const file = createProfileFile(
    {
      persons: [testPerson()],
      vaccinations: [testVaccination()],
      decisions: [],
      settings: DEFAULT_SETTINGS,
    },
    ["p1"],
    new Date("2026-12-01T10:00:00.000Z"),
  );
  await user.upload(
    document.querySelector<HTMLInputElement>('input[type="file"]')!,
    new File([serializeProfileFile(file)], "impfpass-profile.json", {
      type: "application/json",
    }),
  );
  await user.click(await screen.findByRole("button", { name: "Übernehmen" }));
  // hidden: Eine offene Tour verdeckt die Übersicht für Screenreader.
  await screen.findByRole("heading", {
    level: 1,
    name: "Übersicht",
    hidden: true,
  });

  // Die Tour öffnet sich nach dem Laden; ein kurzer Moment genügt ihr.
  await new Promise((r) => setTimeout(r, 200));
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("der erste Schritt sagt am Ende, wie man ImpfPass für ein Kind einrichtet", async () => {
  render(<App tourOnStart={false} />);
  expect(
    await screen.findByText(
      "Trag deinen Namen und dein Geburtsdatum ein. Die Angaben bleiben auf diesem Gerät. Richtest du ImpfPass für dein Kind ein, trag Name und Geburtsdatum des Kindes ein.",
    ),
  ).toBeTruthy();
});

it("jeder Schritt beginnt oben, mit dem Fokus auf der Überschrift", async () => {
  const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  const user = userEvent.setup();
  render(<App tourOnStart={false} />);
  await user.type(await screen.findByLabelText("Name"), "Christa");
  await user.type(screen.getByLabelText("Geburtsdatum"), "1967-03-01");
  const heading = () => screen.getByRole("heading", { level: 1 });

  for (const [button, title] of [
    ["Weiter", "Angaben für Empfehlungen"],
    ["Weiter", "Wie möchtest du anfangen?"],
    ["Zurück", "Angaben für Empfehlungen"],
    ["Zurück", "Willkommen"],
  ]) {
    scrollTo.mockClear();
    await user.click(screen.getByRole("button", { name: button }));
    expect(heading().textContent).toBe(title);
    expect(document.activeElement).toBe(heading());
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith(0, 0);
  }
  scrollTo.mockRestore();
});

it("beim Laden der Einrichtung bekommt nichts den Fokus, und die Seite springt nicht", async () => {
  const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  render(<App tourOnStart={false} />);
  await screen.findByLabelText("Name");
  expect(document.activeElement).toBe(document.body);
  expect(scrollTo).not.toHaveBeenCalled();
  scrollTo.mockRestore();
});

describe("Angaben zum Kind", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 22, 12, 0));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("der zweite Schritt richtet sich nach dem Geburtsdatum aus dem ersten", async () => {
    const user = userEvent.setup();
    render(<App tourOnStart={false} />);
    await user.type(await screen.findByLabelText("Name"), "Anna");
    await user.type(screen.getByLabelText("Geburtsdatum"), "2026-10-22");
    await user.click(screen.getByRole("button", { name: "Weiter" }));
    expect(
      await screen.findByRole("switch", {
        name: "Vor der vollendeten 37. Schwangerschaftswoche geboren",
      }),
    ).toBeTruthy();
    expect(screen.queryByRole("radiogroup", { name: /FSME/ })).toBeNull();

    // Zurück und ein anderes Jahr: Die Fragen passen sich an.
    await user.click(screen.getByRole("button", { name: "Zurück" }));
    const birth = await screen.findByLabelText("Geburtsdatum");
    await user.clear(birth);
    await user.type(birth, "2010-10-22");
    await user.click(screen.getByRole("button", { name: "Weiter" }));
    expect(
      await screen.findByRole("group", { name: "Beruf und Tierkontakt" }),
    ).toBeTruthy();
    expect(screen.getByRole("radiogroup", { name: /dein Kind/ })).toBeTruthy();
  });
});
