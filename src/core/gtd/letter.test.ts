import { describe, expect, it } from "vitest";
import { fromBase64Url, toBase64Url } from "@/core/formats/base64url";
import {
  encodeGtdData,
  packGtdPayload,
  type GtdPayload,
} from "@/core/formats/gtd";
import { openLetter } from "@/test/gtd";
import vector from "@/test/letter-vector.json";
import { sha256Hex } from "@/core/formats/sha256";
import { DEFAULT_ANSWERS } from "@/core/model";
import { isChild } from "@/core/rules/audience";
import { evaluate } from "@/core/rules/evaluate";
import { RULEBOOK } from "@/core/rules/rulebook";
import { person } from "@/test/rules";
import { buildPayload, LETTER_ITEMS } from "./handover";
import { sealLetter } from "./letter";
import { remindersFor, type GtdReminder } from "./reminders";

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

  it("bleibt auch mit den längsten Erinnerungen unter der Grenze des GTD", async () => {
    // Die GTD-App lehnt längere Briefe ab.
    const today = "2026-12-28";
    const births = [
      "2026-10-01",
      "2026-04-01",
      "2025-09-01",
      "2023-03-01",
      "2018-05-01",
      "2012-05-01",
      "1990-05-01",
      "1950-05-01",
    ];
    const answers = {
      ...DEFAULT_ANSWERS,
      chronicIllness: true,
      job: {
        patients: true,
        communityFacility: true,
        bloodContact: true,
        animalContact: true,
      },
    };
    // Erfundene lange Namen, jeder anders: Gleiches ließe sich zu gut packen.
    const all: GtdReminder[] = Array.from({ length: 160 }, (_, i) => {
      const birthDate = births[i % births.length];
      const name = sha256Hex(`Name ${i}`).slice(0, 40);
      return remindersFor({
        personId: `p${i}`,
        personName: name,
        recommendations: evaluate(
          { ...person(birthDate), answers },
          [],
          [],
          today,
          RULEBOOK,
          { leadMonths: 6, seasonDay: "09-01" },
        ),
        leadMonths: 6,
        seasonDay: "09-01",
        rulebook: RULEBOOK,
        ...(isChild(birthDate, today) && {
          child: { birthDate, today, vaccinations: [] },
        }),
      });
    }).flat();
    const longest = all
      .sort((a, b) => JSON.stringify(b).length - JSON.stringify(a).length)
      .slice(0, LETTER_ITEMS)
      .map((r, i) => ({
        ...r,
        ref: `ip-${sha256Hex(String(i)).slice(0, 16)}`,
      }));
    expect(longest).toHaveLength(LETTER_ITEMS);

    const letter = await sealLetter(
      buildPayload({ upserts: longest, cancels: [] }, today, new Date()),
      publicKey,
    );

    expect(letter.length).toBeLessThan(262144);
  });
});
