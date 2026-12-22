import type { Notice, RuleState, SnapshotEntry } from "../model";
import { changesFor } from "./audience";
import { compareVersions } from "./helpers";
import type { Change, Recommendation, RecStatus, Rulebook } from "./types";

const NOT_APPLICABLE: RecStatus[] = [
  "not_applicable",
  "declined",
  "not_needed",
  "expired",
];

/** Schnappschuss der zutreffenden Empfehlungen, sortiert nach id. */
export function snapshotOf(recs: Recommendation[]): SnapshotEntry[] {
  return recs
    .filter((r) => !NOT_APPLICABLE.includes(r.status))
    .map((r) => ({
      id: r.id as string,
      dueDate: r.dueDate,
      dose: r.dose?.number ?? null,
      season: r.timing === "season",
    }))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** Vergleicht Vorhandensein, Fälligkeit und Dosis; bei Saison nur das Vorhandensein. */
export function compareSnapshots(
  before: SnapshotEntry[],
  after: SnapshotEntry[],
): { kind: Notice["kind"]; id: string }[] {
  const old = new Map(before.map((e) => [e.id, e]));
  const now = new Map(after.map((e) => [e.id, e]));
  const result: { kind: Notice["kind"]; id: string }[] = [];
  for (const e of before) {
    if (!now.has(e.id)) result.push({ kind: "dropped", id: e.id });
  }
  for (const e of after) {
    const prev = old.get(e.id);
    if (!prev) result.push({ kind: "new", id: e.id });
    else if (
      !(prev.season && e.season) &&
      (prev.dueDate !== e.dueDate || prev.dose !== e.dose)
    ) {
      result.push({ kind: "changed", id: e.id });
    }
  }
  return result;
}

/** Der jüngste dieser Einträge, den der Stand noch nicht kennt. */
function unseenChange(
  changes: Change[],
  seenVersion: string,
): Change | undefined {
  return changes
    .filter((c) => compareVersions(c.version, seenVersion) > 0)
    .reduce<Change | undefined>(
      (best, c) =>
        !best || compareVersions(c.version, best.version) > 0 ? c : best,
      undefined,
    );
}

/** `child`: Die Empfehlungen sind die eines Kindes. */
export function nextRuleState(
  prev: RuleState | null,
  personId: string,
  recs: Recommendation[],
  rulebook: Rulebook,
  child = false,
): RuleState {
  const snapshot = snapshotOf(recs);
  const newer =
    !prev || compareVersions(rulebook.version, prev.seenVersion) > 0;
  // Reihenfolge wie in `ruleStateSchema`: Die App vergleicht den Stand als Text
  // mit dem gespeicherten und schriebe ihn sonst bei jedem Start neu.
  const stateWith = (notices: Notice[]): RuleState => ({
    personId,
    seenVersion: newer ? rulebook.version : prev.seenVersion,
    snapshot,
    notices,
    child,
  });
  if (!prev) return stateWith([]);
  // Nach dem 18. Geburtstag oder einem berichtigten Geburtsdatum gilt die andere
  // Liste, ungelesene Hinweise gehören noch zur alten. Bis 1.3 fehlte „child“,
  // Empfehlungen gab es nur für Erwachsene.
  if ((prev.child ?? false) !== child) return stateWith([]);
  // Der Link eines Hinweises führt zur Empfehlung, bei „Entfällt“ gibt es keinen.
  const ids = new Set<string>(recs.map((r) => r.id));
  const unread = prev.notices.filter(
    (n) => n.kind === "dropped" || ids.has(n.recommendationId),
  );
  // Ohne früheren Schnappschuss gäbe es nur „Neu“ für alles: Stand übernehmen,
  // keine neuen Hinweise.
  if (!newer || prev.snapshot.length === 0) return stateWith(unread);

  const protectedIds = new Set<string>(
    recs.filter((r) => r.status === "protected").map((r) => r.id),
  );
  const fresh: Notice[] = compareSnapshots(prev.snapshot, snapshot)
    .filter(({ kind, id }) => kind !== "new" || !protectedIds.has(id))
    .map(({ kind, id }) => {
      const change = unseenChange(
        changesFor(rulebook, id, child),
        prev.seenVersion,
      );
      return {
        kind,
        recommendationId: id,
        text: change?.text ?? null,
        validSince: change?.validSince ?? null,
      };
    })
    // Bei Kindern verschiebt schon das Alter Termine und Dosen. Nur was im
    // Regelwerk als Änderung steht, ist eine.
    .filter((notice) => !child || notice.text !== null);
  const replaced = new Set(fresh.map((n) => n.recommendationId));
  return stateWith([
    ...unread.filter((n) => !replaced.has(n.recommendationId)),
    ...fresh,
  ]);
}
