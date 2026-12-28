/** Bytes je Aufruf von String.fromCharCode, bleibt unter der Grenze für Argumente. */
const CHUNK = 0x8000;

/** Base64url (RFC 4648, Abschnitt 5) ohne Auffüllzeichen `=`. */
export function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/**
 * Liest Base64url ohne `=` zurück. Wirft bei allem anderen: `atob` allein
 * überginge Leerzeichen und nähme Auffüllzeichen an.
 */
export function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  // Ein Rest von einem Zeichen ergibt kein ganzes Byte, das lehnt atob ab.
  if (!/^[A-Za-z0-9_-]*$/.test(text)) throw new Error("kein Base64url");
  const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}
