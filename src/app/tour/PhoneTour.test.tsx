import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, vi } from "vitest";
import { DEFAULT_SETTINGS } from "@/core/model";
import { openRepository } from "@/core/storage/repository";
import { seed } from "@/test/helpers";
import { App } from "../App";

const FIRST = "Dein Impfpass auf dem Handy";
const box = () =>
  screen.getByRole("checkbox", { name: "Beim Start nicht mehr zeigen" });
const storedSettings = async () => (await openRepository()).getSettings();

afterEach(() => {
  vi.unstubAllEnvs();
});

it("neue Nutzer sehen die Tour vor der Einrichtung, danach geht die Einrichtung", async () => {
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole("dialog", { name: FIRST });
  // Hinter der offenen Tour ist die Einrichtung für Screenreader verborgen
  // (aria-hidden). Das darf nach dem Schließen nicht zurückbleiben.
  await screen.findByLabelText("Name");
  expect(screen.queryByRole("textbox", { name: "Name" })).toBeNull();

  await user.click(screen.getByRole("button", { name: "Überspringen" }));

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  const name = screen.getByRole("textbox", { name: "Name" });
  await user.type(name, "Christa");
  expect((name as HTMLInputElement).value).toBe("Christa");
});

it("nach der Einrichtung kommt die Tour nicht noch einmal", async () => {
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole("dialog", { name: FIRST });
  await user.click(screen.getByRole("button", { name: "Überspringen" }));

  await user.type(await screen.findByLabelText("Name"), "Christa");
  await user.type(screen.getByLabelText("Geburtsdatum"), "1967-03-01");
  await user.click(screen.getByRole("button", { name: "Weiter" }));
  await user.click(await screen.findByRole("button", { name: "Weiter" }));
  await user.click(
    await screen.findByRole("button", { name: "Einträge selbst eingeben" }),
  );

  await screen.findByRole("heading", { name: "Neue Impfung" });
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("vor der Einrichtung wird das Ankreuzen trotzdem gespeichert", async () => {
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole("dialog", { name: FIRST });

  await user.click(box());

  await waitFor(async () =>
    expect((await storedSettings()).tourDismissed).toBe(true),
  );
  expect(await (await openRepository()).getPersons()).toEqual([]);
});

it("bestehende Nutzer sehen die Tour über der Übersicht", async () => {
  await seed({});
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole("dialog", { name: FIRST });

  await user.click(screen.getByRole("button", { name: "Überspringen" }));

  expect(
    await screen.findByRole("heading", { level: 1, name: "Übersicht" }),
  ).toBeTruthy();
});

it("abgeschaltet erscheint sie beim Start nicht", async () => {
  await seed({ settings: { ...DEFAULT_SETTINGS, tourDismissed: true } });
  render(<App />);
  await screen.findByRole("heading", { level: 1, name: "Übersicht" });
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("ankreuzen speichert, die Tour bleibt bis zum Schließen offen", async () => {
  await seed({});
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole("dialog", { name: FIRST });

  await user.click(box());

  await waitFor(async () =>
    expect((await storedSettings()).tourDismissed).toBe(true),
  );
  expect(screen.getByRole("dialog", { name: FIRST })).toBeTruthy();
  expect(box().getAttribute("aria-checked")).toBe("true");
});

it("nach dem Schließen kommt sie bis zum nächsten Laden nicht wieder", async () => {
  await seed({});
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole("dialog", { name: FIRST });
  await user.click(screen.getByRole("button", { name: "Überspringen" }));

  await user.click(screen.getByRole("link", { name: "Impfungen" }));
  await user.click(screen.getByRole("link", { name: "Übersicht" }));

  await screen.findByRole("heading", { level: 1, name: "Übersicht" });
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("scheitert das Speichern, erscheint eine Meldung und die Tour schließt trotzdem", async () => {
  await seed({});
  const user = userEvent.setup();
  render(
    <App
      open={async () => ({
        ...(await openRepository()),
        saveSettings: () => Promise.reject(new Error("Speichern kaputt")),
      })}
    />,
  );
  await screen.findByRole("dialog", { name: FIRST });

  await user.click(box());

  expect((await screen.findByRole("alert")).textContent).toBe(
    "Speichern hat nicht geklappt. Bitte versuche es noch einmal.",
  );
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

async function fourthCard() {
  await seed({});
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole("dialog", { name: FIRST });
  for (let i = 0; i < 3; i++) {
    await user.click(screen.getByRole("button", { name: "Weiter" }));
  }
  return screen.getByRole("dialog", { name: "Alte Impfungen vom PC" });
}

it("die vierte Karte nennt die PC-App der öffentlichen Fassung", async () => {
  const card = await fourthCard();
  expect(card.textContent).toContain("Am PC unter impfpass.github.io/import/");
});

it("die vierte Karte nennt in der eigenen Fassung deren PC-App", async () => {
  vi.stubEnv("BASE_URL", "/mein/");
  const card = await fourthCard();
  expect(card.textContent).toContain(
    "Am PC unter impfpass.github.io/mein/import/",
  );
});
