import { inflateSync } from "fflate";
import { fromBase64Url } from "@/core/formats/base64url";
import type { GtdPayload } from "@/core/formats/gtd";
import type { Recommendation } from "@/core/rules/types";
import { eb4 } from "@/core/rules/recommendations/eb4";

/** Liest `<daten>` aus Link oder Text zurück, wie die GTD-App es tun wird. */
export function decodeGtdData(data: string): GtdPayload {
  const base64 = data.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const bytes = Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(inflateSync(bytes))) as GtdPayload;
}

/**
 * Öffnet einen Brief, wie die GTD-App es tut. Nur für Tests: ImpfPass selbst
 * liest keine Briefe.
 */
export async function openLetter(
  letter: string,
  privateJwk: JsonWebKey,
): Promise<GtdPayload> {
  const bytes = fromBase64Url(letter.replace(/^IMPFPASS-BRIEF:1:/, ""));
  const once = bytes.slice(0, 65);
  const curve = { name: "ECDH", namedCurve: "P-256" };
  const privateKey = await crypto.subtle.importKey(
    "jwk",
    privateJwk,
    curve,
    false,
    ["deriveBits"],
  );
  const publicKey = await crypto.subtle.importKey(
    "raw",
    once,
    curve,
    false,
    [],
  );
  const shared = await crypto.subtle.deriveBits(
    { name: "ECDH", public: publicKey },
    privateKey,
    256,
  );
  // Der Salt sind beide öffentlichen Schlüssel, der eigene steht in x und y.
  const recipient = [
    4,
    ...fromBase64Url(privateJwk.x!),
    ...fromBase64Url(privateJwk.y!),
  ];
  const key = await crypto.subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: new Uint8Array([...once, ...recipient]),
      info: new TextEncoder().encode("impfpass-letter:1"),
    },
    await crypto.subtle.importKey("raw", shared, "HKDF", false, ["deriveKey"]),
    { name: "AES-GCM", length: 256 },
    false,
    ["decrypt"],
  );
  const packed = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: bytes.slice(65, 77) },
    key,
    bytes.slice(77),
  );
  const json = new TextDecoder().decode(inflateSync(new Uint8Array(packed)));
  return JSON.parse(json) as GtdPayload;
}

/** Empfehlung für Tests der GTD-Übergabe; nicht genannte Felder bekommen Voreinstellungen. */
export function rec(
  overrides: Partial<Recommendation> & Pick<Recommendation, "id">,
): Recommendation {
  return {
    diseases: [],
    status: "future",
    dueDate: null,
    latestDate: null,
    dose: null,
    timing: "normal",
    reason: { kind: "none" },
    source: eb4(1, "Test"),
    ...overrides,
  };
}
