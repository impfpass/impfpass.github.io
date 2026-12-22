import { person, shot } from "@/test/rules";
import { enteredDoses } from "./enteredDoses";
import { evaluate } from "./evaluate";
import { RULEBOOK } from "./rulebook";
import type { Recommendation } from "./types";

const base: Recommendation = {
  id: "hib",
  diseases: ["hib"],
  status: "expired",
  dueDate: null,
  latestDate: null,
  dose: null,
  timing: "normal",
  reason: { kind: "expired", cause: "hib", given: 2 },
  source: { edition: "x", date: "2027-01-01", section: "x", page: 1, url: "" },
};

it("ohne Hinweis sind es die Dosen aus dem Grund", () => {
  expect(enteredDoses(base)).toBe(2);
  expect(enteredDoses({ ...base, notes: [{ kind: "imprecise" }] })).toBe(2);
});

it("Dosen, die nicht zählen, kommen dazu", () => {
  const notes: Recommendation["notes"] = [
    { kind: "not_counted", count: 1 },
    { kind: "not_counted", count: 2, because: "age" },
  ];
  expect(enteredDoses({ ...base, notes })).toBe(5);
});

it("ein Grund ohne Zahl ergibt nur die Dosen, die nicht zählen", () => {
  const reason = { kind: "none" } as const;
  expect(enteredDoses({ ...base, reason })).toBe(0);
});

it("Rotaviren nach dem Zeitfenster, 2. Dosis nach 2 Wochen: eingetragen sind 2", () => {
  const rotavirus = evaluate(
    person("2027-01-14"),
    [shot("2027-03-14", "rotarix"), shot("2027-03-28", "rotarix")],
    [],
    "2027-08-01",
    RULEBOOK,
    { leadMonths: 6, seasonDay: "09-01" },
  ).find((r) => r.id === "rotavirus")!;
  expect(rotavirus.reason).toEqual({
    kind: "expired",
    cause: "rotarix",
    given: 1,
  });
  expect(enteredDoses(rotavirus)).toBe(2);
});
