import type { Notice, RuleState, SnapshotEntry } from "../model";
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

/** Der jüngste Eintrag zu dieser Empfehlung, den der Stand noch nicht kennt. */
function unseenChange(
  id: string,
  seenVersion: string,
  rulebook: Rulebook,
): Change | undefined {
  return rulebook.changes
    .filter(
      (c) => c.ids.includes(id) && compareVersions(c.version, seenVersion) > 0,
    )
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
  const state = {
    personId,
    seenVersion: newer ? rulebook.version : prev.seenVersion,
    snapshot,
    child,
  };
  if (!prev) return { ...state, notices: [] };
  // Nach dem 18. Geburtstag oder einem berichtigten Geburtsdatum gilt die andere
  // Liste, ungelesene Hinweise gehören noch zur alten. Bis 1.3 fehlte „child“,
  // Empfehlungen gab es nur für Erwachsene.
  if ((prev.child ?? false) !== child) return { ...state, notices: [] };
  // Ohne früheren Schnappschuss gäbe es nur „Neu“ für alles: Stand übernehmen,
  // keine neuen Hinweise.
  if (!newer || prev.snapshot.length === 0)
    return { ...state, notices: prev.notices };

  const protectedIds = new Set<string>(
    recs.filter((r) => r.status === "protected").map((r) => r.id),
  );
  const fresh: Notice[] = compareSnapshots(prev.snapshot, snapshot)
    .filter(({ kind, id }) => kind !== "new" || !protectedIds.has(id))
    .map(({ kind, id }) => {
      const change = unseenChange(id, prev.seenVersion, rulebook);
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
  return {
    ...state,
    notices: [
      ...prev.notices.filter((n) => !replaced.has(n.recommendationId)),
      ...fresh,
    ],
  };
}
