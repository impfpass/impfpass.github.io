import { useLayoutEffect, useRef } from "react";
import { moveFocus } from "../moveFocus";
import { scrollPageTo } from "../pageScroll";

/**
 * Ein neuer Schritt ist für den Nutzer eine neue Seite, die Adresse bleibt aber
 * gleich. Deshalb wie in ScrollPosition: Er beginnt oben, und der Fokus geht
 * auf das Element, für das der Ref ist, meist die Überschrift. Sonst bliebe die
 * Stelle des vorigen Schritts stehen, und der Fokus fiele auf body. Beim ersten
 * Anzeigen passiert nichts.
 */
export function useStepStart<E extends HTMLElement = HTMLHeadingElement>(
  step: number,
) {
  const start = useRef<E>(null);
  const shownStep = useRef(step);
  useLayoutEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    scrollPageTo(0);
    // Der vorige Schritt ist schon weg, und mit ihm der angetippte Knopf.
    moveFocus(start.current);
  }, [step]);
  return start;
}
