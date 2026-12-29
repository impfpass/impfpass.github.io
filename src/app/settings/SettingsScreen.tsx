import { useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { ChevronRight } from "lucide-react";
import { Link } from "wouter";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Button } from "@/components/ui/button";
import {
  formatDate,
  formatLocalDay,
  isValidISODate,
  todayISO,
} from "@/core/dates";
import type {
  BloodGroup,
  ISODate,
  Person,
  Rhesus,
  Vaccination,
} from "@/core/model";
import { dateRangeIssue } from "@/core/validation";
import { AnswersFields, type AnswersChange } from "../answers/AnswersFields";
import { BloodFields } from "./BloodFields";
import { RemindersSection } from "./RemindersSection";
import { LINK_CLASS, Section } from "./Section";
import { RestoreButton } from "../backup/RestoreButton";
import { useSaveBackup } from "../backup/useSaveBackup";
import { useAppData } from "../data/AppData";
import { sortByDate } from "../list/grouping";
import { ProfilesSection } from "../profiles/ProfilesSection";
import { focusFirstError } from "../setup/focusFirstError";
import { PersonFields } from "../setup/PersonFields";
import { validatePerson, type PersonErrors } from "../setup/validatePerson";
import { useSentNote } from "../useSentNote";
import { T } from "@/texts";

/** Hinweis, wenn eingetragene Impfungen vor diesem Geburtsdatum liegen. */
function beforeBirthHint(
  vaccinations: Vaccination[],
  birthDate: ISODate,
): string | undefined {
  const before = sortByDate(
    vaccinations.filter(
      (v) =>
        dateRangeIssue(v.date, v.datePrecision, birthDate, todayISO()) ===
        "beforeBirth",
    ),
    "asc",
  );
  if (before.length === 0) return undefined;
  const { date, datePrecision } = before[0];
  return T.settings.vaccinatedBeforeBirth(
    before.length,
    formatDate(date, datePrecision),
    datePrecision,
  );
}

/** Die Felder des Profils, wie sie im Formular stehen, auch leer. */
interface ProfileFields {
  name: string;
  birthDate: string;
  bloodGroup: BloodGroup | undefined;
  rhesus: Rhesus | undefined;
  rhesusFormula: string;
}
/** Was hier geändert und noch nicht gespeichert ist. */
type ProfileEdits = Partial<ProfileFields>;

const fieldsOf = (p: Person): ProfileFields => ({
  name: p.name,
  birthDate: p.birthDate,
  bloodGroup: p.bloodGroup,
  rhesus: p.rhesus,
  rhesusFormula: p.rhesusFormula ?? "",
});

/**
 * Nur das Geänderte: Den Rest kann inzwischen ein anderer Tab geändert haben.
 */
function withEdits(person: Person, edits: ProfileEdits): Person {
  const { name, rhesusFormula, ...rest } = edits;
  return {
    ...person,
    ...rest,
    ...(name !== undefined && { name: name.trim() }),
    ...(rhesusFormula !== undefined && {
      rhesusFormula: rhesusFormula.trim() || undefined,
    }),
  };
}

/** Ohne das Gespeicherte; was man währenddessen weitertippt, bleibt. */
const without = (edits: ProfileEdits, saved: ProfileEdits): ProfileEdits =>
  Object.fromEntries(
    Object.entries(edits).filter(
      ([field, value]) =>
        !(field in saved && saved[field as keyof ProfileEdits] === value),
    ),
  );

function ProfileForm({
  person,
  edits,
  birthDateHint,
  onEdits,
}: {
  person: Person;
  edits: ProfileEdits;
  birthDateHint: string | undefined;
  onEdits(change: (edits: ProfileEdits) => ProfileEdits): void;
}) {
  const { actions } = useAppData();
  const { name, birthDate, bloodGroup, rhesus, rhesusFormula } = {
    ...fieldsOf(person),
    ...edits,
  };
  const edit = (fields: ProfileEdits) =>
    onEdits((all) => ({ ...all, ...fields }));
  const [errors, setErrors] = useState<PersonErrors>({});
  const [message, setMessage] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setMessage(null);
    const found = validatePerson(name, birthDate, todayISO());
    flushSync(() => setErrors(found));
    if (found.name || found.birthDate) {
      focusFirstError("profile", found);
      return;
    }
    try {
      await actions.updatePerson(person.id, (p) => withEdits(p, edits));
      onEdits((all) => without(all, edits));
      setMessage(T.settings.saved);
    } catch {
      setMessage(T.common.saveFailed);
    }
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
      <PersonFields
        idPrefix="profile"
        name={name}
        birthDate={birthDate}
        errors={errors}
        birthDateHint={birthDateHint}
        onName={(value) => edit({ name: value })}
        onBirthDate={(value) => edit({ birthDate: value })}
      />
      <BloodFields
        idPrefix="profile"
        group={bloodGroup}
        rhesus={rhesus}
        formula={rhesusFormula}
        onGroup={(value) => edit({ bloodGroup: value })}
        onRhesus={(value) => edit({ rhesus: value })}
        onFormula={(value) => edit({ rhesusFormula: value })}
      />
      <Button type="submit" variant="outline">
        {T.settings.saveProfile}
      </Button>
      {message && <p role="status">{message}</p>}
    </form>
  );
}

function AnswersForm({
  person,
  birthDate,
}: {
  person: Person;
  /** Bestimmt, welche Fragen erscheinen. */
  birthDate: ISODate;
}) {
  const { decisions, recommendations, actions } = useAppData();
  const sentNote = useSentNote();
  // Was noch gespeichert wird, steht schon da. Scheitert eine Änderung, fällt
  // nur sie weg.
  const [saving, setSaving] = useState<AnswersChange[]>([]);
  const answers = saving.reduce((a, change) => change(a), person.answers);
  const [failed, setFailed] = useState(false);
  const askPreterm = recommendations.some((r) =>
    r.notes?.some((note) => note.kind === "maybe_preterm"),
  );

  // Jede Änderung wird sofort gespeichert, wie Vorlauf und Saison-Tag.
  async function change(edit: AnswersChange) {
    setSaving((all) => [...all, edit]);
    setFailed(false);
    try {
      await actions.updatePerson(person.id, (p) => ({
        ...p,
        answers: edit(p.answers),
      }));
      // „Nein“ zur FSME-Nachfrage auf der Übersicht gilt nach „Ja“ nicht mehr.
      const tbeDeclined = decisions.some(
        (d) => d.recommendationId === "tbe" && d.kind === "declined",
      );
      if (
        answers.fsme !== "yes" &&
        edit(answers).fsme === "yes" &&
        tbeDeclined
      ) {
        await actions.deleteDecisions(["tbe"]);
      }
    } catch {
      setFailed(true);
    } finally {
      setSaving((all) => all.filter((x) => x !== edit));
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <p>{T.settings.answersIntro(sentNote)}</p>
      <AnswersFields
        idPrefix="answers"
        birthDate={birthDate}
        askPreterm={askPreterm}
        value={answers}
        onChange={(edit) => void change(edit)}
      />
      {failed && <ErrorAlert>{T.common.saveFailed}</ErrorAlert>}
    </div>
  );
}

/**
 * Profil und Angaben. Das Geburtsdatum im Feld steuert die Fragen schon vor dem
 * Speichern; ist es leer oder ungültig, gilt das gespeicherte. Ein Feld, das
 * man nicht geändert hat, zeigt immer das gespeicherte.
 */
function PersonSections({ person }: { person: Person }) {
  const { vaccinations } = useAppData();
  const [edits, setEdits] = useState<ProfileEdits>({});
  const birthDate = edits.birthDate ?? person.birthDate;
  const usable = isValidISODate(birthDate) && birthDate <= todayISO();
  return (
    <>
      <Section id="settings-profile" title={T.settings.profileOf(person.name)}>
        <ProfileForm
          person={person}
          edits={edits}
          birthDateHint={
            usable ? beforeBirthHint(vaccinations, birthDate) : undefined
          }
          onEdits={setEdits}
        />
      </Section>
      <Section id="settings-answers" title={T.settings.answersOf(person.name)}>
        <AnswersForm
          person={person}
          birthDate={usable ? birthDate : person.birthDate}
        />
      </Section>
    </>
  );
}

function BackupSection() {
  const { settings } = useAppData();
  const { save, busy, failed } = useSaveBackup();
  const last = settings.lastBackupAt
    ? formatLocalDay(settings.lastBackupAt)
    : null;

  return (
    <div className="flex flex-col gap-3">
      <p>{last ? T.settings.lastBackup(last) : T.settings.noBackup}</p>
      <p className="text-muted-foreground">{T.info.backup}</p>
      <Button type="button" onClick={() => void save()} disabled={busy}>
        {T.backup.save}
      </Button>
      {failed && <ErrorAlert>{T.backup.saveFailed}</ErrorAlert>}
      <RestoreButton />
    </div>
  );
}

export function SettingsScreen() {
  const { status, person, restoreCount } = useAppData();
  // Neu aufbauen, wenn nach einer Wiederherstellung andere Angaben da sind,
  // auch bei derselben Person. Eigenes Speichern baut nichts neu auf.
  const formKey = person ? `${person.id}-${restoreCount}` : "";
  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-2xl font-semibold">{T.settings.title}</h1>
      <ProfilesSection />
      {person && <PersonSections key={formKey} person={person} />}
      <Section id="settings-reminders" title={T.settings.reminders}>
        <RemindersSection ready={status === "ready"} resetKey={restoreCount} />
      </Section>
      <Section id="settings-transfer" title={T.settings.transfer}>
        <p>{T.settings.transferText}</p>
        {person && <p>{T.transfer.forProfile(person.name)}</p>}
        <Link href="/uebernehmen" className={LINK_CLASS}>
          {T.settings.transfer}
          <ChevronRight aria-hidden="true" className="size-5" />
        </Link>
      </Section>
      <Section id="settings-backup" title={T.settings.backup}>
        <BackupSection />
      </Section>
      <Link href="/einstellungen/info" className={LINK_CLASS}>
        {T.info.title}
        <ChevronRight aria-hidden="true" className="size-5" />
      </Link>
    </div>
  );
}
