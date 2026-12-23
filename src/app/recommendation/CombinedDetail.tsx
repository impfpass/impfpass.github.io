import { useRef } from "react";
import { Link } from "wouter";
import { ErrorAlert } from "@/components/ErrorAlert";
import { cardName, COMBINED_IDS, leading, toCards } from "@/core/rules/combine";
import type { Recommendation } from "@/core/rules/types";
import { T } from "@/texts";
import { BackLink } from "../BackLink";
import { useAppData } from "../data/AppData";
import { statusText } from "../overview/statusText";
import { usePersonTexts } from "../usePersonTexts";
import {
  DecisionSection,
  EnteredSection,
  SourceSection,
} from "./DetailSections";
import { Notes } from "./Notes";
import { PracticeAnswer } from "./PracticeAnswer";
import { ReasonSentence } from "./ReasonSentence";
import { useRun } from "./useRun";

function PartLinks({ recs }: { recs: Recommendation[] }) {
  return (
    <ul className="flex flex-col divide-y">
      {recs.map(({ id }) => (
        <li key={id}>
          <Link
            href={`/empfehlungen/${id}`}
            className="flex min-h-11 items-center py-2"
          >
            {T.rec.names[id] ?? id}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/**
 * Seite der Sechsfach- oder Kombinationsimpfung. Es gilt dieselbe Karte wie in
 * der Übersicht. Gibt es dort keine mehr, etwa ab dem 5. Geburtstag, führt die
 * Seite zu den einzelnen Impfungen; die Adresse kann noch im Verlauf stehen.
 */
export function CombinedDetail() {
  const { person, recommendations, today } = useAppData();
  const P = usePersonTexts();
  const D = P.rec.detail;
  const { failed, run } = useRun();
  const heading = useRef<HTMLHeadingElement>(null);
  const card = person
    ? toCards(recommendations, person.birthDate, today).find(
        (c) => c.kind === "combined",
      )
    : undefined;
  const parts = card?.parts ?? [];
  const all = COMBINED_IDS.flatMap(
    (id) =>
      recommendations.find(
        (r) => r.id === id && r.status !== "not_applicable",
      ) ?? [],
  );
  const status = card && statusText(leading(card), "day");

  return (
    <div className="flex flex-col gap-4">
      <BackLink href="/">{T.nav.overview}</BackLink>
      <div className="flex flex-col gap-1">
        <h1
          ref={heading}
          tabIndex={-1}
          className="text-2xl font-semibold outline-none"
        >
          {card ? cardName(card) : T.rec.combined.six}
        </h1>
        {status && <p className="text-muted-foreground">{status}</p>}
      </div>

      {card && (
        <>
          <section className="flex flex-col gap-2">
            <h2 className="text-lg font-semibold">{D.why}</h2>
            <ReasonSentence recs={parts} />
            <Notes recs={parts} />
          </section>
          <SourceSection recs={parts} />
        </>
      )}

      {/* Mit und ohne Karte dieselbe Stelle: Die Antwort kann die Karte
          zerfallen lassen, der angetippte Knopf behält so den Fokus. */}
      <PracticeAnswer recs={parts} among={all} run={run} />

      {card ? (
        <>
          <EnteredSection recs={parts} />
          <section className="flex flex-col gap-1">
            <h2 className="text-lg font-semibold">{D.parts}</h2>
            <PartLinks recs={parts} />
          </section>
        </>
      ) : (
        <>
          <p>{D.partsSeparate}</p>
          <PartLinks recs={all} />
        </>
      )}
      {/* Auch ohne Karte: „Wieder anzeigen“ kann sie zerfallen lassen, dann
          braucht der Fokus einen neuen Platz. */}
      <DecisionSection recs={parts} run={run} pageHeading={heading} />
      {failed && <ErrorAlert>{T.common.saveFailed}</ErrorAlert>}
    </div>
  );
}
