import { T } from "@/texts";

/** Versionszeile der Info-Seite; nur die eigene Fassung hat einen Commit. */
export function versionLine(version: string, commit: string): string {
  return commit
    ? T.info.versionWithCommit(version, commit)
    : T.info.version(version);
}
