import type { GtdChanges } from "@/core/gtd/handover";
import { TG } from "@/texts";

/**
 * Was noch nicht im GTD ist, bei bestehender Verbindung. Rückzüge zählen für
 * sich: „Alles noch einmal schicken“ öffnet auch die aus früheren Jahren.
 */
export function OpenChanges({ upserts, cancels }: GtdChanges) {
  return (
    <>
      {upserts.length > 0 && <p>{TG.gtd.pending(upserts.length)}</p>}
      {cancels.length > 0 && <p>{TG.gtd.screen.cancels(cancels.length)}</p>}
    </>
  );
}
