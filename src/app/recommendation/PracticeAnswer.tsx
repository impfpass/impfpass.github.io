import { useId, useLayoutEffect, useRef, useState } from "react";
import { formatDate } from "@/core/dates";
import type { PracticeAnswer as Answer, Vaccination } from "@/core/model";
import type { Recommendation } from "@/core/rules/types";
import { useAppData } from "../data/AppData";
import { vaccinationName } from "../format";
import { sortByDate } from "../list/grouping";
import { moveFocus } from "../moveFocus";
import { usePersonTexts } from "../usePersonTexts";
import { AnswerButtons } from "./AnswerButtons";
import { perPart, type PartItem } from "./perPart";
import type { Run } from "./useRun";

/** Eine Empfehlung mit der Dosis, zu der die Antwort gehört. */
interface Target {
  rec: Recommendation;
  dose: Vaccination;
  answer: Answer | "open";
}

/** Die Dosis, nach der die Karte in der Übersicht fragt; sonst null. */
const askedDose = ({ status, reason }: Recommendation): string | null =>
  status === "discuss" &&
  reason.kind === "discuss" &&
  reason.topic === "unclear"
    ? reason.answerFor
    : null;

function DoseAnswer({
  titleId,
  doses,
  selected,
  onSelect,
}: {
  titleId: string;
  doses: PartItem<Vaccination>[];
  selected: Target["answer"];
  onSelect: (answer: Target["answer"]) => void;
}) {
  const P = usePersonTexts();
  const U = P.overview.unclear;
  const dosesId = useId();
  return (
    <>
      <div id={dosesId}>
        {doses.map(({ key, item, prefix }) => (
          <p key={key}>
            {prefix}
            {vaccinationName(item)}, {formatDate(item.date, item.datePrecision)}
          </p>
        ))}
      </div>
      <AnswerButtons
        aria-labelledby={`${titleId} ${dosesId}`}
        // Für drei gleiche Spalten sind die Texte zu lang.
        className="sm:flex sm:flex-wrap"
        options={[
          { key: "complete", label: U.complete },
          { key: "another", label: U.another },
          { key: "open", label: P.rec.detail.stillOpen },
        ]}
        selected={selected}
        onSelect={onSelect}
      />
    </>
  );
}

/**
 * Was die Praxis zu einer Dosis gesagt hat, bei unklaren Fällen und solange an
 * einer Dosis eine Antwort steht, auch bei Erwachsenen. Bei einer
 * zusammengefassten Karte gilt eine Antwort für alle `recs`.
 */
export function PracticeAnswer({
  recs,
  among = recs,
  run,
}: {
  /** Was die Seite gerade zeigt; leer, wenn die Karte zerfallen ist. */
  recs: Recommendation[];
  /**
   * Was sie zeigen kann. Mit der Antwort kann ein Bestandteil aus der Karte
   * fallen; auf dieser Seite bleibt sie trotzdem stehen und lässt sich ändern.
   */
  among?: Recommendation[];
  run: Run;
}) {
  const { vaccinations, actions } = useAppData();
  const P = usePersonTexts();
  const titleId = useId();
  // Je Empfehlung die Dosis, die auf dieser Seite schon beantwortet wurde. Nach
  // „Noch offen“ verschwände der Abschnitt sonst samt Fokus, und Erwachsene
  // könnten sich nicht mehr korrigieren.
  const [touched, setTouched] = useState<Record<string, string>>({});
  const sectionRef = useRef<HTMLElement>(null);
  // Die zuletzt angetippte Antwort, bis der Fokus darauf steht.
  const tapped = useRef<Target["answer"] | null>(null);

  const byId = (id: string | null | undefined) =>
    vaccinations.find((v) => v.id === id);
  const shown = among.filter(
    (rec) => recs.includes(rec) || byId(touched[rec.id]),
  );
  const targets = shown.flatMap((rec): Target[] => {
    const dose =
      byId(askedDose(rec) ?? touched[rec.id]) ??
      sortByDate(
        vaccinations.filter((v) => v.practice?.[rec.id]),
        "desc",
      ).at(0);
    return dose
      ? [{ rec, dose, answer: dose.practice?.[rec.id] ?? "open" }]
      : [];
  });
  // Fast immer eine Gruppe; verschiedene Antworten stehen getrennt.
  const answers = [...new Set(targets.map((t) => t.answer))];

  // Werden zwei Antworten gleich, verschwindet eine Gruppe, vielleicht die mit
  // dem angetippten Knopf. Der Fokus geht auf den, der jetzt gedrückt ist.
  const shownAnswers = answers.join();
  useLayoutEffect(() => {
    const answer = tapped.current;
    tapped.current = null;
    if (answer === null) return;
    // Jede Gruppe hat genau einen gedrückten Knopf.
    const pressed = sectionRef.current?.querySelectorAll<HTMLElement>(
      "[aria-pressed=true]",
    );
    moveFocus(pressed?.[shownAnswers.split(",").indexOf(answer)]);
  }, [shownAnswers]);
  if (targets.length === 0) return null;

  const save = async (group: Target[], answer: Target["answer"]) => {
    const items = group.map(({ rec, dose }) => ({
      recommendationId: rec.id,
      vaccinationId: dose.id,
    }));
    setTouched((all) => ({
      ...all,
      ...Object.fromEntries(
        items.map((i) => [i.recommendationId, i.vaccinationId]),
      ),
    }));
    tapped.current = answer;
    const saved = await run(() =>
      actions.answerPractice(items, answer === "open" ? null : answer),
    );
    if (!saved) tapped.current = null;
  };

  const doseCount = new Set(targets.map((t) => t.dose.id)).size;
  // Ohne Karte sagt die Überschrift der Seite nicht, wofür die Antwort gilt.
  const named = recs.length > 0 ? shown : among;
  return (
    <section ref={sectionRef} className="flex flex-col gap-2">
      <h2 id={titleId} className="text-lg font-semibold">
        {P.rec.detail.doseAnswer(doseCount)}
      </h2>
      {answers.map((answer, i) => {
        const group = targets.filter((t) => t.answer === answer);
        return (
          <DoseAnswer
            // Nicht die Antwort: Sonst verlöre der angetippte Knopf den Fokus.
            key={i}
            titleId={titleId}
            doses={perPart(
              named,
              (rec) => group.filter((t) => t.rec === rec).map((t) => t.dose),
              (dose) => dose.id,
            )}
            selected={answer}
            onSelect={(next) => void save(group, next)}
          />
        );
      })}
    </section>
  );
}
