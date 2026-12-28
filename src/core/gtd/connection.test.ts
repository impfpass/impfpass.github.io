import { describe, expect, it } from "vitest";
import { toBase64Url } from "@/core/formats/base64url";
import vector from "@/test/letter-vector.json";
import { readConnectionCode } from "./connection";

const PREFIX = "IMPFPASS-VERBINDUNG:1:";

const parts = {
  url: "https://gtd.example/api/impfpass",
  token: "abcDEF012_-".padEnd(43, "x"),
  key: vector.recipient.publicKey,
};

const encode = (text: string) =>
  PREFIX + toBase64Url(new TextEncoder().encode(text));

/** Ein Code, wie ihn die GTD-App zeigt, mit einzelnen Feldern anders. */
const code = (changed: Record<string, unknown> = {}) =>
  encode(JSON.stringify({ ...parts, ...changed }));

const keyOf = (length: number, first: number) => {
  const bytes = new Uint8Array(length);
  bytes[0] = first;
  return toBase64Url(bytes);
};

describe("Verbindungscode", () => {
  it("liest den Verbindungscode, auch klein geschrieben und umbrochen", () => {
    expect(readConnectionCode(code())).toEqual(parts);
    const data = code().slice(PREFIX.length);
    const messy = `  impfpass-verbindung:1:${data.slice(0, 20)}\r\n${data.slice(20, 50)} \n ${data.slice(50)}\n `;
    expect(readConnectionCode(messy)).toEqual(parts);
  });

  it.each([
    "",
    "https://gtd.example/de/impfpass",
    "IMPFPASS-GTD:1:abc",
    "IMPFPASS-VERBINDUNG:1:",
    "IMPFPASS-VERBINDUNG:1:###",
    code().slice(0, -10),
    code() + "=",
    `Code: ${code()}`,
    encode("null"),
    encode('"text"'),
    code({ url: undefined }),
    code({ token: undefined }),
    code({ key: undefined }),
    code({ url: 5 }),
  ])("lehnt ab: %j", (raw) => {
    expect(readConnectionCode(raw)).toBe("invalid");
  });

  it("nimmt nur https oder den eigenen Rechner", () => {
    for (const url of ["http://gtd.example/api/impfpass", "gtd.example", ""]) {
      expect(readConnectionCode(code({ url }))).toBe("invalid");
    }
    const url = "http://localhost:3000/api/impfpass";
    expect(readConnectionCode(code({ url }))).toEqual({ ...parts, url });
  });

  it("lehnt eine Adresse mit Benutzername oder Passwort ab", () => {
    // fetch nimmt sie nicht an, jeder Brief endete als „nicht erreichbar“.
    for (const login of ["name:wort", "name", ":wort"]) {
      const url = `https://${login}@gtd.example/api/impfpass`;
      expect(readConnectionCode(code({ url })), url).toBe("invalid");
    }
  });

  it("gibt die Adresse geprüft und bereinigt zurück", () => {
    const url = " HTTPS://GTD.example/api/impfpass#alt ";
    expect(readConnectionCode(code({ url }))).toEqual(parts);
  });

  it("prüft Token und Schlüssel", () => {
    for (const token of ["x".repeat(42), "x".repeat(44), "ä".repeat(43), 43]) {
      expect(readConnectionCode(code({ token }))).toBe("invalid");
    }
    for (const key of [keyOf(64, 4), keyOf(66, 4), keyOf(65, 2), "#", 65]) {
      expect(readConnectionCode(code({ key }))).toBe("invalid");
    }
  });

  it("übergeht Felder, die diese Version nicht kennt", () => {
    expect(readConnectionCode(code({ name: "neu" }))).toEqual(parts);
  });

  it("erkennt eine neuere Version des Codes, ohne die Daten anzusehen", () => {
    expect(readConnectionCode("IMPFPASS-VERBINDUNG:2:###")).toBe(
      "newerVersion",
    );
    expect(readConnectionCode("impfpass-verbindung:12:")).toBe("newerVersion");
  });

  it.each(["0", "", "a", "1a"])("lehnt die Version %j ab", (version) => {
    const data = code().slice(PREFIX.length);
    expect(readConnectionCode(`IMPFPASS-VERBINDUNG:${version}:${data}`)).toBe(
      "invalid",
    );
  });
});
