import { fromBase64Url } from "@/core/formats/base64url";
import { normalizeGtdAddress } from "@/core/formats/gtd";

/**
 * Verbindungscode der GTD-App: `IMPFPASS-VERBINDUNG:1:` und Base64url von
 * JSON mit Adresse des Briefkastens, Zugangswort und öffentlichem Schlüssel.
 */
export type ConnectionParts = { url: string; token: string; key: string };

const CODE = /^IMPFPASS-VERBINDUNG:(\d+):(.*)$/i;
/** 32 Bytes in Base64url. Anderes ließe sich nicht in den Kopf der Anfrage setzen. */
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

/** Ein unkomprimierter Punkt auf P-256: 65 Bytes, das erste ist 4. */
function isPublicKey(key: string): boolean {
  const bytes = fromBase64Url(key);
  return bytes.length === 65 && bytes[0] === 4;
}

export function readConnectionCode(
  raw: string,
): ConnectionParts | "invalid" | "newerVersion" {
  // Beim Kopieren und Verschicken kommen Umbrüche hinein, auch mitten in die
  // Daten.
  const match = CODE.exec(raw.replace(/\s/g, ""));
  if (!match) return "invalid";
  const [, version, data] = match;
  if (version !== "1") return Number(version) > 1 ? "newerVersion" : "invalid";
  try {
    const json = new TextDecoder().decode(fromBase64Url(data));
    const { url, token, key } = JSON.parse(json) as Record<string, unknown>;
    if (typeof url !== "string" || typeof token !== "string") return "invalid";
    if (typeof key !== "string" || !isPublicKey(key)) return "invalid";
    if (!TOKEN.test(token)) return "invalid";
    const address = normalizeGtdAddress(url);
    if (address === null || address === "invalid") return "invalid";
    // Mit Anmeldedaten in der Adresse stellt `fetch` keine Anfrage.
    const { username, password } = new URL(address);
    if (username !== "" || password !== "") return "invalid";
    return { url: address, token, key };
  } catch {
    return "invalid";
  }
}
