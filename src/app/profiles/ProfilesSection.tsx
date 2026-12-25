import { useState } from "react";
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
import { moveFocus } from "../moveFocus";
import { LINK_CLASS } from "../settings/Section";
import { DotScopeChoice } from "./DotScopeChoice";

const HEADING_ID = "settings-profiles";
const nameIdOf = (p: Person) => `profile-name-${p.id}`;

/**
 * Abschnitt „Profile“ der Einstellungen: anzeigen, löschen, weitergeben und ab
 * zwei Profilen die Wahl für den Punkt neben dem Namen.
 */
export function ProfilesSection() {
  const { persons, vaccinationCounts, person, reminderTarget, actions } =
    useAppData();
  // Was mit den Erinnerungen des Profils geschieht, hängt am Ziel.
  const deleteNote =
    reminderTarget === "gtd"
      ? gtdFeature.profileDeleteNote
      : reminderTarget === "calendar"
        ? T.calendar.profileDeleteNote
        : null;
  const [problem, setProblem] = useState<string | null>(null);

  async function show(id: string) {
    setProblem(null);
    try {
      await actions.selectPerson(id);
    } catch {
      setProblem(T.profiles.switchFailed);
    }
  }

  async function remove(p: Person, dialog: Element | null) {
    setProblem(null);
    const row = document.getElementById(nameIdOf(p))?.closest("li");
    try {
      await actions.deletePerson(p.id);
      // Zeile und Dialog verschwinden; lag der Fokus dort, geht er an die
      // Überschrift.
      moveFocus(document.getElementById(HEADING_ID), row, dialog);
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
          const nameId = nameIdOf(p);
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
              <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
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
                        {/* Ein Element, damit Screenreader beide Sätze vorlesen. */}
                        <AlertDialogDescription asChild>
                          <div className="flex flex-col gap-2">
                            <p>
                              {T.profiles.deleteText(
                                p.name,
                                vaccinationCounts.get(p.id) ?? 0,
                              )}
                            </p>
                            {deleteNote && <p>{deleteNote}</p>}
                          </div>
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>{T.common.cancel}</AlertDialogCancel>
                        <AlertDialogAction
                          variant="destructive"
                          onClick={(e) =>
                            void remove(
                              p,
                              e.currentTarget.closest("[role=alertdialog]"),
                            )
                          }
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
      {persons.length > 1 && <DotScopeChoice />}
    </section>
  );
}
