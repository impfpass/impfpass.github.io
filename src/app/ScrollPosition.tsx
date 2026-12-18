import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation } from "wouter";
import { entryKey, markEntry } from "./historyEntry";

/**
 * Eine neue Seite beginnt oben; beim Zurück- und Vorgehen im Verlauf steht
 * eine Seite wieder dort, wo man sie verlassen hat. Ein Seitenwechsel tauscht
 * nur den Inhalt aus, ohne das hier bliebe die Stelle der vorigen Seite
 * stehen.
 *
 * Die Stelle stellt ImpfPass selbst wieder her, sobald die Seite dasteht.
 * Safari auf dem iPhone tat es beim Zurückgehen nicht (Test am 18.12.2026).
 * Eine neue Seite erkennt ImpfPass daran, dass ihr Verlaufseintrag noch keine
 * Kennung hat: wouter legt Einträge ohne Zustand an.
 */
export function ScrollPosition() {
  const [location] = useLocation();
  const positions = useRef(new Map<string, number>());
  const current = useRef<string | null>(null);
  const currentPath = useRef(location);
  const leftY = useRef(0);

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
      window.removeEventListener("scroll", note);
      window.removeEventListener("popstate", note);
      document.removeEventListener("click", note, { capture: true });
    };
  }, []);

  useLayoutEffect(() => {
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
    window.scrollTo(0, y);
  }, [location]);

  return null;
}
