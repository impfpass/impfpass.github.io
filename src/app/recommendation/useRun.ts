import { useState } from "react";

/** Speichert und sagt, ob es geklappt hat. */
export type Run = (save: () => Promise<unknown>) => Promise<boolean>;

/** Speichern auf den Seiten der Empfehlungen; `failed` zeigt dort die Meldung. */
export function useRun(): { failed: boolean; run: Run } {
  const [failed, setFailed] = useState(false);
  const run: Run = async (save) => {
    setFailed(false);
    try {
      await save();
      return true;
    } catch {
      setFailed(true);
      return false;
    }
  };
  return { failed, run };
}
