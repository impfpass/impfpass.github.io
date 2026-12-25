import { useState } from "react";
import { ChoiceGroup } from "@/components/ChoiceGroup";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { addYears, todayISO } from "@/core/dates";
import type { ISODate, PersonAnswers } from "@/core/model";
import { audienceOf } from "@/core/rules/audience";
import { personTexts, T } from "@/texts";

type Job = PersonAnswers["job"];

const FSME_OPTIONS: { value: PersonAnswers["fsme"]; label: string }[] = [
  { value: "yes", label: T.answers.fsmeYes },
  { value: "no", label: T.answers.fsmeNo },
  { value: "open", label: T.answers.fsmeOpen },
];

/** Eine Änderung an den Angaben, anwendbar auf jeden Stand. */
export type AnswersChange = (answers: PersonAnswers) => PersonAnswers;

function withPreterm(answers: PersonAnswers, preterm: boolean): PersonAnswers {
  const next = { ...answers };
  if (preterm) next.preterm = true;
  else delete next.preterm;
  return next;
}

/** Schalter mit einem erklärenden Satz darunter. */
function SwitchField(props: {
  id: string;
  label: string;
  help: string;
  checked: boolean;
  onChange(checked: boolean): void;
}) {
  const { id } = props;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex min-h-11 items-center gap-3">
        <Switch
          id={id}
          checked={props.checked}
          onCheckedChange={props.onChange}
          aria-describedby={`${id}-help`}
        />
        <Label htmlFor={id} className="min-h-11 flex-1">
          {props.label}
        </Label>
      </div>
      <p id={`${id}-help`} className="text-muted-foreground">
        {props.help}
      </p>
    </div>
  );
}

/**
 * Angaben zur Person für die STIKO-Regeln (Ersteinrichtung, neues Profil und
 * Einstellungen). Welche Fragen erscheinen, hängt vom Alter ab; verdeckte
 * Angaben bleiben in `value` stehen.
 */
export function AnswersFields(props: {
  idPrefix: string;
  birthDate: ISODate;
  /** Nach der Frühgeburt auch nach dem 1. Geburtstag fragen. */
  askPreterm?: boolean;
  value: PersonAnswers;
  onChange(change: AnswersChange): void;
}) {
  const { idPrefix, birthDate, askPreterm = false, value, onChange } = props;
  // Nach dem Abwählen bleibt die Frage stehen, sonst verschwände sie beim Tippen.
  const [pretermChanged, setPretermChanged] = useState(false);

  const today = todayISO();
  const audience = audienceOf(birthDate, today);
  const A = personTexts(audience).answers;
  const infant = today < addYears(birthDate, 1);
  // Erwachsene fragt niemand danach. Eine gespeicherte Angabe steht trotzdem da,
  // sonst ließe sie sich nicht löschen.
  const showPreterm =
    infant ||
    (audience !== "adult" && askPreterm) ||
    value.preterm === true ||
    pretermChanged;
  const showJobs = audience !== "pediatric";

  const jobs: { key: keyof Job; label: string }[] = [
    ...(showJobs
      ? [
          { key: "patients" as const, label: A.jobPatients },
          { key: "communityFacility" as const, label: A.jobCommunity },
          { key: "bloodContact" as const, label: A.jobBlood },
        ]
      : []),
    { key: "animalContact", label: A.jobAnimals },
  ];
  const showJobHint = showJobs && jobs.some((j) => value.job[j.key]);
  const fsmeId = `${idPrefix}-fsme`;

  return (
    <div className="flex flex-col gap-6">
      {showPreterm && (
        <SwitchField
          id={`${idPrefix}-preterm`}
          label={A.preterm}
          help={A.pretermHelp}
          checked={value.preterm === true}
          onChange={(preterm) => {
            setPretermChanged(true);
            onChange((a) => withPreterm(a, preterm));
          }}
        />
      )}

      <SwitchField
        id={`${idPrefix}-chronic`}
        label={A.chronic}
        help={A.chronicHelp}
        checked={value.chronicIllness}
        onChange={(chronicIllness) =>
          onChange((a) => ({ ...a, chronicIllness }))
        }
      />

      {!infant && (
        <div className="flex flex-col gap-3">
          <p id={`${fsmeId}-label`} className="font-medium">
            {A.fsmeQuestion}
          </p>
          <ChoiceGroup
            aria-labelledby={`${fsmeId}-label`}
            aria-describedby={`${fsmeId}-help`}
            options={FSME_OPTIONS}
            value={value.fsme}
            onChange={(fsme) => onChange((a) => ({ ...a, fsme }))}
          />
          <p id={`${fsmeId}-help`} className="text-muted-foreground">
            {A.fsmeHelp}
          </p>
          <a
            href={A.fsmeLinkUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center wrap-anywhere hyphens-auto underline"
          >
            {A.fsmeLink}
          </a>
        </div>
      )}

      <fieldset className="flex flex-col gap-1">
        <legend className="mb-2 font-medium">{A.jobTitle}</legend>
        {jobs.map((j) => {
          const id = `${idPrefix}-job-${j.key}`;
          return (
            <div key={j.key} className="flex min-h-11 items-center gap-3">
              <Checkbox
                id={id}
                checked={value.job[j.key]}
                onCheckedChange={(c) =>
                  onChange((a) => ({
                    ...a,
                    job: { ...a.job, [j.key]: c === true },
                  }))
                }
              />
              <Label
                htmlFor={id}
                className="min-h-11 flex-1 items-center font-normal"
              >
                {j.label}
              </Label>
            </div>
          );
        })}
        {showJobHint && <p className="text-muted-foreground">{A.jobHint}</p>}
      </fieldset>
    </div>
  );
}
