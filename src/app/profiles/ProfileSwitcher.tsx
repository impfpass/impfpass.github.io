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
import { STYLE } from "../overview/lightStyle";
import type { Urgency } from "../overview/urgency";

function dueText({ light, count }: Urgency): string {
  if (light === "red") return T.profiles.overdueCount(count);
  if (light === "orange") return T.profiles.dueCount(count);
  return T.profiles.nothingDue;
}

/** Die dringendste Farbe der Profile, die gerade nicht angezeigt werden. */
function mostUrgent(others: Urgency[]): Urgency["light"] {
  return (
    (["red", "orange"] as const).find((light) =>
      others.some((u) => u.light === light),
    ) ?? null
  );
}

/**
 * Knopf im Kopf mit dem Namen des angezeigten Profils. Er öffnet die Liste
 * „Wessen Impfpass?“; verwaltet werden die Profile in den Einstellungen.
 * Ein Punkt neben dem Namen sagt, dass bei einem anderen Profil etwas
 * fällig oder überfällig ist.
 */
export function ProfileSwitcher() {
  const { persons, person, urgencies, actions } = useAppData();
  const [location, navigate] = useLocation();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!person) return null;
  const shownId = person.id;
  const other = mostUrgent(
    persons.filter((p) => p.id !== shownId).map((p) => urgencies[p.id]),
  );
  const otherText =
    other === "red" ? T.profiles.otherOverdue : T.profiles.otherDue;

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
      if (location === "/") window.scrollTo(0, 0);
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
          className="h-11 max-w-[60%] gap-1 px-2 text-base"
          aria-label={[
            T.profiles.switchLabel(person.name),
            ...(other ? [otherText] : []),
          ].join(". ")}
        >
          <span className="truncate">{person.name}</span>
          {other && (
            <span
              aria-hidden="true"
              className={cn("size-3 shrink-0 rounded-full", STYLE[other].dot)}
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
                  {/* Passt der Stand nicht neben den Namen, rutscht er darunter. */}
                  <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3">
                    <span className="min-w-0 break-words">{p.name}</span>
                    <span
                      className={cn(
                        "flex items-center gap-1 whitespace-nowrap",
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
                  {/* Platz auch ohne Häkchen, damit der Stand bündig steht. */}
                  <span className="size-5 shrink-0">
                    {shown && <Check aria-hidden="true" className="size-5" />}
                  </span>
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
