import { describe, expect, it } from "vitest";
import { audienceOf, changesFor, isChild, rulesFor } from "./audience";
import { childTdRule } from "./child/td";
import { tdRule } from "./recommendations/td";
import type { Change, Rulebook } from "./types";

const book: Rulebook = {
  version: "2026-01-01.1",
  edition: "Test",
  sources: [],
  changes: [],
  rules: [tdRule],
  childRules: [childTdRule],
};

describe("Kind oder Erwachsener (Entwurf, „Alter“)", () => {
  it.each([
    ["am Tag vor dem 18. Geburtstag", "2027-01-14", "2045-01-13", true],
    ["am 18. Geburtstag", "2027-01-14", "2045-01-14", false],
    ["geb. 29. Februar, am 27. Februar", "2028-02-29", "2046-02-27", true],
    ["geb. 29. Februar, am 28. Februar", "2028-02-29", "2046-02-28", false],
    ["geb. 31. Januar, am 30. Januar", "2027-01-31", "2045-01-30", true],
    ["geb. 31. Januar, am 31. Januar", "2027-01-31", "2045-01-31", false],
    ["vor der Geburt", "2027-01-14", "2026-12-31", true],
  ])("%s", (_name, birthDate, today, child) => {
    expect(isChild(birthDate, today)).toBe(child);
    expect(rulesFor(book, birthDate, today)).toBe(
      child ? book.childRules : book.rules,
    );
  });

  it.each([
    ["2042-01-13", "pediatric"],
    ["2042-01-14", "doctor"],
    ["2045-01-13", "doctor"],
    ["2045-01-14", "adult"],
  ])("Anrede am %s: %s (unter 15 Kinderarztpraxis)", (today, audience) => {
    expect(audienceOf("2027-01-14", today)).toBe(audience);
  });
});

it("Einträge der Änderungsliste gelten für eine Liste oder, ohne Angabe, für beide", () => {
  const change = (
    text: string,
    ids: string[],
    audience?: Change["audience"],
  ): Change => ({
    version: "2026-01-01.1",
    ids,
    validSince: "2026-01-01",
    text,
    ...(audience && { audience }),
  });
  const changes = [
    change("Erwachsene", ["td"], "adult"),
    change("Kinder", ["polio", "td"], "child"),
    change("beide", ["td"]),
    change("andere Impfung", ["polio"]),
  ];
  const textsFor = (child: boolean) =>
    changesFor({ ...book, changes }, "td", child).map((c) => c.text);
  expect(textsFor(false)).toEqual(["Erwachsene", "beide"]);
  expect(textsFor(true)).toEqual(["Kinder", "beide"]);
});
