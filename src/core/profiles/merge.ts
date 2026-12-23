import { mergedCreatedAt } from "../createdAt";
import type { ProfileData } from "../formats/profiles";
import { isPossibleDuplicate } from "../import/duplicates";
import type { Decision, Person, Vaccination } from "../model";
import { inheritPractice } from "../practice";
import type { ProfileWrites } from "../storage/repository";

/** Eine Impfung der Datei, die wohl dieselbe ist wie eine auf dem Handy. */
export interface DuplicatePair {
  incoming: Vaccination;
  local: Vaccination;
}

/** Was das Übernehmen eines Profils aus der Datei ändern würde. */
export interface ProfilePlan {
  /** Die Person aus der Datei. */
  person: Person;
  isNew: boolean;
  /**
   * Nur bei !isNew: Die Person aus der Datei ist neuer und hat andere
   * Angaben. Ein bloß erneutes Speichern ohne Änderung zählt nicht.
   */
  personNewer: boolean;
  /** Nur bei isNew: vorhandenes Profil mit gleichem Namen und Geburtsdatum. */
  sameNameAs: Person | null;
  /** Ohne Treffer und nicht doppelt; enthält `ambiguous`. */
  added: Vaccination[];
  /**
   * Treffer über die Kennung, die Datei ist neuer. Die Antwort der Praxis kann
   * vom Handy sein (`inheritPractice`).
   */
  changed: Vaccination[];
  /**
   * Eindeutige Paare, deren Zusammenlegen etwas ändert. Hat das Handy schon
   * den zusammengelegten Eintrag, fehlt das Paar hier und in `added`.
   */
  duplicates: DuplicatePair[];
  /** Passt zu mehreren vorhandenen oder teilt den Kandidaten mit anderen. */
  ambiguous: Vaccination[];
  /** Neu oder neuer. */
  decisions: Decision[];
  /** Wie viele von `decisions` es auf dem Handy noch nicht gibt. */
  newDecisions: number;
}

export interface ImportChoice {
  personIds: string[];
  /** Kennungen aus der Datei, deren Paar nicht zusammengelegt wird. */
  keepBoth: string[];
}

const time = (iso: string) => Date.parse(iso);
const personTime = (p: Person) => time(p.updatedAt ?? p.createdAt);
const decisionKey = (d: Decision) => `${d.personId}\u0000${d.recommendationId}`;

/** JSON mit sortierten Schlüsseln, damit die Reihenfolge nicht zählt. */
function stableJson(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) =>
    v !== null && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
        )
      : v,
  );
}

/** Gleiche Angaben, ohne Rücksicht auf die Zeitpunkte. */
function sameDetails(a: Person, b: Person): boolean {
  const details = (p: Person) => ({ ...p, createdAt: "", updatedAt: "" });
  return stableJson(details(a)) === stableJson(details(b));
}

export function planProfileImport(
  local: ProfileData,
  incoming: ProfileData,
): ProfilePlan[] {
  const localPersons = new Map(local.persons.map((p) => [p.id, p]));
  const localById = new Map(local.vaccinations.map((v) => [v.id, v]));
  const incomingIds = new Set(incoming.vaccinations.map((v) => v.id));
  const localDecisions = new Map(
    local.decisions.map((d) => [decisionKey(d), d]),
  );

  return incoming.persons.map((person) => {
    const mine = localPersons.get(person.id);
    const theirs = incoming.vaccinations.filter(
      (v) => v.personId === person.id,
    );

    const changed = theirs.flatMap((v) => {
      const existing = localById.get(v.id);
      return existing !== undefined &&
        time(v.updatedAt) > time(existing.updatedAt)
        ? [inheritPractice(existing, v)]
        : [];
    });

    const unmatched = theirs.filter((v) => !localById.has(v.id));
    const candidates = local.vaccinations.filter(
      (v) => v.personId === person.id && !incomingIds.has(v.id),
    );
    const added: Vaccination[] = [];
    const duplicates: DuplicatePair[] = [];
    const ambiguous: Vaccination[] = [];
    for (const v of unmatched) {
      const matches = candidates.filter((c) => isPossibleDuplicate(v, c));
      if (matches.length === 0) {
        added.push(v);
        continue;
      }
      const only = matches.length === 1 ? matches[0] : null;
      const shared =
        only !== null &&
        unmatched.some((o) => o !== v && isPossibleDuplicate(o, only));
      if (only !== null && !shared) {
        const pair = { incoming: v, local: only };
        if (mergePair(pair).put !== null) duplicates.push(pair);
      } else {
        added.push(v);
        ambiguous.push(v);
      }
    }

    const decisions = incoming.decisions.filter((d) => {
      if (d.personId !== person.id) return false;
      const existing = localDecisions.get(decisionKey(d));
      return existing === undefined || time(d.at) > time(existing.at);
    });

    return {
      person,
      isNew: mine === undefined,
      personNewer:
        mine !== undefined &&
        personTime(person) > personTime(mine) &&
        !sameDetails(person, mine),
      sameNameAs:
        mine !== undefined
          ? null
          : (local.persons.find(
              (p) =>
                p.name.trim() === person.name.trim() &&
                p.birthDate === person.birthDate,
            ) ?? null),
      added,
      changed,
      duplicates,
      ambiguous,
      decisions,
      newDecisions: decisions.filter((d) => !localDecisions.has(decisionKey(d)))
        .length,
    };
  });
}

/**
 * Legt ein Paar zusammen: Inhalt des neueren Eintrags, die kleinere der
 * beiden Kennungen, das frühere createdAt, das zum Datum passt
 * (`mergedCreatedAt`). Bei gleichem Zeitpunkt gewinnt der Inhalt des Eintrags
 * mit der kleineren Kennung, damit zwei Handys in jeder Reihenfolge beim selben
 * Eintrag landen. Die Antwort der Praxis regelt `inheritPractice`. `put` ist
 * null, wenn das Ergebnis der vorhandene Eintrag ist.
 */
function mergePair({ incoming, local }: DuplicatePair): {
  put: Vaccination | null;
  deleteId: string | null;
} {
  const id = incoming.id < local.id ? incoming.id : local.id;
  const diff = time(incoming.updatedAt) - time(local.updatedAt);
  const winner =
    diff > 0
      ? incoming
      : diff < 0
        ? local
        : id === incoming.id
          ? incoming
          : local;
  const older = winner === incoming ? local : incoming;
  const content = inheritPractice(older, winner);
  const createdAt = mergedCreatedAt(winner, older);
  const deleteId = id === local.id ? null : local.id;
  if (
    deleteId === null &&
    winner === local &&
    content.practice === local.practice &&
    createdAt === local.createdAt &&
    incoming.personId === local.personId
  ) {
    return { put: null, deleteId: null };
  }
  return {
    put: { ...content, id, createdAt, personId: incoming.personId },
    deleteId,
  };
}

/** false, wenn das Übernehmen dieses Profils nichts ändern würde. */
export function hasChanges(plan: ProfilePlan): boolean {
  return (
    plan.isNew ||
    plan.personNewer ||
    plan.added.length > 0 ||
    plan.changed.length > 0 ||
    plan.decisions.length > 0 ||
    plan.duplicates.length > 0
  );
}

/** Die Schreibvorgänge für die gewählten Profile. */
export function profileWrites(
  plans: ProfilePlan[],
  choice: ImportChoice,
): ProfileWrites {
  const chosen = new Set(choice.personIds);
  const keepBoth = new Set(choice.keepBoth);
  const writes: ProfileWrites = {
    persons: [],
    vaccinations: [],
    deleteVaccinationIds: [],
    decisions: [],
  };
  for (const plan of plans) {
    if (!chosen.has(plan.person.id)) continue;
    if (plan.isNew || plan.personNewer) writes.persons.push(plan.person);
    writes.vaccinations.push(...plan.added, ...plan.changed);
    for (const pair of plan.duplicates) {
      if (keepBoth.has(pair.incoming.id)) {
        writes.vaccinations.push(pair.incoming);
        continue;
      }
      const { put, deleteId } = mergePair(pair);
      if (put !== null) writes.vaccinations.push(put);
      if (deleteId !== null) writes.deleteVaccinationIds.push(deleteId);
    }
    writes.decisions.push(...plan.decisions);
  }
  return writes;
}
