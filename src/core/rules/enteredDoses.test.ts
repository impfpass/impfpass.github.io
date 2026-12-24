import type { DiseaseId, ISODate, Vaccination } from "@/core/model";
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

describe("Masern, Mumps und Röteln: Es zählen die Einträge gegen eine der drei, wie sie in der Liste stehen (S. 16)", () => {
  const mmr = (
    vaccinations: Vaccination[],
    today: ISODate,
    birthDate = "2027-01-14",
  ) =>
    evaluate(person(birthDate), vaccinations, [], today, RULEBOOK, {
      leadMonths: 6,
      seasonDay: "09-01",
    }).find((r) => r.id === "mmr")!;
  const uncounted = ({ notes = [] }: Recommendation) =>
    notes.filter(({ kind }) => kind === "not_counted");

  it("eine Dosis, die aus zwei Gründen nicht zählt, ist nur einmal eingetragen", () => {
    // Die 2. kam gegen Mumps zu bald, die 3. gegen Masern und Röteln. Gegen Mumps
    // hatte die 3. genug Abstand, lag nach frühem Beginn aber vor dem 1. Geburtstag.
    const rec = mmr(
      [
        freeShot("2027-12-13", ["mumps"]),
        shot("2027-12-21", "priorix"),
        shot("2028-01-11", "priorix"),
      ],
      "2028-01-12",
    );
    expect(rec.reason.kind).toBe("schedule");
    expect(uncounted(rec)).toEqual([
      { kind: "not_counted", count: 2 },
      { kind: "not_counted", count: 1, because: "age" },
    ]);
    expect(enteredDoses(rec)).toBe(3);
  });

  it.each<[string, ISODate, DiseaseId, ISODate, ISODate]>([
    ["2028-04-04", "2029-02-23", "measles", "2029-03-09", "2029-03-19"],
    ["2027-05-28", "2028-04-14", "mumps", "2028-04-28", "2028-05-10"],
  ])(
    "die gemeinsame 14 Tage nach der einzelnen: zwei sind eingetragen, eine zählt gegen eine Krankheit nicht (geboren %s, einzeln %s)",
    (birthDate, first, disease, second, today) => {
      const rec = mmr(
        [freeShot(first, [disease]), shot(second, "priorix")],
        today,
        birthDate,
      );
      expect(rec.dose).toEqual({ number: 2, of: 2 });
      expect(uncounted(rec)).toEqual([{ kind: "not_counted", count: 1 }]);
      expect(enteredDoses(rec)).toBe(2);
    },
  );

  it("einzeln und gemeinsam am selben Tag sind zwei Einträge, gleich in welcher Folge sie in der Liste stehen", () => {
    // Beide kommen 14 Tage nach der 1. und zählen gegen Mumps nicht.
    const first = shot("2027-12-14", "priorix-tetra");
    const pair = [
      freeShot("2027-12-28", ["mumps"]),
      shot("2027-12-28", "priorix-tetra"),
    ];
    for (const list of [pair, pair.toReversed()]) {
      const rec = mmr([first, ...list], "2028-01-12");
      expect(uncounted(rec)).toEqual([{ kind: "not_counted", count: 2 }]);
      expect(enteredDoses(rec)).toBe(3);
    }
  });

  it("auch wenn jede zählt", () => {
    const at = (...vaccinations: Vaccination[]) =>
      enteredDoses(mmr(vaccinations, "2028-01-12"));
    expect(at()).toBe(0);
    expect(at(shot("2027-12-21", "priorix"))).toBe(1);
    expect(
      at(
        freeShot("2027-12-21", ["measles"]),
        freeShot("2027-12-21", ["mumps"]),
        freeShot("2027-12-21", ["rubella"]),
      ),
    ).toBe(3);
    // Gegen Röteln, die entscheiden, ist keine eingetragen.
    expect(
      at(
        freeShot("2027-12-21", ["measles"]),
        freeShot("2027-12-28", ["mumps"]),
      ),
    ).toBe(2);
    expect(
      at(shot("2027-12-21", "priorix"), freeShot("2027-12-28", ["mumps"])),
    ).toBe(2);
  });
});
