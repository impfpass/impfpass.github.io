import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { openRepository } from "@/core/storage/repository";
import { seed } from "@/test/helpers";
import { T } from "@/texts";
import { App } from "../App";

async function showAdd(props = {}) {
  window.location.hash = "#/profile/neu";
  render(<App tourOnStart={false} {...props} />);
  await screen.findByRole("heading", { level: 1, name: "Profil hinzufügen" });
}

it("das Anlegen prüft Name und Geburtsdatum", async () => {
  await seed({});
  const user = userEvent.setup();
  await showAdd();
  expect(
    screen.getByText(
      "Trag Name und Geburtsdatum der Person ein. Die Angaben bleiben auf diesem Gerät.",
    ),
  ).toBeTruthy();

  await user.click(screen.getByRole("button", { name: "Weiter" }));

  expect(screen.getByText(T.setup.errors.nameMissing)).toBeTruthy();
  expect(screen.getByText(T.setup.errors.birthDateMissing)).toBeTruthy();
  expect(document.activeElement?.id).toBe("new-profile-name");
  expect(
    screen.getByRole("heading", { level: 1, name: "Profil hinzufügen" }),
  ).toBeTruthy();
});

it("nach dem Anlegen zeigt die Übersicht das neue Profil", async () => {
  await seed({});
  const user = userEvent.setup();
  await showAdd();

  await user.type(screen.getByLabelText("Name"), "Ben");
  await user.type(screen.getByLabelText("Geburtsdatum"), "1970-02-01");
  await user.click(screen.getByRole("button", { name: "Weiter" }));
  await screen.findByRole("heading", { level: 1, name: T.answers.title });
  await user.click(screen.getByRole("button", { name: "Profil anlegen" }));

  await screen.findByRole("heading", { level: 1, name: "Übersicht" });
  expect(
    screen.getByRole("button", { name: "Profil wechseln, angezeigt: Ben" }),
  ).toBeTruthy();
  const persons = await (await openRepository()).getPersons();
  expect(persons.map((p) => p.name).sort()).toEqual(["Ben", "Christa"]);
});

it("scheitert das Anlegen, bleibt die Seite mit einem Hinweis", async () => {
  await seed({});
  const user = userEvent.setup();
  const savePerson = vi.fn().mockRejectedValue(new Error("kaputt"));
  await showAdd({
    open: async () => ({ ...(await openRepository()), savePerson }),
  });

  await user.type(screen.getByLabelText("Name"), "Ben");
  await user.type(screen.getByLabelText("Geburtsdatum"), "1970-02-01");
  await user.click(screen.getByRole("button", { name: "Weiter" }));
  await user.click(
    await screen.findByRole("button", { name: "Profil anlegen" }),
  );

  expect((await screen.findByRole("alert")).textContent).toBe(
    "Speichern hat nicht geklappt. Bitte versuche es noch einmal.",
  );
  expect(
    screen.getByRole("button", { name: "Profil wechseln, angezeigt: Christa" }),
  ).toBeTruthy();
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Profil anlegen" })).toHaveProperty(
      "disabled",
      false,
    ),
  );
});
