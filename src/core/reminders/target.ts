import type { ReminderTarget, Settings } from "../model";

/**
 * Welches Ziel für die Erinnerungen gilt; `null` heißt nicht gewählt.
 *
 * Der gespeicherte Wert gilt. Wer vor Version 1.3 eine Adresse für die
 * Übergabe eingetragen hat, gilt ohne weiteres Zutun als „gtd“. In einer
 * Fassung ohne Übergabe (`gtdAvailable` falsch) zählt „gtd“ als nicht gewählt,
 * etwa nach dem Wiederherstellen einer Sicherung der eigenen Fassung.
 */
export function reminderTarget(
  settings: Settings,
  gtdAvailable: boolean,
): ReminderTarget | null {
  const stored =
    settings.reminderTarget ?? (settings.gtdUrl?.trim() ? "gtd" : null);
  if (stored === "gtd" && !gtdAvailable) return null;
  return stored;
}
