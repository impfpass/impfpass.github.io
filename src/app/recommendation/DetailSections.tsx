import { useState } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/core/dates";
import type { Recommendation, RecStatus, SourceRef } from "@/core/rules/types";
import { T } from "@/texts";
import { useAppData } from "../data/AppData";
import { vaccinationName } from "../format";
import { sortByDate } from "../list/grouping";
import { usePersonTexts } from "../usePersonTexts";
import { NotNeededForm } from "./NotNeededForm";
import { perPart } from "./perPart";

// Abschnitte, die eine Empfehlung und eine zusammengefasste Karte gemeinsam
// haben. `recs` ist die Empfehlung oder alle Bestandteile der Karte.

const sourceLine = ({ edition, date, section, page }: SourceRef) =>
  T.rec.detail.sourceLine(edition, formatDate(date, "day"), section, page);

export function SourceSection({ recs }: { recs: Recommendation[] }) {
  return (
    <section className="flex flex-col gap-1">
      <h2 className="text-lg font-semibold">{T.rec.detail.source}</h2>
      {perPart(recs, (rec) => [rec.source], sourceLine).map(
        ({ key, item, prefix }) => (
          <a
            key={key}
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-11 py-2 underline"
          >
            {prefix}
            {sourceLine(item)}
          </a>
        ),
      )}
    </section>
  );
}

export function EnteredSection({ recs }: { recs: Recommendation[] }) {
  const { vaccinations } = useAppData();
  const D = T.rec.detail;
  const diseases = recs.flatMap((rec) => rec.diseases);
  const related = sortByDate(
    vaccinations.filter((v) => v.diseases.some((d) => diseases.includes(d))),
    "desc",
  );
  return (
    <section className="flex flex-col gap-1">
      <h2 className="text-lg font-semibold">{D.entered}</h2>
      {related.length === 0 ? (
        <p className="text-muted-foreground">{D.noneEntered}</p>
      ) : (
        <ul className="flex flex-col divide-y">
          {related.map((v) => (
            <li key={v.id}>
              <Link
                href={`/impfungen/${v.id}`}
                className="flex min-h-11 items-center py-2"
              >
                {vaccinationName(v)}, {formatDate(v.date, v.datePrecision)}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Ausblenden nur, wenn etwas ansteht: nicht bei grünen und grauen Einträgen. */
const CAN_HIDE: readonly RecStatus[] = ["overdue", "due", "soon", "discuss"];

/** „Möchte ich nicht“ und „Nicht nötig“ für alle `recs` gemeinsam. */
export function DecisionSection({
  recs,
  run,
}: {
  recs: Recommendation[];
  run: (fn: () => Promise<unknown>) => void;
}) {
  const { decisions, actions } = useAppData();
  const P = usePersonTexts();
  const D = P.rec.detail;
  const [askReason, setAskReason] = useState(false);
  const ids = recs.map((rec) => rec.id);

  const hidden = perPart(
    recs,
    (rec) => {
      const decision = decisions.find((d) => d.recommendationId === rec.id);
      if (decision?.kind === "declined") return [D.declinedText];
      return decision?.kind === "not_needed"
        ? [P.overview.notNeeded(decision.reason)]
        : [];
    },
    (text) => text,
  );
  const canHide = recs.every((rec) => CAN_HIDE.includes(rec.status));
  if (hidden.length === 0 && !canHide) return null;

  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold">{D.decisions}</h2>
      {hidden.length > 0 ? (
        <>
          {hidden.map(({ key, item, prefix }) => (
            <p key={key}>
              {prefix}
              {item}
            </p>
          ))}
          <Button
            type="button"
            variant="outline"
            className="self-start"
            onClick={() => run(() => actions.deleteDecisions(ids))}
          >
            {D.showAgain}
          </Button>
        </>
      ) : askReason ? (
        <NotNeededForm
          rsvAntibody={ids.includes("rsv_antibody")}
          onCancel={() => setAskReason(false)}
          onSave={(reason) => {
            setAskReason(false);
            run(() =>
              actions.saveDecisions(ids, { kind: "not_needed", reason }),
            );
          }}
        />
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              run(() => actions.saveDecisions(ids, { kind: "declined" }))
            }
          >
            {D.wantNot}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => setAskReason(true)}
          >
            {D.notNeeded}
          </Button>
        </div>
      )}
    </section>
  );
}
