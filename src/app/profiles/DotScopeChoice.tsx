import { useState } from "react";
import { ChoiceGroup } from "@/components/ChoiceGroup";
import { ErrorAlert } from "@/components/ErrorAlert";
import type { DotScope } from "@/core/model";
import { T } from "@/texts";
import { useAppData } from "../data/AppData";

const OPTIONS: readonly { value: DotScope; label: string }[] = [
  { value: "all", label: T.profiles.dotAll },
  { value: "shown", label: T.profiles.dotShown },
];

/** Wahl, was der Punkt neben dem Namen im Kopf zeigt; wird sofort gespeichert. */
export function DotScopeChoice() {
  const { settings, actions } = useAppData();
  const [failed, setFailed] = useState(false);
  const scope = settings.dotScope ?? "all";

  async function change(next: DotScope) {
    setFailed(false);
    try {
      await actions.updateSettings((s) => ({ ...s, dotScope: next }));
    } catch {
      setFailed(true);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <p id="settings-dot-label" className="font-medium">
        {T.profiles.dot}
      </p>
      <ChoiceGroup
        aria-labelledby="settings-dot-label"
        aria-describedby="settings-dot-help"
        options={OPTIONS}
        value={scope}
        onChange={(next) => void change(next)}
      />
      <p id="settings-dot-help" className="text-muted-foreground">
        {T.profiles.dotHelp[scope]}
      </p>
      {failed && <ErrorAlert>{T.common.saveFailed}</ErrorAlert>}
    </div>
  );
}
