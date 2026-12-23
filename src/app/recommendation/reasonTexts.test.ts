import { expect, it } from "vitest";
import { enteredDoses } from "@/core/rules/enteredDoses";
import { evaluate } from "@/core/rules/evaluate";
import { RULEBOOK } from "@/core/rules/rulebook";
import { person, shot } from "@/test/rules";
import { shownNotes } from "./reasonTexts";

it("hängt der Grund vom genauen Tag ab, nennt die Seite keinen; die Dosis bleibt eingetragen (S. 27)", () => {
  // „12/2027“ mit 10 oder 11 Monaten: Bis zum 10.01. sind es 40 Tage oder weniger
  // als 4 Wochen. Vor dem 1. Geburtstag zählt die 2. Dosis so oder so nicht.
  const varicella = evaluate(
    person("2027-01-14"),
    [shot("2027-12-01", "varivax", "month"), shot("2028-01-10", "varivax")],
    [],
    "2028-01-12",
    RULEBOOK,
    { leadMonths: 6, seasonDay: "09-01" },
  ).find((r) => r.id === "varicella")!;
  expect(varicella.dose).toEqual({ number: 2, of: 2 });
  expect(shownNotes(varicella).map((note) => note.kind)).toEqual([
    "mmr_varicella_gap",
    "imprecise",
  ]);
  expect(enteredDoses(varicella)).toBe(2);
});
