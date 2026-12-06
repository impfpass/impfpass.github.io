/**
 * Ob die Tour der PC-App beim Start abgeschaltet ist. Die PC-App hat keine
 * Einstellungen, deshalb ein Eintrag in `localStorage`, gemeinsam für beide
 * Fassungen (dieselbe Domain). Der Name passt auf kein Muster von
 * `vite/editionCheck.ts`. „Entwurf löschen“ lässt ihn stehen.
 */
export const PC_TOUR_KEY = "impfpass-import-tour-dismissed";

/** Ohne Eintrag oder ohne nutzbaren Speicher: Tour an. */
export function readTourDismissed(): boolean {
  try {
    return localStorage.getItem(PC_TOUR_KEY) === "1";
  } catch {
    return false;
  }
}

/** `false`, wenn der Browser das Speichern verweigert. */
export function writeTourDismissed(dismissed: boolean): boolean {
  try {
    if (dismissed) localStorage.setItem(PC_TOUR_KEY, "1");
    else localStorage.removeItem(PC_TOUR_KEY);
    return true;
  } catch {
    return false;
  }
}
