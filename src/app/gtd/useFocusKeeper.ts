import { useLayoutEffect, useRef, type FocusEvent } from "react";
import { moveFocus } from "../moveFocus";

/**
 * Verschwindet, was den Fokus hatte, etwa ein Knopf nach gelungenem Senden,
 * geht er an `target`. Die Funktion gehört als `onFocus` an ein Element um
 * alles, was verschwinden kann.
 */
export function useFocusKeeper(target: () => HTMLElement | null) {
  const held = useRef<Element | null>(null);
  useLayoutEffect(() => {
    if (!held.current || held.current.isConnected) return;
    held.current = null;
    moveFocus(target());
  });
  return (e: FocusEvent) => {
    held.current = e.target;
  };
}
