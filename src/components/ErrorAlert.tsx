import type { ReactNode } from "react";

/**
 * Fehlermeldung in der Fehlerfarbe, die Screenreader sofort vorlesen. Mit
 * `id` kann ein Eingabefeld über `aria-describedby` auf sie verweisen.
 */
export function ErrorAlert(props: { id?: string; children: ReactNode }) {
  return (
    <p id={props.id} role="alert" className="text-destructive">
      {props.children}
    </p>
  );
}
