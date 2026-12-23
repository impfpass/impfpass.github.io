/** Kleinere Abweichungen kommen vom Runden. */
const TOLERANCE = 1;

type Side = "marginTop" | "marginBottom";

const topOf = (element: Element) => element.getBoundingClientRect().top;

/**
 * Bringt `anchor` auf dem Bildschirm wieder auf die Höhe `top`, nachdem sich
 * der Inhalt darüber oder darunter geändert hat: Die Seite rollt mit. Steht sie
 * schon ganz oben oder unten, gleicht Abstand an `card` den Rest aus, bis man
 * weitergeht (`closeGap`). Der Abstand vom letzten Mal fällt weg.
 *
 * Gibt zurück, wie man aufhört, auf das Weitergehen zu warten.
 */
export function holdPlace(
  card: HTMLElement,
  anchor: HTMLElement,
  top: number,
): () => void {
  const moved = () => topOf(anchor) - top;
  const follow = () => {
    const by = moved();
    if (Math.abs(by) > TOLERANCE) window.scrollTo(0, window.scrollY + by);
  };
  card.style.marginTop = "";
  card.style.marginBottom = "";
  follow();
  const rest = moved();
  if (Math.abs(rest) <= TOLERANCE) return () => {};
  const side: Side = rest < 0 ? "marginTop" : "marginBottom";
  card.style[side] = `${Math.abs(rest)}px`;
  // Erst mit dem Abstand darunter ist die Seite lang genug, um weiter zu rollen.
  if (rest > 0) follow();
  return closeGap(card, side, Math.abs(rest));
}

/**
 * Schließt den Abstand wieder, ohne dass etwas springt. Beim Scrollen weg vom
 * Rand der Seite schrumpft er um so viel, wie sie rollt. Drückt man außerhalb
 * der Karte auf etwas, das sich dabei nicht bewegt, ist er gleich weg.
 */
function closeGap(card: HTMLElement, side: Side, gap: number): () => void {
  const start = window.scrollY;
  let left = gap;
  const stop = () => {
    window.removeEventListener("scroll", shrink);
    document.removeEventListener("pointerdown", press, { capture: true });
    document.removeEventListener("keydown", press, { capture: true });
  };
  const shrink = () => {
    const rolled = window.scrollY - start;
    left = Math.min(left, gap - (side === "marginTop" ? rolled : -rolled));
    card.style[side] = left > TOLERANCE ? `${left}px` : "";
    if (left <= TOLERANCE) stop();
  };
  const press = ({ target }: Event) => {
    if (!(target instanceof Element)) return;
    // Umfasst es die Karte, läge danach vielleicht sie unter dem Finger.
    if (card.contains(target) || target.contains(card)) return;
    const y = window.scrollY;
    const before = topOf(target);
    card.style[side] = "";
    if (Math.abs(topOf(target) - before) <= TOLERANCE) {
      stop();
      return;
    }
    card.style[side] = `${left}px`;
    window.scrollTo(0, y);
  };
  window.addEventListener("scroll", shrink, { passive: true });
  document.addEventListener("pointerdown", press, { capture: true });
  document.addEventListener("keydown", press, { capture: true });
  return stop;
}
