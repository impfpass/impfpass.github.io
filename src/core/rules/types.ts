import type {
  DatePrecision,
  Decision,
  DiseaseId,
  ISODate,
  Person,
  Vaccination,
} from "../model";

export type RecommendationId =
  | "td"
  | "pertussis"
  | "polio"
  | "mmr"
  | "varicella"
  | "hepatitis_b"
  | "hepatitis_a"
  | "influenza"
  | "covid19"
  | "pneumococcal"
  | "zoster"
  | "rsv"
  | "tbe"
  | "hib"
  | "rotavirus"
  | "meningococcal_b"
  | "meningococcal_acwy"
  | "hpv"
  | "rsv_antibody";

export type RecStatus =
  | "protected"
  | "soon"
  | "due"
  | "overdue"
  | "future"
  | "discuss"
  | "not_applicable"
  | "declined"
  | "not_needed"
  // Nicht mehr vorgesehen: Das Zeitfenster ist abgelaufen.
  | "expired";

export type Timing = "normal" | "season" | "follow_up";

/** Warum die App eine Serie nicht selbst beurteilen kann. */
export type UnclearCause =
  | { kind: "last_gap"; months: 3 | 5 | 6 | 12 }
  | { kind: "birth_dose" }
  | { kind: "rotavirus_start" }
  | { kind: "rotavirus_product" }
  | { kind: "rotavirus_mixed" };

export type ExpiredCause =
  | "rotavirus"
  | "rotarix"
  | "rsv_antibody"
  | "pneumococcal"
  | "hib"
  | "meningococcal_b";

/** Warum eine jährliche Impfung für dieses Kind empfohlen ist. */
export type SeasonCause = "job" | "animals" | "doctor";

/**
 * Genauigkeit des Eintrags, von dem `lastDate` stammt. Steht sie da, ist
 * `lastDate` nur ein möglicher Tag, den niemand eingetragen hat. Sie fehlt bei
 * taggenauen Einträgen.
 */
export interface LastPrecision {
  lastPrecision?: Exclude<DatePrecision, "day">;
}

export type Reason =
  | ({
      kind: "booster";
      lastDate: ISODate;
      intervalYears: number;
    } & LastPrecision)
  // Termin frühestens so viele Jahre nach einer früheren Dosis (Pneumokokken)
  | ({
      kind: "after_dose";
      lastDate: ISODate;
      intervalYears: number;
    } & LastPrecision)
  | { kind: "age"; age: number }
  | { kind: "series"; given: number; total: number }
  | { kind: "catch_up"; given: number; total: number }
  // Angefangene Serie ohne Indikation, wird zu Ende geführt (Hepatitis A und B)
  | { kind: "started"; given: number; total: number }
  // 4. Dosis nach einem Schnellschema (3 Dosen nah beieinander)
  | { kind: "rapid" }
  | { kind: "with_td" } // Keuchhusten mit der nächsten Td-Impfung
  // label etwa '2026/27'; `causes` nennen nur die Regeln für Kinder
  | { kind: "season"; label: string; causes?: SeasonCause[] }
  | { kind: "indication"; indication: "job" | "tbe" | "doctor" }
  | { kind: "complete" }
  // Vollständig; Schutz mindestens 10 bis 20 Jahre, ob aufgefrischt werden muss, ist offen (Hepatitis A)
  | { kind: "long_protection" }
  | {
      kind: "discuss";
      topic: "chronic" | "serology";
      normalAge: number | null;
      complete?: true;
    }
  | {
      kind: "discuss";
      topic: "unclear";
      cause: UnclearCause;
      /** Kennung der Impfung, zu der die Antwort gehört; null ohne Knöpfe. */
      answerFor: string | null;
      normalAge: null;
    }
  // Plan für Kinder, Alter in Monaten
  | {
      kind: "schedule";
      ages: readonly number[];
      given: number;
      /** Alle eingetragenen Dosen, wenn sie nicht aus `given` und den Hinweisen folgen. */
      entered?: number;
      preterm: boolean;
    }
  | { kind: "booster_age"; from: number; to: number }
  | ({ kind: "booster_range"; lastDate: ISODate } & LastPrecision)
  // Mit `lateClosing` sieht eine späte Dosis wie die Auffrischung aus, schloss
  // aber erst die Grundimmunisierung ab.
  | { kind: "polio_booster"; lateClosing?: true }
  | { kind: "acwy" }
  | { kind: "hpv"; adult: boolean }
  | { kind: "rotavirus" }
  | { kind: "rsv_antibody" }
  | { kind: "expired"; cause: ExpiredCause; given: number }
  | { kind: "none" };

/** Hinweis auf der Detailseite, zusätzlich zur Begründung. */
export type Note =
  // Zu wenig Abstand, mit „age“: Das Kind war dafür noch zu jung. Bei „unknown“
  // hängt der Grund vom genauen Tag ab, dann zeigt die Detailseite nichts.
  | { kind: "not_counted"; count: number; because?: "age" | "unknown" }
  | { kind: "maybe_preterm" }
  | { kind: "imprecise" }
  // Die letzte Dosis kam für eine Auffrischung zu früh und verschiebt die nächste.
  | { kind: "early_booster" }
  // Fehlende Dosen werden nur bis zu diesem Geburtstag nachgeholt.
  | { kind: "catch_up_until"; age: number }
  | { kind: "menb_continued" }
  | { kind: "acwy_earlier" }
  | { kind: "hepb_job" }
  // Ob die Praxis weitere Dosen empfiehlt, ist offen; mit `beforeNext` nur bis zum nächsten Termin.
  | { kind: "practice_open"; beforeNext?: true }
  | { kind: "mmr_varicella_gap" }
  | { kind: "too_close"; other: "measles" | "varicella" }
  | { kind: "measles_proof" }
  | { kind: "early_daycare" }
  | { kind: "mother_vaccinated" }
  | { kind: "rsv_infection" }
  | { kind: "spleen" }
  // Den Termin bestimmt eine Pneumokokken-Impfung ohne eingetragenen Impfstoff.
  | { kind: "pneumococcal_product" }
  // Erste Grippeimpfung eines Kindes: Die 2. Dosis ist noch offen.
  | { kind: "influenza_two_doses" };

export interface SourceRef {
  edition: string;
  date: ISODate;
  section: string;
  page: number | null;
  url: string;
}

export interface Recommendation {
  id: RecommendationId;
  diseases: DiseaseId[];
  status: RecStatus;
  /** Fälligkeit; bei Serien frühester Termin der nächsten Dosis; null = sofort bzw. ohne Datum. */
  dueDate: ISODate | null;
  /** Spätester Termin der nächsten Dosis, sonst null. */
  latestDate: ISODate | null;
  dose: { number: number; of: number } | null;
  timing: Timing;
  reason: Reason;
  source: SourceRef;
  /**
   * Ab diesem Tag überfällig. Fehlt bei Regeln für Erwachsene; null, wenn
   * etwas nie überfällig wird.
   */
  overdueFrom?: ISODate | null;
  recommendedUntilAge?: number;
  notes?: Note[];
  seasonFrom?: ISODate;
}

export interface RuleContext {
  person: Person;
  vaccinations: Vaccination[];
  decision: Decision | undefined;
  today: ISODate;
  leadMonths: number;
  seasonDay: string; // 'MM-DD'
}

export type RuleResult = Omit<Recommendation, "id" | "diseases" | "source"> & {
  source?: SourceRef;
};

export interface Rule {
  id: RecommendationId;
  diseases: DiseaseId[];
  source: SourceRef;
  discussTopic?: "chronic" | "serology";
  /** Zielgruppe, wie die STIKO sie beschreibt (Text der Karte). */
  discussTargetGroup?: string;
  /**
   * Die STIKO empfiehlt die Impfung allen ab einem Alter und bei
   * Grunderkrankung früher; dann nennt die Detailansicht das.
   */
  discussEarlier?: boolean;
  /**
   * Wie `discussEarlier`, aber nur unter diesem Alter und mit dem Satz zu
   * Meningokokken ACWY, der Beispiele für die Erkrankungen nennt.
   */
  discussEarlierUntil?: number;
  /**
   * Die Regel wertet „Noch eine Dosis nötig“ selbst aus und bekommt deshalb
   * auch bei Erwachsenen jede Dosis.
   */
  readsPractice?: true;
  evaluate(ctx: RuleContext): RuleResult;
}

export interface Change {
  version: string;
  ids: string[];
  validSince: ISODate;
  text: string;
  /** Die Liste, deren Regel sich geändert hat; ohne Angabe beide. */
  audience?: "adult" | "child";
}

export interface Rulebook {
  /** 'YYYY-MM-DD.N' */
  version: string;
  /** STIKO-Stand für die Anzeige. */
  edition: string;
  sources: { label: string; url: string }[];
  changes: Change[];
  /** Ab dem 18. Geburtstag. */
  rules: Rule[];
  /** Bis zum 18. Geburtstag; dieselbe Impfung hat in beiden Listen dieselbe Kennung. */
  childRules: Rule[];
}
