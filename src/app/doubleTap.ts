import { useLayoutEffect, useRef, type KeyboardEvent } from "react";

/** Mehr Zeit liegt zwischen den beiden Malen eines Doppeltipps nicht. */
const DOUBLE_TAP_MS = 600;

/**
 * Fragt die App nach einer Antwort gleich nach einer anderen Dosis, stehen
 * dieselben Knöpfe weiter unter dem Finger. Das zweite Tippen eines Doppeltipps
 * beantwortete dann die neue Frage, und aus „unklar“ würde „geschützt“.
 *
 * `question` wechselt mit der Frage. Gibt zurück, ob ein Tippen dafür zu früh
 * kommt.
 */
export function useDoubleTapGuard(question: string): () => boolean {
  const shown = useRef(question);
  const changedAt = useRef(-Infinity);
  useLayoutEffect(() => {
    if (shown.current === question) return;
    shown.current = question;
    changedAt.current = performance.now();
  }, [question]);
  return () => performance.now() - changedAt.current < DOUBLE_TAP_MS;
}

/** Eine gehaltene Eingabetaste löst einen Knopf im Browser immer wieder aus. */
export function ignoreHeldEnter(event: KeyboardEvent) {
  if (event.repeat && event.key === "Enter") event.preventDefault();
}
