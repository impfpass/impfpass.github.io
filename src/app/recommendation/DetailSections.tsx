import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/core/dates";
import type { Recommendation, SourceRef } from "@/core/rules/types";
import { T } from "@/texts";
import { useAppData } from "../data/AppData";
import { vaccinationName } from "../format";
import { sortByDate } from "../list/grouping";
import { moveFocus } from "../moveFocus";
import { usePersonTexts } from "../usePersonTexts";
import { canHide } from "./canHide";
import { NotNeededForm } from "./NotNeededForm";
import { perPart } from "./perPart";
import type { Run } from "./useRun";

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

/** „Möchte ich nicht“ und „Nicht nötig“ für alle `recs` gemeinsam. */
export function DecisionSection({
  recs,
  run,
  pageHeading,
}: {
  /** Leer, wenn es die zusammengefasste Karte nicht mehr gibt. */
  recs: Recommendation[];
  run: Run;
  /** Bekommt den Fokus, wenn der Abschnitt nach einem Tippen wegfällt. */
  pageHeading: RefObject<HTMLElement | null>;
}) {
  const { decisions, actions } = useAppData();
  const P = usePersonTexts();
  const D = P.rec.detail;
  const [askReason, setAskReason] = useState(false);
  const ids: string[] = recs.map((rec) => rec.id);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const formRef = useRef<HTMLFieldSetElement>(null);
  const notNeededRef = useRef<HTMLButtonElement>(null);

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
  // Zusammen Gespeichertes hat denselben Zeitpunkt. War ein Bestandteil schon
  // vorher einzeln ausgeblendet, bleibt er es; zurück holt ihn seine Seite.
  const mine = decisions.filter((d) => ids.includes(d.recommendationId));
  const latest = mine
    .map((d) => d.at)
    .sort()
    .at(-1);
  const lastHidden = mine
    .filter((d) => d.at === latest)
    .map((d) => d.recommendationId);
  const offered = recs.length > 0 && recs.every(canHide);
  const view =
    hidden.length > 0
      ? "hidden"
      : !offered
        ? "none"
        : askReason
          ? "form"
          : "buttons";

  // Mit der Ansicht verschwindet der angetippte Knopf, der Fokus fiele auf body.
  // Wechselt sie aus anderem Grund, bleibt er, wo er ist. Kommt nur ein Teil der
  // Karte zurück, bleibt die Ansicht, und der Knopf behält ihn.
  const focusNext = useRef<(() => HTMLElement | null | undefined) | null>(null);
  useLayoutEffect(() => {
    if (focusNext.current) moveFocus(focusNext.current());
    focusNext.current = null;
  }, [view, recs.length]);
  // Bis das Speichern fertig ist, ändert Tippen in diesem Abschnitt nichts: Ein
  // inzwischen geöffnetes Formular ginge gleich wieder zu. Der Ref gilt schon
  // vor dem nächsten Zeichnen. Die Knöpfe bekommen `aria-disabled` statt
  // `disabled`, sonst verlöre der angetippte den Fokus.
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const save = async (action: () => Promise<unknown>) => {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    focusNext.current = () => headingRef.current ?? pageHeading.current;
    const saved = await run(action);
    saving.current = false;
    setBusy(false);
    if (saved) setAskReason(false);
    else focusNext.current = null;
  };

  if (view === "none") return null;

  return (
    <section className="flex flex-col gap-2">
      <h2
        ref={headingRef}
        tabIndex={-1}
        className="text-lg font-semibold outline-none"
      >
        {D.decisions}
      </h2>
      {view === "hidden" ? (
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
            aria-disabled={busy}
            onClick={() => void save(() => actions.deleteDecisions(lastHidden))}
          >
            {D.showAgain}
          </Button>
        </>
      ) : view === "form" ? (
        <NotNeededForm
          ref={formRef}
          rsvAntibody={ids.includes("rsv_antibody")}
          busy={busy}
          onCancel={() => {
            if (saving.current) return;
            focusNext.current = () => notNeededRef.current;
            setAskReason(false);
          }}
          onSave={(reason) =>
            void save(() =>
              actions.saveDecisions(ids, { kind: "not_needed", reason }),
            )
          }
        />
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            aria-disabled={busy}
            onClick={() =>
              void save(() => actions.saveDecisions(ids, { kind: "declined" }))
            }
          >
            {D.wantNot}
          </Button>
          <Button
            ref={notNeededRef}
            type="button"
            variant="outline"
            aria-disabled={busy}
            onClick={() => {
              if (saving.current) return;
              // Die erste Auswahl.
              focusNext.current = () => formRef.current?.querySelector("input");
              setAskReason(true);
            }}
          >
            {D.notNeeded}
          </Button>
        </div>
      )}
    </section>
  );
}
