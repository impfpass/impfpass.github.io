import { Link } from "wouter";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Button } from "@/components/ui/button";
import { gtdAddress } from "@/core/formats/gtd";
import { TG } from "@/texts";
import { useAppData } from "../data/AppData";
import { useGtdLink } from "./GtdLink";
import { problemText } from "./problemText";
import { useFocusKeeper } from "./useFocusKeeper";

const BOX = "flex flex-col gap-3 rounded-lg border p-4";

/** Die Überschrift der Seite, auf der der Hinweis steht. */
function pageHeading() {
  const heading = document.querySelector("h1");
  if (heading && !heading.hasAttribute("tabindex")) heading.tabIndex = -1;
  return heading;
}

/** Bei bestehender Verbindung: nur, wenn das Senden gescheitert ist. */
function LinkNotice({ open }: { open: number }) {
  const { sending, problem, retry } = useGtdLink();
  const keepFocus = useFocusKeeper(pageHeading);
  if (open === 0 || !problem) return null;
  return (
    <section className={BOX} onFocus={keepFocus}>
      <p>{TG.gtd.pending(open)}</p>
      {sending ? (
        <p role="status">{TG.link.sending}</p>
      ) : (
        <ErrorAlert>{problemText(problem)}</ErrorAlert>
      )}
      {problem === "revoked" ? (
        <Button asChild className="self-start">
          <Link href="/einstellungen">{TG.reconnect}</Link>
        </Button>
      ) : (
        <Button
          type="button"
          className="self-start"
          aria-disabled={sending || undefined}
          onClick={() => {
            if (!sending) retry();
          }}
        >
          {TG.retry}
        </Button>
      )}
    </section>
  );
}

/**
 * Hinweis auf Erinnerungen, die noch nicht im GTD sind (Spec 6.1, 9.2). Ohne
 * Verbindung führt er zur Übergabe von Hand, und ohne Adresse der GTD-App ist
 * die ausgeschaltet.
 */
export function GtdBanner() {
  const { settings, gtd } = useAppData();
  const n = gtd.changes.upserts.length + gtd.changes.cancels.length;
  if (gtd.connection) return <LinkNotice open={n} />;
  if (!gtdAddress(settings) || n === 0) return null;
  return (
    <section className={BOX}>
      <p>{TG.gtd.pending(n)}</p>
      <Button asChild className="self-start">
        <Link href="/gtd">{TG.gtd.open}</Link>
      </Button>
    </section>
  );
}
