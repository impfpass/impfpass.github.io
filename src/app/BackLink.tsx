import type { ReactNode } from "react";
import { ChevronLeft } from "lucide-react";
import { Link } from "wouter";
import { cameFrom } from "./historyEntry";

/**
 * Link zurück zur übergeordneten Seite. Kam man von dort, geht er im Verlauf
 * zurück, wie die Zurück-Taste: Die Seite steht dann wieder an ihrer Stelle.
 * Sonst öffnet er sie neu, oben.
 */
export function BackLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      onClick={(event) => {
        if (!cameFrom(href)) return;
        event.preventDefault();
        window.history.back();
      }}
      className="flex min-h-11 items-center gap-1 self-start text-muted-foreground"
    >
      <ChevronLeft aria-hidden="true" className="size-5" />
      {children}
    </Link>
  );
}
