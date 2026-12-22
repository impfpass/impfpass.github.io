import { useId, useState } from "react";
import { formatDate } from "@/core/dates";
import type { PracticeAnswer as Answer, Vaccination } from "@/core/model";
import type { Recommendation } from "@/core/rules/types";
import { useAppData } from "../data/AppData";
import { vaccinationName } from "../format";
import { sortByDate } from "../list/grouping";
import { usePersonTexts } from "../usePersonTexts";
import { AnswerButtons } from "./AnswerButtons";
import { perPart, type PartItem } from "./perPart";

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
  run,
}: {
  recs: Recommendation[];
  run: (fn: () => Promise<unknown>) => void;
}) {
  const { vaccinations, actions } = useAppData();
  const P = usePersonTexts();
  const titleId = useId();
  // Je Empfehlung die Dosis, die auf dieser Seite schon beantwortet wurde. Nach
  // „Noch offen“ verschwände der Abschnitt sonst samt Fokus, und Erwachsene
  // könnten sich nicht mehr korrigieren.
  const [touched, setTouched] = useState<Record<string, string>>({});

  const doseOf = (rec: Recommendation): Vaccination | undefined => {
    const id = askedDose(rec) ?? touched[rec.id];
    return (
      vaccinations.find((v) => v.id === id) ??
      sortByDate(
        vaccinations.filter((v) => v.practice?.[rec.id]),
        "desc",
      ).at(0)
    );
  };
  const targets = recs.flatMap((rec): Target[] => {
    const dose = doseOf(rec);
    return dose
      ? [{ rec, dose, answer: dose.practice?.[rec.id] ?? "open" }]
      : [];
  });
  if (targets.length === 0) return null;

  const save = (group: Target[], answer: Target["answer"]) => {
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
    run(() => actions.answerPractice(items, answer === "open" ? null : answer));
  };

  // Fast immer eine Gruppe; verschiedene Antworten stehen getrennt.
  const answers = [...new Set(targets.map((t) => t.answer))];
  return (
    <section className="flex flex-col gap-2">
      <h2 id={titleId} className="text-lg font-semibold">
        {P.rec.detail.doctorAnswer}
      </h2>
      {answers.map((answer, i) => {
        const group = targets.filter((t) => t.answer === answer);
        return (
          <DoseAnswer
            // Nicht die Antwort: Sonst verlöre der angetippte Knopf den Fokus.
            key={i}
            titleId={titleId}
            doses={perPart(
              recs,
              (rec) => group.filter((t) => t.rec === rec).map((t) => t.dose),
              (dose) => dose.id,
            )}
            selected={answer}
            onSelect={(next) => save(group, next)}
          />
        );
      })}
    </section>
  );
}
