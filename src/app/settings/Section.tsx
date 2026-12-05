import type { ReactNode } from "react";

/** Zeile, die in den Einstellungen auf eine eigene Seite führt. */
export const LINK_CLASS =
  "flex min-h-12 items-center justify-between rounded-md border px-4";

/** Abschnitt der Einstellungen mit seiner Überschrift. */
export function Section(props: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={props.id} className="flex flex-col gap-4">
      <h2 id={props.id} className="text-lg font-semibold">
        {props.title}
      </h2>
      {props.children}
    </section>
  );
}
