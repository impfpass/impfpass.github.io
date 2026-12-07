import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import { Link } from "wouter";
import { gtdFeature } from "@/app/gtd/feature";
import { ErrorAlert } from "@/components/ErrorAlert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { Person } from "@/core/model";
import { T } from "@/texts";
import { useAppData } from "../data/AppData";
import { LINK_CLASS } from "../settings/Section";

const HEADING_ID = "settings-profiles";

/** Abschnitt „Profile“ der Einstellungen: anzeigen, löschen, weitergeben. */
export function ProfilesSection() {
  const { status, persons, person, vaccinations, actions } = useAppData();
  const [counts, setCounts] = useState<Map<string, number>>(new Map());
  const [problem, setProblem] = useState<string | null>(null);

  // Die Zahl der Impfungen je Profil für die Rückfrage beim Löschen. Die
  // Impfungen des angezeigten Profils ändern sich hier, die übrigen nur mit
  // den Profilen.
  useEffect(() => {
    if (status !== "ready") return;
    let current = true;
    actions
      .exportData()
      .then((data) => {
        if (!current) return;
        const next = new Map<string, number>();
        for (const v of data.vaccinations) {
          next.set(v.personId, (next.get(v.personId) ?? 0) + 1);
        }
        setCounts(next);
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [status, actions, persons, vaccinations]);

  async function show(id: string) {
    setProblem(null);
    try {
      await actions.selectPerson(id);
    } catch {
      setProblem(T.profiles.switchFailed);
    }
  }

  async function remove(p: Person) {
    setProblem(null);
    try {
      await actions.deletePerson(p.id);
      // Die Zeile samt Knopf ist weg; der Fokus geht an die Überschrift.
      document.getElementById(HEADING_ID)?.focus();
    } catch {
      setProblem(T.profiles.deleteFailed);
    }
  }

  return (
    <section aria-labelledby={HEADING_ID} className="flex flex-col gap-4">
      <h2
        id={HEADING_ID}
        tabIndex={-1}
        className="text-lg font-semibold outline-none"
      >
        {T.profiles.sectionTitle}
      </h2>
      <ul className="flex flex-col divide-y rounded-md border">
        {persons.map((p) => {
          const nameId = `profile-name-${p.id}`;
          const shown = p.id === person?.id;
          return (
            <li
              key={p.id}
              className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2"
            >
              {/* Reicht der Platz nicht, rutschen die Knöpfe in eine eigene Zeile. */}
              <span id={nameId} className="min-w-0 flex-auto break-words">
                {p.name}
              </span>
              <div className="ml-auto flex items-center gap-2">
                {shown ? (
                  <span className="px-3 text-muted-foreground">
                    {T.profiles.shown}
                  </span>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    aria-describedby={nameId}
                    onClick={() => void show(p.id)}
                  >
                    {T.profiles.show}
                  </Button>
                )}
                {persons.length > 1 && (
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        aria-describedby={nameId}
                      >
                        {T.profiles.delete}
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>
                          {T.profiles.deleteTitle(p.name)}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                          {T.profiles.deleteText(p.name, counts.get(p.id) ?? 0)}
                        </AlertDialogDescription>
                        {gtdFeature.profileDeleteNote && (
                          <p className="text-base text-muted-foreground">
                            {gtdFeature.profileDeleteNote}
                          </p>
                        )}
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>{T.common.cancel}</AlertDialogCancel>
                        <AlertDialogAction
                          variant="destructive"
                          onClick={() => void remove(p)}
                        >
                          {T.profiles.delete}
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {problem && <ErrorAlert>{problem}</ErrorAlert>}
      <div className="flex flex-col gap-3">
        <Link href="/profile/neu" className={LINK_CLASS}>
          {T.profiles.add}
          <ChevronRight aria-hidden="true" className="size-5" />
        </Link>
        <Link href="/profile/weitergeben" className={LINK_CLASS}>
          {T.profiles.export}
          <ChevronRight aria-hidden="true" className="size-5" />
        </Link>
        <Link href="/profile/uebernehmen" className={LINK_CLASS}>
          {T.profiles.import}
          <ChevronRight aria-hidden="true" className="size-5" />
        </Link>
      </div>
    </section>
  );
}
