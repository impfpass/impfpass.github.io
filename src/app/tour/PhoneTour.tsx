import { useState } from "react";
import { House, Monitor, Plus, Save, Smartphone } from "lucide-react";
import { gtdFeature } from "@/app/gtd/feature";
import { Tour, type TourCard } from "@/components/Tour";
import { T } from "@/texts";
import { useAppData } from "../data/AppData";
import { importPageAddress } from "../importAddress";

const ICONS = [Smartphone, Plus, House, Monitor, Save];

/**
 * Tour der Handy-App. Das Kästchen zeigt `settings.tourDismissed` und
 * speichert jede Änderung sofort, auch vor der Einrichtung.
 */
export function PhoneTour({
  open,
  onClose,
}: {
  open: boolean;
  onClose(): void;
}) {
  const { settings, actions } = useAppData();
  const [saveFailed, setSaveFailed] = useState(false);
  const cards: TourCard[] = T.tour
    .phone(importPageAddress(import.meta.env.BASE_URL), gtdFeature.tourPrivacy)
    .map((card, i) => ({ ...card, icon: ICONS[i] }));

  return (
    <Tour
      open={open}
      cards={cards}
      dismissed={settings.tourDismissed === true}
      onDismissedChange={(tourDismissed) => {
        setSaveFailed(false);
        actions
          .updateSettings((s) => ({ ...s, tourDismissed }))
          .catch(() => setSaveFailed(true));
      }}
      onClose={() => {
        setSaveFailed(false);
        onClose();
      }}
      error={saveFailed ? T.common.saveFailed : undefined}
    />
  );
}

/**
 * Öffnet die Tour einmal pro Laden der Seite, wenn sie nicht abgeschaltet
 * ist. Entschieden wird einmal, sobald die Daten geladen sind: Wer in der
 * Tour „Beim Start nicht mehr zeigen“ ankreuzt, sieht sie weiter, bis er sie
 * schließt.
 */
export function StartTour({ enabled }: { enabled: boolean }) {
  const { status, settings } = useAppData();
  const [phase, setPhase] = useState<"pending" | "open" | "closed">(
    enabled ? "pending" : "closed",
  );
  if (status === "ready" && phase === "pending") {
    setPhase(settings.tourDismissed === true ? "closed" : "open");
  }
  return (
    <PhoneTour open={phase === "open"} onClose={() => setPhase("closed")} />
  );
}
