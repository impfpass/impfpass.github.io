import { sha256Hex } from "../formats/sha256";
import type { GtdItem, GtdPayload } from "../formats/gtd";
import type { GtdState, ISODate } from "../model";
import type { GtdReminder } from "./reminders";

/** Was noch nicht im GTD ist: neue oder geänderte Erinnerungen und weggefallene refs. */
export interface GtdChanges {
  upserts: GtdReminder[];
  cancels: string[];
}

/** Fassung einer Erinnerung; der Tag geht unvorgezogen ein (Plan 4, Entscheidung 4). */
export function contentHash(r: GtdReminder): string {
  return sha256Hex(
    JSON.stringify([r.day, r.title, r.description, r.checklist]),
  ).slice(0, 16);
}

const byRef = (a: { ref: string }, b: { ref: string }) =>
  a.ref < b.ref ? -1 : a.ref > b.ref ? 1 : 0;

/**
 * Vergleicht die aktuellen Erinnerungen aller Personen mit dem, was schon
 * übergeben ist. Bekannt ist alles aus allen Ständen; so ergeben auch die
 * Stände gelöschter Profile Rückzüge.
 */
export function pendingChangesAll(
  reminders: GtdReminder[],
  states: GtdState[],
): GtdChanges {
  const known = new Map(
    states.flatMap((s) => s.handedOver.map((h) => [h.ref, h.contentHash])),
  );
  const current = new Set(reminders.map((r) => r.ref));
  return {
    upserts: reminders.filter((r) => known.get(r.ref) !== contentHash(r)),
    cancels: [...known.keys()].filter((ref) => !current.has(ref)).sort(),
  };
}

/**
 * Stände nach einer Übergabe genau dieser Änderungen. `upserts` landen im
 * Stand ihrer Person, `cancels` verschwinden aus dem Stand, der sie enthält.
 * `put` nennt nur geänderte Stände mit Einträgen, `remove` die Personen,
 * deren Stand dabei leer geworden ist.
 */
export function applyHandoverAll(
  states: GtdState[],
  changes: GtdChanges,
  at: string,
): { put: GtdState[]; remove: string[] } {
  const entries = new Map(
    states.map((s) => [s.personId, new Map(s.handedOver.map((h) => [h.ref, h]))]),
  );
  const touched = new Set<string>();
  const cancelled = new Set(changes.cancels);
  for (const [personId, byRefMap] of entries) {
    for (const ref of byRefMap.keys()) {
      if (!cancelled.has(ref)) continue;
      byRefMap.delete(ref);
      touched.add(personId);
    }
  }
  for (const r of changes.upserts) {
    let own = entries.get(r.personId);
    if (!own) {
      own = new Map();
      entries.set(r.personId, own);
    }
    own.set(r.ref, { ref: r.ref, contentHash: contentHash(r), at });
    touched.add(r.personId);
  }
  const put: GtdState[] = [];
  const remove: string[] = [];
  for (const personId of touched) {
    const handedOver = [...entries.get(personId)!.values()].sort(byRef);
    if (handedOver.length > 0) put.push({ personId, handedOver });
    else if (states.some((s) => s.personId === personId)) remove.push(personId);
  }
  return { put, remove };
}

/** Übergabe Version 1; sofort und vergangene Tage werden zu `today`. */
export function buildPayload(
  changes: GtdChanges,
  today: ISODate,
  now: Date,
): GtdPayload {
  const items: GtdItem[] = [
    ...changes.upserts.map((r): GtdItem => ({
      ref: r.ref,
      op: "upsert",
      title: r.title,
      date: r.day === null || r.day < today ? today : r.day,
      time: null,
      description: r.description,
      checklist: r.checklist,
    })),
    ...changes.cancels.map((ref): GtdItem => ({ ref, op: "cancel" })),
  ];
  return {
    format: "impfpass-gtd",
    version: 1,
    created: now.toISOString(),
    items,
  };
}
