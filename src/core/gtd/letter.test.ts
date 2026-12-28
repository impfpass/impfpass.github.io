import { describe, expect, it } from "vitest";
import { fromBase64Url, toBase64Url } from "@/core/formats/base64url";
import {
  encodeGtdData,
  packGtdPayload,
  type GtdPayload,
} from "@/core/formats/gtd";
import { openLetter } from "@/test/gtd";
import vector from "@/test/letter-vector.json";
import { sealLetter } from "./letter";

// Derselbe Testfall liegt in der GTD-App, erfundene Daten und ein Schlüssel nur dafür.
const payload = vector.payload as GtdPayload;
const { publicKey, privateJwk } = vector.recipient;
const PREFIX = "IMPFPASS-BRIEF:1:";

const bytesOf = (letter: string) => fromBase64Url(letter.slice(PREFIX.length));

describe("Brief an das GTD", () => {
  it("verschlüsselt so, dass der gemeinsame Testschlüssel den Brief öffnet", async () => {
    const letter = await sealLetter(payload, publicKey);
    expect(letter).toMatch(/^IMPFPASS-BRIEF:1:[A-Za-z0-9_-]+$/);
    expect(await openLetter(letter, privateJwk)).toEqual(payload);
  });

  it("öffnet den gemeinsamen Brief mit der Testhilfe", async () => {
    expect(await openLetter(vector.letter, privateJwk)).toEqual(payload);
  });

  it("nimmt für jeden Brief einen neuen Einmal-Schlüssel", async () => {
    const first = bytesOf(await sealLetter(payload, publicKey));
    const second = bytesOf(await sealLetter(payload, publicKey));
    expect(first.slice(0, 65)).not.toEqual(second.slice(0, 65));
    expect(first.slice(65, 77)).not.toEqual(second.slice(65, 77));
  });

  it("zeigt im Brief nichts von der Erinnerung", async () => {
    const letter = await sealLetter(payload, publicKey);
    const visible = new TextDecoder("latin1").decode(bytesOf(letter));
    expect(visible).not.toContain("Grippe");
    expect(visible).not.toContain("ip-0123456789abcdef");
  });

  it("packt wie die Übergabe von Hand", () => {
    expect(toBase64Url(packGtdPayload(payload))).toBe(encodeGtdData(payload));
  });
});
