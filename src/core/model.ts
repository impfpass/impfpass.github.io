import type { DiseaseId } from "./catalog/diseases";

export type { DiseaseId };

/** Kalenderdatum als String `YYYY-MM-DD`. */
export type ISODate = string;

/** Wie genau ein Datum bekannt ist. Gespeichert wird der früheste mögliche Tag. */
export type DatePrecision = "day" | "month" | "year";

export interface PersonAnswers {
  chronicIllness: boolean;
  fsme: "yes" | "no" | "open";
  job: {
    patients: boolean;
    communityFacility: boolean;
    bloodContact: boolean;
    animalContact: boolean;
  };
  /** Als Frühgeburt geboren. Nur `true` zählt. */
  preterm?: boolean;
}

export const BLOOD_GROUPS = ["0", "A", "B", "AB"] as const;
export type BloodGroup = (typeof BLOOD_GROUPS)[number];
export const RHESUS_VALUES = ["positive", "negative"] as const;
export type Rhesus = (typeof RHESUS_VALUES)[number];

export interface Person {
  id: string;
  name: string;
  birthDate: ISODate;
  answers: PersonAnswers;
  createdAt: string;
  /**
   * Letzte Änderung von Name, Geburtsdatum, Blutgruppe oder Angaben. Beim
   * Zusammenführen übernommener Profile gilt die neuere Fassung; fehlt das
   * Feld (ältere Daten), zählt `createdAt`.
   */
  updatedAt?: string;
  /** Freiwillige Angaben wie im Impfpass; fehlt ein Feld, gibt es keine Angabe. */
  bloodGroup?: BloodGroup;
  rhesus?: Rhesus;
  /** Freitext wie im Pass, etwa „CcD.ee“. */
  rhesusFormula?: string;
}

/** Antwort der Praxis auf eine unklare Dosis. */
export type PracticeAnswer = "complete" | "another";

export interface Vaccination {
  id: string;
  personId: string;
  date: ISODate;
  datePrecision: DatePrecision;
  productId: string | null;
  /** Bezeichnung wie im Pass oder wie eingegeben. */
  label: string;
  diseases: DiseaseId[];
  batch?: string;
  doctor?: string;
  note?: string;
  /**
   * Antworten der Praxis, Schlüssel ist die Kennung der Empfehlung. Leer heißt,
   * es gab eine und sie ist zurückgenommen; ohne das Feld gab es hier noch keine.
   * Beim Übernehmen von einem anderen Handy ist das ein Unterschied.
   */
  practice?: Record<string, PracticeAnswer>;
  source: "manual" | "import";
  importId?: string;
  /**
   * Seit wann die Dosis mit diesem Datum da steht: beim ersten Eintragen, oder
   * als das Datum auf eine Zeit danach berichtigt wurde (`keepCreatedAt`).
   */
  createdAt: string;
  updatedAt: string;
}

/** Eine Impfung in der Übertragung vom PC aufs Handy (Spec 8.2). */
export interface TransferEntry {
  date: ISODate;
  datePrecision: DatePrecision;
  productId: string | null;
  /** Nie leer: sonst der Name des Impfstoffs oder die Namen der Krankheiten. */
  label: string;
  /** Immer gefüllt. */
  diseases: DiseaseId[];
  batch?: string;
  doctor?: string;
  note?: string;
}

export interface TransferPayload {
  /** Sechs Zeichen aus 0-9 und A-Z, steht auch in jeder Teilzeile. */
  id: string;
  createdAt: string;
  entries: TransferEntry[];
}

export interface Decision {
  personId: string;
  recommendationId: string;
  kind:
    "declined" | "not_needed" | "doctor_recommends" | "doctor_not_applicable";
  reason?: string;
  at: string;
}

/** Sortierung der Impfliste: wonach und in welche Richtung. */
export type ListSort =
  | "date-desc"
  | "date-asc"
  | "product-asc"
  | "product-desc"
  | "disease-asc"
  | "disease-desc";

const LIST_SORTS: readonly string[] = [
  "date-desc",
  "date-asc",
  "product-asc",
  "product-desc",
  "disease-asc",
  "disease-desc",
] satisfies ListSort[];

/**
 * Macht aus einem gespeicherten Wert eine gültige Sortierung. Bis Commit
 * 7c5fd42 hieß es "product" bzw. "disease" (immer A bis Z); unbekannte Werte
 * ergeben die Voreinstellung.
 */
export function normalizeListSort(value: unknown): ListSort {
  if (value === "product") return "product-asc";
  if (value === "disease") return "disease-asc";
  if (typeof value === "string" && LIST_SORTS.includes(value)) {
    return value as ListSort;
  }
  return "date-desc";
}

/** Wohin Erinnerungen gehen: nirgends, in den Kalender oder an die GTD-App. */
export type ReminderTarget = "off" | "calendar" | "gtd";

/**
 * Was der Punkt neben dem Namen zeigt: das Dringendste aus allen Profilen oder
 * nur aus dem angezeigten.
 */
export type DotScope = "all" | "shown";

export interface Settings {
  leadMonths: number;
  /** Tag für Saison-Erinnerungen als `MM-DD`. */
  seasonDay: string;
  listSort: ListSort;
  gtdUrl?: string;
  lastBackupAt?: string;
  installHintDismissed?: boolean;
  /**
   * Tour beim Start abgeschaltet. Kommt mit in die Sicherung, anders als
   * installHintDismissed.
   */
  tourDismissed?: boolean;
  /**
   * Das angezeigte Profil. Fehlt es oder gibt es die Person nicht mehr, zeigt
   * die App die zuerst angelegte. Kommt mit in die Sicherung, nie in eine
   * Profil-Datei.
   */
  activePersonId?: string;
  /**
   * Das gewählte Ziel der Erinnerungen; fehlt es, ist nichts gewählt. Welches
   * Ziel gilt, entscheidet `reminderTarget` in `reminders/target.ts`. Kommt
   * mit in die Sicherung.
   */
  reminderTarget?: ReminderTarget;
  /** Fehlt es, gilt "all". Kommt mit in die Sicherung. */
  dotScope?: DotScope;
}

export const DEFAULT_ANSWERS: PersonAnswers = {
  chronicIllness: false,
  fsme: "open",
  job: {
    patients: false,
    communityFacility: false,
    bloodContact: false,
    animalContact: false,
  },
};

export const DEFAULT_SETTINGS: Settings = {
  leadMonths: 6,
  seasonDay: "09-01",
  listSort: "date-desc",
};

/** Eintrag im Schnappschuss der zutreffenden Empfehlungen (Plan 2, Spec 7.4). */
export interface SnapshotEntry {
  id: string;
  dueDate: ISODate | null;
  dose: number | null;
  season: boolean;
}

export interface Notice {
  kind: "new" | "changed" | "dropped";
  recommendationId: string;
  /** Text aus der Änderungsliste, null wenn es keinen passenden Eintrag gibt. */
  text: string | null;
  validSince: ISODate | null;
}

/** Stand der Regel-Auswertung je Person. */
export interface RuleState {
  personId: string;
  seenVersion: string;
  snapshot: SnapshotEntry[];
  notices: Notice[];
  /** Der Stand wurde für ein Kind berechnet. */
  child?: boolean;
}

/** Eine ans GTD übergebene Erinnerung in der Fassung `contentHash` (Plan 4, Spec 9.2). */
export interface GtdHandedOver {
  ref: string;
  contentHash: string;
  at: string;
}

/** Stand der GTD-Übergabe je Person. Gehört nicht in die Sicherung. */
export interface GtdState {
  personId: string;
  handedOver: GtdHandedOver[];
}

/**
 * Was ImpfPass über eine je geschickte Erinnerung weiß. `unconfirmed`: Sie
 * stand in einem Brief ohne Antwort, ob er ankam, ist offen. `sent` und
 * `withdrawn` sind bestätigt: Das GTD hat sie bekommen oder ihren Rückzug.
 */
export interface GtdSent {
  ref: string;
  state: "unconfirmed" | "sent" | "withdrawn";
}

/** Verbindung zum GTD, aus dem Verbindungscode. */
export interface GtdConnection {
  url: string;
  token: string;
  key: string;
  connectedAt: string;
  revoked: boolean;
}

/** Ein Termin, der als im Kalender gilt, weil seine Datei gespeichert wurde. */
export interface CalendarExported {
  uid: string;
  /** Titel beim Speichern; damit nennt die App einen weggefallenen Termin. */
  title: string;
  /** Tag, auf dem der Termin im Kalender liegt. */
  date: ISODate;
  at: string;
}

/**
 * Was je Person im Kalender steht. Gehört nicht in die Sicherung: Es
 * beschreibt den Kalender, nicht die Daten der App.
 */
export interface CalendarState {
  personId: string;
  exported: CalendarExported[];
}

/** Eine Erinnerung als ganztägiger Kalendertermin. */
export interface CalendarEvent {
  uid: string;
  personId: string;
  title: string;
  date: ISODate;
  notes: string;
}

/**
 * Unterschied zwischen den aktuellen Terminen und dem, was im Kalender steht:
 * `add` ist neu, `remove` soll der Nutzer im Kalender löschen, `expired` sind
 * Kennungen weggefallener Termine, deren Tag vorbei ist.
 */
export interface CalendarChanges {
  add: CalendarEvent[];
  remove: CalendarExported[];
  expired: string[];
}

/** Felder einer Zeile des PC-Imports, bei denen der Chatbot unsicher sein kann. */
export type RowField = "date" | "label" | "batch" | "doctor" | "diseases";

/** Eine Zeile des Entwurfs der PC-App (Plan 3). */
export interface DraftRow {
  id: string;
  /** So wie eingegeben, etwa `05.12.2016`. */
  date: string;
  label: string;
  productId: string | null;
  diseases: DiseaseId[];
  batch: string;
  doctor: string;
  note: string;
  unsure: RowField[];
  hints: string[];
  reviewed: boolean;
}

/** Entwurf der PC-App, liegt in der Datenbank `impfpass-import`. */
export interface Draft {
  version: 1;
  /** So wie eingegeben. Nur zur Prüfung, wird nicht übertragen. */
  birthDate: string;
  rows: DraftRow[];
  updatedAt: string;
}
