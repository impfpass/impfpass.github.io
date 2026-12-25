import { useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { Link, useLocation } from "wouter";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { T } from "@/texts";
import { useAppData } from "../data/AppData";
import { scrollPageTo } from "../pageScroll";
import { STYLE } from "../overview/lightStyle";
import { mostUrgent, type Urgency } from "../overview/urgency";

function dueText({ light, count }: Urgency): string {
  if (light === "red") return T.profiles.overdueCount(count);
  if (light === "orange") return T.profiles.dueCount(count);
  if (light === "yellow") return T.profiles.soonCount(count);
  return T.profiles.nothingDue;
}

/**
 * Knopf im Kopf mit dem Namen des angezeigten Profils. Er öffnet die Liste
 * „Wessen Impfpass?“; verwaltet werden die Profile in den Einstellungen.
 * Der Punkt neben dem Namen hat die Farbe der dringendsten Karte aus allen
 * Profilen oder, je nach Einstellung, nur aus dem angezeigten. Bei wem etwas
 * ansteht, zeigt die Liste.
 */
export function ProfileSwitcher() {
  const { persons, person, urgencies, settings, actions } = useAppData();
  const [location, navigate] = useLocation();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!person) return null;
  const shownId = person.id;
  const forAll = persons.length > 1 && settings.dotScope !== "shown";
  const dot = forAll
    ? mostUrgent(persons.map((p) => urgencies[p.id]))
    : urgencies[shownId];
  const label = T.profiles.switchLabel(person.name);

  async function choose(id: string) {
    if (id === shownId) {
      setOpen(false);
      return;
    }
    setBusy(true);
    setFailed(false);
    try {
      await actions.selectPerson(id);
      setOpen(false);
      // Auf der Übersicht kein neuer Eintrag im Verlauf, wie beim erneuten
      // Antippen des Tabs; Zurück fände ihre Stelle sonst nicht wieder.
      if (location === "/") scrollPageTo(0);
      else navigate("/");
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setFailed(false);
      }}
    >
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          className="h-11 max-w-[min(100%,max(60%,9rem))] gap-1 px-2 text-base"
          aria-label={
            !dot.light
              ? label
              : forAll
                ? `${label}. ${T.profiles.allProfiles(dueText(dot))}`
                : `${label}, ${dueText(dot)}`
          }
        >
          <span className="truncate">{person.name}</span>
          {dot.light && (
            <span
              aria-hidden="true"
              className={cn(
                "size-3 shrink-0 rounded-full",
                STYLE[dot.light].dot,
              )}
            />
          )}
          <ChevronDown aria-hidden="true" className="size-5 shrink-0" />
        </Button>
      </DialogTrigger>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{T.profiles.sheetTitle}</DialogTitle>
        </DialogHeader>
        <ul className="flex flex-col gap-1">
          {persons.map((p) => {
            const shown = p.id === shownId;
            const urgency = urgencies[p.id];
            const status = dueText(urgency);
            const style = urgency.light && STYLE[urgency.light];
            return (
              <li key={p.id}>
                <button
                  type="button"
                  disabled={busy}
                  aria-current={shown ? "true" : undefined}
                  aria-label={[
                    p.name,
                    status,
                    ...(shown ? [T.profiles.shown] : []),
                  ].join(", ")}
                  onClick={() => void choose(p.id)}
                  className="flex min-h-11 w-full items-center gap-3 rounded-md px-3 py-2 text-left hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-50"
                >
                  {/* Der Stand immer darunter, sonst stünde er je nach Länge des
                      Namens mal daneben und mal darunter. */}
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="break-words">{p.name}</span>
                    <span
                      className={cn(
                        "flex items-center gap-1",
                        !style && "text-muted-foreground",
                      )}
                    >
                      {style && (
                        <style.Icon
                          aria-hidden="true"
                          className={cn("size-5 shrink-0", style.color)}
                        />
                      )}
                      {status}
                    </span>
                  </span>
                  {shown && (
                    <Check aria-hidden="true" className="size-5 shrink-0" />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
        {failed && <ErrorAlert>{T.profiles.switchFailed}</ErrorAlert>}
        <div className="flex flex-col gap-2">
          <Button asChild variant="outline" size="lg">
            <Link href="/profile/neu" onClick={() => setOpen(false)}>
              {T.profiles.add}
            </Link>
          </Button>
          <Button asChild variant="outline" size="lg">
            <Link href="/einstellungen" onClick={() => setOpen(false)}>
              {T.profiles.manage}
            </Link>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
