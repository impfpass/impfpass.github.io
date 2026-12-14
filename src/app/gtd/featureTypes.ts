import type { ComponentType } from "react";
import type { applyHandoverAll, pendingChangesAll } from "@/core/gtd/handover";
import type { remindersFor } from "@/core/gtd/reminders";

/**
 * Alles, was die Handy-App von der GTD-Übergabe braucht. Die eigene Fassung
 * bekommt die echten Teile aus `feature.ts`, die öffentliche über einen
 * Alias den Stummel aus `feature.public.ts`. Hier stehen nur Typen.
 */
export interface GtdFeature {
  /** Ob diese Fassung an die GTD-App übergeben kann. */
  available: boolean;
  /** Hinweis auf offene Erinnerungen in Übersicht und Formular. */
  Banner: ComponentType;
  /** Seite unter #/gtd; ohne sie gibt es die Route nicht. */
  Screen: ComponentType | null;
  /** Abschnitt der Einstellungen samt Überschrift. */
  SettingsSection: ComponentType<{ ready: boolean; resetKey: number }> | null;
  /** Datenschutz-Satz der Info-Seite. */
  privacyText: string;
  remindersFor: typeof remindersFor;
  pendingChangesAll: typeof pendingChangesAll;
  applyHandoverAll: typeof applyHandoverAll;
  /** Zusatz im Dialog „Profil löschen“; null ohne Übergabe. */
  profileDeleteNote: string | null;
}
