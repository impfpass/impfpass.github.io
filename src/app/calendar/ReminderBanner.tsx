import { Link } from "wouter";
import { gtdFeature } from "@/app/gtd/feature";
import { T } from "@/texts";
import { useAppData } from "../data/AppData";
import { CalendarBanner } from "./CalendarBanner";

/**
 * Der Hinweis auf offene Erinnerungen, passend zum gewählten Ziel; bei „Aus“
 * nichts. Solange nichts gewählt ist, bietet die Übersicht (`offer`) in einer
 * unauffälligen Zeile an, sich erinnern zu lassen, aber nur, wenn es für eines
 * der Profile überhaupt eine Erinnerung gäbe.
 */
export function ReminderBanner({ offer = false }: { offer?: boolean }) {
  const { reminderTarget, calendar } = useAppData();
  if (reminderTarget === "gtd") return <gtdFeature.Banner />;
  if (reminderTarget === "calendar") return <CalendarBanner />;
  if (reminderTarget === null && offer && calendar.events.length > 0) {
    return (
      <Link
        href="/einstellungen"
        className="flex min-h-11 items-center self-start underline"
      >
        {T.calendar.offer}
      </Link>
    );
  }
  return null;
}
