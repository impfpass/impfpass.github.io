import { T } from "@/texts";
import { BackLink } from "../BackLink";

/** Zurück zur Übersicht „Verwendete Software“. */
export function BackToSummary() {
  return (
    <BackLink href="/einstellungen/info/lizenzen">
      {T.licenseScreen.title}
    </BackLink>
  );
}
