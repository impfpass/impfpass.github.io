import { expect, it } from "vitest";
import { addDays } from "@/core/dates";
import type { ISODate, Person, Vaccination } from "@/core/model";
import { person, shot } from "@/test/rules";
import { evaluate } from "./evaluate";
import { RULEBOOK } from "./rulebook";
import type { Recommendation, RecommendationId, RecStatus } from "./types";

// Jeder Tag von der Geburt bis kurz nach dem 18. Geburtstag. `expect` sieht nur
// das Ergebnis eines Lebens, je Tag und Impfung aufgerufen dauerte es zu lange.
const TIMEOUT = 60_000;
const DAYS_AFTER = 5;

interface Life {
  who: Person;
  /** Der 18. Geburtstag, von Hand eingetragen statt mit der App gerechnet. */
  adultFrom: ISODate;
  /** Womit die Auffrischungen gegen Tetanus, Diphtherie und Keuchhusten kommen. */
  tdBooster: "boostrix" | "boostrix-polio";
  /**
   * Wann welche Empfehlungen fällig sind und was es dann gibt, von Hand nach
   * S. 7, 8, 34 und Epid Bull 37/2026, S. 3. Die Kennungen stehen dabei, weil
   * ein Kombinationsimpfstoff auch dann käme, wenn ein Bestandteil fehlte.
   */
  plan: string[];
}

const SIX_IN_ONE = "td pertussis polio hib hepatitis_b";

const ANNA: Life = {
  who: person("2027-01-14"),
  adultFrom: "2045-01-14",
  tdBooster: "boostrix-polio",
  plan: [
    "2027-01-14 rsv_antibody: beyfortus",
    "2027-02-25 rotavirus: rotarix",
    `2027-03-14 ${SIX_IN_ONE} pneumococcal meningococcal_b: infanrix-hexa prevenar-20 bexsero`,
    "2027-03-25 rotavirus: rotarix",
    `2027-05-14 ${SIX_IN_ONE} pneumococcal meningococcal_b: infanrix-hexa prevenar-20 bexsero`,
    `2027-12-14 ${SIX_IN_ONE} pneumococcal mmr varicella: infanrix-hexa prevenar-20 priorix varivax`,
    "2028-01-14 meningococcal_b: bexsero",
    "2028-04-14 mmr varicella: priorix varivax",
    // zählt schon als Auffrischung gegen Polio
    "2032-01-14 td pertussis: boostrix-polio",
    "2036-01-14 hpv: gardasil-9",
    "2036-06-14 hpv: gardasil-9",
    // 5 Jahre nach der 1. Auffrischung
    "2037-01-14 td pertussis: boostrix-polio",
    "2039-01-14 meningococcal_acwy: nimenrix",
  ],
};
const LEAP_DAY: Life = {
  who: person("2028-02-29"),
  adultFrom: "2046-02-28",
  tdBooster: "boostrix",
  plan: [
    "2028-02-29 rsv_antibody: beyfortus",
    "2028-04-11 rotavirus: rotarix",
    `2028-04-29 ${SIX_IN_ONE} pneumococcal meningococcal_b: infanrix-hexa prevenar-20 bexsero`,
    "2028-05-09 rotavirus: rotarix",
    `2028-06-29 ${SIX_IN_ONE} pneumococcal meningococcal_b: infanrix-hexa prevenar-20 bexsero`,
    `2029-01-29 ${SIX_IN_ONE} pneumococcal mmr varicella: infanrix-hexa prevenar-20 priorix varivax`,
    "2029-02-28 meningococcal_b: bexsero",
    "2029-05-29 mmr varicella: priorix varivax",
    "2033-02-28 td pertussis: boostrix",
    // zählt auch als 2. Auffrischung gegen Tetanus, Diphtherie und Keuchhusten
    "2037-02-28 polio hpv: boostrix-polio gardasil-9",
    "2037-07-28 hpv: gardasil-9",
    "2040-02-29 meningococcal_acwy: nimenrix",
  ],
};
/** Zugleich Geburt am Monatsende und vor der RSV-Saison. */
const PRETERM: Life = {
  who: person("2027-08-31", { preterm: true }),
  adultFrom: "2045-08-31",
  tdBooster: "boostrix-polio",
  plan: [
    "2027-09-01 rsv_antibody: beyfortus",
    "2027-10-12 rotavirus: rotarix",
    `2027-10-31 ${SIX_IN_ONE} pneumococcal meningococcal_b: infanrix-hexa prevenar-20 bexsero`,
    "2027-11-09 rotavirus: rotarix",
    `2027-11-30 ${SIX_IN_ONE} pneumococcal: infanrix-hexa prevenar-20`,
    `2027-12-31 ${SIX_IN_ONE} pneumococcal meningococcal_b: infanrix-hexa prevenar-20 bexsero`,
    `2028-07-31 ${SIX_IN_ONE} pneumococcal mmr varicella: infanrix-hexa prevenar-20 priorix varivax`,
    "2028-08-31 meningococcal_b: bexsero",
    "2028-11-30 mmr varicella: priorix varivax",
    "2032-08-31 td pertussis: boostrix-polio",
    "2036-08-31 hpv: gardasil-9",
    "2037-01-31 hpv: gardasil-9",
    "2037-08-31 td pertussis: boostrix-polio",
    "2039-08-31 meningococcal_acwy: nimenrix",
  ],
};
const LIVES: [string, Life][] = [
  ["geb. 14.01.2027", ANNA],
  ["geb. 29.02.2028", LEAP_DAY],
  ["geb. 31.08.2027, Frühgeburt", PRETERM],
];

const CHILD_IDS = RULEBOOK.childRules.map((r) => r.id).join();
const ADULT_IDS = RULEBOOK.rules.map((r) => r.id).join();

/**
 * Geht durch die Tage. `give` nennt die Impfstoffe, die es an diesem Tag gibt,
 * `check` bekommt den Stand danach und meldet, was nicht stimmt.
 */
function live(
  life: Life,
  give: (recs: Recommendation[], life: Life) => string[],
  check: (recs: Recommendation[], today: ISODate) => string[],
): { given: string[]; problems: string[] } {
  const { who, adultFrom } = life;
  const given: string[] = [];
  const problems: string[] = [];
  const vaccinations: Vaccination[] = [];
  const lastDay = addDays(adultFrom, DAYS_AFTER);
  for (let today = who.birthDate; today <= lastDay; today = addDays(today, 1)) {
    const evaluated = () =>
      evaluate(who, vaccinations, [], today, RULEBOOK, {
        leadMonths: 6,
        seasonDay: "09-01",
      });
    let recs = evaluated();
    const products = give(recs, life);
    if (products.length > 0) {
      const due = recs.filter((r) => r.status === "due").map((r) => r.id);
      given.push(`${today} ${due.join(" ")}: ${products.join(" ")}`);
      vaccinations.push(...products.map((product) => shot(today, product)));
      recs = evaluated();
    }
    // Dieselbe Folge wie im Regelwerk: Keine Kennung fehlt oder steht doppelt da.
    const ids = recs.map((r) => r.id).join();
    if (ids !== (today < adultFrom ? CHILD_IDS : ADULT_IDS))
      problems.push(`${today}: ${ids}`);
    problems.push(...check(recs, today).map((text) => `${today}: ${text}`));
  }
  return { given, problems };
}

const PRODUCTS: Partial<Record<RecommendationId, string>> = {
  td: "infanrix-hexa",
  pertussis: "infanrix-hexa",
  polio: "infanrix-hexa",
  hib: "infanrix-hexa",
  hepatitis_b: "infanrix-hexa",
  pneumococcal: "prevenar-20",
  meningococcal_b: "bexsero",
  rotavirus: "rotarix",
  rsv_antibody: "beyfortus",
  mmr: "priorix",
  varicella: "varivax",
  meningococcal_acwy: "nimenrix",
  hpv: "gardasil-9",
};

/** Sobald etwas fällig ist, gibt es alles Fällige auf einmal. */
function giveDue(recs: Recommendation[], { tdBooster }: Life): string[] {
  const products = recs
    .filter((r) => r.status === "due")
    .map((r) => {
      if (r.reason.kind === "booster_age")
        return r.id === "polio" ? "boostrix-polio" : tdBooster;
      // Ohne Impfstoff scheitert `shot` und nennt die Kennung.
      return PRODUCTS[r.id] ?? r.id;
    });
  return [...new Set(products)];
}

const NOT_ON_PLAN: RecStatus[] = ["due", "overdue", "discuss", "expired"];

it.each(LIVES)(
  "nach Plan geimpft, %s: nie unklar, nie abgelaufen, nie überfällig, Kennungen eindeutig (S. 8 Tab. 1A und 1B)",
  (_name, life) => {
    const { given, problems } = live(life, giveDue, (recs) =>
      recs
        .filter((r) => NOT_ON_PLAN.includes(r.status))
        .map((r) => `${r.id} ${r.status}`),
    );
    expect(problems).toEqual([]);
    expect(given).toEqual(life.plan);
  },
  TIMEOUT,
);

/** Lebt ohne Impfung und schreibt je Kennung auf, wann sich der Status ändert. */
function neverVaccinated(life: Life) {
  const changes: Partial<Record<RecommendationId, string[]>> = {};
  const last = new Map<RecommendationId, RecStatus>();
  const { problems } = live(
    life,
    () => [],
    (recs, today) => {
      const jumps: string[] = [];
      for (const { id, status } of recs) {
        const before = last.get(id);
        if (before === status) continue;
        last.set(id, status);
        (changes[id] ??= []).push(`${today} ${status}`);
        if (
          before === "overdue" &&
          ["future", "soon", "protected"].includes(status)
        )
          jumps.push(`${id} von ${before} zu ${status}`);
      }
      return jumps;
    },
  );
  return { changes, problems };
}

it.each(LIVES)(
  "nie geimpft, %s: kein Fehler, nie von overdue zu future oder protected",
  (_name, life) => {
    expect(neverVaccinated(life).problems).toEqual([]);
  },
  TIMEOUT,
);

it(
  "nie geimpft: jeder Wechsel liegt auf dem Tag, den der Entwurf nennt",
  () => {
    const infant = [
      "2027-01-14 future",
      "2027-02-14 soon",
      "2027-03-14 due",
      "2027-04-14 overdue",
    ];
    const liveVaccine = [
      "2027-01-14 future",
      "2027-11-16 soon",
      "2027-12-14 due",
      "2028-01-14 overdue",
    ];
    expect(neverVaccinated(ANNA).changes).toEqual({
      td: [...infant, "2045-01-14 due"],
      pertussis: [...infant, "2045-01-14 due"],
      polio: [...infant, "2045-01-14 due"],
      hib: [...infant, "2032-01-14 expired"],
      hepatitis_b: [...infant, "2045-01-14 not_applicable"],
      pneumococcal: [...infant, "2029-01-14 expired", "2045-01-14 future"],
      meningococcal_b: [...infant, "2032-01-14 expired"],
      rotavirus: [
        "2027-01-14 future",
        "2027-01-28 soon",
        "2027-02-25 due",
        // nach 12 Wochen unklar, nach 24 Wochen vorbei
        "2027-04-09 discuss",
        "2027-07-02 expired",
      ],
      rsv_antibody: [
        "2027-01-14 due",
        "2027-01-24 overdue",
        "2027-04-01 expired",
        "2029-01-14 not_applicable",
      ],
      mmr: [...liveVaccine, "2045-01-14 due"],
      varicella: [...liveVaccine, "2045-01-14 not_applicable"],
      meningococcal_acwy: [
        "2027-01-14 future",
        "2038-07-14 soon",
        "2039-01-14 due",
        "2042-01-14 overdue",
        "2045-01-14 due",
      ],
      hpv: [
        "2027-01-14 future",
        "2035-07-14 soon",
        "2036-01-14 due",
        "2042-01-14 overdue",
        "2045-01-14 not_applicable",
      ],
      influenza: ["2027-01-14 not_applicable", "2045-01-14 future"],
      covid19: ["2027-01-14 not_applicable", "2045-01-14 future"],
      hepatitis_a: ["2027-01-14 not_applicable"],
      tbe: ["2027-01-14 not_applicable"],
      zoster: ["2045-01-14 future"],
      rsv: ["2045-01-14 future"],
    });
  },
  TIMEOUT,
);
