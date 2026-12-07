import type { Person } from "../model";

/**
 * Das angezeigte Profil: die Person mit `activeId`, sonst die zuerst
 * angelegte. So zeigt eine bestehende Installation nach dem Update dieselbe
 * Person wie vorher.
 */
export function activePerson(
  persons: Person[],
  activeId: string | undefined,
): Person | null {
  const chosen = persons.find((p) => p.id === activeId);
  if (chosen) return chosen;
  let first: Person | null = null;
  for (const p of persons) {
    if (first === null || p.createdAt < first.createdAt) first = p;
  }
  return first;
}
