import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { seed } from "@/test/helpers";
import { App } from "./App";

/** jsdom scrollt nicht; hier steht, wo die Seite gerade wäre. */
let y = 0;
const scrollYDescriptor = Object.getOwnPropertyDescriptor(window, "scrollY");

/**
 * Wie das Scrollen mit dem Finger, nur ohne scroll-Ereignis: Der Browser
 * schickt es nicht immer, etwa wenn er die Seite gerade nicht zeichnet.
 */
function scrollPage(to: number) {
  y = to;
}

async function show(hash: string, heading: string) {
  await seed({});
  window.history.replaceState(null, "", `/${hash}`);
  render(<App tourOnStart={false} />);
  await screen.findByRole("heading", { level: 1, name: heading });
}

const showSettings = () => show("#/einstellungen", "Einstellungen");
const main = () => screen.getByRole("main");
const nav = () => screen.getByRole("navigation", { name: "Hauptnavigation" });
const heading = (name: string) =>
  screen.findByRole("heading", { level: 1, name });

async function openInfo(user: ReturnType<typeof userEvent.setup>) {
  await user.click(within(main()).getByRole("link", { name: "Info" }));
  await heading("Info");
}

beforeEach(() => {
  y = 0;
  Object.defineProperty(window, "scrollY", {
    configurable: true,
    get: () => y,
  });
  vi.spyOn(window, "scrollTo").mockImplementation(((
    _x: number,
    top: number,
  ) => {
    y = top;
  }) as typeof window.scrollTo);
});

afterEach(() => {
  vi.mocked(window.scrollTo).mockRestore();
  if (scrollYDescriptor)
    Object.defineProperty(window, "scrollY", scrollYDescriptor);
});

it("ImpfPass stellt die Stelle selbst wieder her, nicht der Browser", async () => {
  await showSettings();
  expect(window.history.scrollRestoration).toBe("manual");
});

it("beim ersten Anzeigen springt die Seite nicht", async () => {
  await showSettings();
  expect(window.scrollTo).not.toHaveBeenCalled();
});

it("eine neue Seite beginnt oben", async () => {
  await showSettings();
  scrollPage(2900);

  await openInfo(userEvent.setup());

  expect(y).toBe(0);
});

it("Zurück im Browser bringt die vorige Seite an ihre Stelle, Vor die nächste", async () => {
  await showSettings();
  scrollPage(2900);
  await openInfo(userEvent.setup());
  scrollPage(300);

  window.history.back();
  await heading("Einstellungen");
  await waitFor(() => expect(y).toBe(2900));

  window.history.forward();
  await heading("Info");
  await waitFor(() => expect(y).toBe(300));
});

it("der Link zurück zur vorigen Seite geht im Verlauf zurück und bringt sie an ihre Stelle", async () => {
  await showSettings();
  const before = window.history.length;
  scrollPage(2900);
  const user = userEvent.setup();
  await openInfo(user);

  await user.click(within(main()).getByRole("link", { name: "Einstellungen" }));

  await heading("Einstellungen");
  await waitFor(() => expect(y).toBe(2900));
  // Zurück im Verlauf, kein neuer Eintrag: Vor führt wieder zu „Info“.
  expect(window.history.length).toBe(before + 1);
  expect(window.location.hash).toBe("#/einstellungen");
});

it("kommt man nicht von dort, öffnet der Link zurück die Seite neu und oben", async () => {
  await show("#/einstellungen/info", "Info");
  scrollPage(500);
  const user = userEvent.setup();

  await user.click(within(main()).getByRole("link", { name: "Einstellungen" }));

  await heading("Einstellungen");
  expect(y).toBe(0);
  expect(window.location.hash).toBe("#/einstellungen");
});

it("eine neue Seite nach einem Zurück beginnt wieder oben", async () => {
  await showSettings();
  const user = userEvent.setup();
  await openInfo(user);
  scrollPage(300);
  window.history.back();
  await heading("Einstellungen");

  await openInfo(user);

  expect(y).toBe(0);
});

it("der schon gewählte Tab springt nach oben, ohne einen Eintrag im Verlauf anzulegen", async () => {
  await showSettings();
  const before = window.history.length;
  scrollPage(2900);
  const user = userEvent.setup();

  await user.click(within(nav()).getByRole("link", { name: "Einstellungen" }));

  expect(y).toBe(0);
  expect(window.location.hash).toBe("#/einstellungen");
  expect(window.history.length).toBe(before);
});
