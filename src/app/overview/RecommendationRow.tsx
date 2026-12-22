import { ChevronRight } from "lucide-react";
import { Link } from "wouter";
import { leading, type Card } from "@/core/rules/combine";
import { cn } from "@/lib/utils";
import { T } from "@/texts";
import { CardName } from "./CardRow";
import { cardHref } from "./cardText";
import type { Light } from "./lights";
import { STYLE } from "./lightStyle";
import { statusText } from "./statusText";

export function RecommendationRow({
  card,
  light,
}: {
  card: Card;
  light: Light;
}) {
  const rec = leading(card);
  const { Icon, color, border } = STYLE[light];
  return (
    <li>
      <Link
        href={cardHref(card)}
        data-light={light}
        className={cn(
          "flex min-h-14 items-center gap-3 rounded-md border-l-4 px-3 py-2 hover:bg-accent",
          border,
        )}
      >
        <Icon aria-hidden="true" className={cn("size-6 shrink-0", color)} />
        <span className="flex min-w-0 flex-1 flex-col">
          <CardName card={card} />
          <span className="text-muted-foreground">{statusText(rec)}</span>
          {light === "yellow" && rec.timing !== "season" && (
            <span className="text-muted-foreground">
              {T.overview.makeAppointment}
            </span>
          )}
        </span>
        <ChevronRight aria-hidden="true" className="size-5 shrink-0" />
      </Link>
    </li>
  );
}
