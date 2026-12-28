import { fromBase64Url, toBase64Url } from "@/core/formats/base64url";
import { packGtdPayload, type GtdPayload } from "@/core/formats/gtd";

/**
 * Brief an den Briefkasten der GTD-App, Version 1: die Übergabe, so
 * verschlüsselt, dass der Server dazwischen sie nicht lesen kann. Danach
 * Base64url von Einmal-Schlüssel (65 Bytes), IV (12) und Ciphertext samt Tag.
 * Die GTD-App liest genau das, die Bedeutung von Version 1 ändert sich nie.
 */
const LETTER_PREFIX = "IMPFPASS-BRIEF:1:";
const KEY_INFO = "impfpass-letter:1";
const CURVE = { name: "ECDH", namedCurve: "P-256" } as const;

/** `key` ist der öffentliche Schlüssel aus dem Verbindungscode. */
export async function sealLetter(p: GtdPayload, key: string): Promise<string> {
  const recipient = fromBase64Url(key);
  const recipientKey = await crypto.subtle.importKey(
    "raw",
    recipient,
    CURVE,
    false,
    [],
  );
  // Je Brief ein neues Paar, sein privater Teil wird nirgends aufgehoben.
  const pair = await crypto.subtle.generateKey(CURVE, false, ["deriveBits"]);
  const once = new Uint8Array(
    await crypto.subtle.exportKey("raw", pair.publicKey),
  );
  const shared = await crypto.subtle.deriveBits(
    { name: "ECDH", public: recipientKey },
    pair.privateKey,
    256,
  );
  const aesKey = await crypto.subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      // Beide öffentlichen Schlüssel: Der Schlüssel gilt nur für dieses Paar.
      salt: new Uint8Array([...once, ...recipient]),
      info: new TextEncoder().encode(KEY_INFO),
    },
    await crypto.subtle.importKey("raw", shared, "HKDF", false, ["deriveKey"]),
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt"],
  );
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    aesKey,
    new Uint8Array(packGtdPayload(p)),
  );
  return (
    LETTER_PREFIX +
    toBase64Url(new Uint8Array([...once, ...iv, ...new Uint8Array(sealed)]))
  );
}
