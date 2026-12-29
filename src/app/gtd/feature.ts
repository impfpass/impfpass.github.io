import {
  allRefs,
  applyHandoverAll,
  pendingChangesAll,
} from "@/core/gtd/handover";
import { remindersFor } from "@/core/gtd/reminders";
import { TG } from "@/texts";
import type { GtdFeature } from "./featureTypes";
import { GtdBanner } from "./GtdBanner";
import { GtdLinkProvider } from "./GtdLink";
import { GtdScreen } from "./GtdScreen";
import { GtdSettingsSection } from "./GtdSettingsSection";

/**
 * Eigene Fassung: die echte Übergabe an die GTD-App. Alles außerhalb von
 * src/app/gtd bindet sie nur über "@/app/gtd/feature" ein, im öffentlichen
 * Build zeigt dieser Bezeichner auf `feature.public.ts`.
 */
export const gtdFeature: GtdFeature = {
  available: true,
  targetLabel: TG.settings.targetLabel,
  Banner: GtdBanner,
  Screen: GtdScreen,
  SettingsSection: GtdSettingsSection,
  Provider: GtdLinkProvider,
  privacyText: TG.privacy,
  tourPrivacy: TG.tourPrivacy,
  sentNote: TG.sentNote,
  remindersFor,
  pendingChangesAll,
  applyHandoverAll,
  allRefs,
  profileDeleteNote: TG.profileDeleteNote,
};
