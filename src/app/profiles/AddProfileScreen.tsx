import { useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { useLocation } from "wouter";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Button } from "@/components/ui/button";
import { todayISO } from "@/core/dates";
import { DEFAULT_ANSWERS, type PersonAnswers } from "@/core/model";
import { T } from "@/texts";
import { AnswersFields } from "../answers/AnswersFields";
import { useAppData } from "../data/AppData";
import { focusFirstError } from "../setup/focusFirstError";
import { PersonFields } from "../setup/PersonFields";
import { useStepStart } from "../setup/useStepStart";
import { validatePerson, type PersonErrors } from "../setup/validatePerson";
import { useSentNote } from "../useSentNote";

const PREFIX = "new-profile";

/** Weiteres Profil anlegen: erst Name und Geburtsdatum, dann die Angaben. */
export function AddProfileScreen() {
  const { actions } = useAppData();
  const sentNote = useSentNote();
  const [, navigate] = useLocation();
  const [name, setName] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [errors, setErrors] = useState<PersonErrors>({});
  const [step, setStep] = useState<1 | 2>(1);
  const [answers, setAnswers] = useState<PersonAnswers>(DEFAULT_ANSWERS);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const heading = useStepStart(step);

  function next(e: FormEvent) {
    e.preventDefault();
    const found = validatePerson(name, birthDate, todayISO());
    flushSync(() => setErrors(found));
    if (found.name || found.birthDate) {
      focusFirstError(PREFIX, found);
      return;
    }
    setStep(2);
  }

  async function create(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFailed(false);
    try {
      await actions.createPerson({ name, birthDate, answers });
      navigate("/");
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  if (step === 1) {
    return (
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1
            ref={heading}
            tabIndex={-1}
            className="text-2xl font-semibold outline-none"
          >
            {T.profiles.addTitle}
          </h1>
          <p>{T.profiles.addIntro(sentNote)}</p>
        </div>
        <form className="flex flex-col gap-5" onSubmit={next} noValidate>
          <PersonFields
            idPrefix={PREFIX}
            name={name}
            birthDate={birthDate}
            errors={errors}
            onName={setName}
            onBirthDate={setBirthDate}
          />
          <Button type="submit" size="lg">
            {T.setup.submit}
          </Button>
        </form>
      </div>
    );
  }

  return (
    <form className="flex flex-col gap-5" onSubmit={create} noValidate>
      <div className="flex flex-col gap-2">
        <h1
          ref={heading}
          tabIndex={-1}
          className="text-2xl font-semibold outline-none"
        >
          {T.answers.title}
        </h1>
        <p>{T.answers.intro(sentNote)}</p>
      </div>
      <AnswersFields
        idPrefix={PREFIX}
        birthDate={birthDate}
        value={answers}
        onChange={setAnswers}
      />
      {failed && <ErrorAlert>{T.common.saveFailed}</ErrorAlert>}
      <Button type="submit" size="lg" disabled={busy}>
        {T.profiles.create}
      </Button>
      <Button
        type="button"
        variant="outline"
        size="lg"
        disabled={busy}
        onClick={() => setStep(1)}
      >
        {T.answers.back}
      </Button>
    </form>
  );
}
