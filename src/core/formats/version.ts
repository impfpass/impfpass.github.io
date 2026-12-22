import type { Person, Vaccination } from "../model";

/**
 * Version für Sicherung und Profil-Datei: 2 nur, wenn etwas darin steht, das
 * 1.3 nicht versteht und beim Lesen still wegließe. Sonst bleibt es bei 1.
 */
export function fileVersion(data: {
  persons: Person[];
  vaccinations: Vaccination[];
}): 1 | 2 {
  const preterm = data.persons.some((p) => p.answers.preterm === true);
  const practice = data.vaccinations.some(
    (v) => Object.keys(v.practice ?? {}).length > 0,
  );
  return preterm || practice ? 2 : 1;
}
