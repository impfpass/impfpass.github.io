import { useLayoutEffect, useRef } from "react";

/**
 * Ein neuer Schritt ist für den Nutzer eine neue Seite, die Adresse bleibt aber
 * gleich. Deshalb wie in ScrollPosition: Er beginnt oben, und der Fokus geht
 * auf die Überschrift, für die der Ref ist. Sonst bliebe die Stelle des vorigen
 * Schritts stehen, und der Fokus fiele auf body. Beim ersten Anzeigen passiert
 * nichts.
 */
export function useStepStart(step: number) {
  const heading = useRef<HTMLHeadingElement>(null);
  const shownStep = useRef(step);
  useLayoutEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [step]);
  return heading;
}
