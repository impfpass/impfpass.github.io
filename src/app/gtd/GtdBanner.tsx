import { Link } from "wouter";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Button } from "@/components/ui/button";
import { gtdAddress } from "@/core/formats/gtd";
import type { GtdChanges } from "@/core/gtd/handover";
import { TG } from "@/texts";
import { useAppData } from "../data/AppData";
import { useGtdLink } from "./GtdLink";
import { OpenChanges } from "./OpenChanges";
import { problemText } from "./problemText";
import { useFocusKeeper } from "./useFocusKeeper";

const BOX = "flex flex-col gap-3 rounded-lg border p-4";

/** Die Überschrift der Seite, auf der der Hinweis steht. */
function pageHeading() {
  const heading = document.querySelector("h1");
  if (!heading) return null;
  // Den Fokus bekommt sie nur vom Code, deshalb ohne Rahmen.
  heading.tabIndex = -1;
  heading.classList.add("outline-none");
  return heading;
}

/** Bei bestehender Verbindung: nur, wenn das Senden gescheitert ist. */
function LinkNotice({ changes }: { changes: GtdChanges }) {
  const { sending, problem, retry } = useGtdLink();
  // Für den Knopf, der allein verschwindet; der Rest liegt bei `GtdBanner`.
  const keepFocus = useFocusKeeper(pageHeading);
  const { upserts, cancels } = changes;
  if (upserts.length + cancels.length === 0 || !problem) return null;
  return (
    <section className={BOX} {...keepFocus}>
      <OpenChanges {...changes} />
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
  // Hier, weil der Hinweis als Ganzes verschwinden kann, etwa wenn ein anderer
  // Tab trennt.
  const keepFocus = useFocusKeeper(pageHeading);
  const n = gtd.changes.upserts.length + gtd.changes.cancels.length;
  let notice = null;
  if (gtd.connection) {
    notice = <LinkNotice changes={gtd.changes} />;
  } else if (gtdAddress(settings) && n > 0) {
    notice = (
      <section className={BOX}>
        <p>{TG.gtd.pending(n)}</p>
        <Button asChild className="self-start">
          <Link href="/gtd">{TG.gtd.open}</Link>
        </Button>
      </section>
    );
  }
  return (
    <div className="contents" {...keepFocus}>
      {notice}
    </div>
  );
}
