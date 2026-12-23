import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { T } from "@/texts";
import { useAppData } from "../data/AppData";

/**
 * Hinweis auf Termine, die neu sind oder im Kalender gelöscht werden können.
 * Beides zählt zusammen; ist „Kalender“ nicht das Ziel, gibt es keine.
 */
export function CalendarBanner() {
  const { calendar } = useAppData();
  const n = calendar.changes.add.length + calendar.changes.remove.length;
  if (n === 0) return null;
  return (
    <section className="flex flex-col gap-3 rounded-lg border p-4">
      <p>{T.calendar.pending(n)}</p>
      <Button
        asChild
        className="h-auto min-h-11 self-start text-center whitespace-normal"
      >
        <Link href="/kalender">{T.calendar.open}</Link>
      </Button>
    </section>
  );
}
