import { fromBase64Url, toBase64Url } from "./base64url";

it("schreibt ohne Auffüllzeichen und mit - und _ statt + und /", () => {
  expect(toBase64Url(new Uint8Array([]))).toBe("");
  expect(toBase64Url(new Uint8Array([0xfb, 0xff]))).toBe("-_8");
  expect(toBase64Url(new Uint8Array([0, 0, 0]))).toBe("AAAA");
  expect(toBase64Url(new Uint8Array([0xfa]))).toBe("-g");
});

it("stimmt für Zufallsbytes mit Buffer überein", () => {
  const bytes = new Uint8Array(1000);
  crypto.getRandomValues(bytes);
  expect(toBase64Url(bytes)).toBe(Buffer.from(bytes).toString("base64url"));
});

it("schafft auch große Datenmengen", () => {
  const bytes = new Uint8Array(100_000).map((_, i) => i % 256);
  expect(toBase64Url(bytes)).toBe(Buffer.from(bytes).toString("base64url"));
});

it("liest zurück, was es geschrieben hat", () => {
  for (const length of [0, 1, 2, 3, 65, 100_000]) {
    const bytes = new Uint8Array(length).map((_, i) => (i * 7) % 256);
    expect(fromBase64Url(toBase64Url(bytes))).toEqual(bytes);
  }
});

it.each(["ab+c", "ab/c", "-g==", "ab c", "ab\ncd", "äbcd", "abcde"])(
  "liest nichts, was kein Base64url ist: %j",
  (text) => {
    expect(() => fromBase64Url(text)).toThrow();
  },
);
