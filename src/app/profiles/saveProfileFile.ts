import {
  profileFileName,
  serializeProfileFile,
  type ProfileFile,
} from "@/core/formats/profiles";
import { saveFile, type SaveResult } from "@/lib/saveFile";

/**
 * Gibt die Profil-Datei aus, wie die Sicherung: auf dem Handy über das
 * Teilen-Menü (etwa per AirDrop), sonst als Download.
 */
export function saveProfileFile(
  f: ProfileFile,
  now: Date,
): Promise<SaveResult> {
  const file = new File([serializeProfileFile(f)], profileFileName(now), {
    type: "application/json",
  });
  return saveFile(file);
}
