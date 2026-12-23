import { formatDate } from "@/core/dates";
import type { Recommendation } from "@/core/rules/types";
import { T } from "@/texts";

/**
 * Statuszeile einer Empfehlung; Übersicht mit Monat, Detail mit Tag. Der letzte
 * mögliche Tag steht immer mit Tag, danach ist es zu spät.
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

  switch (r.status) {
    case "overdue": {
      if (child) {
        // Bei Kindern zählt das Ende des Zeitraums, nicht sein Beginn.
        const since = date(r.overdueFrom ?? null);
        return r.dose ? S.doseOverdueSince(n, since) : S.overdueSince(since);
      }
      // Überfällig heißt bei Folgedosen: „spätestens“ liegt schon zurück.
      return r.timing === "follow_up" ? S.doseDue(n) : S.overdueSince(due);
    }
    case "due": {
      if (r.timing === "season") return S.seasonOpen(label);
      const inSeries = child ? r.dose !== null : r.timing === "follow_up";
      const until = r.recommendedUntilAge
        ? S.recommendedUntil(r.recommendedUntilAge)
        : r.latestDate
          ? S.latest(formatDate(r.latestDate, "day"))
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
