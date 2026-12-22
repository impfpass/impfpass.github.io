import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { Link } from "wouter";
import { gtdFeature } from "@/app/gtd/feature";
import { ChoiceGroup } from "@/components/ChoiceGroup";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Label } from "@/components/ui/label";
import type { ReminderTarget, Settings } from "@/core/model";
import { isChild } from "@/core/rules/audience";
import { T } from "@/texts";
import { useAppData } from "../data/AppData";
import { LINK_CLASS } from "./Section";

const LEAD_MONTHS = [1, 2, 3, 4, 6, 9, 12];
const SEASON_DAYS = ["08-01", "08-15", "09-01", "09-15", "10-01"] as const;
const SELECT_CLASS =
  "h-11 w-full rounded-md border border-input bg-transparent px-3 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30";

/** „GTD“ gibt es nur in der Fassung, die übergeben kann. */
const TARGETS: readonly { value: ReminderTarget; label: string }[] = [
  { value: "off", label: T.settings.targetOff },
  { value: "calendar", label: T.settings.targetCalendar },
  ...(gtdFeature.targetLabel
    ? [{ value: "gtd" as const, label: gtdFeature.targetLabel }]
    : []),
];

/**
 * Inhalt des Abschnitts „Erinnerungen“: wohin sie gehen, Vorlauf und
 * Saison-Tag, darunter das, was zum gewählten Ziel gehört. Jede Änderung
 * wird sofort gespeichert. `ready` und `resetKey` reichen an das
 * Adressformular der Übergabe weiter.
 */
export function RemindersSection(props: { ready: boolean; resetKey: number }) {
  const { persons, settings, today, reminderTarget, calendar, actions } =
    useAppData();
  const [failed, setFailed] = useState(false);
  const GtdSettings = gtdFeature.SettingsSection;
  const hasChild = persons.some((p) => isChild(p.birthDate, today));

  async function change(next: Settings) {
    setFailed(false);
    try {
      await actions.saveSettings(next);
    } catch {
      setFailed(true);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <p id="settings-target-label" className="font-medium">
          {T.settings.target}
        </p>
        <ChoiceGroup
          aria-labelledby="settings-target-label"
          options={TARGETS}
          value={reminderTarget ?? undefined}
          onChange={(next) =>
            void change({ ...settings, reminderTarget: next })
          }
        />
        {reminderTarget !== "calendar" && calendar.remaining.length > 0 && (
          <>
            <p className="text-muted-foreground">
              {T.settings.calendarRemaining(calendar.remaining.length)}
            </p>
            <Link href="/kalender" className={LINK_CLASS}>
              {T.settings.calendarRemainingShow}
              <ChevronRight aria-hidden="true" className="size-5" />
            </Link>
          </>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="settings-lead">{T.settings.leadTime}</Label>
        <select
          id="settings-lead"
          className={SELECT_CLASS}
          value={settings.leadMonths}
          aria-describedby="settings-lead-help"
          onChange={(e) =>
            void change({ ...settings, leadMonths: Number(e.target.value) })
          }
        >
          {LEAD_MONTHS.map((n) => (
            <option key={n} value={n}>
              {T.settings.leadTimeOption(n)}
            </option>
          ))}
        </select>
        <p id="settings-lead-help" className="text-muted-foreground">
          {T.settings.leadTimeHelp}
          {hasChild && ` ${T.settings.leadTimeChildren}`}
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="settings-season">{T.settings.seasonDay}</Label>
        <select
          id="settings-season"
          className={SELECT_CLASS}
          value={settings.seasonDay}
          aria-describedby="settings-season-help"
          onChange={(e) =>
            void change({ ...settings, seasonDay: e.target.value })
          }
        >
          {SEASON_DAYS.map((d) => (
            <option key={d} value={d}>
              {T.settings.seasonDayOptions[d]}
            </option>
          ))}
        </select>
        <p id="settings-season-help" className="text-muted-foreground">
          {T.settings.seasonDayHelp}
        </p>
      </div>
      {failed && <ErrorAlert>{T.common.saveFailed}</ErrorAlert>}
      {reminderTarget === "calendar" && (
        <>
          <p>{T.settings.calendarHelp}</p>
          <Link href="/kalender" className={LINK_CLASS}>
            {T.calendar.open}
            <ChevronRight aria-hidden="true" className="size-5" />
          </Link>
        </>
      )}
      {reminderTarget === "gtd" && GtdSettings && (
        <GtdSettings ready={props.ready} resetKey={props.resetKey} />
      )}
    </div>
  );
}
