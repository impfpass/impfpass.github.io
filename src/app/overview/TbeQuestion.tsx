import { useState } from "react";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Button } from "@/components/ui/button";
import type { PersonAnswers } from "@/core/model";
import { dosesOf } from "@/core/rules/helpers";
import { T } from "@/texts";
import { useAppData } from "../data/AppData";
import { usePersonTexts } from "../usePersonTexts";

/**
 * Nachfrage zu FSME. Mit eingetragener Impfung geht es um die Auffrischungen,
 * sonst, nur bei Kindern, um die Angabe selbst.
 */
export function TbeQuestion({
  onAnswered,
}: {
  /** Kommt, wenn die Antwort gespeichert ist. */
  onAnswered: () => void;
}) {
  const { person, vaccinations, actions } = useAppData();
  const P = usePersonTexts();
  const [failed, setFailed] = useState(false);
  if (!person) return null;
  const entered = dosesOf(vaccinations, "tbe").length > 0;
  const Q = entered ? P.overview.tbe : P.overview.tbeRisk;
  const answer = (fsme: PersonAnswers["fsme"]) =>
    actions.updatePerson(person.id, (p) => ({
      ...p,
      answers: { ...p.answers, fsme },
    }));
  const run = (action: Promise<void>) => {
    setFailed(false);
    action.then(onAnswered, () => setFailed(true));
  };
  return (
    <section className="flex flex-col gap-3 rounded-lg border p-4">
      <p>{Q.question}</p>
      {failed && <ErrorAlert>{T.common.saveFailed}</ErrorAlert>}
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => run(answer("yes"))}>{Q.yes}</Button>
        <Button
          variant="outline"
          onClick={() =>
            run(
              // Mit Einträgen käme die Frage nach der Angabe „Nein“ wieder.
              entered
                ? actions.saveDecision({
                    recommendationId: "tbe",
                    kind: "declined",
                  })
                : answer("no"),
            )
          }
        >
          {Q.no}
        </Button>
      </div>
    </section>
  );
}
