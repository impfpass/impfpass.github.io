import { useState } from "react";
import { BookOpen, Camera, QrCode, Table, Trash2 } from "lucide-react";
import { Tour, type TourCard } from "@/components/Tour";
import { T } from "@/texts";
import { readTourDismissed, writeTourDismissed } from "./tourSetting";

const CARDS: TourCard[] = T.tour.pc.map((card, i) => ({
  ...card,
  icon: [BookOpen, Camera, Table, QrCode, Trash2][i],
}));

/**
 * Tour der PC-App. Das Kästchen liest beim Öffnen den gespeicherten Zustand
 * und speichert jede Änderung sofort.
 */
export function PcTour({ open, onClose }: { open: boolean; onClose(): void }) {
  const [dismissed, setDismissed] = useState(readTourDismissed);
  const [saveFailed, setSaveFailed] = useState(false);
  // Beim Öffnen den gespeicherten Zustand übernehmen.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setDismissed(readTourDismissed());
      setSaveFailed(false);
    }
  }

  return (
    <Tour
      open={open}
      cards={CARDS}
      dismissed={dismissed}
      onDismissedChange={(next) => {
        const saved = writeTourDismissed(next);
        setSaveFailed(!saved);
        if (saved) setDismissed(next);
      }}
      onClose={onClose}
      error={saveFailed ? T.common.saveFailed : undefined}
    />
  );
}
