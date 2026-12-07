import { useState } from "react";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { createProfileFile } from "@/core/formats/profiles";
import { T } from "@/texts";
import { useAppData } from "../data/AppData";
import { saveProfileFile } from "./saveProfileFile";

type Outcome = "none" | "done" | "failed" | null;

/** Profile als Datei an ein anderes Handy weitergeben (#/profile/weitergeben). */
export function ExportProfilesScreen() {
  const { persons, person, actions } = useAppData();
  // Bis zur ersten Wahl ist das angezeigte Profil ausgewählt.
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const chosen = picked ?? new Set(person ? [person.id] : []);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome>(null);

  function toggle(id: string, on: boolean) {
    const next = new Set(chosen);
    if (on) next.add(id);
    else next.delete(id);
    setPicked(next);
  }

  async function create() {
    const ids = persons.filter((p) => chosen.has(p.id)).map((p) => p.id);
    if (ids.length === 0) {
      setOutcome("none");
      return;
    }
    setBusy(true);
    setOutcome(null);
    try {
      const now = new Date();
      const data = await actions.exportData();
      const result = await saveProfileFile(
        createProfileFile(data, ids, now),
        now,
      );
      if (result !== "cancelled") setOutcome("done");
    } catch {
      setOutcome("failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold">{T.profiles.exportTitle}</h1>
        <p>{T.profiles.exportIntro}</p>
      </div>
      <fieldset className="flex flex-col gap-1">
        <legend className="sr-only">{T.profiles.sectionTitle}</legend>
        {persons.map((p) => {
          const id = `export-profile-${p.id}`;
          return (
            <div key={p.id} className="flex min-h-11 items-center gap-3">
              <Checkbox
                id={id}
                checked={chosen.has(p.id)}
                onCheckedChange={(c) => toggle(p.id, c === true)}
              />
              <Label
                htmlFor={id}
                className="min-h-11 flex-1 items-center font-normal break-words"
              >
                {p.name}
              </Label>
            </div>
          );
        })}
      </fieldset>
      <Button
        type="button"
        size="lg"
        disabled={busy}
        onClick={() => void create()}
      >
        {T.profiles.exportButton}
      </Button>
      {outcome === "none" && <ErrorAlert>{T.profiles.exportNone}</ErrorAlert>}
      {outcome === "failed" && (
        <ErrorAlert>{T.profiles.exportFailed}</ErrorAlert>
      )}
      <p role="status">{outcome === "done" ? T.profiles.exportDone : ""}</p>
    </div>
  );
}
