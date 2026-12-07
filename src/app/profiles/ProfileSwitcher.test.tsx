import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { openRepository } from "@/core/storage/repository";
import { seed, testPerson } from "@/test/helpers";
import { App } from "../App";

const ben = testPerson({
  id: "p2",
  name: "Ben",
  birthDate: "1970-02-01",
  createdAt: "2026-11-28T10:00:00.000Z",
});

async function show(hash: string, heading: string, props = {}) {
  window.location.hash = hash;
  render(<App tourOnStart={false} {...props} />);
  await screen.findByRole("heading", { level: 1, name: heading });
}

const switcher = (name: string) =>
  screen.getByRole("button", { name: `Profil wechseln, angezeigt: ${name}` });

it("der Kopf nennt das angezeigte Profil, auch wenn es nur eins gibt", async () => {
  await seed({});
  await show("#/", "Übersicht");
  expect(switcher("Christa").textContent).toContain("Christa");
});

it("Antippen eines anderen Profils wechselt und zeigt die Übersicht", async () => {
  await seed({ persons: [testPerson(), ben] });
  const user = userEvent.setup();
  await show("#/impfungen", "Impfungen");

  await user.click(switcher("Christa"));
  const dialog = await screen.findByRole("dialog");
  await user.click(within(dialog).getByRole("button", { name: "Ben" }));

  await screen.findByRole("heading", { level: 1, name: "Übersicht" });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(switcher("Ben")).toBeTruthy();
});

it("der Dialog markiert das angezeigte Profil", async () => {
  await seed({ persons: [testPerson(), ben] });
  const user = userEvent.setup();
  await show("#/", "Übersicht");

  await user.click(switcher("Christa"));
  const dialog = await screen.findByRole("dialog");
  const items = within(dialog).getAllByRole("listitem");
  expect(items.map((li) => li.textContent)).toEqual([
    "Christa, angezeigt",
    "Ben",
  ]);
  const shown = within(dialog).getByRole("button", {
    name: "Christa, angezeigt",
  });
  expect(shown.getAttribute("aria-current")).toBe("true");
  expect(
    within(dialog).getByRole("button", { name: "Ben" }).hasAttribute(
      "aria-current",
    ),
  ).toBe(false);
});

it("der Dialog heißt „Wessen Impfpass?“, und nach dem Schließen steht der Fokus wieder auf dem Knopf", async () => {
  await seed({});
  const user = userEvent.setup();
  await show("#/", "Übersicht");

  await user.click(switcher("Christa"));
  expect(
    await screen.findByRole("dialog", { name: "Wessen Impfpass?" }),
  ).toBeTruthy();
  await user.keyboard("{Escape}");

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(document.activeElement).toBe(switcher("Christa"));
});

it("„Profil hinzufügen“ öffnet das Anlegen, „Profile verwalten“ die Einstellungen", async () => {
  await seed({});
  const user = userEvent.setup();
  await show("#/", "Übersicht");

  await user.click(switcher("Christa"));
  await user.click(
    within(await screen.findByRole("dialog")).getByRole("link", {
      name: "Profil hinzufügen",
    }),
  );
  await screen.findByRole("heading", { level: 1, name: "Profil hinzufügen" });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

  await user.click(switcher("Christa"));
  await user.click(
    within(await screen.findByRole("dialog")).getByRole("link", {
      name: "Profile verwalten",
    }),
  );
  await screen.findByRole("heading", { level: 1, name: "Einstellungen" });
});

it("scheitert das Wechseln, bleibt das Profil und der Dialog zeigt die Meldung", async () => {
  await seed({ persons: [testPerson(), ben] });
  const user = userEvent.setup();
  const open = async () => {
    const repo = await openRepository();
    return {
      ...repo,
      getRuleState: (id: string) =>
        id === "p2"
          ? Promise.reject(new Error("Lesen fehlgeschlagen"))
          : repo.getRuleState(id),
    };
  };
  await show("#/", "Übersicht", { open });

  await user.click(switcher("Christa"));
  const dialog = await screen.findByRole("dialog");
  await user.click(within(dialog).getByRole("button", { name: "Ben" }));

  expect((await within(dialog).findByRole("alert")).textContent).toBe(
    "Das Wechseln hat nicht geklappt. Bitte versuche es noch einmal.",
  );
  expect(screen.getByRole("dialog")).toBe(dialog);
  // Hinter dem offenen Dialog ist der Kopf für Screenreader verborgen.
  expect(
    screen.getByRole("button", {
      name: "Profil wechseln, angezeigt: Christa",
      hidden: true,
    }),
  ).toBeTruthy();
});
