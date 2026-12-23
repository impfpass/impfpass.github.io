import type { Vaccination } from "@/core/model";
import { freeShot, person, shot } from "@/test/rules";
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

it("Masern, Mumps und Röteln: Eine Dosis, die aus zwei Gründen nicht zählt, ist nur einmal eingetragen (S. 16)", () => {
  // Die 2. kam gegen Mumps zu bald, die 3. gegen Masern und Röteln. Gegen Mumps
  // hatte die 3. genug Abstand, lag nach frühem Beginn aber vor dem 1. Geburtstag.
  // Gegen Masern, die entscheiden, sind es zwei.
  const mmr = evaluate(
    person("2027-01-14"),
    [
      freeShot("2027-12-13", ["mumps"]),
      shot("2027-12-21", "priorix"),
      shot("2028-01-11", "priorix"),
    ],
    [],
    "2028-01-12",
    RULEBOOK,
    { leadMonths: 6, seasonDay: "09-01" },
  ).find((r) => r.id === "mmr")!;
  expect(mmr.reason.kind).toBe("schedule");
  expect(mmr.notes?.filter(({ kind }) => kind === "not_counted")).toEqual([
    { kind: "not_counted", count: 2 },
    { kind: "not_counted", count: 1, because: "age" },
  ]);
  expect(enteredDoses(mmr)).toBe(2);
});

it("Masern, Mumps und Röteln: ohne Abweichung zählen die Dosen gegen die Krankheit, die entscheidet", () => {
  const at = (...vaccinations: Vaccination[]) =>
    enteredDoses(
      evaluate(person("2027-01-14"), vaccinations, [], "2028-01-12", RULEBOOK, {
        leadMonths: 6,
        seasonDay: "09-01",
      }).find((r) => r.id === "mmr")!,
    );
  expect(at(shot("2027-12-21", "priorix"))).toBe(1);
  // Einzeln am selben Tag gegen alle drei ist die 1. Dosis.
  expect(
    at(
      freeShot("2027-12-21", ["measles"]),
      freeShot("2027-12-21", ["mumps"]),
      freeShot("2027-12-21", ["rubella"]),
    ),
  ).toBe(1);
  expect(
    at(shot("2027-12-21", "priorix"), freeShot("2027-12-28", ["mumps"])),
  ).toBe(2);
});
