import { render, screen } from "@testing-library/react";
import { seed } from "@/test/helpers";
import { App } from "./App";

const main = () => screen.getByRole("main");
const scroller = () => main().closest("[data-page-scroller]");

async function show(hash = "#/einstellungen") {
  await seed({});
  window.history.replaceState(null, "", `/${hash}`);
  render(<App tourOnStart={false} />);
  await screen.findByRole("main");
}

/** jsdom kennt kein visualViewport; hier steht, was die Tastatur daran ändert. */
function fakeViewport() {
  const viewport = Object.assign(new EventTarget(), {
    height: window.innerHeight,
    scale: 1,
  });
  vi.stubGlobal("visualViewport", viewport);
  let y = 0;
  const spies = [
    vi.spyOn(window, "scrollY", "get").mockImplementation(() => y),
    vi.spyOn(window, "scrollTo").mockImplementation(((
      _x: number,
      to: number,
    ) => {
      y = to;
    }) as typeof window.scrollTo),
  ];
  onTestFinished(() => {
    vi.unstubAllGlobals();
    spies.forEach((spy) => spy.mockRestore());
  });
  return {
    windowY: () => y,
    /** Was das iPhone tut: Die Tastatur nimmt Platz weg, das Fenster rutscht. */
    change: (to: { height?: number; scale?: number; windowY?: number }) => {
      if (to.windowY !== undefined) y = to.windowY;
      viewport.height = to.height ?? viewport.height;
      viewport.scale = to.scale ?? viewport.scale;
      viewport.dispatchEvent(new Event("resize"));
    },
  };
}

// Auf einem iPhone wanderte die Leiste mit `position: fixed` beim Scrollen mit
// der Seite weg. Rollt nur der Inhalt dazwischen, kann sie das nicht mehr.
it("es rollt nur der Inhalt, Kopf und Leiste stehen außerhalb davon", async () => {
  await show();
  const nav = screen.getByRole("navigation", { name: "Hauptnavigation" });
  expect(scroller()).not.toBeNull();
  expect(scroller()!.contains(nav)).toBe(false);
  expect(scroller()!.contains(screen.getByRole("banner"))).toBe(false);
  expect(scroller()!.nextElementSibling).toBe(nav);
  expect(nav.className).not.toMatch(/\b(?:fixed|sticky|absolute)\b/);
});

it("in der Einrichtung gibt es keinen Rahmen, dort rollt das Fenster", async () => {
  render(<App tourOnStart={false} />);
  await screen.findByLabelText("Name");
  expect(scroller()).toBeNull();
});

describe("das iPhone schiebt für die Tastatur das ganze Fenster hoch", () => {
  it("ist sie wieder zu, steht der Rahmen wieder richtig", async () => {
    const phone = fakeViewport();
    await show();
    phone.change({ height: window.innerHeight - 300, windowY: 120 });
    // Solange man tippt, bleibt das Feld im Bild.
    expect(phone.windowY()).toBe(120);

    phone.change({ height: window.innerHeight });
    expect(phone.windowY()).toBe(0);
  });

  it("auch wenn danach ein kleiner Rest fehlt", async () => {
    const phone = fakeViewport();
    await show();
    phone.change({ height: window.innerHeight - 24, windowY: 24 });
    expect(phone.windowY()).toBe(0);
  });

  it("war es schon vorher verschoben, etwa in der Einrichtung, steht er von Anfang an richtig", async () => {
    const phone = fakeViewport();
    phone.change({ windowY: 120 });
    await show();
    expect(phone.windowY()).toBe(0);
  });

  it("mit zwei Fingern vergrößert bleibt die Stelle", async () => {
    const phone = fakeViewport();
    await show();
    phone.change({ height: window.innerHeight / 2, scale: 2, windowY: 80 });
    expect(phone.windowY()).toBe(80);
  });
});
