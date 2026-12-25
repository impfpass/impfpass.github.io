import { useEffect, type ReactNode } from "react";
import { House, List, Plus, Settings } from "lucide-react";
import { Link, useLocation } from "wouter";
import { cn } from "@/lib/utils";
import { T } from "@/texts";
import { keepWindowInPlace, scrollPageTo, scrollWithKeys } from "./pageScroll";
import { ProfileSwitcher } from "./profiles/ProfileSwitcher";

const ITEMS = [
  {
    href: "/",
    label: T.nav.overview,
    icon: House,
    match: (p: string) => p === "/",
  },
  {
    href: "/impfungen",
    label: T.nav.list,
    icon: List,
    match: (p: string) => p.startsWith("/impfungen") && p !== "/impfungen/neu",
  },
  {
    href: "/impfungen/neu",
    label: T.nav.add,
    icon: Plus,
    match: (p: string) => p === "/impfungen/neu",
  },
  {
    href: "/einstellungen",
    label: T.nav.settings,
    icon: Settings,
    match: (p: string) => p.startsWith("/einstellungen"),
  },
];

/**
 * Rahmen mit Kopf (samt Wechsel des Profils) und unterer Navigation. Er füllt
 * den Bildschirm, es rollt nur der Inhalt über der Leiste
 * (`data-page-scroller`, dazu die Regel in `src/index.css`). Vorher rollte das
 * Fenster, und die Leiste lag mit `position: fixed` darüber; auf einem iPhone
 * wanderte sie dabei mit der Seite weg (25.12.2026).
 *
 * Der Kopf bleibt oben stehen. Fehlt es an Höhe (`tall` in `src/index.css`),
 * etwa beim quer gehaltenen Handy, rollt er mit, und die Leiste zeigt nur die
 * Namen; sonst bliebe bei großer Schrift kaum Platz für den Inhalt. Beim
 * Drucken gibt es keinen Rahmen, sonst käme nur die erste Seite aufs Papier.
 *
 * Zur Seite rollt nichts, auf dem iPhone ließ sich sonst jede Seite quer
 * ziehen. Was breiter als der Bildschirm ist, wäre damit unerreichbar; alles
 * muss deshalb auch bei großer Schrift umbrechen.
 *
 * Das Antippen des Tabs, der schon gewählt ist, springt nach oben, wie in den
 * meisten Apps auf dem iPhone; `onReselect` meldet es zusätzlich. Steht man
 * schon auf genau dieser Seite, entsteht dabei kein neuer Eintrag im Verlauf,
 * sonst führte Zurück auf dieselbe Seite.
 */
export function Shell({
  children,
  onReselect,
}: {
  children: ReactNode;
  onReselect?: (href: string) => void;
}) {
  const [location] = useLocation();
  useEffect(keepWindowInPlace, []);
  useEffect(scrollWithKeys, []);
  return (
    <div className="fixed inset-0 flex flex-col pt-[env(safe-area-inset-top)] print:static">
      <div
        data-page-scroller
        className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-x-none print:overflow-visible"
      >
        <header className="z-10 border-b bg-background px-4 tall:sticky tall:top-0">
          <div className="mx-auto flex max-w-xl flex-wrap items-center justify-between gap-x-2">
            <p className="py-2 font-semibold">{T.app.name}</p>
            <ProfileSwitcher />
          </div>
        </header>
        <main className="mx-auto w-full max-w-xl px-4 pt-4 pb-8 tall:**:scroll-mt-14">
          {children}
        </main>
      </div>
      <nav
        aria-label={T.nav.label}
        className="border-t pb-[env(safe-area-inset-bottom)]"
      >
        {/* Spalten nach Inhalt, sonst reicht der Platz auf schmalen Handys nicht
            für „Neue Impfung“ und „Einstellungen“. Bei stark vergrößerter
            Schrift entsteht eine zweite Reihe. */}
        <ul className="mx-auto flex max-w-xl flex-wrap">
          {ITEMS.map(({ href, label, icon: Icon, match }) => {
            const active = match(location);
            return (
              <li key={href} className="min-w-11 flex-auto">
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  onClick={(event) => {
                    if (!active) return;
                    if (location === href) event.preventDefault();
                    scrollPageTo(0);
                    onReselect?.(href);
                  }}
                  className={cn(
                    "flex min-h-11 flex-col items-center justify-center gap-0.5 px-0.5 py-1.5 text-[clamp(0.725rem,4vw,0.875rem)] tall:min-h-14",
                    active
                      ? "font-semibold text-foreground"
                      : "text-muted-foreground",
                  )}
                >
                  <Icon
                    aria-hidden="true"
                    className="hidden size-6 tall:block"
                  />
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
