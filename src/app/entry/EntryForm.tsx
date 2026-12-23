import { useState, type FormEvent, type RefObject } from "react";
import { flushSync } from "react-dom";
import { Link } from "wouter";
import { ChoiceGroup } from "@/components/ChoiceGroup";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  DISEASE_IDS,
  DISEASES,
  diseaseLabel,
  type DiseaseId,
} from "@/core/catalog/diseases";
import { getProduct, type Product } from "@/core/catalog/products";
import { recognizeProduct, suggestProducts } from "@/core/catalog/recognize";
import { keepCreatedAt } from "@/core/createdAt";
import { normalizeToPrecision, todayISO } from "@/core/dates";
import { suggestDoctors } from "@/core/doctors";
import type { DatePrecision, Vaccination } from "@/core/model";
import { keepPractice } from "@/core/practice";
import { validateEntry, type EntryErrors } from "@/core/validation";
import { useAppData } from "../data/AppData";
import { T } from "@/texts";
import { ReminderBanner } from "../calendar/ReminderBanner";
import { BackupHint } from "./BackupHint";
import { useStepStart } from "../setup/useStepStart";

const PRECISIONS: { value: DatePrecision; label: string }[] = [
  { value: "day", label: T.entry.precision.day },
  { value: "month", label: T.entry.precision.month },
  { value: "year", label: T.entry.precision.year },
];

/** Leere Texte weglassen statt als "" zu speichern. */
function optional(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

function dateFromInputs(
  precision: DatePrecision,
  day: string,
  month: string,
  year: string,
): string {
  if (precision === "year") return /^\d{4}$/.test(year) ? `${year}-01-01` : "";
  if (precision === "month")
    return /^\d{4}-\d{2}$/.test(month) ? `${month}-01` : "";
  return day;
}

function ErrorText({ id, text }: { id: string; text?: string }) {
  if (!text) return null;
  return (
    <p id={id} className="text-destructive">
      {text}
    </p>
  );
}

/** Neue Impfung eintragen oder eine vorhandene bearbeiten. */
export function EntryForm({
  existing,
  headingRef,
  onAddAnother,
  onSaved,
}: {
  existing?: Vaccination;
  /** Bekommt die Überschrift des Formulars, um den Fokus darauf zu setzen. */
  headingRef?: RefObject<HTMLHeadingElement | null>;
  /** Nach dem Speichern ein leeres Formular für die nächste Impfung. */
  onAddAnother?: () => void;
  /** Nach erfolgreichem Speichern, wenn die Bestätigung erscheint. */
  onSaved?: () => void;
}) {
  const { person, vaccinations, actions } = useAppData();
  const initialDate = existing?.date ?? todayISO();

  const [precision, setPrecision] = useState<DatePrecision>(
    existing?.datePrecision ?? "day",
  );
  const [day, setDay] = useState(initialDate);
  const [month, setMonth] = useState(initialDate.slice(0, 7));
  const [year, setYear] = useState(initialDate.slice(0, 4));
  const [label, setLabel] = useState(existing?.label ?? "");
  const [product, setProduct] = useState<Product | undefined>(
    existing?.productId ? getProduct(existing.productId) : undefined,
  );
  const [diseases, setDiseases] = useState<DiseaseId[]>(
    existing && !existing.productId ? existing.diseases : [],
  );
  const [batch, setBatch] = useState(existing?.batch ?? "");
  const [doctor, setDoctor] = useState(existing?.doctor ?? "");
  const [note, setNote] = useState(existing?.note ?? "");
  const [errors, setErrors] = useState<EntryErrors>({});
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<Vaccination | null>(null);
  const confirmation = useStepStart<HTMLParagraphElement>(saved ? 2 : 1);

  if (!person) return null;

  // Auch nach einem genauen Treffer längere Namen anbieten: „Boostrix“ ist
  // erkannt, „Boostrix Polio“ bleibt wählbar.
  const suggestions = suggestProducts(label).filter(
    (p) => p.id !== product?.id,
  );
  // Meist impft dieselbe Praxis: bisherige Einträge mit einem Tipp übernehmen.
  const doctorSuggestions = suggestDoctors(vaccinations, doctor);

  function changeLabel(value: string) {
    setLabel(value);
    // Genau erkannter Name wählt den Impfstoff gleich aus.
    const r = recognizeProduct(value);
    setProduct(r.kind === "exact" ? r.product : undefined);
  }

  /** Datum beim Wechsel der Genauigkeit mitnehmen. */
  function changePrecision(next: DatePrecision) {
    const current = dateFromInputs(precision, day, month, year);
    if (current) {
      setDay(current);
      setMonth(current.slice(0, 7));
      // Ein Jahr wie heute wäre bei „nur Jahr“ fast immer falsch und müsste
      // erst gelöscht werden. Dann lieber leer lassen.
      const y = current.slice(0, 4);
      setYear(y === todayISO().slice(0, 4) ? "" : y);
    }
    setPrecision(next);
  }

  function choose(p: Product) {
    setProduct(p);
    setLabel(p.name);
  }

  function toggleDisease(d: DiseaseId, checked: boolean) {
    setDiseases((list) =>
      checked ? [...list, d] : list.filter((x) => x !== d),
    );
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!person || busy) return;
    const date = dateFromInputs(precision, day, month, year);
    const chosenDiseases = product
      ? product.diseases
      : DISEASE_IDS.filter((d) => diseases.includes(d));
    const input = {
      date,
      datePrecision: precision,
      productId: product?.id ?? null,
      label: label.trim(),
      diseases: chosenDiseases,
    };
    const found = validateEntry(input, person.birthDate, todayISO());
    // Erst die Meldungen zeigen, dann ins erste fehlerhafte Feld springen,
    // damit Screenreader die verknüpfte Meldung mit vorlesen.
    flushSync(() => setErrors(found));
    if (found.date || found.product) {
      const first = found.date ? `entry-${precision}` : "entry-product";
      document.getElementById(first)?.focus();
      return;
    }

    const now = new Date().toISOString();
    const v: Vaccination = {
      id: existing?.id ?? crypto.randomUUID(),
      personId: existing?.personId ?? person.id,
      date: normalizeToPrecision(date, precision),
      datePrecision: precision,
      productId: input.productId,
      label: input.label || diseaseLabel(chosenDiseases),
      diseases: chosenDiseases,
      source: existing?.source ?? "manual",
      createdAt: now,
      updatedAt: now,
    };
    const extras = {
      batch: optional(batch),
      doctor: optional(doctor),
      note: optional(note),
      importId: existing?.importId,
    };
    for (const [key, value] of Object.entries(extras)) {
      if (value !== undefined) Object.assign(v, { [key]: value });
    }

    const next = existing
      ? keepCreatedAt(existing, keepPractice(existing, v))
      : v;

    setBusy(true);
    setFailed(false);
    try {
      await actions.saveVaccination(next);
      setSaved(next);
      onSaved?.();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  const title = existing ? T.entry.editTitle : T.entry.addTitle;

  if (saved) {
    return (
      <div className="flex flex-col gap-5">
        <h1 className="text-2xl font-semibold">{title}</h1>
        <p
          ref={confirmation}
          role="status"
          tabIndex={-1}
          className="outline-none"
        >
          {T.entry.saved}
        </p>
        <BackupHint />
        <ReminderBanner />
        <div className="flex flex-col gap-3">
          <Button asChild variant="outline">
            <Link href={`/impfungen/${saved.id}`}>{T.entry.toEntry}</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/impfungen">{T.entry.toList}</Link>
          </Button>
          {onAddAnother && (
            <Button type="button" variant="outline" onClick={onAddAnother}>
              {T.entry.addAnother}
            </Button>
          )}
        </div>
      </div>
    );
  }

  return (
    <form className="flex flex-col gap-6" onSubmit={submit} noValidate>
      <h1
        ref={headingRef}
        tabIndex={-1}
        className="text-2xl font-semibold outline-none"
      >
        {title}
      </h1>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 font-medium">{T.entry.precision.label}</legend>
        <ChoiceGroup
          options={PRECISIONS}
          value={precision}
          onChange={changePrecision}
        />
        <div className="flex flex-col gap-2">
          {precision === "day" && (
            <>
              <Label htmlFor="entry-day">{T.entry.date}</Label>
              <Input
                id="entry-day"
                type="date"
                max={todayISO()}
                value={day}
                onChange={(e) => setDay(e.target.value)}
                aria-invalid={errors.date ? true : undefined}
                aria-describedby={errors.date ? "entry-date-error" : undefined}
              />
            </>
          )}
          {precision === "month" && (
            <>
              <Label htmlFor="entry-month">{T.entry.month}</Label>
              <Input
                id="entry-month"
                type="month"
                // Für Browser ohne Monatsauswahl, die ein Textfeld zeigen
                placeholder="JJJJ-MM"
                max={todayISO().slice(0, 7)}
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                aria-invalid={errors.date ? true : undefined}
                aria-describedby={errors.date ? "entry-date-error" : undefined}
              />
            </>
          )}
          {precision === "year" && (
            <>
              <Label htmlFor="entry-year">{T.entry.year}</Label>
              <Input
                id="entry-year"
                inputMode="numeric"
                maxLength={4}
                value={year}
                onChange={(e) => setYear(e.target.value.replace(/\D/g, ""))}
                aria-invalid={errors.date ? true : undefined}
                aria-describedby={errors.date ? "entry-date-error" : undefined}
              />
            </>
          )}
          <ErrorText id="entry-date-error" text={errors.date} />
        </div>
      </fieldset>

      <div className="flex flex-col gap-2">
        <Label htmlFor="entry-product">{T.entry.product}</Label>
        <Input
          id="entry-product"
          autoComplete="off"
          value={label}
          onChange={(e) => changeLabel(e.target.value)}
          aria-describedby={
            errors.product
              ? "entry-product-hint entry-product-error"
              : "entry-product-hint"
          }
          aria-invalid={errors.product ? true : undefined}
        />
        <p id="entry-product-hint" className="text-muted-foreground">
          {T.entry.productHint}
        </p>
        {suggestions.length > 0 && (
          <div className="flex flex-col gap-1">
            <p className="font-medium">{T.entry.suggestions}</p>
            <ul className="flex flex-col gap-1">
              {suggestions.map((p) => {
                const nameId = `entry-suggestion-${p.id}`;
                return (
                  <li key={p.id}>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-auto min-h-11 w-full flex-col items-start gap-0 text-left whitespace-normal"
                      aria-labelledby={nameId}
                      aria-describedby={`${nameId}-diseases`}
                      onClick={() => choose(p)}
                    >
                      <span id={nameId}>{p.name}</span>
                      {/* Ähnliche Namen schützen verschieden: „Infanrix“ und „Infanrix hexa“. */}
                      <span
                        id={`${nameId}-diseases`}
                        className="text-sm font-normal text-muted-foreground"
                      >
                        {diseaseLabel(p.diseases)}
                      </span>
                    </Button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        {product && (
          <p>
            {T.entry.protectsAgainst}:{" "}
            <span>{diseaseLabel(product.diseases)}</span>
          </p>
        )}
      </div>

      {!product && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 font-medium">{T.entry.diseases}</legend>
          <p className="text-muted-foreground">{T.entry.diseasesHint}</p>
          <ul className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
            {DISEASE_IDS.map((d) => {
              const nameId = `entry-disease-${d}`;
              const hint = T.common.diseaseHints[d];
              return (
                <li key={d}>
                  <label className="flex min-h-11 items-center gap-3 py-1">
                    <input
                      type="checkbox"
                      className="size-5 shrink-0 accent-primary"
                      aria-labelledby={nameId}
                      aria-describedby={hint && `${nameId}-hint`}
                      checked={diseases.includes(d)}
                      onChange={(e) => toggleDisease(d, e.target.checked)}
                    />
                    <span className="flex flex-col">
                      <span id={nameId}>{DISEASES[d].name}</span>
                      {hint && (
                        <span
                          id={`${nameId}-hint`}
                          className="text-sm text-muted-foreground"
                        >
                          {hint}
                        </span>
                      )}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </fieldset>
      )}
      <ErrorText id="entry-product-error" text={errors.product} />

      <div className="flex flex-col gap-2">
        <Label htmlFor="entry-batch">{T.entry.batch}</Label>
        <Input
          id="entry-batch"
          // Chargen wie AC52B123AB nicht umkorrigieren (iPhone)
          autoCorrect="off"
          spellCheck={false}
          autoComplete="off"
          value={batch}
          onChange={(e) => setBatch(e.target.value)}
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="entry-doctor">{T.entry.doctor}</Label>
        <Input
          id="entry-doctor"
          // Arztnamen nicht in andere Wörter umkorrigieren (iPhone)
          autoCorrect="off"
          spellCheck={false}
          // Eigene Vorschläge statt Kontakten oder Adressen vom Browser
          autoComplete="off"
          value={doctor}
          onChange={(e) => setDoctor(e.target.value)}
        />
        {doctorSuggestions.length > 0 && (
          <div className="flex flex-col gap-1">
            <p id="entry-doctor-known" className="font-medium">
              {T.entry.doctorSuggestions}
            </p>
            <ul
              aria-labelledby="entry-doctor-known"
              className="flex flex-col gap-1"
            >
              {doctorSuggestions.map((name) => (
                <li key={name}>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-auto min-h-11 w-full justify-start whitespace-normal text-left"
                    onClick={() => setDoctor(name)}
                  >
                    {name}
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="entry-note">{T.entry.note}</Label>
        <Textarea
          id="entry-note"
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>

      {failed && <ErrorAlert>{T.common.saveFailed}</ErrorAlert>}
      <div className="flex flex-col gap-3">
        {/* Nicht `disabled`: Der Browser nähme dem Knopf den Fokus, und nach
            einem Fehler fehlte er. Aussehen soll er trotzdem so. */}
        <Button
          type="submit"
          size="lg"
          aria-disabled={busy}
          className="aria-disabled:opacity-50"
        >
          {T.entry.save}
        </Button>
        <Button asChild variant="outline">
          <Link href={existing ? `/impfungen/${existing.id}` : "/impfungen"}>
            {T.entry.cancel}
          </Link>
        </Button>
      </div>
    </form>
  );
}
