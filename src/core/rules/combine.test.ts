import type { Decision, ISODate, Vaccination } from "@/core/model";
import { person, shot } from "@/test/rules";
import {
  combine,
  COMBINED_IDS,
  leading,
  partsOf,
  toCards,
  type Card,
} from "./combine";
import { evaluate } from "./evaluate";
import { RULEBOOK } from "./rulebook";
import type {
  Reason,
  Recommendation,
  RecommendationId,
  UnclearCause,
} from "./types";

const BIRTH = "2027-01-14";

function rec(
  id: RecommendationId,
  over: Partial<Recommendation> = {},
): Recommendation {
  return {
    id,
    diseases: [],
    status: "due",
    dueDate: "2027-03-14",
    latestDate: null,
    overdueFrom: "2027-04-14",
    dose: { number: 1, of: 3 },
    timing: "normal",
    reason: { kind: "none" },
    source: { edition: "x", date: BIRTH, section: "x", page: null, url: "" },
    ...over,
  };
}

/** Die fünf Bestandteile, alle gleich weit; `changed` weicht davon ab. */
const five = (
  changed: Partial<Record<RecommendationId, Partial<Recommendation>>> = {},
  all: Partial<Recommendation> = {},
) => COMBINED_IDS.map((id) => rec(id, { ...all, ...changed[id] }));

/** „six: td pertussis …“ für eine zusammengefasste Karte, sonst die Kennung. */
const show = (card: Card) =>
  card.kind === "single"
    ? card.rec.id
    : `${card.name}: ${card.parts.map((r) => r.id).join(" ")}`;
const cardsOf = (recs: Recommendation[]) => combine(recs).map(show);

const SIX = "six: td pertussis polio hib hepatitis_b";
const WITHOUT_HIB = ["combination: td pertussis polio hepatitis_b", "hib"];
const SINGLE = ["td", "pertussis", "polio", "hib", "hepatitis_b"];

const childRecs = (
  today: ISODate,
  vaccinations: Vaccination[] = [],
  decisions: Decision[] = [],
) =>
  evaluate(person(BIRTH), vaccinations, decisions, today, RULEBOOK, {
    leadMonths: 6,
    seasonDay: "09-01",
  });

it("fünf gleiche ergeben „six“, vier „combination“ mit der fünften daneben, sonst einzelne", () => {
  const later = { dueDate: "2027-05-14" };
  expect(cardsOf(five())).toEqual([SIX]);
  expect(cardsOf(five({ hib: later }))).toEqual(WITHOUT_HIB);
  // Auch wenn gleich der erste Bestandteil abweicht.
  expect(cardsOf(five({ td: later }))).toEqual([
    "combination: pertussis polio hib hepatitis_b",
    "td",
  ]);
  expect(cardsOf(five({ hib: later, hepatitis_b: later }))).toEqual(SINGLE);
});

it("andere Empfehlungen bleiben einzeln, die Bestandteile stehen immer in derselben Folge", () => {
  const recs = [rec("pneumococcal"), ...five().reverse(), rec("rotavirus")];
  expect(cardsOf(recs)).toEqual([SIX, "pneumococcal", "rotavirus"]);
});

describe("gleich heißt Status, Dosisnummer, dueDate, latestDate, overdueFrom; dose.of darf abweichen", () => {
  it("Hib 1 von 1 und die übrigen 1 von 3 sind gleich weit", () => {
    expect(cardsOf(five({ hib: { dose: { number: 1, of: 1 } } }))).toEqual([
      SIX,
    ]);
  });

  it.each<[string, Partial<Recommendation>]>([
    ["Status", { status: "overdue" }],
    ["Dosisnummer", { dose: { number: 2, of: 3 } }],
    ["keine Dosis", { dose: null }],
    ["dueDate", { dueDate: "2027-03-15" }],
    ["latestDate", { latestDate: "2027-06-14" }],
    ["overdueFrom", { overdueFrom: null }],
  ])("anderer Wert: %s", (_, over) => {
    expect(cardsOf(five({ hib: over }))).toEqual(WITHOUT_HIB);
  });
});

describe("bei „geschützt“ und „ausgeblendet“ reicht der Status", () => {
  it.each(["protected", "declined", "not_needed"] as const)("%s", (status) => {
    const recs = five(
      {
        td: { dueDate: "2032-01-14", dose: null },
        hib: { dueDate: null, dose: { number: 2, of: 2 } },
      },
      { status },
    );
    expect(cardsOf(recs)).toEqual([SIX]);
  });

  it("„Möchte ich nicht“ und „Nicht nötig“ sind verschieden", () => {
    const recs = five(
      { hib: { status: "not_needed" } },
      { status: "declined" },
    );
    expect(cardsOf(recs)).toEqual(WITHOUT_HIB);
  });
});

describe("unklare Fälle mit gleicher Ursache ergeben eine Karte", () => {
  const unclear = (cause: UnclearCause, answerFor = "v1") => ({
    status: "discuss" as const,
    dueDate: null,
    overdueFrom: undefined,
    dose: null,
    reason: {
      kind: "discuss",
      topic: "unclear",
      cause,
      answerFor,
      normalAge: null,
    } satisfies Reason,
  });
  const gap = unclear({ kind: "last_gap", months: 6 });

  it("auch wenn die Antwort zu verschiedenen Impfungen gehört", () => {
    const other = unclear({ kind: "last_gap", months: 6 }, "v2");
    expect(cardsOf(five({ hib: other }, gap))).toEqual([SIX]);
  });

  it.each<[string, UnclearCause]>([
    ["andere Ursache", { kind: "birth_dose" }],
    ["andere Zahl der Monate", { kind: "last_gap", months: 5 }],
  ])("%s: eigene Karte", (_, cause) => {
    expect(cardsOf(five({ hib: unclear(cause) }, gap))).toEqual(WITHOUT_HIB);
  });

  it("eine Karte zum Besprechen aus anderem Grund bleibt einzeln", () => {
    const chronic: Partial<Recommendation> = {
      ...gap,
      reason: { kind: "discuss", topic: "chronic", normalAge: null },
    };
    expect(cardsOf(five({ hib: chronic }, gap))).toEqual(WITHOUT_HIB);
    expect(cardsOf(five({}, chronic))).toEqual(SINGLE);
  });
});

it("ohne alle fünf Bestandteile bleibt alles einzeln, etwa bei Erwachsenen ohne Hib", () => {
  const adult = evaluate(
    // Mit Patientenkontakt, damit auch Hepatitis B empfohlen ist.
    person("1985-05-05", { job: { patients: true } }),
    [],
    ["td", "pertussis", "polio", "hepatitis_b"].map((recommendationId) => ({
      personId: "p1",
      recommendationId,
      kind: "declined",
      at: "2027-01-01T10:00:00.000Z",
    })),
    "2027-01-14",
    RULEBOOK,
    { leadMonths: 6, seasonDay: "09-01" },
  );
  expect(adult.filter((r) => r.status === "declined")).toHaveLength(4);
  expect(combine(adult)).toEqual(
    adult.map((r) => ({ kind: "single", rec: r })),
  );
});

it("am Tag vor dem 5. Geburtstag zusammengefasst, am 5. Geburtstag einzeln", () => {
  const cards = (today: ISODate) =>
    toCards(childRecs(today), BIRTH, today).map(show);
  expect(cards("2032-01-13")).toContain(SIX);
  expect(cards("2032-01-14").sort()).toEqual(
    RULEBOOK.childRules.map((r) => r.id).sort(),
  );
});

it("ungeimpft nach dem 1. Geburtstag bleibt es eine Karte, obwohl Hib nur noch eine Dosis braucht", () => {
  const recs = childRecs("2028-03-20");
  const doseOf = (id: RecommendationId) => recs.find((r) => r.id === id)?.dose;
  expect(doseOf("hib")).toEqual({ number: 1, of: 1 });
  expect(doseOf("td")).toEqual({ number: 1, of: 3 });
  expect(cardsOf(recs)).toContain(SIX);
});

it("nach der 1. Dosis mit 14 Monaten steht Hib allein, der Rest als Kombinationsimpfung", () => {
  const recs = childRecs("2028-03-20", [shot("2028-03-14", "infanrix-hexa")]);
  const cards = cardsOf(recs);
  expect(cards).toEqual(expect.arrayContaining(WITHOUT_HIB));
  expect(recs.find((r) => r.id === "hib")?.status).toBe("protected");
});

it("Hepatitis B abgelehnt: vier als „combination“, Hepatitis B unter Ausgeblendet, keine Kennung doppelt", () => {
  const recs = childRecs(
    "2027-03-20",
    [],
    [
      {
        personId: "p1",
        recommendationId: "hepatitis_b",
        kind: "declined",
        at: "2027-03-15T10:00:00.000Z",
      },
    ],
  );
  const cards = combine(recs);
  expect(cards.map(show)).toEqual(
    expect.arrayContaining(["combination: td pertussis polio hib"]),
  );
  const hidden = cards.filter((c) => leading(c).status === "declined");
  expect(hidden.map(show)).toEqual(["hepatitis_b"]);
  const ids = cards.flatMap((card) => partsOf(card).map((r) => r.id));
  expect(ids.sort()).toEqual(RULEBOOK.childRules.map((r) => r.id).sort());
});

describe("leading", () => {
  it("bei „geschützt“ der Teil mit dem frühesten Ende, einer ohne Ende zählt nicht", () => {
    const [card] = combine(
      five(
        {
          pertussis: { dueDate: "2032-01-14" },
          polio: { dueDate: "2036-01-14" },
        },
        { status: "protected", dueDate: null },
      ),
    );
    expect(leading(card).id).toBe("pertussis");
  });

  it("ohne Unterschied der erste Teil, bei einer einzelnen Karte sie selbst", () => {
    const hib = rec("hib");
    expect(leading(combine(five())[0]).id).toBe("td");
    expect(leading({ kind: "single", rec: hib })).toBe(hib);
  });
});
