import {
  onPageScroll,
  pageY,
  scrollPageTo,
  scrollWithKeys,
} from "./pageScroll";

/** Rahmen wie in Shell; jsdom rechnet kein Layout, deshalb feste Höhen. */
function frame() {
  document.body.innerHTML = `
    <div data-page-scroller><main><button>Inhalt</button></main></div>
    <nav><a href="#/">Tab</a></nav>
    <div role="dialog"><button>Dialog</button></div>`;
  const scroller = document.querySelector("[data-page-scroller]")!;
  Object.defineProperty(scroller, "clientHeight", { value: 500 });
  Object.defineProperty(scroller, "scrollHeight", { value: 3000 });
  onTestFinished(() => {
    document.body.innerHTML = "";
  });
  return scroller;
}

it("im Rahmen gilt die Stelle des Inhalts, ohne ihn die des Fensters", () => {
  const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  onTestFinished(() => scrollTo.mockRestore());
  scrollPageTo(70);
  expect(scrollTo).toHaveBeenCalledExactlyOnceWith(0, 70);
  expect(pageY()).toBe(window.scrollY);

  const scroller = frame();
  scrollPageTo(300);
  expect(scroller.scrollTop).toBe(300);
  expect(pageY()).toBe(300);
  expect(scrollTo).toHaveBeenCalledOnce();
});

it("meldet das Scrollen des Inhalts und des Fensters, bis man aufhört", () => {
  const scroller = frame();
  const listener = vi.fn();
  const stop = onPageScroll(listener);
  // Steigt nicht auf, wie im Browser.
  scroller.dispatchEvent(new Event("scroll"));
  expect(listener).toHaveBeenCalledTimes(1);
  document.dispatchEvent(new Event("scroll", { bubbles: true }));
  expect(listener).toHaveBeenCalledTimes(2);
  stop();
  scroller.dispatchEvent(new Event("scroll"));
  expect(listener).toHaveBeenCalledTimes(2);
});

describe("Tasten rollen den Inhalt, auch wenn der Fokus außerhalb davon ist", () => {
  /** Drückt eine Taste und gibt zurück, ob der Browser sie noch selbst auswertet. */
  const press = (target: Element, key: string, init: KeyboardEventInit = {}) =>
    target.dispatchEvent(
      new KeyboardEvent("keydown", {
        key,
        bubbles: true,
        cancelable: true,
        ...init,
      }),
    );
  function start() {
    const scroller = frame();
    const stop = scrollWithKeys();
    onTestFinished(stop);
    scroller.scrollTop = 1000;
    return { scroller, stop };
  }

  it.each([
    ["ArrowDown", 1040],
    ["ArrowUp", 960],
    ["PageDown", 1450],
    ["PageUp", 550],
    [" ", 1450],
    ["Home", 0],
    ["End", 3000],
  ])("„%s“ ohne Fokus", (key, to) => {
    const { scroller } = start();
    expect(press(document.body, key)).toBe(false);
    expect(scroller.scrollTop).toBe(to);
  });

  it("auch von der Leiste aus, die Leertaste dort nicht", () => {
    const { scroller } = start();
    const tab = document.querySelector("nav a")!;
    press(tab, "PageDown");
    expect(scroller.scrollTop).toBe(1450);
    expect(press(tab, " ")).toBe(true);
    expect(press(tab, "Enter")).toBe(true);
    expect(scroller.scrollTop).toBe(1450);
  });

  it("im Inhalt macht es der Browser selbst, hinter einem Dialog rollt nichts", () => {
    const { scroller } = start();
    for (const button of document.querySelectorAll("button"))
      expect(press(button, "PageDown")).toBe(true);
    document.body.setAttribute("data-scroll-locked", "1");
    expect(press(document.body, "PageDown")).toBe(true);
    document.body.removeAttribute("data-scroll-locked");
    expect(scroller.scrollTop).toBe(1000);
  });

  it("mit Strg, Alt, Umschalt oder der Befehlstaste gehört die Taste dem Browser", () => {
    const { scroller } = start();
    for (const key of ["ctrlKey", "altKey", "shiftKey", "metaKey"])
      expect(press(document.body, "ArrowDown", { [key]: true })).toBe(true);
    expect(scroller.scrollTop).toBe(1000);
  });

  it("danach hört es auf", () => {
    const { scroller, stop } = start();
    stop();
    press(document.body, "End");
    expect(scroller.scrollTop).toBe(1000);
  });
});
