/**
 * Was beim Scrollen rollt: im Rahmen mit Kopf und Leiste (`Shell`) nur der
 * Inhalt über der Leiste, auf Seiten ohne Rahmen, etwa in der Einrichtung, das
 * Fenster. Die ganze Handy-App liest und setzt die Stelle nur hierüber, das
 * prüft `src/core/boundaries.test.ts`.
 */
const scroller = () => document.querySelector("[data-page-scroller]");

/** Wie weit die Seite gerade gerollt ist. */
export function pageY(): number {
  return scroller()?.scrollTop ?? window.scrollY;
}

/** Rollt die Seite an die Stelle `y`, 0 ist ganz oben. */
export function scrollPageTo(y: number): void {
  const element = scroller();
  if (element) element.scrollTop = y;
  else window.scrollTo(0, y);
}

/**
 * Meldet jedes Scrollen der Seite. Das Ereignis eines Elements steigt nicht
 * auf, deshalb hört das Fenster schon auf dem Weg nach unten zu; Gerolltes in
 * der Seite, etwa ein mehrzeiliges Feld, meldet sich dabei mit.
 */
export function onPageScroll(listener: () => void): () => void {
  const options = { capture: true, passive: true };
  window.addEventListener("scroll", listener, options);
  return () => window.removeEventListener("scroll", listener, options);
}

/** Wohin eine Taste den Inhalt rollt, wie im Browser; `null` für alle anderen. */
function keyTarget(key: string, element: Element): number | null {
  const { scrollTop: y, clientHeight, scrollHeight } = element;
  const page = clientHeight * 0.9;
  switch (key) {
    case "ArrowDown":
      return y + 40;
    case "ArrowUp":
      return y - 40;
    case "PageDown":
    case " ":
      return y + page;
    case "PageUp":
      return y - page;
    case "Home":
      return 0;
    case "End":
      return scrollHeight;
    default:
      return null;
  }
}

/**
 * Am PC rollen die Tasten nur, worin der Fokus liegt. Nach dem Öffnen liegt er
 * nirgends und nach einem Klick auf einen Tab in der Leiste, beides außerhalb
 * des Inhalts; dann rollt ihn ImpfPass. Gibt zurück, wie man aufhört.
 */
export function scrollWithKeys(): () => void {
  const onKey = (event: KeyboardEvent) => {
    if (event.defaultPrevented) return;
    if (event.ctrlKey || event.altKey || event.shiftKey || event.metaKey)
      return;
    const element = scroller();
    const { target } = event;
    if (!element || !(target instanceof Element)) return;
    if (element.contains(target) || target.closest('[role$="dialog"]')) return;
    // Hinter einem offenen Dialog steht die Seite still.
    if (document.body.hasAttribute("data-scroll-locked")) return;
    if (event.key === " " && target !== document.body) return;
    const to = keyTarget(event.key, element);
    if (to === null) return;
    event.preventDefault();
    element.scrollTop = to;
  };
  window.addEventListener("keydown", onKey);
  return () => window.removeEventListener("keydown", onKey);
}

/** Felder, für die eine Tastatur aufgeht. */
const TYPING =
  "textarea, input:not([type=checkbox], [type=radio], [type=button], [type=submit], [type=file])";

/** So viel Höhe nimmt eine Tastatur mindestens weg, kleinere Reste zählen nicht. */
const KEYBOARD_MIN = 100;

/**
 * Das iPhone schiebt für die Tastatur das ganze Fenster hoch, auch wenn die
 * Seite darin gar nicht rollt. Bleibt es danach so stehen, wäre der Kopf oben
 * aus dem Bild und unter der Leiste eine Lücke. Ist die Tastatur zu, kommt das
 * Fenster deshalb zurück. Nur für Seiten im Rahmen. Gibt zurück, wie man
 * aufhört.
 */
export function keepWindowInPlace(): () => void {
  const viewport = window.visualViewport;
  if (!viewport) return () => {};
  const putBack = () => {
    // Mit zwei Fingern vergrößert, ist der Ausschnitt gewollt.
    if (viewport.scale !== 1) return;
    if (window.innerHeight - viewport.height >= KEYBOARD_MIN) return;
    // Schrumpft auf einem Gerät auch das Fenster, verrät die Höhe nichts.
    if (document.activeElement?.matches(TYPING)) return;
    if (window.scrollY !== 0) window.scrollTo(0, 0);
  };
  putBack();
  viewport.addEventListener("resize", putBack);
  return () => viewport.removeEventListener("resize", putBack);
}
