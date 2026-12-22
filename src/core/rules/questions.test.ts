import { describe, expect, it } from "vitest";
import type { Decision, ISODate, PersonAnswers } from "@/core/model";
import { person, shot } from "@/test/rules";
import { needsTbeQuestion } from "./questions";

const decision = (recommendationId: string): Decision => ({
  personId: "p1",
  recommendationId,
  kind: "declined",
  at: "2026-11-26T10:00:00.000Z",
});
const fsmeShot = [shot("2026-01-10", "fsme-immun")];
const p = person("1980-01-01");
const TODAY = "2026-11-27";

describe("needsTbeQuestion", () => {
  it("Nachfrage, wenn FSME-Impfungen eingetragen sind und die Frage nicht mit Ja beantwortet ist", () => {
    expect(needsTbeQuestion(p, fsmeShot, [], TODAY)).toBe(true);
    expect(
      needsTbeQuestion(
        person("1980-01-01", { fsme: "no" }),
        fsmeShot,
        [],
        TODAY,
      ),
    ).toBe(true);
    // keine FSME-Impfung
    expect(needsTbeQuestion(p, [], [], TODAY)).toBe(false);
    expect(
      needsTbeQuestion(p, [shot("2026-01-10", "boostrix")], [], TODAY),
    ).toBe(false);
    // nach einer Entscheidung zu tbe nicht mehr
    expect(needsTbeQuestion(p, fsmeShot, [decision("tbe")], TODAY)).toBe(false);
    // Entscheidung zu einer anderen Empfehlung zählt nicht
    expect(needsTbeQuestion(p, fsmeShot, [decision("td")], TODAY)).toBe(true);
    // bei „Ja“ keine Nachfrage
    expect(
      needsTbeQuestion(
        person("1980-01-01", { fsme: "yes" }),
        fsmeShot,
        [],
        TODAY,
      ),
    ).toBe(false);
  });

  describe("Kinder ohne FSME-Impfung, solange die Angabe fehlt (S. 69 Tab. 12: ab 1 Jahr)", () => {
    const asked = (
      today: ISODate,
      fsme: PersonAnswers["fsme"] = "open",
      decisions: Decision[] = [],
    ) => needsTbeQuestion(person("2027-01-14", { fsme }), [], decisions, today);

    it("ab dem 1. bis vor dem 18. Geburtstag", () => {
      expect(asked("2028-01-13")).toBe(false);
      expect(asked("2028-01-14")).toBe(true);
      expect(asked("2045-01-13")).toBe(true);
      expect(asked("2045-01-14")).toBe(false);
    });

    it("nicht nach „Ja“, „Nein“ oder einer Entscheidung zu tbe", () => {
      expect(asked("2028-01-14", "yes")).toBe(false);
      expect(asked("2028-01-14", "no")).toBe(false);
      expect(asked("2028-01-14", "open", [decision("tbe")])).toBe(false);
      expect(asked("2028-01-14", "open", [decision("td")])).toBe(true);
    });
  });
});
