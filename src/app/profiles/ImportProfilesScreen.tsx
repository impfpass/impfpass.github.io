import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Link, useLocation } from "wouter";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { formatDate } from "@/core/dates";
import { MAX_BACKUP_BYTES } from "@/core/formats/backup";
import {
  parseProfileSource,
  ProfileFileError,
  type ProfileData,
} from "@/core/formats/profiles";
import {
  hasChanges,
  planProfileImport,
  profileWrites,
  type ProfilePlan,
} from "@/core/profiles/merge";
import { T } from "@/texts";
import { useAppData } from "../data/AppData";
import { ReloadFailedError } from "../data/reloadFailed";
import { vaccinationName } from "../format";

type View =
  | { kind: "choose" }
  | {
      kind: "preview";
      incoming: ProfileData;
      plans: ProfilePlan[];
      /** Die Vorschau hat sich beim Übernehmen als veraltet erwiesen. */
      outdated: boolean;
    }
  /** `changed` zählt nur Profile, an denen sich etwas geändert hat. */
  | { kind: "done"; changed: number; chosen: number };

/** Zusammenfassung eines Profils in der Vorschau, Teile mit „, “ verbunden. */
function summary(plan: ProfilePlan): string {
  if (!hasChanges(plan)) return T.profiles.summaryNothing;
  if (plan.isNew) return T.profiles.summaryNew(plan.added.length);
  const parts: string[] = [];
  if (plan.added.length > 0)
    parts.push(T.profiles.summaryAdded(plan.added.length));
  if (plan.changed.length > 0)
    parts.push(T.profiles.summaryChanged(plan.changed.length));
  if (plan.duplicates.length > 0)
    parts.push(T.profiles.summaryDuplicates(plan.duplicates.length));
  const changedDecisions = plan.decisions.length - plan.newDecisions;
  if (plan.newDecisions > 0)
    parts.push(T.profiles.summaryNewDecisions(plan.newDecisions));
  if (changedDecisions > 0)
    parts.push(T.profiles.summaryChangedDecisions(changedDecisions));
  if (plan.personNewer) parts.push(T.profiles.summaryDetails);
  return parts.join(", ");
}

/** Was die Vorschau zeigt, zum Vergleichen. */
const shown = (plans: ProfilePlan[]) =>
  JSON.stringify(
    plans.map((plan) => [
      summary(plan),
      plan.sameNameAs?.name,
      plan.duplicates.map((pair) => pair.incoming.id),
      plan.ambiguous.length,
    ]),
  );

/** Mit den heutigen Daten sähe die Vorschau anders aus, nämlich so. */
class PreviewOutdatedError extends Error {
  readonly plans: ProfilePlan[];
  constructor(plans: ProfilePlan[]) {
    super("The preview no longer matches the stored data.");
    this.name = "PreviewOutdatedError";
    this.plans = plans;
  }
}

/**
 * Profile aus einer Datei oder Sicherung übernehmen (#/profile/uebernehmen).
 * Ohne Person, bei der Einrichtung, zeigt die App die Seite ohne Rahmen.
 */
export function ImportProfilesScreen() {
  const { person, actions } = useAppData();
  const [, navigate] = useLocation();
  const input = useRef<HTMLInputElement>(null);
  const [view, setView] = useState<View>({ kind: "choose" });
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [keepBoth, setKeepBoth] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const previewHeading = useRef<HTMLHeadingElement>(null);

  // Screenreader erfahren sonst nicht, dass unter dem Knopf eine Vorschau
  // erschienen ist.
  useEffect(() => {
    if (view.kind === "preview") previewHeading.current?.focus();
  }, [view]);

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    // Zurücksetzen, damit dieselbe Datei noch einmal gewählt werden kann.
    e.target.value = "";
    if (!file) return;
    setError(null);
    setView({ kind: "choose" });
    if (file.size > MAX_BACKUP_BYTES) {
      setError(T.backup.errors.tooLarge);
      return;
    }
    try {
      const incoming = parseProfileSource(await file.text());
      const plans = planProfileImport(await actions.exportData(), incoming);
      setChosen(new Set(plans.map((p) => p.person.id)));
      setKeepBoth(new Set());
      setView({ kind: "preview", incoming, plans, outdated: false });
    } catch (err) {
      setError(
        err instanceof ProfileFileError ? err.message : T.profiles.importFailed,
      );
    }
  }

  function toggle(set: Set<string>, id: string, on: boolean): Set<string> {
    const next = new Set(set);
    if (on) next.add(id);
    else next.delete(id);
    return next;
  }

  async function importChosen(incoming: ProfileData, plans: ProfilePlan[]) {
    const picked = plans.filter((p) => chosen.has(p.person.id));
    const personIds = picked.map((p) => p.person.id);
    if (personIds.length === 0) {
      setError(T.profiles.importNone);
      return;
    }
    setError(null);
    setBusy(true);
    const setup = person === null;
    try {
      // Die Vorschau kennt den Stand von damals. Übernommen wird in den
      // heutigen, sonst käme etwa eine zurückgenommene Antwort der Praxis
      // wieder. Sähe die Vorschau damit anders aus, wird nichts übernommen.
      await actions.importProfiles((stored) => {
        const current = planProfileImport(stored, incoming);
        if (shown(current) !== shown(plans))
          throw new PreviewOutdatedError(current);
        return profileWrites(current, { personIds, keepBoth: [...keepBoth] });
      });
      // Bei der Einrichtung zeigt die App danach die Übersicht.
      if (setup) navigate("/");
      else
        setView({
          kind: "done",
          changed: picked.filter(hasChanges).length,
          chosen: picked.length,
        });
    } catch (err) {
      if (err instanceof PreviewOutdatedError)
        setView({
          kind: "preview",
          incoming,
          plans: err.plans,
          outdated: true,
        });
      // Gespeichert ist alles; die App bittet dann selbst ums Neuöffnen.
      else if (!(err instanceof ReloadFailedError))
        setError(T.profiles.importFailed);
    } finally {
      setBusy(false);
    }
  }

  const heading = (
    <h1 className="text-2xl font-semibold">{T.profiles.importTitle}</h1>
  );

  if (view.kind === "done") {
    return (
      <div className="flex flex-col gap-5">
        {heading}
        <p role="status">
          {view.changed > 0
            ? T.profiles.imported(view.changed)
            : T.profiles.upToDate(view.chosen)}
        </p>
        <Button asChild variant="outline">
          <Link href="/">{T.profiles.toOverview}</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        {heading}
        <p>{T.profiles.importIntro}</p>
      </div>
      <Button
        type="button"
        variant={view.kind === "preview" ? "outline" : "default"}
        onClick={() => input.current?.click()}
      >
        {T.profiles.chooseFile}
      </Button>
      {/* Ohne accept: iOS graut JSON-Dateien sonst teils aus. */}
      <input ref={input} type="file" className="hidden" onChange={onFile} />
      {view.kind === "preview" && (
        <>
          <div className="flex flex-col gap-2">
            <h2
              ref={previewHeading}
              tabIndex={-1}
              aria-describedby={view.outdated ? "import-outdated" : undefined}
              className="text-lg font-semibold outline-none"
            >
              {T.profiles.previewTitle}
            </h2>
            {view.outdated && (
              <p id="import-outdated">{T.profiles.previewOutdated}</p>
            )}
          </div>
          <ul className="flex flex-col gap-4">
            {view.plans.map((plan) => {
              const id = `import-profile-${plan.person.id}`;
              return (
                <li
                  key={plan.person.id}
                  className="flex flex-col gap-3 rounded-md border p-4"
                >
                  <div className="flex min-h-11 items-center gap-3">
                    <Checkbox
                      id={id}
                      checked={chosen.has(plan.person.id)}
                      onCheckedChange={(c) =>
                        setChosen(toggle(chosen, plan.person.id, c === true))
                      }
                    />
                    <Label
                      htmlFor={id}
                      className="min-h-11 flex-1 flex-col items-start justify-center gap-0.5 font-normal"
                    >
                      <span className="font-medium break-words">
                        {plan.person.name}
                      </span>
                      <span className="text-muted-foreground">
                        {summary(plan)}
                      </span>
                    </Label>
                  </div>
                  {plan.sameNameAs && (
                    <p>{T.profiles.sameName(plan.sameNameAs.name)}</p>
                  )}
                  {plan.duplicates.length > 0 && (
                    <div className="flex flex-col gap-2">
                      <p>{T.profiles.duplicates(plan.duplicates.length)}</p>
                      {plan.duplicates.map(({ incoming }) => {
                        const box = `merge-${incoming.id}`;
                        const what = `${box}-what`;
                        return (
                          <div
                            key={incoming.id}
                            className="flex min-h-11 flex-wrap items-center gap-x-3"
                          >
                            {/* Bleibt daneben zu wenig Platz, steht die Impfung darüber. */}
                            <span id={what} className="min-w-0 flex-1 basis-24">
                              <span className="tabular-nums">
                                {formatDate(
                                  incoming.date,
                                  incoming.datePrecision,
                                )}
                              </span>{" "}
                              <span className="break-words">
                                {vaccinationName(incoming)}
                              </span>
                            </span>
                            <Checkbox
                              id={box}
                              aria-describedby={what}
                              checked={!keepBoth.has(incoming.id)}
                              onCheckedChange={(c) =>
                                setKeepBoth(
                                  toggle(keepBoth, incoming.id, c !== true),
                                )
                              }
                            />
                            <Label
                              htmlFor={box}
                              className="min-h-11 items-center font-normal"
                            >
                              {T.profiles.mergeDuplicate}
                            </Label>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {plan.ambiguous.length > 0 && (
                    <p>{T.profiles.ambiguous(plan.ambiguous.length)}</p>
                  )}
                </li>
              );
            })}
          </ul>
          <Button
            type="button"
            size="lg"
            disabled={busy}
            onClick={() => void importChosen(view.incoming, view.plans)}
          >
            {T.profiles.importButton}
          </Button>
        </>
      )}
      {error && <ErrorAlert>{error}</ErrorAlert>}
      {/* Bei der Einrichtung fehlt der Rahmen mit der Navigation. */}
      {person === null && (
        <Button asChild variant="outline">
          <Link href="/">{T.profiles.backToSetup}</Link>
        </Button>
      )}
    </div>
  );
}
