import { formatDate } from "@/core/dates";
import type { Recommendation } from "@/core/rules/types";
import { T } from "@/texts";

/**
 * Statuszeile einer Empfehlung; Übersicht mit Monat, Detail mit Tag.
 * „Spätestens“ steht bei Kindern und ohne Folgedosis (Meningokokken ACWY bis
 * 25) immer mit Tag, damit niemand den ganzen Monat für frei hält. Bei
 * Folgedosen von Erwachsenen ist es nur ein Höchstabstand, und nach einem
 * Eintrag ohne Tag wäre der Tag erfunden; dort gilt `precision`.
 */
export function statusText(
  r: Recommendation,
  precision: "month" | "day" = "month",
): string {
  const S = T.rec.status;
  const date = (d: string | null) => (d ? formatDate(d, precision) : "");
  const label = r.reason.kind === "season" ? r.reason.label : "";
  const n = r.dose?.number ?? "";
  const due = date(r.dueDate);
  // Nur Ergebnisse der Kinderregeln haben `overdueFrom`, als Tag oder null.
  const child = r.overdueFrom !== undefined;
  const latestPrecision =
    !child && r.timing === "follow_up" ? precision : "day";

  switch (r.status) {
    case "overdue": {
      if (child) {
        // Bei Kindern zählt das Ende des Zeitraums, nicht sein Beginn.
        const since = date(r.overdueFrom ?? null);
        // Der letzte Tag kann noch kommen (Rotaviren, RSV-Schutz). Bei FSME
        // liegt er davor: Überfällig ist die Dosis, weil er vorbei ist.
        const last =
          r.latestDate && r.overdueFrom && r.latestDate >= r.overdueFrom
            ? S.latest(formatDate(r.latestDate, "day"))
            : "";
        return (
          (r.dose ? S.doseOverdueSince(n, since) : S.overdueSince(since)) + last
        );
      }
      // Bei Folgedosen ohne „seit“: Vorbei ist nur der Höchstabstand, und nach
      // einem Eintrag ohne Tag wäre der Tag erfunden.
      return r.timing === "follow_up" ? S.doseOverdue(n) : S.overdueSince(due);
    }
    case "due": {
      if (r.timing === "season") return S.seasonOpen(label);
      const inSeries = child ? r.dose !== null : r.timing === "follow_up";
      const until = r.recommendedUntilAge
        ? S.recommendedUntil(r.recommendedUntilAge)
        : r.latestDate
          ? S.latest(formatDate(r.latestDate, latestPrecision))
          : "";
      return (inSeries ? S.doseDue(n) : S.dueNow) + until;
    }
    case "soon":
      if (r.timing === "follow_up" || (child && r.dose))
        return S.doseFrom(n, due);
      if (r.timing === "season") return S.seasonFrom(label, due);
      return S.dueFrom(due);
    case "protected":
      if (r.id === "rsv_antibody") return S.given;
      if (r.notes?.some((note) => note.kind === "practice_open"))
        return S.practiceOpen;
      if (r.timing === "season") return S.seasonDone(label);
      if (r.dueDate) return S.protectedUntil(due);
      return r.reason.kind === "long_protection"
        ? S.protectedOpen
        : S.protectedNoBooster;
    case "future":
      // Bei Kindern geht die Dosis auch dem Alter vor.
      if (child && r.dose) return S.doseFrom(n, due);
      // Vor der Saison-Regel: Unter der Altersgrenze zählt der Geburtstag.
      if (r.reason.kind === "age") return S.fromAge(r.reason.age, due);
      if (r.timing === "season") return S.nextSeason(due);
      if (r.timing === "follow_up") return S.doseFrom(n, due);
      return S.from(due);
    default:
      return "";
  }
}
