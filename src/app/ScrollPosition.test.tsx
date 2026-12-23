import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DEFAULT_SETTINGS } from "@/core/model";
import { openRepository } from "@/core/storage/repository";
import { renderWithData, seed, seedChild, testPerson } from "@/test/helpers";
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

it("„Nicht mehr vorgesehen“ ist nach dem Zurückgehen, wie man es verließ, sonst zugeklappt", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2027, 9, 1, 12, 0));
  try {
    await seedChild();
    window.history.replaceState(null, "", "/#/");
    render(<App tourOnStart={false} />);
    await heading("Übersicht");
    const user = userEvent.setup();
    const summary = () => screen.getByText(/^Nicht mehr vorgesehen/);
    const details = () => summary().closest("details")!;
    const openRow = async () => {
      await user.click(
        within(details()).getByRole("link", { name: /^Rotaviren/ }),
      );
      await heading("Rotaviren");
    };
    expect(details().open).toBe(false);

    await user.click(summary());
    await openRow();
    window.history.back();
    await heading("Übersicht");
    expect(details().open).toBe(true);

    // Wieder zugeklappt bleibt es zu.
    await user.click(summary());
    await waitFor(() => expect(details().open).toBe(false));
    await user.click(within(nav()).getByRole("link", { name: "Impfungen" }));
    await heading("Impfungen");
    window.history.back();
    await heading("Übersicht");
    expect(details().open).toBe(false);

    // Ein neuer Besuch beginnt zugeklappt, auch wenn es zuletzt offen war.
    await user.click(summary());
    await waitFor(() => expect(details().open).toBe(true));
    await user.click(within(nav()).getByRole("link", { name: "Impfungen" }));
    await heading("Impfungen");
    await user.click(within(nav()).getByRole("link", { name: "Übersicht" }));
    await heading("Übersicht");
    expect(details().open).toBe(false);
  } finally {
    vi.useRealTimers();
  }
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

describe("zurück zu einer Seite, auf der inzwischen darüber etwas fehlt", () => {
  const ROW = 100;
  /** Wo die Leiste unten steht; sie rutscht, wenn sich die Fensterhöhe ändert. */
  let barTop = 700;
  const SIX = "Sechsfach-Impfung";
  const shots = ["2027-03-14", "2027-05-14", "2027-07-14"].flatMap(
    (day): [string, string][] => [
      [day, "infanrix-hexa"],
      [day, "prevenar-20"],
    ],
  );
  /** jsdom rechnet kein Layout: Hier ist jede Zeile gleich hoch, die Leiste rollt nicht mit. */
  const topOf = (element: Element) =>
    main().contains(element)
      ? [...main().querySelectorAll("li")].indexOf(element.closest("li")!) *
          ROW -
        y
      : barTop;
  /** Zugeklapptes hat im Browser weder Fläche noch Stelle. */
  const collapsed = (element: Element) =>
    element.closest("details:not([open]) > ul") !== null;
  const link = (name: string | RegExp) =>
    within(main()).getAllByRole("link", { name })[0];

  beforeEach(async () => {
    barTop = 700;
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2027, 7, 20, 12, 0));
    const rect = vi
      .spyOn(Element.prototype, "getBoundingClientRect")
      .mockImplementation(function (this: Element) {
        return collapsed(this)
          ? new DOMRect()
          : new DOMRect(0, topOf(this), 300, 50);
      });
    const rects = vi
      .spyOn(Element.prototype, "getClientRects")
      .mockImplementation(function (this: Element) {
        return (collapsed(this)
          ? []
          : [this.getBoundingClientRect()]) as unknown as DOMRectList;
      });
    await seedChild({ shots });
    return () => {
      vi.useRealTimers();
      rect.mockRestore();
      rects.mockRestore();
    };
  });

  async function open(hash: string, title: string) {
    window.history.replaceState(null, "", `/${hash}`);
    render(<App tourOnStart={false} />);
    await heading(title);
  }
  /** Beantwortet die erste Karte; nach dem Verlassen der Seite fehlt sie dort. */
  async function answerFirst() {
    await open("#/", "Übersicht");
    await userEvent.click(
      screen.getAllByRole("button", { name: "Noch eine Dosis nötig" })[0],
    );
    await screen.findByText("Gemerkt: Noch eine Dosis nötig.");
    expect(topOf(link(/^Sechsfach/))).toBe(ROW);
  }

  it("steht der Link, über den man ging, auf derselben Höhe wie vorher", async () => {
    await answerFirst();
    scrollPage(500);
    expect(topOf(link(/^Sechsfach/))).toBe(-400);
    await userEvent.click(link(/^Sechsfach/));
    await heading(SIX);
    expect(y).toBe(0);

    window.history.back();
    await heading("Übersicht");
    await waitFor(() => expect(y).toBe(400));
    expect(topOf(link(/^Sechsfach/))).toBe(-400);
    // Auch die festgehaltene Stelle ist die neue.
    scrollPage(0);
    await waitFor(() => expect(y).toBe(400));
  });

  it("ging man nicht über einen Link, gilt die gemerkte Stelle", async () => {
    await answerFirst();
    scrollPage(500);
    await openFromHere("#/einstellungen", "Einstellungen");

    window.history.back();
    await heading("Übersicht");
    await waitFor(() => expect(y).toBe(500));
  });

  // Safari blendet seine Adressleiste ein und aus, und das Handy wird gedreht:
  // Danach steht die Leiste woanders, die Seite nicht.
  it.each([
    ["bleibt, wo sie war", 700],
    ["steht höher", 640],
    ["steht nach dem Drehen viel höher", 300],
    ["steht tiefer", 900],
  ])("ebenso über die Leiste unten, sie %s", async (_name, top) => {
    await answerFirst();
    scrollPage(500);
    await userEvent.click(
      within(nav()).getByRole("link", { name: "Einstellungen" }),
    );
    await heading("Einstellungen");
    barTop = top;

    window.history.back();
    await heading("Übersicht");
    // Auch das Festhalten danach darf nichts mehr verschieben.
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(y).toBe(500);
  });

  it("ein gleicher Link in der Leiste zählt nicht für einen, den es auf der Seite nicht mehr gibt", async () => {
    await open("#/", "Übersicht");
    scrollPage(50);
    await userEvent.click(
      within(main()).getByRole("link", {
        name: "An Impfungen erinnern lassen?",
      }),
    );
    await heading("Einstellungen");
    await userEvent.click(screen.getByRole("radio", { name: "Aus" }));

    window.history.back();
    await heading("Übersicht");
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(
      screen.queryByRole("link", { name: "An Impfungen erinnern lassen?" }),
    ).toBeNull();
    expect(y).toBe(50);
  });

  it("steht der Link inzwischen in etwas Zugeklapptem, gilt die gemerkte Stelle", async () => {
    const repo = await openRepository();
    const [child] = await repo.getPersons();
    await repo.savePerson({ ...child, birthDate: "2027-06-20" });
    const other = await renderWithData(null, "/");
    await open("#/", "Übersicht");
    expect(link(/^Rotaviren/).closest("details")).toBeNull();
    scrollPage(250);
    // Nicht 0, das hätte auch der zugeklappte Link.
    expect(topOf(link(/^Rotaviren/))).toBe(50);
    await userEvent.click(link(/^Rotaviren/));
    await heading("Rotaviren");
    await act(() => other.data().actions.updatePerson(child.id, () => child));
    await within(main()).findByText(/Das ist jetzt nicht mehr möglich/);

    window.history.back();
    await heading("Übersicht");
    await new Promise((resolve) => setTimeout(resolve, 100));
    const row = main().querySelector('details a[href$="/rotavirus"]')!;
    expect(collapsed(row)).toBe(true);
    expect(y).toBe(250);
  });

  it("gibt es den Link mehrmals, zählt der nächste", async () => {
    // Nach Krankheit sortiert steht jede Sechsfach-Impfung unter jeder davon.
    await (
      await openRepository()
    ).saveSettings({ ...DEFAULT_SETTINGS, listSort: "disease-asc" });
    await open("#/impfungen", "Impfungen");
    const all = () => {
      const href = link(/Infanrix/).getAttribute("href");
      return [...main().querySelectorAll(`a[href="${href}"]`)];
    };
    expect(all().length).toBeGreaterThan(2);
    const last = all().at(-1)!;
    scrollPage(900);
    await userEvent.click(last);
    await heading("Infanrix hexa");

    window.history.back();
    await heading("Impfungen");
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(y).toBe(900);
  });

  it("gibt es den Link nicht mehr, ebenso", async () => {
    await open("#/impfungen", "Impfungen");
    scrollPage(300);
    const entry = link(/Prevenar/);
    const href = entry.getAttribute("href");
    await userEvent.click(entry);
    await userEvent.click(
      await screen.findByRole("button", { name: "Löschen" }),
    );
    await userEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: "Löschen",
      }),
    );
    await heading("Impfungen");
    expect(document.querySelector(`a[href="${href}"]`)).toBeNull();
    expect(y).toBe(0);

    window.history.back();
    await waitFor(() => expect(window.location.hash).toContain(href));
    window.history.back();
    await heading("Impfungen");
    await waitFor(() => expect(y).toBe(300));
  });
});
