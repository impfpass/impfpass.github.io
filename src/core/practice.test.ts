import type { Vaccination } from "./model";
import { keepPractice } from "./practice";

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

it("ohne frühere Antwort kommt keine dazu", () => {
  expect(keepPractice(vacc(), vacc())).not.toHaveProperty("practice");
});
