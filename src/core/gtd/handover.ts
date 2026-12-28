import { sha256Hex } from "../formats/sha256";
import type { GtdItem, GtdPayload } from "../formats/gtd";
import type { GtdSent, GtdState, ISODate } from "../model";
import type { GtdReminder } from "./reminders";

/** Höchstens so viele Änderungen gehen in einen Brief. */
export const LETTER_ITEMS = 200;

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
 * Stände gelöschter Profile Rückzüge. Dazu kommt jede geschickte Kennung,
 * deren Rückzug nicht bestätigt ist: Ein Brief ohne Antwort kann angekommen
 * sein, deshalb geht auch Unverändertes noch einmal hinaus.
 */
export function pendingChangesAll(
  reminders: GtdReminder[],
  states: GtdState[],
  sent: GtdSent[],
): GtdChanges {
  const known = new Map(
    states.flatMap((s) => s.handedOver.map((h) => [h.ref, h.contentHash])),
  );
  const current = new Set(reminders.map((r) => r.ref));
  const unconfirmed = new Set(
    sent.filter((s) => s.state === "unconfirmed").map((s) => s.ref),
  );
  const open = sent.filter((s) => s.state !== "withdrawn").map((s) => s.ref);
  return {
    upserts: reminders.filter(
      (r) => unconfirmed.has(r.ref) || known.get(r.ref) !== contentHash(r),
    ),
    cancels: [...new Set([...known.keys(), ...open])]
      .filter((ref) => !current.has(ref))
      .sort(),
  };
}

/** Jede Kennung, die das GTD haben kann, auch die zurückgezogenen. */
export function allRefs(
  reminders: GtdReminder[],
  states: GtdState[],
  sent: GtdSent[],
): string[] {
  return [
    ...new Set([
      ...reminders.map((r) => r.ref),
      ...states.flatMap((s) => s.handedOver.map((h) => h.ref)),
      ...sent.map((s) => s.ref),
    ]),
  ].sort();
}

/** Der erste Brief der Änderungen. Rückzüge gehen vor. */
export function firstLetter(changes: GtdChanges): GtdChanges {
  const cancels = changes.cancels.slice(0, LETTER_ITEMS);
  return {
    upserts: changes.upserts.slice(0, LETTER_ITEMS - cancels.length),
    cancels,
  };
}

/**
 * Stände nach einer Übergabe genau dieser Änderungen. `upserts` landen im
 * Stand ihrer Person, `cancels` verschwinden aus dem Stand, der sie enthält.
 * `put` nennt nur geänderte Stände mit Einträgen, `remove` die Personen,
 * deren Stand dabei leer geworden ist. `sent` nennt die Kennungen dieser
 * Änderungen mit ihrem neuen Stand.
 */
export function applyHandoverAll(
  states: GtdState[],
  changes: GtdChanges,
  at: string,
): { put: GtdState[]; remove: string[]; sent: GtdSent[] } {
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
  const sent = [
    ...changes.upserts.map((r): GtdSent => ({ ref: r.ref, state: "sent" })),
    ...changes.cancels.map((ref): GtdSent => ({ ref, state: "withdrawn" })),
  ];
  return {
    put,
    remove,
    sent: [...new Map(sent.map((s) => [s.ref, s])).values()].sort(byRef),
  };
}

/**
 * Grenzen der GTD-App. Ein längerer Text lässt sie die ganze Übergabe
 * ablehnen, bei einem Brief erst, nachdem er als angekommen gilt. Ein
 * Profilname hat keine Grenze und steht in Titel und Beschreibung.
 */
const MAX_TITLE = 500;
const MAX_DESCRIPTION = 5000;

function cut(text: string, max: number): string {
  if (text.length <= max) return text;
  // Ein halbes Zeichen aus zwei Einheiten fällt ganz weg.
  return `${text.slice(0, max - 1).replace(/[\uD800-\uDBFF]$/, "")}…`;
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
      title: cut(r.title, MAX_TITLE),
      date: r.day === null || r.day < today ? today : r.day,
      time: null,
      description: cut(r.description, MAX_DESCRIPTION),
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
