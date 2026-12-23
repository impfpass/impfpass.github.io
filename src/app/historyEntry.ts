// Unter diesen Schlüsseln steht im Zustand jedes Verlaufseintrags, wie
// ImpfPass ihn kennt und von welcher Seite man dorthin kam.
const KEY = "impfpassEntry";
const FROM = "impfpassFrom";
// Für welches Profil dort „Nicht mehr vorgesehen“ aufgeklappt ist.
const EXPIRED = "impfpassExpired";

function entryState(): Record<string, unknown> {
  const state: unknown = window.history.state;
  return state !== null && typeof state === "object"
    ? (state as Record<string, unknown>)
    : {};
}

export function entryKey(): string | null {
  const key = entryState()[KEY];
  return typeof key === "string" ? key : null;
}

let created = 0;

/** Gibt dem aktuellen Verlaufseintrag eine Kennung und merkt die Seite davor. */
export function markEntry(from: string | null): string {
  created += 1;
  const key = `${Date.now().toString(36)}.${created}`;
  window.history.replaceState(
    { ...entryState(), [KEY]: key, ...(from === null ? {} : { [FROM]: from }) },
    "",
  );
  return key;
}

/** Merkt am aktuellen Verlaufseintrag, für wen „Nicht mehr vorgesehen“ offen ist. */
export function noteExpiredOpen(personId: string | null): void {
  window.history.replaceState({ ...entryState(), [EXPIRED]: personId }, "");
}

/** Ob es offen war, als man die Seite dieses Eintrags verließ. */
export function wasExpiredOpen(personId: string): boolean {
  return entryState()[EXPIRED] === personId;
}

/** Ob der Eintrag davor im Verlauf die Seite `path` ist. */
export function cameFrom(path: string): boolean {
  return entryState()[FROM] === path;
}
