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
    screen.getByRole("button", { name: "Profil wechseln, angezeigt: Christa" }),
  ).toBeTruthy();
});
