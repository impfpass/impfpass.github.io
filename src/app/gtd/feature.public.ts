import { T } from "@/texts";
import type { GtdFeature } from "./featureTypes";

/**
 * Öffentliche Fassung: keine Übergabe an eine Aufgaben-App. Der Build
 * setzt dieses Modul per Alias an die Stelle von `feature.ts`, sodass
 * deren Code und Texte nicht im Bundle landen.
 */
export const gtdFeature: GtdFeature = {
  available: false,
  targetLabel: null,
  Banner: () => null,
  Screen: null,
  SettingsSection: null,
  Provider: ({ children }) => children,
  privacyText: T.info.privacy,
  tourPrivacy: T.tour.privacy,
  sentNote: null,
  remindersFor: () => [],
  pendingChangesAll: () => ({ upserts: [], cancels: [] }),
  applyHandoverAll: () => {
    throw new Error("handover unavailable");
  },
  allRefs: () => [],
  profileDeleteNote: null,
};
