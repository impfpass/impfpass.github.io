import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { Link } from "wouter";

/** Zeile auf einer Detailseite, die auf eine andere Seite führt. */
export function LinkRow({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <li>
      <Link
        href={href}
        className="flex min-h-11 items-center gap-3 rounded-md px-2 py-2 hover:bg-accent"
      >
        <span className="min-w-0 flex-1 hyphens-auto">{children}</span>
        <ChevronRight aria-hidden="true" className="size-5 shrink-0" />
      </Link>
    </li>
  );
}
