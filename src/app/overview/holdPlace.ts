/** Kleinere Abweichungen kommen vom Runden. */
const TOLERANCE = 1;

/**
 * Bringt `anchor` auf dem Bildschirm wieder auf die Höhe `top`, nachdem sich
 * der Inhalt darüber oder darunter geändert hat: Die Seite rollt mit. Steht sie
 * schon ganz oben oder unten, gleicht Abstand an `card` den Rest aus. Der
 * Abstand vom letzten Mal fällt weg.
 */
export function holdPlace(card: HTMLElement, anchor: HTMLElement, top: number) {
  const moved = () => anchor.getBoundingClientRect().top - top;
  const follow = () => {
    const by = moved();
    if (Math.abs(by) > TOLERANCE) window.scrollTo(0, window.scrollY + by);
  };
  card.style.marginTop = "";
  card.style.marginBottom = "";
  follow();
  const rest = moved();
  if (rest < -TOLERANCE) card.style.marginTop = `${-rest}px`;
  if (rest > TOLERANCE) {
    // Erst mit diesem Abstand ist die Seite lang genug, um weiter zu rollen.
    card.style.marginBottom = `${rest}px`;
    follow();
  }
}
