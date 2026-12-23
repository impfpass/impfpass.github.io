import {
  createProfileFile,
  parseProfileSource,
  serializeProfileFile,
  type ProfileData,
} from "../formats/profiles";
import { DEFAULT_ANSWERS, DEFAULT_SETTINGS } from "../model";
import type { Decision, Person, Vaccination } from "../model";
import { withAnswer } from "../practice";
import { evaluate } from "../rules/evaluate";
import { RULEBOOK } from "../rules/rulebook";
import type { ProfileWrites } from "../storage/repository";
import { shot } from "@/test/rules";
import {
  hasChanges,
  planProfileImport,
  profileWrites,
  type ProfilePlan,
} from "./merge";

const T0 = "2026-12-01T10:00:00.000Z";
const T1 = "2026-12-02T10:00:00.000Z";
const T2 = "2026-12-03T10:00:00.000Z";

const person = (id: string, over: Partial<Person> = {}): Person => ({
  id,
  name: "Anna",
  birthDate: "1970-01-01",
  answers: DEFAULT_ANSWERS,
  createdAt: T0,
  ...over,
});

const vacc = (id: string, over: Partial<Vaccination> = {}): Vaccination => ({
  id,
  personId: "p1",
  date: "2026-10-03",
  datePrecision: "day",
  productId: null,
  label: "Influvac Tetra",
  diseases: ["influenza"],
  source: "manual",
  createdAt: T0,
  updatedAt: T0,
  ...over,
});

const dec = (over: Partial<Decision> = {}): Decision => ({
  personId: "p1",
  recommendationId: "td",
  kind: "not_needed",
  at: T0,
  ...over,
});

const data = (
  persons: Person[],
  vaccinations: Vaccination[] = [],
  decisions: Decision[] = [],
): ProfileData => ({ persons, vaccinations, decisions });

const everything = (plans: ProfilePlan[]) => ({
  personIds: plans.map((p) => p.person.id),
  keepBoth: [] as string[],
});

/** Impfungen eines Handys nach den Schreibvorgängen. */
function applied(local: Vaccination[], w: ProfileWrites): Vaccination[] {
  const byId = new Map(local.map((v) => [v.id, v]));
  for (const id of w.deleteVaccinationIds) byId.delete(id);
  for (const v of w.vaccinations) byId.set(v.id, v);
  return [...byId.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
}

it("ein unbekanntes Profil kommt mit allen Impfungen und Entscheidungen neu dazu", () => {
  const plans = planProfileImport(
    data([person("p0", { name: "Ben" })]),
    data([person("p1")], [vacc("v1")], [dec()]),
  );
  expect(plans).toHaveLength(1);
  expect(plans[0]).toMatchObject({
    isNew: true,
    personNewer: false,
    sameNameAs: null,
    added: [vacc("v1")],
    changed: [],
    duplicates: [],
    decisions: [dec()],
  });
  expect(profileWrites(plans, everything(plans))).toEqual({
    persons: [person("p1")],
    vaccinations: [vacc("v1")],
    deleteVaccinationIds: [],
    decisions: [dec()],
  });
});

it("ein Profil mit gleichem Namen und Geburtsdatum, aber anderer Kennung, kommt neu dazu und nennt das vorhandene", () => {
  const mine = person("p0", { name: " Anna " });
  const [plan] = planProfileImport(data([mine]), data([person("p1")]));
  expect(plan.isNew).toBe(true);
  expect(plan.sameNameAs).toEqual(mine);
});

it("eine neuere Impfung aus der Datei ersetzt die vorhandene", () => {
  const newer = vacc("v1", { label: "neu", updatedAt: T1 });
  const plans = planProfileImport(
    data([person("p1")], [vacc("v1", { label: "alt" })]),
    data([person("p1")], [newer]),
  );
  expect(plans[0].changed).toEqual([newer]);
  expect(profileWrites(plans, everything(plans)).vaccinations).toEqual([newer]);
});

it("eine neuere Impfung auf dem Handy bleibt", () => {
  const plans = planProfileImport(
    data([person("p1")], [vacc("v1", { label: "Handy", updatedAt: T2 })]),
    data([person("p1")], [vacc("v1", { label: "Datei", updatedAt: T1 })]),
  );
  expect(plans[0].changed).toEqual([]);
  expect(profileWrites(plans, everything(plans)).vaccinations).toEqual([]);
});

it("bei gleichem Zeitpunkt bleibt die vorhandene Impfung", () => {
  const plans = planProfileImport(
    data([person("p1")], [vacc("v1", { label: "Handy", updatedAt: T1 })]),
    data([person("p1")], [vacc("v1", { label: "Datei", updatedAt: T1 })]),
  );
  expect(plans[0].changed).toEqual([]);
});

it("Impfungen, die nur auf dem Handy stehen, bleiben", () => {
  const plans = planProfileImport(
    data([person("p1")], [vacc("v1"), vacc("v2", { date: "2019-01-01" })]),
    data([person("p1")], [vacc("v1")]),
  );
  const w = profileWrites(plans, everything(plans));
  expect(w.deleteVaccinationIds).toEqual([]);
  expect(w.vaccinations).toEqual([]);
});

it("die neuere Person gewinnt, ohne updatedAt zählt createdAt", () => {
  const theirs = person("p1", { name: "Anna B.", updatedAt: T1 });
  const plans = planProfileImport(data([person("p1")]), data([theirs]));
  expect(plans[0].personNewer).toBe(true);
  expect(profileWrites(plans, everything(plans)).persons).toEqual([theirs]);

  const older = planProfileImport(
    data([person("p1", { updatedAt: T2 })]),
    data([theirs]),
  );
  expect(older[0].personNewer).toBe(false);
  expect(profileWrites(older, everything(older)).persons).toEqual([]);
});

it("eine neuere, aber gleiche Person zählt nicht als geändert", () => {
  const plans = planProfileImport(
    data([person("p1", { answers: { ...DEFAULT_ANSWERS } })]),
    data([person("p1", { updatedAt: T1 })]),
  );
  expect(plans[0].personNewer).toBe(false);
  expect(hasChanges(plans[0])).toBe(false);
  expect(profileWrites(plans, everything(plans)).persons).toEqual([]);
});

it("die neuere Entscheidung gewinnt, vorhandene ohne Gegenstück bleiben", () => {
  const newer = dec({ kind: "declined", at: T2 });
  const plans = planProfileImport(
    data(
      [person("p1")],
      [],
      [dec({ at: T1 }), dec({ recommendationId: "zoster" })],
    ),
    data([person("p1")], [], [newer, dec({ recommendationId: "mmr", at: T0 })]),
  );
  expect(plans[0].decisions).toEqual([
    newer,
    dec({ recommendationId: "mmr", at: T0 }),
  ]);
  // „mmr“ gibt es auf dem Handy noch nicht, „td“ schon.
  expect(plans[0].newDecisions).toBe(1);
  const old = planProfileImport(
    data([person("p1")], [], [dec({ at: T2 })]),
    data([person("p1")], [], [dec({ kind: "declined", at: T1 })]),
  );
  expect(old[0].decisions).toEqual([]);
});

it("eine doppelt eingetragene Impfung wird zusammengelegt", () => {
  const mine = vacc("b-local", {
    label: "Grippe",
    updatedAt: T1,
    createdAt: T0,
  });
  const theirs = vacc("a-file", { batch: "X1", updatedAt: T2, createdAt: T1 });
  const plans = planProfileImport(
    data([person("p1")], [mine]),
    data([person("p1")], [theirs]),
  );
  expect(plans[0].duplicates).toEqual([{ incoming: theirs, local: mine }]);
  expect(plans[0].added).toEqual([]);
  const w = profileWrites(plans, everything(plans));
  expect(w.vaccinations).toEqual([{ ...theirs, id: "a-file", createdAt: T0 }]);
  expect(w.deleteVaccinationIds).toEqual(["b-local"]);
});

it("zusammengelegt liegt createdAt nicht vor dem Zeitraum des Datums", () => {
  // Vor 1.4 auf „12/2026“ berichtigt: updatedAt sagt, seit wann das Datum da steht.
  const month = { date: "2026-12-01", datePrecision: "month" } as const;
  const early = "2026-11-28T10:00:00.000Z";
  const onA = vacc("x1", { ...month, createdAt: early, updatedAt: T0 });
  const onB = vacc("x2", { ...month, createdAt: T1, updatedAt: T2 });
  const p = person("p1");
  const merged = (local: Vaccination, incoming: Vaccination) => {
    const plans = planProfileImport(data([p], [local]), data([p], [incoming]));
    return applied([local], profileWrites(plans, everything(plans)));
  };
  const result = [{ ...onB, id: "x1" }];
  expect(merged(onA, onB)).toEqual(result);
  expect(merged(onB, onA)).toEqual(result);
  // Ein zweites Übernehmen ändert nichts mehr.
  const [again] = planProfileImport(data([p], result), data([p], [onB]));
  expect(hasChanges(again)).toBe(false);
});

it("zusammengelegt behält die kleinere vorhandene Kennung den neueren Inhalt", () => {
  const mine = vacc("a-local", { updatedAt: T1 });
  const theirs = vacc("b-file", { batch: "X1", updatedAt: T2 });
  const plans = planProfileImport(
    data([person("p1")], [mine]),
    data([person("p1")], [theirs]),
  );
  const w = profileWrites(plans, everything(plans));
  expect(w.vaccinations).toEqual([{ ...theirs, id: "a-local" }]);
  expect(w.deleteVaccinationIds).toEqual([]);
});

it("zwei Handys landen in beliebiger Reihenfolge bei derselben Kennung", () => {
  const onA = vacc("x1", { batch: "A", updatedAt: T1 });
  const onB = vacc("x2", { label: "Grippe B", updatedAt: T2, createdAt: T1 });
  const p = person("p1");

  const plansA = planProfileImport(data([p], [onA]), data([p], [onB]));
  const resultA = applied([onA], profileWrites(plansA, everything(plansA)));
  const plansB = planProfileImport(data([p], [onB]), data([p], [onA]));
  const resultB = applied([onB], profileWrites(plansB, everything(plansB)));

  expect(resultA).toEqual(resultB);
  expect(resultA).toHaveLength(1);
  expect(resultA[0].id).toBe("x1");
});

it("bei gleichem Zeitpunkt landen beide Handys trotzdem beim selben Inhalt", () => {
  const onA = vacc("x1", { batch: "A", updatedAt: T1 });
  const onB = vacc("x2", { batch: "B", updatedAt: T1 });
  const p = person("p1");
  const plansA = planProfileImport(data([p], [onA]), data([p], [onB]));
  const plansB = planProfileImport(data([p], [onB]), data([p], [onA]));
  expect(applied([onA], profileWrites(plansA, everything(plansA)))).toEqual(
    applied([onB], profileWrites(plansB, everything(plansB))),
  );
});

it("ein Paar, dessen Zusammenlegen nichts ändert, steht weder in duplicates noch in added", () => {
  // Das Handy hat schon den zusammengelegten Eintrag: kleinere Kennung,
  // neuerer Inhalt, früheres createdAt.
  const mine = vacc("a-local", { updatedAt: T2 });
  const theirs = vacc("b-file", { batch: "X1", updatedAt: T1, createdAt: T1 });
  const plans = planProfileImport(
    data([person("p1")], [mine]),
    data([person("p1")], [theirs]),
  );
  expect(plans[0].duplicates).toEqual([]);
  expect(plans[0].added).toEqual([]);
  expect(hasChanges(plans[0])).toBe(false);
  expect(profileWrites(plans, everything(plans)).vaccinations).toEqual([]);
});

it("„beide behalten“ übernimmt die Impfung der Datei einzeln", () => {
  const mine = vacc("b-local", { updatedAt: T1 });
  const theirs = vacc("a-file", { updatedAt: T2 });
  const plans = planProfileImport(
    data([person("p1")], [mine]),
    data([person("p1")], [theirs]),
  );
  const w = profileWrites(plans, { personIds: ["p1"], keepBoth: ["a-file"] });
  expect(w.vaccinations).toEqual([theirs]);
  expect(w.deleteVaccinationIds).toEqual([]);
});

it("passt eine Impfung zu mehreren, kommt sie einzeln dazu und steht in ambiguous", () => {
  const theirs = vacc("i1", { updatedAt: T2 });
  const plans = planProfileImport(
    data([person("p1")], [vacc("l1"), vacc("l2")]),
    data([person("p1")], [theirs]),
  );
  expect(plans[0].duplicates).toEqual([]);
  expect(plans[0].ambiguous).toEqual([theirs]);
  expect(plans[0].added).toEqual([theirs]);

  const two = planProfileImport(
    data([person("p1")], [vacc("l1")]),
    data([person("p1")], [vacc("i1"), vacc("i2")]),
  );
  expect(two[0].duplicates).toEqual([]);
  expect(two[0].ambiguous.map((v) => v.id)).toEqual(["i1", "i2"]);
});

it("doppelt zählen nur Impfungen derselben Person", () => {
  const plans = planProfileImport(
    data([person("p1"), person("p2")], [vacc("l1", { personId: "p2" })]),
    data([person("p1")], [vacc("i1")]),
  );
  expect(plans[0].duplicates).toEqual([]);
  expect(plans[0].added.map((v) => v.id)).toEqual(["i1"]);
});

it("nicht gewählte Profile ergeben keine Schreibvorgänge", () => {
  const plans = planProfileImport(
    data([]),
    data([person("p1")], [vacc("v1")], [dec()]),
  );
  expect(profileWrites(plans, { personIds: [], keepBoth: [] })).toEqual({
    persons: [],
    vaccinations: [],
    deleteVaccinationIds: [],
    decisions: [],
  });
});

it("hasChanges ist false, wenn nichts neu oder neuer ist", () => {
  const same = data([person("p1")], [vacc("v1")], [dec()]);
  expect(hasChanges(planProfileImport(same, same)[0])).toBe(false);
  expect(hasChanges(planProfileImport(data([]), data([person("p1")]))[0])).toBe(
    true,
  );
});

it("übernimmt beim Zusammenlegen zweier Einträge die Antwort des älteren, wenn der neuere keine hat und Datum und Krankheiten gleich sind", () => {
  const answer = { influenza: "complete" as const };
  const merged = (local: Vaccination, incoming: Vaccination) => {
    const plans = planProfileImport(
      data([person("p1")], [local]),
      data([person("p1")], [incoming]),
    );
    return applied([local], profileWrites(plans, everything(plans)));
  };

  // Die ältere Antwort kommt aus der Datei, der neuere Eintrag bleibt sonst.
  expect(
    merged(
      vacc("a", { updatedAt: T2 }),
      vacc("b", { updatedAt: T1, practice: answer }),
    ),
  ).toEqual([vacc("a", { updatedAt: T2, practice: answer })]);
  // Die ältere Antwort steht auf dem Handy.
  expect(
    merged(
      vacc("a", { updatedAt: T1, practice: answer }),
      vacc("b", { updatedAt: T2 }),
    ),
  ).toEqual([vacc("a", { updatedAt: T2, practice: answer })]);
  // Die Antwort des neueren bleibt.
  expect(
    merged(
      vacc("a", { updatedAt: T1, practice: answer }),
      vacc("b", { updatedAt: T2, practice: { influenza: "another" } }),
    )[0].practice,
  ).toEqual({ influenza: "another" });
  // Anderes Datum (nur der Monat passt): keine Übernahme.
  expect(
    merged(
      vacc("a", { updatedAt: T1, practice: answer }),
      vacc("b", {
        updatedAt: T2,
        date: "2026-10-01",
        datePrecision: "month",
      }),
    )[0],
  ).not.toHaveProperty("practice");
});

describe("die Antwort der Praxis an derselben Impfung auf zwei Handys", () => {
  const complete = { influenza: "complete" as const };
  /** Der Eintrag des Handys, nachdem es den der Datei übernommen hat. */
  const merged = (local: Vaccination, incoming: Vaccination) => {
    const p = person("p1");
    const plans = planProfileImport(data([p], [local]), data([p], [incoming]));
    return applied([local], profileWrites(plans, everything(plans)))[0];
  };

  it("bleibt, wenn der neuere Eintrag der Datei keine kennt", () => {
    const mine = vacc("v1", { updatedAt: T1, practice: complete });
    const theirs = vacc("v1", { updatedAt: T2, note: "Arm links" });
    expect(merged(mine, theirs)).toEqual({ ...theirs, practice: complete });
  });

  it.each<[string, Partial<Vaccination>]>([
    ["Datum", { date: "2026-10-04" }],
    ["Genauigkeit", { datePrecision: "month", date: "2026-10-01" }],
    ["Krankheiten", { diseases: ["influenza", "covid19"] }],
  ])("entfällt bei anderem Wert: %s", (_, over) => {
    const mine = vacc("v1", { updatedAt: T1, practice: complete });
    const theirs = vacc("v1", { updatedAt: T2, ...over });
    expect(merged(mine, theirs)).toEqual(theirs);
  });

  it.each([
    ["eine andere Antwort", { influenza: "another" as const }],
    ["eine zurückgenommene Antwort", {}],
    ["die Antwort zu einer anderen Empfehlung", { td: "another" as const }],
  ])("%s im neueren Eintrag gilt, wie sie ist", (_, practice) => {
    const mine = vacc("v1", { updatedAt: T1, practice: complete });
    const theirs = vacc("v1", { updatedAt: T2, practice });
    expect(merged(mine, theirs)).toEqual(theirs);
    // Auch bei zwei Einträgen derselben Impfung.
    const pair = merged(mine, { ...theirs, id: "v2" });
    expect(pair).toEqual(theirs);
  });

  it("dieselbe Datei ein zweites Mal ändert nichts, auch nach dem Zurücknehmen", () => {
    const p = person("p1");
    for (const [mine, theirs] of [
      [
        vacc("v1", { updatedAt: T1, practice: complete }),
        vacc("v1", { updatedAt: T2 }),
      ],
      [
        vacc("v1", { updatedAt: T1, practice: complete }),
        vacc("v1", { updatedAt: T2, practice: {} }),
      ],
      [
        vacc("v1", { updatedAt: T2 }),
        vacc("v2", { updatedAt: T1, practice: {} }),
      ],
    ]) {
      const once = merged(mine, theirs);
      const [again] = planProfileImport(data([p], [once]), data([p], [theirs]));
      expect(hasChanges(again)).toBe(false);
    }
  });

  describe("von der Antwort bis zur Empfehlung, mit Datei", () => {
    const child = person("p1", { birthDate: "2027-01-14" });
    // Vor der letzten Dosis fehlt der lange Abstand: Die Praxis entscheidet.
    const shared = ["2027-03-14", "2027-05-14", "2027-07-14"].map(
      (date, i) => ({
        ...shot(date, "infanrix-hexa"),
        id: `v${i + 1}`,
        personId: "p1",
        createdAt: T0,
        updatedAt: T0,
      }),
    );
    const polio = {
      recommendationId: "polio",
      vaccinationId: "v3",
      diseases: ["polio" as const],
    };
    const answer = (
      phone: Vaccination[],
      value: "complete" | null,
      at: string,
    ) => {
      const [changed] = withAnswer(phone, [polio], value, at);
      return phone.map((v) => (v.id === changed.id ? changed : v));
    };
    const imported = (phone: Vaccination[], other: Vaccination[]) => {
      const file = createProfileFile(
        {
          persons: [child],
          vaccinations: other,
          decisions: [],
          settings: DEFAULT_SETTINGS,
        },
        ["p1"],
        new Date(T2),
      );
      const plans = planProfileImport(
        data([child], phone),
        parseProfileSource(serializeProfileFile(file)),
      );
      return applied(phone, profileWrites(plans, everything(plans)));
    };
    const status = (phone: Vaccination[]) =>
      evaluate(child, phone, [], "2027-08-20", RULEBOOK, {
        leadMonths: DEFAULT_SETTINGS.leadMonths,
        seasonDay: DEFAULT_SETTINGS.seasonDay,
      }).find((r) => r.id === "polio")?.status;

    it("auf dem anderen Handy zurückgenommen: Die App fragt auch hier wieder", () => {
      const a = answer(shared, "complete", T1);
      const b = imported(shared, a);
      expect([status(a), status(b)]).toEqual(["protected", "protected"]);
      const back = answer(b, null, T2);
      expect(status(imported(a, back))).toBe("discuss");
    });

    it("auf dem anderen Handy nur die Notiz geändert: Die Antwort hier bleibt", () => {
      const a = answer(shared, "complete", T1);
      const b = shared.map((v) =>
        v.id === "v3" ? { ...v, note: "Arm links", updatedAt: T2 } : v,
      );
      const result = imported(a, b);
      expect(result.find((v) => v.id === "v3")?.note).toBe("Arm links");
      expect(status(result)).toBe("protected");
    });
  });
});
