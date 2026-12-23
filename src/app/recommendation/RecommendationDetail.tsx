import { useRef } from "react";
import { ErrorAlert } from "@/components/ErrorAlert";
import { ageOn, formatDate, formatLocalDay } from "@/core/dates";
import type { Decision } from "@/core/model";
import { changesFor, isChild, rulesFor } from "@/core/rules/audience";
import type { Recommendation } from "@/core/rules/types";
import { T } from "@/texts";
import { useAppData } from "../data/AppData";
import { BackLink } from "../BackLink";
import { statusText } from "../overview/statusText";
import { usePersonTexts } from "../usePersonTexts";
import { AnswerButtons } from "./AnswerButtons";
import {
  DecisionSection,
  EnteredSection,
  SourceSection,
} from "./DetailSections";
import { Notes } from "./Notes";
import { PracticeAnswer } from "./PracticeAnswer";
import { ReasonSentence } from "./ReasonSentence";
import { useRun, type Run } from "./useRun";

function DoctorAnswer({
  rec,
  decision,
  run,
}: {
  rec: Recommendation;
  decision: Decision | undefined;
  run: Run;
}) {
  const { actions } = useAppData();
  const P = usePersonTexts();
  const D = P.overview.discuss;
  const title = P.rec.detail.doctorAnswer;
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold">{title}</h2>
      <AnswerButtons
        aria-label={title}
        className="sm:grid-cols-3"
        options={[
          { key: "doctor_recommends", label: D.doctorRecommends },
          { key: "doctor_not_applicable", label: D.notApplicable },
          { key: "open", label: P.rec.detail.stillOpen },
        ]}
        selected={
          decision?.kind === "doctor_recommends" ||
          decision?.kind === "doctor_not_applicable"
            ? decision.kind
            : "open"
        }
        onSelect={(kind) =>
          void run(() =>
            kind === "open"
              ? actions.deleteDecision(rec.id)
              : actions.saveDecision({ recommendationId: rec.id, kind }),
          )
        }
      />
      {decision && (
        <p className="text-muted-foreground">
          {P.rec.detail.answeredOn(formatLocalDay(decision.at))}
        </p>
      )}
    </section>
  );
}

export function RecommendationDetail({ id }: { id: string }) {
  const { person, decisions, recommendations, rulebook, today } = useAppData();
  const { failed, run } = useRun();
  const heading = useRef<HTMLHeadingElement>(null);
  const rec = recommendations.find((r) => r.id === id);

  if (!rec) {
    return (
      <div className="flex flex-col gap-4">
        <BackLink href="/">{T.nav.overview}</BackLink>
        <p>{T.rec.detail.notFound}</p>
      </div>
    );
  }

  const D = T.rec.detail;
  const rule =
    person &&
    rulesFor(rulebook, person.birthDate, today).find((r) => r.id === id);
  const decision = decisions.find((d) => d.recommendationId === id);
  const change =
    person &&
    changesFor(rulebook, id, isChild(person.birthDate, today)).sort((a, b) =>
      b.validSince.localeCompare(a.validSince),
    )[0];
  const healthy = person?.answers.chronicIllness === false;
  const showEarlier = healthy && rule?.discussEarlier === true;
  const showAcwyEarlier =
    healthy &&
    rule?.discussEarlierUntil !== undefined &&
    ageOn(person.birthDate, today) < rule.discussEarlierUntil;
  // Bei einem unklaren Fall geht es um eine Dosis, danach fragt PracticeAnswer.
  const unclear =
    rec.reason.kind === "discuss" && rec.reason.topic === "unclear";
  const doctorChoice =
    !unclear &&
    (rec.status === "discuss" ||
      decision?.kind === "doctor_recommends" ||
      decision?.kind === "doctor_not_applicable");

  const status = statusText(rec, "day");

  return (
    <div className="flex flex-col gap-4">
      <BackLink href="/">{T.nav.overview}</BackLink>
      <div className="flex flex-col gap-1">
        <h1
          ref={heading}
          tabIndex={-1}
          className="text-2xl font-semibold outline-none"
        >
          {T.rec.names[rec.id] ?? rec.id}
        </h1>
        {status && <p className="text-muted-foreground">{status}</p>}
        {change && (
          <p className="text-muted-foreground">
            {D.validSince(formatDate(change.validSince, "day"))}
          </p>
        )}
      </div>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">{D.why}</h2>
        <ReasonSentence recs={[rec]} />
        {showEarlier && <p>{D.earlierWithIllness}</p>}
        {showAcwyEarlier && <p>{D.acwyEarlierWithIllness}</p>}
        <Notes recs={[rec]} />
      </section>

      <SourceSection recs={[rec]} />
      <PracticeAnswer recs={[rec]} run={run} />
      {doctorChoice && <DoctorAnswer rec={rec} decision={decision} run={run} />}
      <EnteredSection recs={[rec]} />
      <DecisionSection recs={[rec]} run={run} pageHeading={heading} />
      {failed && <ErrorAlert>{T.common.saveFailed}</ErrorAlert>}
    </div>
  );
}
