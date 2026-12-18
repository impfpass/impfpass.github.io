import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation } from "wouter";
import { entryKey, markEntry } from "./historyEntry";

/**
 * So lange hält ImpfPass eine wiederhergestellte Stelle fest. Safari auf dem
 * iPhone setzt nach dem Zurückgehen offenbar noch selbst eine Stelle, nach
 * der von ImpfPass (Test am 18.12.2026).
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
    if (Math.abs(window.scrollY - y) > 1) window.scrollTo(0, y);
    if (Date.now() < until) timer = setTimeout(check, CHECK_MS);
    else stop();
  };
  for (const type of OWN_INPUT)
    window.addEventListener(type, stop, { passive: true });
  timer = setTimeout(check, CHECK_MS);
  return stop;
}

/**
 * Eine neue Seite beginnt oben; beim Zurück- und Vorgehen im Verlauf steht
 * eine Seite wieder dort, wo man sie verlassen hat. Ein Seitenwechsel tauscht
 * nur den Inhalt aus, ohne das hier bliebe die Stelle der vorigen Seite
 * stehen.
 *
 * Die Stelle stellt ImpfPass selbst wieder her, sobald die Seite dasteht, und
 * hält sie kurz fest. Safari auf dem iPhone tat es beim Zurückgehen nicht
 * (Test am 18.12.2026).
 * Eine neue Seite erkennt ImpfPass daran, dass ihr Verlaufseintrag noch keine
 * Kennung hat: wouter legt Einträge ohne Zustand an.
 */
export function ScrollPosition() {
  const [location] = useLocation();
  const positions = useRef(new Map<string, number>());
  const current = useRef<string | null>(null);
  const currentPath = useRef(location);
  const leftY = useRef(0);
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
      leftY.current = window.scrollY;
    };
    window.addEventListener("scroll", note, { passive: true });
    window.addEventListener("popstate", note);
    document.addEventListener("click", note, { capture: true });
    return () => {
      stopHolding.current();
      window.removeEventListener("scroll", note);
      window.removeEventListener("popstate", note);
      document.removeEventListener("click", note, { capture: true });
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
    positions.current.set(left, leftY.current);
    const known = entryKey();
    const y = known === null ? 0 : (positions.current.get(known) ?? 0);
    current.current = known ?? markEntry(currentPath.current);
    currentPath.current = location;
    leftY.current = y;
    // Die Einstellung gehört nach der Spezifikation zum einzelnen Eintrag.
    // Ob Safari sie für neue Einträge übernimmt, ist nicht geprüft.
    window.history.scrollRestoration = "manual";
    window.scrollTo(0, y);
    // Eine neue Seite oben braucht das nicht, und Seiten, die beim Öffnen
    // selbst etwas ins Bild holen, sollen das dürfen.
    if (y > 0) stopHolding.current = hold(y);
  }, [location]);

  return null;
}
