import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation } from "wouter";

/**
 * Eine neue Seite beginnt oben. Ein Seitenwechsel tauscht nur den Inhalt aus,
 * ohne das hier bliebe die Stelle der vorigen Seite stehen.
 *
 * Beim Zurück- und Vorgehen im Verlauf stellt der Browser die alte Stelle
 * selbst wieder her; dann springt nichts. Erkennbar ist das an popstate, das
 * wouter beim Öffnen einer Seite nicht auslöst. Gemerkt wird die Adresse
 * dazu: Ändert ein Zurück die Seite nicht, gälte sonst die nächste neue Seite
 * als Zurück.
 */
export function ScrollToTop() {
  const [location] = useLocation();
  const restoredHash = useRef<string | null>(null);
  const shown = useRef<string | null>(null);

  useEffect(() => {
    const onPopState = () => {
      restoredHash.current = window.location.hash;
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useLayoutEffect(() => {
    const first = shown.current === null;
    shown.current = location;
    const restored = restoredHash.current === window.location.hash;
    restoredHash.current = null;
    // Beim Start bleibt es beim Browser, etwa nach dem Neuladen.
    if (first || restored) return;
    window.scrollTo(0, 0);
  }, [location]);

  return null;
}
