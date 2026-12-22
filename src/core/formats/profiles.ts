import { z } from "zod";
import { T } from "@/texts";
import { todayISO } from "../dates";
import type { Decision, Person, Vaccination } from "../model";
import type { BackupData } from "../storage/repository";
import {
  BACKUP_FORMAT,
  BackupError,
  hasUnknownDisease,
  parseBackup,
  PROFILES_FORMAT,
} from "./backup";
import {
  decisionSchema,
  personSchema,
  timestampSchema,
  vaccinationSchema,
} from "./schemas";
import { fileVersion } from "./version";

export { PROFILES_FORMAT };
/** Höchste lesbare Version; welche geschrieben wird, sagt `fileVersion`. */
export const PROFILES_VERSION = 2;

/** Profile mit ihren Impfungen und Entscheidungen, ohne Einstellungen. */
export interface ProfileData {
  persons: Person[];
  vaccinations: Vaccination[];
  decisions: Decision[];
}

/** Datei zum Weitergeben von Profilen an ein anderes Handy (Spec Familienprofile). */
export interface ProfileFile extends ProfileData {
  format: typeof PROFILES_FORMAT;
  version: 1 | typeof PROFILES_VERSION;
  createdAt: string;
}

export type ProfileFileErrorCode = "notProfiles" | "tooNew" | "corrupt";

/** Die Datei lässt sich nicht als Profile lesen. Die Meldung ist für Anwender. */
export class ProfileFileError extends Error {
  readonly code: ProfileFileErrorCode;
  constructor(code: ProfileFileErrorCode, options?: ErrorOptions) {
    super(T.profiles.errors[code], options);
    this.name = "ProfileFileError";
    this.code = code;
  }
}

const profileFileSchema = z.object({
  format: z.literal(PROFILES_FORMAT),
  version: z.literal([1, PROFILES_VERSION]),
  createdAt: timestampSchema,
  persons: z.array(personSchema),
  vaccinations: z.array(vaccinationSchema),
  decisions: z.array(decisionSchema),
});

/** Die gewählten Profile mit ihren Impfungen und Entscheidungen, nie Einstellungen. */
export function createProfileFile(
  data: BackupData,
  personIds: string[],
  now: Date,
): ProfileFile {
  const chosen = new Set(personIds);
  const persons = data.persons.filter((p) => chosen.has(p.id));
  const vaccinations = data.vaccinations.filter((v) => chosen.has(v.personId));
  return {
    format: PROFILES_FORMAT,
    version: fileVersion({ persons, vaccinations }),
    createdAt: now.toISOString(),
    persons,
    vaccinations,
    decisions: data.decisions.filter((d) => chosen.has(d.personId)),
  };
}

export function serializeProfileFile(f: ProfileFile): string {
  return JSON.stringify(f, null, 2);
}

/** Dateiname mit dem lokalen Datum, etwa `impfpass-profile-2026-12-07.json`. */
export function profileFileName(now: Date): string {
  return `impfpass-profile-${todayISO(now)}.json`;
}

/** Nur Einträge, deren Person in der Datei steht. */
function ownEntries(data: ProfileData): ProfileData {
  const ids = new Set(data.persons.map((p) => p.id));
  return {
    persons: data.persons,
    vaccinations: data.vaccinations.filter((v) => ids.has(v.personId)),
    decisions: data.decisions.filter((d) => ids.has(d.personId)),
  };
}

const BACKUP_TO_PROFILE: Record<string, ProfileFileErrorCode> = {
  notBackup: "notProfiles",
  tooNew: "tooNew",
  corrupt: "corrupt",
};

/**
 * Liest eine Profil-Datei oder eine Sicherung. Aus einer Sicherung kommen
 * nur Profile, Impfungen und Entscheidungen, nie ihre Einstellungen.
 */
export function parseProfileSource(text: string): ProfileData {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (cause) {
    throw new ProfileFileError("notProfiles", { cause });
  }
  const format =
    typeof raw === "object" && raw !== null
      ? (raw as { format?: unknown }).format
      : undefined;
  if (format === BACKUP_FORMAT) {
    try {
      const b = parseBackup(text);
      return ownEntries({
        persons: b.persons,
        vaccinations: b.vaccinations,
        decisions: b.decisions,
      });
    } catch (error) {
      if (error instanceof BackupError) {
        throw new ProfileFileError(BACKUP_TO_PROFILE[error.code] ?? "corrupt", {
          cause: error,
        });
      }
      throw error;
    }
  }
  if (format !== PROFILES_FORMAT) throw new ProfileFileError("notProfiles");
  const version = (raw as { version?: unknown }).version;
  if (
    (typeof version === "number" && version > PROFILES_VERSION) ||
    hasUnknownDisease(raw as object)
  ) {
    throw new ProfileFileError("tooNew");
  }
  const result = profileFileSchema.safeParse(raw);
  if (!result.success) {
    throw new ProfileFileError("corrupt", { cause: result.error });
  }
  const { persons, vaccinations, decisions } = result.data;
  return ownEntries({ persons, vaccinations, decisions });
}
