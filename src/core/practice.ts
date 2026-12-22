import type { Vaccination } from "./model";

const sameSet = (a: readonly string[], b: readonly string[]) =>
  a.every((x) => b.includes(x)) && b.every((x) => a.includes(x));

/**
 * `next` mit der Antwort der Praxis von `old`. Die Antwort gehört zur
 * eingetragenen Dosis: Ändern sich Datum, Genauigkeit oder Krankheiten,
 * entfällt sie und die App fragt neu.
 */
export function keepPractice(old: Vaccination, next: Vaccination): Vaccination {
  const result = { ...next };
  delete result.practice;
  if (
    old.practice !== undefined &&
    old.date === next.date &&
    old.datePrecision === next.datePrecision &&
    sameSet(old.diseases, next.diseases)
  ) {
    result.practice = old.practice;
  }
  return result;
}
