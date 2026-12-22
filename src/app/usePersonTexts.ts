import { audienceOf } from "@/core/rules/audience";
import { personTexts, type PersonTexts } from "@/texts";
import { useAppData } from "./data/AppData";

/** Die Texte für das angezeigte Profil, bei Kindern an die Eltern gerichtet. */
export function usePersonTexts(): PersonTexts {
  const { person, today } = useAppData();
  return personTexts(person ? audienceOf(person.birthDate, today) : "adult");
}
