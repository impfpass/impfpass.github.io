import type { ReactNode } from "react";
import { House, List, Plus, Settings } from "lucide-react";
import { Link, useLocation } from "wouter";
import { cn } from "@/lib/utils";
import { T } from "@/texts";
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
 * Rahmen mit Kopf (samt Wechsel des Profils) und unterer Navigation. Das
 * Antippen des Tabs, der schon gewählt ist, springt nach oben, wie in den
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
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b px-4 pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-2">
          <p className="py-2 font-semibold">{T.app.name}</p>
          <ProfileSwitcher />
        </div>
      </header>
      {/* Der Platz unten reicht auch für zwei Reihen der Leiste. */}
      <main className="mx-auto w-full max-w-xl flex-1 px-4 pt-4 pb-[calc(7.5rem+env(safe-area-inset-bottom))]">
        {children}
      </main>
      <nav
        aria-label={T.nav.label}
        className="fixed inset-x-0 bottom-0 border-t bg-background pb-[env(safe-area-inset-bottom)]"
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
                    window.scrollTo(0, 0);
                    onReselect?.(href);
                  }}
                  className={cn(
                    "flex min-h-14 flex-col items-center justify-center gap-0.5 px-0.5 py-1.5 text-[clamp(0.725rem,4vw,0.875rem)]",
                    active
                      ? "font-semibold text-foreground"
                      : "text-muted-foreground",
                  )}
                >
                  <Icon aria-hidden="true" className="size-6" />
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
