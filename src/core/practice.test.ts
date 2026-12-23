import type { Vaccination } from "./model";
import { keepPractice, withAnswer, type AnswerTarget } from "./practice";

const vacc = (over: Partial<Vaccination> = {}): Vaccination => ({
  id: "v1",
  personId: "p1",
  date: "2027-03-01",
  datePrecision: "day",
  productId: "hexyon",
  label: "Hexyon",
  diseases: ["tetanus", "polio"],
  source: "manual",
  createdAt: "2027-03-01T10:00:00.000Z",
  updatedAt: "2027-03-01T10:00:00.000Z",
  ...over,
});

const answered = vacc({ practice: { polio: "another" } });

it("behält die Antwort, wenn nur Charge, Arzt oder Impfstoffname sich ändern", () => {
  const next = vacc({
    batch: "X1",
    doctor: "Dr. Muster",
    productId: "vaxelis",
    label: "Vaxelis",
  });
  expect(keepPractice(answered, next)).toEqual({
    ...next,
    practice: { polio: "another" },
  });
});

it.each([
  ["Datum", { date: "2027-03-02" }],
  ["Genauigkeit", { datePrecision: "month" as const }],
  ["weniger Krankheiten", { diseases: ["tetanus" as const] }],
  [
    "andere Krankheiten",
    { diseases: ["tetanus" as const, "diphtheria" as const] },
  ],
])("verwirft sie bei anderem Wert: %s", (_, over) => {
  // Auch eine mitgebrachte Antwort gilt dann nicht.
  const next = vacc({ ...over, practice: { polio: "another" } });
  expect(keepPractice(answered, next)).not.toHaveProperty("practice");
});

it("die Reihenfolge der Krankheiten spielt keine Rolle", () => {
  const next = vacc({ diseases: ["polio", "tetanus"] });
  expect(keepPractice(answered, next).practice).toEqual({ polio: "another" });
});

it("dass eine Antwort zurückgenommen ist, bleibt ebenso, bis sich das Datum ändert", () => {
  const back = vacc({ practice: {} });
  expect(keepPractice(back, vacc({ batch: "X1" })).practice).toEqual({});
  expect(keepPractice(back, vacc({ date: "2027-03-02" }))).not.toHaveProperty(
    "practice",
  );
});

it("ohne frühere Antwort kommt keine dazu", () => {
  expect(keepPractice(vacc(), vacc())).not.toHaveProperty("practice");
});

describe("withAnswer", () => {
  const NOW = "2027-08-01T09:00:00.000Z";
  const polio: AnswerTarget = {
    recommendationId: "polio",
    vaccinationId: "v1",
    diseases: ["polio"],
  };
  const td: AnswerTarget = {
    recommendationId: "td",
    vaccinationId: "v1",
    diseases: ["tetanus", "diphtheria"],
  };

  it("schreibt mehrere Antworten an eine Impfung und setzt updatedAt", () => {
    const earlier = vacc({ practice: { hib: "another" } });
    expect(withAnswer([earlier], [polio, td], "complete", NOW)).toEqual([
      {
        ...earlier,
        practice: { hib: "another", polio: "complete", td: "complete" },
        updatedAt: NOW,
      },
    ]);
  });

  it("steht das Datum erst seit einer Berichtigung da, bleibt deren Tag, auch nach dem Zurücknehmen", () => {
    // Am 01.12.2026 eingetragen, am 20.03.2027 auf „2027“ berichtigt.
    const corrected = vacc({
      date: "2027-01-01",
      datePrecision: "year",
      createdAt: "2026-12-01T10:00:00.000Z",
      updatedAt: "2027-03-20T10:00:00.000Z",
    });
    const [asked] = withAnswer([corrected], [polio], "another", NOW);
    expect(asked.createdAt).toBe("2027-03-20T10:00:00.000Z");
    const [back] = withAnswer([asked], [polio], null, "2027-09-01T09:00:00Z");
    expect(back.createdAt).toBe("2027-03-20T10:00:00.000Z");
  });

  it("gilt für jeden Eintrag des Tages gegen eine der Krankheiten, sonst für keinen", () => {
    const changed = withAnswer(
      [
        vacc({ id: "gleicher Tag", diseases: ["diphtheria"] }),
        vacc(),
        vacc({ id: "andere Krankheit", diseases: ["polio"] }),
        vacc({ id: "anderer Tag", date: "2027-03-02" }),
        vacc({ id: "nur der Monat", datePrecision: "month" }),
        vacc({ id: "andere Person", personId: "p2" }),
      ],
      [td],
      "another",
      NOW,
    );
    expect(changed.map((v) => [v.id, v.practice])).toEqual([
      ["gleicher Tag", { td: "another" }],
      ["v1", { td: "another" }],
    ]);
  });

  it("bei ungenauem Datum gilt sie nur für den Eintrag selbst", () => {
    const month = { datePrecision: "month" as const };
    const changed = withAnswer(
      [vacc(month), vacc({ ...month, id: "v2" }), vacc({ id: "v3" })],
      [polio],
      "complete",
      NOW,
    );
    expect(changed.map((v) => v.id)).toEqual(["v1"]);
  });

  it("null nimmt nur diese Antwort zurück; nach der letzten sagt ein leeres `practice`, dass es eine gab", () => {
    const both = vacc({ practice: { polio: "another", td: "complete" } });
    const [one] = withAnswer([both], [polio], null, NOW);
    expect(one).toEqual({
      ...both,
      practice: { td: "complete" },
      updatedAt: NOW,
    });
    const [none] = withAnswer([one], [td], null, NOW);
    expect(none.practice).toEqual({});
    // Ein zweites Zurücknehmen ändert nichts mehr.
    expect(withAnswer([none], [td], null, NOW)).toEqual([]);
  });

  it("nennt nur Impfungen, an denen sich etwas ändert", () => {
    const list = [
      vacc({ practice: { polio: "complete" } }),
      vacc({ id: "v2" }),
    ];
    expect(withAnswer(list, [polio], "complete", NOW).map((v) => v.id)).toEqual(
      ["v2"],
    );
    expect(withAnswer([vacc()], [polio], null, NOW)).toEqual([]);
  });
});
