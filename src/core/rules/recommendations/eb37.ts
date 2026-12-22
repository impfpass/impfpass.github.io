import type { SourceRef } from "../types";

export const EB37_URL =
  "https://www.rki.de/DE/Aktuelles/Publikationen/Epidemiologisches-Bulletin/2026/37_26.pdf?__blob=publicationFile";

/** Fundstelle in Epid. Bull. 37/2026 (RSV-Beschluss vom 10.09.2026); Seitenzahlen sind PDF-Seiten. */
export function eb37(page: number, section: string): SourceRef {
  return {
    edition: "Epid Bull 37/2026",
    date: "2026-09-10",
    section,
    page,
    url: EB37_URL,
  };
}
