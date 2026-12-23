import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { seed, testPerson } from "@/test/helpers";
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

it("setzt der Browser nach dem Zurückgehen selbst eine Stelle, holt ImpfPass die gemerkte zurück", async () => {
  await showSettings();
  scrollPage(2900);
  await openInfo(userEvent.setup());

  window.history.back();
  await heading("Einstellungen");
  await waitFor(() => expect(y).toBe(2900));
  // So wie Safari auf dem iPhone: Es setzt danach noch einmal seine Stelle.
  scrollPage(0);

  await waitFor(() => expect(y).toBe(2900));
});

it("scrollt man nach dem Zurückgehen selbst, bleibt es bei dieser Stelle", async () => {
  await showSettings();
  scrollPage(2900);
  await openInfo(userEvent.setup());
  window.history.back();
  await heading("Einstellungen");
  await waitFor(() => expect(y).toBe(2900));

  window.dispatchEvent(new Event("touchstart"));
  scrollPage(1200);
  await new Promise((resolve) => setTimeout(resolve, 300));

  expect(y).toBe(1200);
});

it("jeder Eintrag im Verlauf überlässt die Stelle ImpfPass", async () => {
  await showSettings();
  const user = userEvent.setup();
  await openInfo(user);
  window.history.scrollRestoration = "auto";

  await user.click(within(main()).getByRole("link", { name: "Einstellungen" }));
  await heading("Einstellungen");

  expect(window.history.scrollRestoration).toBe("manual");
});

it("der Link zurück zur vorigen Seite geht im Verlauf zurück und bringt sie an ihre Stelle", async () => {
  await showSettings();
  scrollPage(2900);
  const user = userEvent.setup();
  await openInfo(user);
  const before = window.history.length;

  await user.click(within(main()).getByRole("link", { name: "Einstellungen" }));

  await heading("Einstellungen");
  await waitFor(() => expect(y).toBe(2900));
  // Zurück im Verlauf, kein neuer Eintrag.
  expect(window.history.length).toBe(before);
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

it("wechselt man auf der Übersicht das Profil, springt sie nach oben; danach findet Zurück ihre Stelle", async () => {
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
  window.history.replaceState(null, "", "/#/");
  render(<App tourOnStart={false} />);
  await heading("Übersicht");
  const before = window.history.length;
  scrollPage(700);
  const user = userEvent.setup();

  await user.click(screen.getByRole("button", { name: /^Profil wechseln/ }));
  await user.click(
    within(await screen.findByRole("dialog")).getByRole("button", {
      name: /^Ben,/,
    }),
  );
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(y).toBe(0);
  expect(window.history.length).toBe(before);

  scrollPage(500);
  await user.click(within(main()).getByRole("link", { name: /^Keuchhusten/ }));
  await heading("Keuchhusten");
  await user.click(within(main()).getByRole("link", { name: "Übersicht" }));
  await heading("Übersicht");
  await waitFor(() => expect(y).toBe(500));
});

/** Öffnet eine Seite so, als hätte man sie von der angezeigten aus geöffnet. */
async function openFromHere(hash: string, title: string) {
  // Wie ein scroll-Ereignis beim Scrollen: ImpfPass merkt sich die Stelle.
  window.dispatchEvent(new Event("scroll"));
  window.location.hash = hash;
  await heading(title);
}

describe.each([
  ["#/kalender", "In den Kalender übernehmen"],
  ["#/gtd", "Ins GTD übernehmen"],
])("„Zu den Einstellungen“ auf %s", (hash, title) => {
  it("geht im Verlauf zurück, wenn man von den Einstellungen kam", async () => {
    await showSettings();
    scrollPage(2900);
    await openFromHere(hash, title);
    const before = window.history.length;

    await userEvent
      .setup()
      .click(
        within(main()).getByRole("link", { name: "Zu den Einstellungen" }),
      );
    await heading("Einstellungen");

    await waitFor(() => expect(y).toBe(2900));
    // Zurück im Verlauf, kein neuer Eintrag.
    expect(window.history.length).toBe(before);
  });

  it("öffnet die Einstellungen oben, wenn man von woanders kam", async () => {
    await show("#/", "Übersicht");
    scrollPage(500);
    await openFromHere(hash, title);
    const before = window.history.length;

    await userEvent
      .setup()
      .click(
        within(main()).getByRole("link", { name: "Zu den Einstellungen" }),
      );
    await heading("Einstellungen");

    expect(y).toBe(0);
    expect(window.history.length).toBe(before + 1);
  });
});
