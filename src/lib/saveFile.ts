export type SaveResult = "shared" | "downloaded" | "cancelled";

/**
 * Gibt eine Datei aus. Mit `preferShare` (Standard) zuerst über das
 * Teilen-Menü, etwa auf dem iPhone nach „Dateien“, sonst als Download. Die
 * PC-App übergibt `false`, damit Windows sein Teilen-Fenster nicht öffnet.
 *
 * `revokeAfterMs`: wie lange die Adresse eines Downloads gültig bleibt. Der
 * Kalender-Export hält sie länger, weil die Vorschau des iPhone-Kalenders
 * offen bleiben kann.
 */
export async function saveFile(
  file: File,
  {
    preferShare = true,
    revokeAfterMs = 10_000,
  }: { preferShare?: boolean; revokeAfterMs?: number } = {},
): Promise<SaveResult> {
  if (
    preferShare &&
    typeof navigator.canShare === "function" &&
    typeof navigator.share === "function" &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({ files: [file], title: file.name });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return "cancelled";
      }
      // Andere Fehler (etwa NotAllowedError): auf den Download ausweichen.
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    a.rel = "noopener";
    document.body.append(a);
    a.click();
    a.remove();
  } finally {
    // Erst nach dem Start des Downloads freigeben.
    setTimeout(() => URL.revokeObjectURL(url), revokeAfterMs);
  }
  return "downloaded";
}
