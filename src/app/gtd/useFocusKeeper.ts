import {
  useLayoutEffect,
  useRef,
  type FocusEvent,
  type MouseEvent,
} from "react";
import { moveFocus } from "../moveFocus";

/**
 * Verschwindet, was den Fokus hatte oder angetippt wurde, etwa ein Knopf nach
 * gelungenem Senden, geht der Fokus an `target`. Das Ergebnis gehört an ein
 * Element um alles, was verschwinden kann.
 */
export function useFocusKeeper(target: () => HTMLElement | null) {
  const held = useRef<Element | null>(null);
  // Safari auf dem iPhone gibt den Fokus beim Tippen nicht dem Knopf, sondern
  // dem nächsten fokussierbaren Element darüber.
  const above = useRef<Element | null>(null);
  useLayoutEffect(() => {
    if (!held.current || held.current.isConnected) return;
    held.current = null;
    const to = target();
    if (document.activeElement === above.current) {
      to?.focus({ preventScroll: true });
    } else {
      moveFocus(to);
    }
  });
  return {
    onFocus(e: FocusEvent) {
      held.current = e.target;
      above.current = null;
    },
    onClickCapture(e: MouseEvent) {
      const button = (e.target as Element).closest("button, a");
      if (!button) return;
      held.current = button;
      const active = document.activeElement;
      above.current = active?.contains(button) ? active : null;
    },
  };
}
