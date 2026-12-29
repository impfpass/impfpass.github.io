import { gtdFeature } from "@/app/gtd/feature";
import { useAppData } from "./data/AppData";

/**
 * Was von den Angaben ans GTD geht, für die Einleitungen, die sagen, wo sie
 * liegen. Null, solange sie auf dem Gerät bleiben: ohne Verbindung, bei einem
 * anderen Ziel und in der öffentlichen Fassung.
 */
export function useSentNote(): string | null {
  const { gtd, reminderTarget } = useAppData();
  return reminderTarget === "gtd" && gtd.connection
    ? gtdFeature.sentNote
    : null;
}
