import { useId, useState } from "react";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Button } from "@/components/ui/button";
import { rulesFor } from "@/core/rules/audience";
import type { Recommendation } from "@/core/rules/types";
import { T } from "@/texts";
import { useAppData } from "../data/AppData";
import { usePersonTexts } from "../usePersonTexts";

/** Begründung einer „Mit dem Arzt besprechen“-Empfehlung, auch im Detail. */
export function DiscussReason({ rec }: { rec: Recommendation }) {
  const { person, rulebook, today } = useAppData();
  const rule =
    person &&
    rulesFor(rulebook, person.birthDate, today).find((r) => r.id === rec.id);
  const normalAge = rec.reason.kind === "discuss" ? rec.reason.normalAge : null;
  const serology =
    rec.reason.kind === "discuss" && rec.reason.topic === "serology";
  const D = usePersonTexts().overview.discuss;
  return (
    <>
      <p>{normalAge === null ? D.noNormal : D.normalAge(normalAge)}</p>
      {serology && <p>{D.serology}</p>}
      {rule?.discussTargetGroup && (
        <p>{D.targetGroup(rule.discussTargetGroup)}</p>
      )}
    </>
  );
}

export function DiscussCard({ rec }: { rec: Recommendation }) {
  const { actions } = useAppData();
  const D = usePersonTexts().overview.discuss;
  const [failed, setFailed] = useState(false);
  const nameId = useId();

  const decide = (kind: "doctor_recommends" | "doctor_not_applicable") => {
    setFailed(false);
    actions
      .saveDecision({ recommendationId: rec.id, kind })
      .catch(() => setFailed(true));
  };

  return (
    <li className="flex flex-col gap-2 rounded-lg border p-4">
      <p id={nameId} className="font-medium">
        {T.rec.names[rec.id] ?? rec.id}
      </p>
      <DiscussReason rec={rec} />
      {failed && <ErrorAlert>{T.common.saveFailed}</ErrorAlert>}
      <div
        role="group"
        aria-labelledby={nameId}
        className="flex flex-wrap gap-2"
      >
        <Button onClick={() => decide("doctor_recommends")}>
          {D.doctorRecommends}
        </Button>
        <Button
          variant="outline"
          onClick={() => decide("doctor_not_applicable")}
        >
          {D.notApplicable}
        </Button>
      </div>
    </li>
  );
}
