/**
 * Ist der Fokus verloren, etwa weil der angetippte Knopf verschwunden ist?
 * `leaving` sind Teile der Seite, die gerade verschwinden, aber noch da sind.
 */
export function focusLost(...leaving: (Element | null | undefined)[]): boolean {
  const active = document.activeElement;
  return (
    active === null ||
    active === document.body ||
    leaving.some((part) => part?.contains(active))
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
  ...leaving: (Element | null | undefined)[]
): void {
  if (focusLost(...leaving)) to?.focus({ preventScroll: true });
}
