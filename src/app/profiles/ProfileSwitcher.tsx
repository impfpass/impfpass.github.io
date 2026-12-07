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
import { T } from "@/texts";
import { useAppData } from "../data/AppData";

/**
 * Knopf im Kopf mit dem Namen des angezeigten Profils. Er öffnet die Liste
 * „Wessen Impfpass?“; verwaltet werden die Profile in den Einstellungen.
 */
export function ProfileSwitcher() {
  const { persons, person, actions } = useAppData();
  const [, navigate] = useLocation();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!person) return null;
  const shownId = person.id;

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
      navigate("/");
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
          aria-label={T.profiles.switchLabel(person.name)}
        >
          <span className="truncate">{person.name}</span>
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
            return (
              <li key={p.id}>
                <button
                  type="button"
                  disabled={busy}
                  aria-current={shown ? "true" : undefined}
                  onClick={() => void choose(p.id)}
                  className="flex min-h-11 w-full items-center gap-3 rounded-md px-3 py-2 text-left hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-50"
                >
                  <span className="min-w-0 flex-1 break-words">{p.name}</span>
                  {shown && (
                    <>
                      <Check aria-hidden="true" className="size-5 shrink-0" />
                      <span className="sr-only">, {T.profiles.shown}</span>
                    </>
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
