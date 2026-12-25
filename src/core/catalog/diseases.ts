export const DISEASE_IDS = [
  "tetanus",
  "diphtheria",
  "pertussis",
  "polio",
  "measles",
  "mumps",
  "rubella",
  "varicella",
  "hpv",
  "hepatitis_a",
  "hepatitis_b",
  "pneumococcal",
  "influenza",
  "covid19",
  "zoster",
  "rsv",
  "rsv_antibody",
  "tbe",
  "meningococcal_c",
  "meningococcal_acwy",
  "meningococcal_b",
  "hib",
  "rotavirus",
  "yellow_fever",
  "typhoid",
  "paratyphoid",
  "rabies",
  "japanese_encephalitis",
  "cholera",
  "mpox",
  "dengue",
  "chikungunya",
  "tuberculosis",
  "smallpox",
] as const;

export type DiseaseId = (typeof DISEASE_IDS)[number];

/** Deutsche Namen und gängige andere Bezeichnungen. */
export const DISEASES: Record<DiseaseId, { name: string; aliases: string[] }> =
  {
    tetanus: { name: "Tetanus", aliases: ["Wundstarrkrampf"] },
    diphtheria: { name: "Diphtherie", aliases: [] },
    pertussis: { name: "Keuchhusten", aliases: ["Pertussis"] },
    polio: {
      name: "Kinderlähmung (Polio)",
      aliases: ["Polio", "Poliomyelitis", "Kinderlähmung"],
    },
    measles: { name: "Masern", aliases: [] },
    mumps: { name: "Mumps", aliases: [] },
    rubella: { name: "Röteln", aliases: [] },
    varicella: { name: "Windpocken", aliases: ["Varizellen"] },
    hpv: { name: "HPV", aliases: ["Humane Papillomviren"] },
    hepatitis_a: { name: "Hepatitis A", aliases: [] },
    hepatitis_b: { name: "Hepatitis B", aliases: [] },
    pneumococcal: { name: "Pneumokokken", aliases: [] },
    influenza: { name: "Grippe", aliases: ["Influenza"] },
    covid19: { name: "COVID-19", aliases: ["Corona", "SARS-CoV-2"] },
    zoster: { name: "Gürtelrose", aliases: ["Herpes zoster", "Zoster"] },
    rsv: { name: "RSV", aliases: ["Respiratorisches Synzytial-Virus"] },
    rsv_antibody: { name: "RSV-Schutz (Antikörper)", aliases: [] },
    tbe: { name: "FSME", aliases: ["Frühsommer-Meningoenzephalitis"] },
    meningococcal_c: { name: "Meningokokken C", aliases: [] },
    meningococcal_acwy: { name: "Meningokokken ACWY", aliases: [] },
    meningococcal_b: { name: "Meningokokken B", aliases: [] },
    hib: { name: "Hib", aliases: ["Haemophilus influenzae Typ b"] },
    rotavirus: { name: "Rotaviren", aliases: ["Rotavirus"] },
    yellow_fever: { name: "Gelbfieber", aliases: [] },
    typhoid: { name: "Typhus", aliases: [] },
    paratyphoid: {
      name: "Paratyphus",
      aliases: [
        "Paratyphus A",
        "Paratyphus B",
        "Paratyphus A/B",
        "Paratyphus A und B",
      ],
    },
    rabies: { name: "Tollwut", aliases: [] },
    japanese_encephalitis: { name: "Japanische Enzephalitis", aliases: [] },
    cholera: { name: "Cholera", aliases: [] },
    mpox: { name: "Mpox", aliases: ["Affenpocken"] },
    dengue: { name: "Dengue", aliases: ["Dengue-Fieber"] },
    chikungunya: { name: "Chikungunya", aliases: [] },
    tuberculosis: { name: "Tuberkulose", aliases: ["TBC", "TB"] },
    smallpox: { name: "Pocken", aliases: ["Variola"] },
  };

/** Alle Krankheiten alphabetisch nach deutschem Namen, für Listen zum Auswählen. */
export const DISEASES_BY_NAME: readonly DiseaseId[] = [...DISEASE_IDS].sort(
  (a, b) => DISEASES[a].name.localeCompare(DISEASES[b].name, "de"),
);

/** Deutsche Krankheitsnamen in der Reihenfolge der Krankheitsliste, mit Komma getrennt. */
export function diseaseLabel(ids: readonly DiseaseId[]): string {
  return DISEASE_IDS.filter((d) => ids.includes(d))
    .map((d) => DISEASES[d].name)
    .join(", ");
}
