import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation } from "wouter";
import { entryKey, markEntry } from "./historyEntry";
import { onPageScroll, pageY, scrollPageTo } from "./pageScroll";

/**
 * So lange hält ImpfPass eine wiederhergestellte Stelle fest. Als noch das
 * Fenster rollte, setzte Safari auf dem iPhone nach dem Zurückgehen offenbar
 * selbst eine Stelle, nach der von ImpfPass (Test am 18.12.2026). Im Rahmen
 * rollt nur noch der Inhalt; ob es dort ohne Festhalten ginge, ist nicht geprüft.
 */
const HOLD_MS = 1000;
const CHECK_MS = 50;
/** Daran merkt ImpfPass, dass man selbst scrollt; dann hält es nichts fest. */
const OWN_INPUT = ["touchstart", "wheel", "keydown", "mousedown"] as const;

/**
 * Hält die Stelle `y` eine Weile fest, bis man selbst scrollt oder tippt.
 * Gibt zurück, wie man das Festhalten vorher beendet.
 */
function hold(y: number): () => void {
  const until = Date.now() + HOLD_MS;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = () => {
    clearTimeout(timer);
    for (const type of OWN_INPUT) window.removeEventListener(type, stop);
  };
  const check = () => {
    if (Math.abs(pageY() - y) > 1) scrollPageTo(y);
    if (Date.now() < until) timer = setTimeout(check, CHECK_MS);
    else stop();
  };
  for (const type of OWN_INPUT)
    window.addEventListener(type, stop, { passive: true });
  timer = setTimeout(check, CHECK_MS);
  return stop;
}

/** Wo eine Seite stand, als man sie verließ. */
interface Place {
  y: number;
  /** Der Link, über den man ging, mit seiner Höhe auf dem Bildschirm. */
  link: { href: string | null; top: number } | null;
}
const TOP: Place = { y: 0, link: null };
/**
 * Nur Links der Seite selbst. Die in der Leiste unten rollen nicht mit und
 * stehen woanders, sobald sich die Höhe des Fensters ändert.
 */
const PAGE_LINKS = "main a";

/**
 * Bringt die Seite an die gemerkte Stelle und gibt zurück, wo sie jetzt steht.
 * Fehlt inzwischen etwas darüber, etwa die Bestätigung einer Antwort, wäre
 * dieselbe Stelle eine andere Karte. Deshalb steht der Link, über den man ging,
 * wieder auf seiner Höhe. Gibt es ihn mehrmals, zählt der nächste; in etwas
 * Zugeklapptem hat er keine Höhe.
 */
function scrollBack({ y, link }: Place): number {
  scrollPageTo(y);
  if (link === null) return y;
  const [moved = 0] = [...document.querySelectorAll(PAGE_LINKS)]
    .filter((a) => a.getAttribute("href") === link.href)
    .filter((a) => a.getClientRects().length > 0)
    .map((a) => a.getBoundingClientRect().top - link.top)
    .sort((a, b) => Math.abs(a) - Math.abs(b));
  // Kleinere Abweichungen kommen vom Runden.
  if (Math.abs(moved) <= 1) return y;
  const to = Math.max(0, pageY() + moved);
  scrollPageTo(to);
  return to;
}

/**
 * Eine neue Seite beginnt oben; beim Zurück- und Vorgehen im Verlauf steht
 * eine Seite wieder dort, wo man sie verlassen hat (`scrollBack`). Ein
 * Seitenwechsel tauscht nur den Inhalt aus, ohne das hier bliebe die Stelle der
 * vorigen Seite stehen.
 *
 * Die Stelle stellt ImpfPass selbst wieder her, sobald die Seite dasteht, und
 * hält sie kurz fest. Safari auf dem iPhone tat es beim Zurückgehen nicht
 * (Test am 18.12.2026).
 * Eine neue Seite erkennt ImpfPass daran, dass ihr Verlaufseintrag noch keine
 * Kennung hat: wouter legt Einträge ohne Zustand an.
 */
export function ScrollPosition() {
  const [location] = useLocation();
  const places = useRef(new Map<string, Place>());
  const current = useRef<string | null>(null);
  const currentPath = useRef(location);
  const leaving = useRef(TOP);
  const stopHolding = useRef<() => void>(() => {});

  useEffect(() => {
    window.history.scrollRestoration = "manual";
    // Die Stelle der Seite, die gleich verlassen wird. Gemerkt wird sie
    // beim Antippen (Links, Knöpfe) und bei popstate (Zurück, Vor): Beides
    // kommt, bevor React die neue Seite zeichnet. hashchange taugt nicht, dort
    // zeichnet React nach wouter manchmal schon die neue Seite. Scroll-
    // Ereignisse allein reichen nicht, der Browser schickt sie nur, wenn er
    // gerade zeichnet.
    const note = () => {
      leaving.current = { y: pageY(), link: null };
    };
    const noteClick = (event: MouseEvent) => {
      note();
      const link =
        event.target instanceof Element
          ? event.target.closest(PAGE_LINKS)
          : null;
      if (link)
        leaving.current.link = {
          href: link.getAttribute("href"),
          top: link.getBoundingClientRect().top,
        };
    };
    const stopScroll = onPageScroll(note);
    window.addEventListener("popstate", note);
    document.addEventListener("click", noteClick, { capture: true });
    return () => {
      stopHolding.current();
      stopScroll();
      window.removeEventListener("popstate", note);
      document.removeEventListener("click", noteClick, { capture: true });
    };
  }, []);

  useLayoutEffect(() => {
    stopHolding.current();
    const left = current.current;
    if (left === null) {
      // Beim Start bleibt es, wo der Browser ist, etwa nach dem Neuladen.
      current.current = entryKey() ?? markEntry(null);
      return;
    }
    places.current.set(left, leaving.current);
    const known = entryKey();
    const place = (known !== null && places.current.get(known)) || TOP;
    current.current = known ?? markEntry(currentPath.current);
    currentPath.current = location;
    // Die Einstellung gehört nach der Spezifikation zum einzelnen Eintrag.
    // Ob Safari sie für neue Einträge übernimmt, ist nicht geprüft.
    window.history.scrollRestoration = "manual";
    const y = scrollBack(place);
    leaving.current = { y, link: null };
    // Eine neue Seite oben braucht das nicht, und Seiten, die beim Öffnen
    // selbst etwas ins Bild holen, sollen das dürfen.
    if (y > 0 || place.y > 0) stopHolding.current = hold(y);
  }, [location]);

  return null;
}
