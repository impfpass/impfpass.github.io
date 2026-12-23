import { describe, expect, it } from "vitest";
import { addDays, addYears } from "@/core/dates";
import type { ISODate } from "@/core/model";
import { person, run, shot } from "@/test/rules";
import { childHibRule } from "./hib";
import { childMeningococcalBRule } from "./meningococcalB";
import { childPneumococcalRule } from "./pneumococcal";

const kid = person("2027-01-14");
const FIRST_BIRTHDAY = "2028-01-14";

describe.each([
  ["Pneumokokken (S. 65)", childPneumococcalRule, "prevenar-20", 2],
  ["Hib (S. 65)", childHibRule, "infanrix-hexa", 5],
  ["Meningokokken B (S. 28)", childMeningococcalBRule, "bexsero", 5],
])("bis wann nachgeholt wird: %s", (_name, rule, product, age) => {
  const until = addYears(kid.birthDate, age);
  const at = (
    today: ISODate,
    dates: ISODate[] = [],
    input: Partial<Parameters<typeof run>[1]> = {},
  ) =>
    run(rule, {
      person: kid,
      vaccinations: dates.map((date) => shot(date, product)),
      today,
      ...input,
    });
  const says = { kind: "catch_up_until", age };

  it("vor dem 1. Geburtstag erst, wenn die Dosis überfällig ist", () => {
    // 1. Dosis mit 2 Monaten, das meint den ganzen Monat bis zum 13.04.
    for (const [today, status] of [
      ["2027-02-01", "future"],
      ["2027-04-13", "due"],
    ] as const) {
      expect(at(today).status).toBe(status);
      expect(at(today)).not.toHaveProperty("notes");
    }
    expect(at("2027-04-14")).toMatchObject({
      status: "overdue",
      notes: [says],
    });
  });

  it("ab dem 1. Geburtstag immer, solange die Serie offen ist", () => {
    // Die 3. Dosis ist erst am 20.06.2028 dran.
    const doses = ["2027-03-14", "2027-12-20"];
    const before = at(addDays(FIRST_BIRTHDAY, -1), doses);
    expect(before.dueDate! > FIRST_BIRTHDAY).toBe(true);
    expect(before).not.toHaveProperty("notes");
    const after = at(FIRST_BIRTHDAY, doses);
    expect(after.status).not.toBe("overdue");
    expect(after.notes).toEqual([says]);
    expect(at(addDays(until, -1)).notes).toEqual([says]);
  });

  it("nach der Grenze nicht mehr, da steht der Grund", () => {
    for (const today of [until, addYears(until, 5)]) {
      expect(at(today).status).toBe("expired");
      expect(at(today)).not.toHaveProperty("notes");
    }
  });

  it("nicht bei einer vollständigen Serie und nicht bei einer unklaren", () => {
    const first = ["2027-03-14", "2027-05-14"];
    const complete = at("2028-06-01", [...first, "2028-01-20"]);
    expect(complete.status).toBe("protected");
    expect(complete).not.toHaveProperty("notes");
    const unclear = at("2028-06-01", [...first, "2027-07-14"]);
    expect(unclear.reason).toMatchObject({ kind: "discuss", topic: "unclear" });
    expect(unclear).not.toHaveProperty("notes");
  });
});

describe("bis wann nachgeholt wird, wenn die Praxis die Impfung empfiehlt", () => {
  it.each([
    ["Pneumokokken (S. 17)", childPneumococcalRule, 2],
    ["Meningokokken B (S. 16)", childMeningococcalBRule, 5],
  ])("%s: Die Grenze gilt nicht, der Hinweis fehlt", (_name, rule, age) => {
    const until = addYears(kid.birthDate, age);
    for (const today of ["2028-06-01", addDays(until, -1), until]) {
      const result = run(rule, {
        person: person("2027-01-14", { chronicIllness: true }),
        decision: "doctor_recommends",
        today,
      });
      expect(["due", "overdue"]).toContain(result.status);
      expect(result).not.toHaveProperty("notes");
    }
  });
});
