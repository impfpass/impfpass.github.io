import { useState, type FormEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { ChevronRight } from "lucide-react";
import { Link } from "wouter";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatLocalDay, todayISO } from "@/core/dates";
import { gtdAddress, normalizeGtdAddress } from "@/core/formats/gtd";
import type { Person, PersonAnswers } from "@/core/model";
import { AnswersFields } from "../answers/AnswersFields";
import { BloodFields } from "./BloodFields";
import { Label } from "@/components/ui/label";
import { RestoreButton } from "../backup/RestoreButton";
import { useSaveBackup } from "../backup/useSaveBackup";
import { useAppData } from "../data/AppData";
import { focusFirstError } from "../setup/focusFirstError";
import { PersonFields } from "../setup/PersonFields";
import { validatePerson, type PersonErrors } from "../setup/validatePerson";
import { T } from "@/texts";

function ProfileForm({ person }: { person: Person }) {
  const { actions } = useAppData();
  const [name, setName] = useState(person.name);
  const [birthDate, setBirthDate] = useState(person.birthDate);
  const [bloodGroup, setBloodGroup] = useState(person.bloodGroup);
  const [rhesus, setRhesus] = useState(person.rhesus);
  const [formula, setFormula] = useState(person.rhesusFormula ?? "");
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
      await actions.updatePerson({
        ...person,
        name: name.trim(),
        birthDate,
        bloodGroup,
        rhesus,
        rhesusFormula: formula.trim() || undefined,
      });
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
        onName={setName}
        onBirthDate={setBirthDate}
      />
      <BloodFields
        idPrefix="profile"
        group={bloodGroup}
        rhesus={rhesus}
        formula={formula}
        onGroup={setBloodGroup}
        onRhesus={setRhesus}
        onFormula={setFormula}
      />
      <Button type="submit" variant="outline">
        {T.settings.saveProfile}
      </Button>
      {message && <p role="status">{message}</p>}
    </form>
  );
}

function AnswersForm({ person }: { person: Person }) {
  const { decisions, actions } = useAppData();
  const [answers, setAnswers] = useState<PersonAnswers>(person.answers);
  const [failed, setFailed] = useState(false);

  // Jede Änderung wird sofort gespeichert, wie Vorlauf und Saison-Tag.
  async function change(next: PersonAnswers) {
    const previous = answers;
    setAnswers(next);
    setFailed(false);
    try {
      await actions.updatePerson({ ...person, answers: next });
      // „Nein“ zur FSME-Nachfrage auf der Übersicht gilt nach „Ja“ nicht mehr.
      const tbeDeclined = decisions.some(
        (d) => d.recommendationId === "tbe" && d.kind === "declined",
      );
      if (next.fsme === "yes" && previous.fsme !== "yes" && tbeDeclined) {
        await actions.deleteDecision("tbe");
      }
    } catch {
      setAnswers(previous);
      setFailed(true);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <p>{T.settings.answersIntro}</p>
      <AnswersFields
        idPrefix="answers"
        value={answers}
        onChange={(next) => void change(next)}
      />
      {failed && <ErrorAlert>{T.common.saveFailed}</ErrorAlert>}
    </div>
  );
}

const LEAD_MONTHS = [1, 2, 3, 4, 6, 9, 12];
const SEASON_DAYS = ["08-01", "08-15", "09-01", "09-15", "10-01"] as const;
const SELECT_CLASS =
  "h-11 w-full rounded-md border border-input bg-transparent px-3 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30";

function RemindersSection() {
  const { settings, actions } = useAppData();
  const [failed, setFailed] = useState(false);

  async function change(next: typeof settings) {
    setFailed(false);
    try {
      await actions.saveSettings(next);
    } catch {
      setFailed(true);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <Label htmlFor="settings-lead">{T.settings.leadTime}</Label>
        <select
          id="settings-lead"
          className={SELECT_CLASS}
          value={settings.leadMonths}
          aria-describedby="settings-lead-help"
          onChange={(e) =>
            void change({ ...settings, leadMonths: Number(e.target.value) })
          }
        >
          {LEAD_MONTHS.map((n) => (
            <option key={n} value={n}>
              {T.settings.leadTimeOption(n)}
            </option>
          ))}
        </select>
        <p id="settings-lead-help" className="text-muted-foreground">
          {T.settings.leadTimeHelp}
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="settings-season">{T.settings.seasonDay}</Label>
        <select
          id="settings-season"
          className={SELECT_CLASS}
          value={settings.seasonDay}
          aria-describedby="settings-season-help"
          onChange={(e) =>
            void change({ ...settings, seasonDay: e.target.value })
          }
        >
          {SEASON_DAYS.map((d) => (
            <option key={d} value={d}>
              {T.settings.seasonDayOptions[d]}
            </option>
          ))}
        </select>
        <p id="settings-season-help" className="text-muted-foreground">
          {T.settings.seasonDayHelp}
        </p>
      </div>
      {failed && <ErrorAlert>{T.common.saveFailed}</ErrorAlert>}
    </div>
  );
}

function GtdSection() {
  const { settings, actions } = useAppData();
  const [address, setAddress] = useState(settings.gtdUrl ?? "");
  const [invalid, setInvalid] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setMessage(null);
    const normalized = normalizeGtdAddress(address);
    if (normalized === "invalid") {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    // Ohne Adresse fehlt das Feld ganz, statt leer zu sein.
    const next = { ...settings };
    if (normalized === null) delete next.gtdUrl;
    else next.gtdUrl = normalized;
    try {
      await actions.saveSettings(next);
      setAddress(normalized ?? "");
      setMessage(T.settings.saved);
    } catch {
      setMessage(T.common.saveFailed);
    }
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
      <div className="flex flex-col gap-2">
        <Label htmlFor="settings-gtd">{T.settings.gtdAddress}</Label>
        <Input
          id="settings-gtd"
          type="url"
          inputMode="url"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          aria-invalid={invalid ? true : undefined}
          aria-describedby={
            invalid ? "settings-gtd-error" : "settings-gtd-help"
          }
        />
        {invalid && (
          <p id="settings-gtd-error" className="text-destructive">
            {T.settings.gtdInvalid}
          </p>
        )}
        <p id="settings-gtd-help" className="text-muted-foreground">
          {T.settings.gtdHelp}
        </p>
      </div>
      <Button type="submit" variant="outline">
        {T.settings.gtdSave}
      </Button>
      {message && <p role="status">{message}</p>}
      {gtdAddress(settings) && (
        <Link href="/gtd" className={LINK_CLASS}>
          {T.settings.gtdOpen}
          <ChevronRight aria-hidden="true" className="size-5" />
        </Link>
      )}
    </form>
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

const LINK_CLASS =
  "flex min-h-12 items-center justify-between rounded-md border px-4";

/** Abschnitt der Einstellungen mit seiner Überschrift. */
function Section(props: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={props.id} className="flex flex-col gap-4">
      <h2 id={props.id} className="text-lg font-semibold">
        {props.title}
      </h2>
      {props.children}
    </section>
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
      <Section id="settings-profile" title={T.settings.profile}>
        {person && <ProfileForm key={formKey} person={person} />}
      </Section>
      <Section id="settings-answers" title={T.answers.title}>
        {person && <AnswersForm key={formKey} person={person} />}
      </Section>
      <Section id="settings-reminders" title={T.settings.reminders}>
        <RemindersSection />
      </Section>
      <Section id="settings-gtd-title" title={T.settings.gtd}>
        {/* Erst nach dem Laden, sonst stünde die gespeicherte Adresse nicht im Feld. */}
        {status === "ready" && <GtdSection key={restoreCount} />}
      </Section>
      <Section id="settings-transfer" title={T.settings.transfer}>
        <p>{T.settings.transferText}</p>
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
