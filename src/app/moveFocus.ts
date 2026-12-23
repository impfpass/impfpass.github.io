/**
 * Ist der Fokus verloren, etwa weil der angetippte Knopf verschwunden ist?
 * `leaving` ist ein Teil der Seite, der gerade verschwindet, aber noch da ist.
 */
export function focusLost(leaving?: Element | null): boolean {
  const active = document.activeElement;
  return (
    active === null ||
    active === document.body ||
    leaving?.contains(active) === true
  );
}

/**
 * Setzt den Fokus, wenn der angetippte Knopf verschwindet, ohne zu scrollen.
 * Ist der User während des Speicherns woanders hingegangen, bleibt er dort.
 * Safari auf dem iPhone gibt den Fokus beim Tippen nicht dem Knopf, sondern dem
 * nächsten fokussierbaren Element darüber; liegt der Knopf in so einem Teil,
 * muss dieser als `leaving` mitkommen.
 */
export function moveFocus(
  to: HTMLElement | null | undefined,
  leaving?: Element | null,
): void {
  if (focusLost(leaving)) to?.focus({ preventScroll: true });
}
