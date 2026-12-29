import type { ComponentType, ReactNode } from "react";
import type {
  allRefs,
  applyHandoverAll,
  pendingChangesAll,
} from "@/core/gtd/handover";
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
  /** Name des Ziels „GTD“ in den Einstellungen; null ohne Übergabe. */
  targetLabel: string | null;
  /** Adressformular und Link im Abschnitt „Erinnerungen“ der Einstellungen. */
  SettingsSection: ComponentType<{ ready: boolean; resetKey: number }> | null;
  /** Um alle Seiten herum: schickt bei bestehender Verbindung von selbst. */
  Provider: ComponentType<{ children: ReactNode }>;
  /** Datenschutz-Satz der Info-Seite. */
  privacyText: string;
  /** Datenschutz-Satz auf der ersten Karte der Tour. */
  tourPrivacy: string;
  /**
   * Was von den Angaben bei bestehender Verbindung ans GTD geht; null ohne
   * Übergabe. Gelesen wird es über `useSentNote`.
   */
  sentNote: string | null;
  remindersFor: typeof remindersFor;
  pendingChangesAll: typeof pendingChangesAll;
  applyHandoverAll: typeof applyHandoverAll;
  allRefs: typeof allRefs;
  /** Zusatz im Dialog „Profil löschen“; null ohne Übergabe. */
  profileDeleteNote: string | null;
}
