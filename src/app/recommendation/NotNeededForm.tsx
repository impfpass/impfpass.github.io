import { useState, type Ref } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePersonTexts } from "../usePersonTexts";

/** Fragt nach dem Grund für „Nicht nötig“. */
export function NotNeededForm({
  ref,
  rsvAntibody = false,
  busy,
  onSave,
  onCancel,
}: {
  ref?: Ref<HTMLFieldSetElement>;
  /**
   * Beim RSV-Schutz zählt die Impfung der Mutter, nicht eine Erkrankung. Er wird
   * nur einmal gegeben, ein Bluttest belegt nichts.
   */
  rsvAntibody?: boolean;
  /** Das Speichern läuft; bis dahin bleibt alles, wie es ist. */
  busy: boolean;
  onSave: (reason: string) => void;
  onCancel: () => void;
}) {
  const D = usePersonTexts().rec.detail;
  const NN = D.notNeededReasons;
  const choices = [
    ...(rsvAntibody ? [NN.motherVaccinated] : [NN.illness, NN.serology]),
    NN.otherCard,
    NN.other,
  ];
  const [choice, setChoice] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [missing, setMissing] = useState(false);
  const other = choice === NN.other;

  const submit = () => {
    if (choice === null) return;
    const reason = other ? text.trim() : choice;
    if (!reason) {
      setMissing(true);
      return;
    }
    onSave(reason);
  };

  return (
    <fieldset ref={ref} className="flex flex-col gap-1 rounded-lg border p-3">
      <legend className="px-1 font-medium">{NN.legend}</legend>
      <p className="text-muted-foreground">
        {rsvAntibody ? D.notNeededHintRsvAntibody : D.notNeededHint}
      </p>
      {choices.map((c) => (
        <label
          key={c}
          className="flex min-h-11 items-center gap-3 wrap-anywhere hyphens-auto"
        >
          <input
            type="radio"
            name="not-needed-reason"
            value={c}
            checked={choice === c}
            onChange={() => {
              if (busy) return;
              setChoice(c);
              setMissing(false);
            }}
            className="size-5 shrink-0 accent-primary"
          />
          {c}
        </label>
      ))}
      {other && (
        <div className="flex flex-col gap-1">
          <Label htmlFor="not-needed-text">{D.reasonLabel}</Label>
          <Input
            id="not-needed-text"
            value={text}
            readOnly={busy}
            onChange={(e) => {
              setText(e.target.value);
              setMissing(false);
            }}
            aria-invalid={missing}
            aria-describedby={missing ? "not-needed-error" : undefined}
          />
          {missing && (
            <p id="not-needed-error" className="text-destructive">
              {D.reasonMissing}
            </p>
          )}
        </div>
      )}
      <div className="flex flex-wrap gap-2 pt-2">
        <Button
          type="button"
          disabled={choice === null}
          aria-disabled={busy}
          onClick={submit}
        >
          {D.save}
        </Button>
        <Button
          type="button"
          variant="outline"
          aria-disabled={busy}
          onClick={onCancel}
        >
          {D.cancel}
        </Button>
      </div>
    </fieldset>
  );
}
