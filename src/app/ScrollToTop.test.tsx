import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { seed } from "@/test/helpers";
import { App } from "./App";

/**
 * Wie der Browser beim Zurückgehen im Verlauf: Erst steht die Adresse des
 * Eintrags da, dann kommen popstate und hashchange.
 */
function goBackTo(hash: string) {
  act(() => {
    window.history.replaceState(null, "", `/${hash}`);
    window.dispatchEvent(new PopStateEvent("popstate"));
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  });
}

async function showSettings() {
  await seed({});
  window.history.replaceState(null, "", "/#/einstellungen");
  render(<App tourOnStart={false} />);
  await screen.findByRole("heading", { level: 1, name: "Einstellungen" });
}

const main = () => screen.getByRole("main");
const nav = () => screen.getByRole("navigation", { name: "Hauptnavigation" });

beforeEach(() => {
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});

afterEach(() => {
  vi.mocked(window.scrollTo).mockRestore();
});

it("beim ersten Anzeigen springt die Seite nicht", async () => {
  await showSettings();
  expect(window.scrollTo).not.toHaveBeenCalled();
});

it("eine neue Seite beginnt oben", async () => {
  await showSettings();
  const user = userEvent.setup();

  await user.click(within(main()).getByRole("link", { name: "Info" }));

  await screen.findByRole("heading", { level: 1, name: "Info" });
  expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
});

it("beim Zurückgehen im Verlauf bleibt die Stelle dem Browser überlassen", async () => {
  await showSettings();
  const user = userEvent.setup();
  await user.click(within(main()).getByRole("link", { name: "Info" }));
  await screen.findByRole("heading", { level: 1, name: "Info" });
  vi.mocked(window.scrollTo).mockClear();

  goBackTo("#/einstellungen");

  await screen.findByRole("heading", { level: 1, name: "Einstellungen" });
  expect(window.scrollTo).not.toHaveBeenCalled();
});

it("nach einem Zurück ohne neue Adresse beginnt die nächste neue Seite trotzdem oben", async () => {
  await showSettings();
  const user = userEvent.setup();
  goBackTo("#/einstellungen");

  await user.click(within(main()).getByRole("link", { name: "Info" }));

  await screen.findByRole("heading", { level: 1, name: "Info" });
  expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
});

it("der schon gewählte Tab springt nach oben und bleibt auf der Seite", async () => {
  await showSettings();
  const user = userEvent.setup();

  await user.click(within(nav()).getByRole("link", { name: "Einstellungen" }));

  expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
  expect(window.location.hash).toBe("#/einstellungen");
});
