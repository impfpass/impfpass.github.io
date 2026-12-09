/**
 * Geschrieben ist alles, nur das Neuladen danach ist gescheitert. Die
 * Anzeige zeigt dann noch den alten Stand, die Daten auf dem Gerät aber den
 * neuen.
 */
export class ReloadFailedError extends Error {
  constructor(cause: unknown) {
    super("Saved, but reloading the data failed.", { cause });
    this.name = "ReloadFailedError";
  }
}
