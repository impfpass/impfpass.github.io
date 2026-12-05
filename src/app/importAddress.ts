import { T } from "@/texts";

/**
 * Adresse der PC-App zur laufenden Fassung, ohne https:// wie in den Texten.
 * `base` ist `import.meta.env.BASE_URL`: / für die öffentliche Fassung,
 * /mein/ für die eigene.
 */
export function importPageAddress(base: string): string {
  return `${T.common.siteHost}${base}import/`;
}
