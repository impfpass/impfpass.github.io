import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { gtdAddress } from "@/core/formats/gtd";
import { TG } from "@/texts";
import { useAppData } from "../data/AppData";

/**
 * Hinweis auf Erinnerungen, die noch nicht im GTD sind (Spec 6.1, 9.2).
 * Ohne Adresse der GTD-App ist die Übergabe ausgeschaltet.
 */
export function GtdBanner() {
  const { settings, gtd } = useAppData();
  const n = gtd.changes.upserts.length + gtd.changes.cancels.length;
  if (!gtdAddress(settings) || n === 0) return null;
  return (
    <section className="flex flex-col gap-3 rounded-lg border p-4">
      <p>{TG.gtd.pending(n)}</p>
      <Button
        asChild
        className="h-auto min-h-11 self-start text-center whitespace-normal"
      >
        <Link href="/gtd">{TG.gtd.open}</Link>
      </Button>
    </section>
  );
}
