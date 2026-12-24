import { describe, expect, it } from "vitest";
import type { ISODate, PracticeAnswer, Vaccination } from "@/core/model";
import { freeShot, person, shot } from "@/test/rules";
import type { RuleContext } from "../types";
import {
  ageReached,
  childDoses,
  countDoses,
  countNext,
  doseNotes,
  enteredOrder,
  gapAfter,
  gapPossible,
  limitToOrder,
  NO_DOSES,
  possibleOrders,
  type Dose,
} from "./doses";

const kid = person("2027-01-14");

function ctx(vaccinations: Vaccination[], today: ISODate): RuleContext {
  return {
    person: kid,
    vaccinations,
    decision: undefined,
    today,
    leadMonths: 6,
    seasonDay: "09-01",
  };
}

const polio = (vaccinations: Vaccination[], today: ISODate = "2028-02-01") =>
  childDoses(ctx(vaccinations, today), "polio");

const ipv = (date: ISODate, precision?: "day" | "month" | "year") =>
  shot(date, "ipv-merieux", precision);

const dates = (doses: Dose[]) => doses.map((d) => d.v.date);

describe("childDoses (Entwurf, „Ungenaues Datum“)", () => {
  it("ein Jahr steht für jeden Tag, frühestens die Geburt, spätestens heute", () => {
    expect(polio([ipv("2027-01-01", "year")], "2027-09-01")).toMatchObject([
      { from: "2027-01-14", to: "2027-09-01" },
    ]);
    expect(polio([ipv("2027-01-01", "year")], "2028-02-01")).toMatchObject([
      { from: "2027-01-14", to: "2027-12-31" },
    ]);
    expect(polio([ipv("2027-03-01", "month")], "2028-01-01")).toMatchObject([
      { from: "2027-03-01", to: "2027-03-31" },
    ]);
  });

  it.each([
    ["2027-06-10T08:00:00.000Z", "2027-06-10"],
    ["2028-01-05T08:00:00.000Z", "2027-12-31"],
    // Am ersten möglichen Tag gilt der Stempel noch, davor nicht. Die letzte
    // Änderung liegt hier auch davor, dann bleibt das Ende des Zeitraums.
    ["2027-01-14T08:00:00.000Z", "2027-01-14"],
    ["2027-01-13T08:00:00.000Z", "2027-12-31"],
  ])(
    "ein ungenaues Datum liegt spätestens am Tag der Eintragung: eingetragen %s → bis %s",
    (createdAt, to) => {
      expect(
        polio([{ ...ipv("2027-01-01", "year"), createdAt }]),
      ).toMatchObject([{ from: "2027-01-14", to }]);
    },
  );

  it("der Tag der Eintragung ist der in Deutschland, nicht der in UTC", () => {
    // 00:30 Uhr am 1. Juni
    const createdAt = "2027-05-31T22:30:00.000Z";
    expect(polio([{ ...ipv("2027-06-01", "month"), createdAt }])).toMatchObject(
      [{ from: "2027-06-01", to: "2027-06-01" }],
    );
  });

  it("spätere Änderungen verschieben den Tag der Eintragung nicht", () => {
    const entry = (createdAt: string) => ({
      ...ipv("2027-01-01", "year"),
      createdAt,
      updatedAt: "2027-08-10T08:00:00.000Z",
    });
    expect(polio([entry("2027-06-10T08:00:00.000Z")])).toMatchObject([
      { from: "2027-01-14", to: "2027-06-10" },
    ]);
  });

  it.each([
    ["2027-08-10T08:00:00.000Z", "2027-08-10"],
    ["2027-01-14T08:00:00.000Z", "2027-01-14"],
    ["2028-01-05T08:00:00.000Z", "2027-12-31"],
    ["2027-01-13T08:00:00.000Z", "2027-12-31"],
  ])(
    "2026 angelegt und später auf „2027“ geändert: Es gilt der Tag der letzten Änderung, %s → bis %s",
    (updatedAt, to) => {
      const createdAt = "2026-11-26T10:00:00.000Z";
      expect(
        polio([{ ...ipv("2027-01-01", "year"), createdAt, updatedAt }]),
      ).toMatchObject([{ from: "2027-01-14", to }]);
    },
  );

  it("bei einem taggenauen Datum zählt der Tag der Eintragung nicht", () => {
    expect(
      polio([
        { ...ipv("2027-05-14"), createdAt: "2027-03-01T08:00:00.000Z" },
        { ...ipv("2027-07-14"), createdAt: "2027-09-01T08:00:00.000Z" },
      ]),
    ).toMatchObject([
      { from: "2027-05-14", to: "2027-05-14" },
      { from: "2027-07-14", to: "2027-07-14" },
    ]);
  });

  it("ein taggenaues Datum bleibt, auch vor der Geburt", () => {
    expect(polio([ipv("2026-12-30")])).toMatchObject([
      { from: "2026-12-30", to: "2026-12-30" },
    ]);
  });

  it("ein ungenaues Datum ganz vor der Geburt bleibt, wie es ist", () => {
    expect(polio([ipv("2025-01-01", "year")])).toMatchObject([
      { from: "2025-01-01", to: "2025-12-31" },
    ]);
  });

  it("nimmt nur die Impfungen gegen die Krankheit, aufsteigend", () => {
    const doses = polio([
      ipv("2027-05-14"),
      freeShot("2027-04-14", ["measles"]),
      ipv("2027-03-14"),
    ]);
    expect(dates(doses)).toEqual(["2027-03-14", "2027-05-14"]);
  });

  it("zwei taggenaue Einträge am selben Tag sind eine Dosis, der erste zählt", () => {
    const [first, second] = [ipv("2027-03-01"), ipv("2027-03-01")];
    expect(polio([first, second])).toMatchObject([{ v: { id: first.id } }]);
    // Auch wenn ein Eintrag „03/2027“ dazwischen steht
    const month = ipv("2027-03-01", "month");
    expect(polio([first, month, second]).map((d) => d.v)).toEqual([
      first,
      month,
    ]);
  });

  it("bei gleichem Datum war die taggenaue Dosis die erste, gleich in welcher Folge die Einträge in der Liste stehen", () => {
    const day = ipv("2028-01-01");
    const month = ipv("2028-01-01", "month");
    const year = ipv("2028-01-01", "year");
    for (const list of [
      [day, month, year],
      [year, month, day],
      [month, year, day],
    ])
      expect(
        childDoses(ctx(list, "2029-02-01"), "polio").map((d) => d.v),
      ).toEqual([day, month, year]);
  });

  /** Was für die Dosis gilt, für jede Folge der Einträge eines Tages. */
  const answersOfDay = (
    products: (string | null)[],
    answers: (PracticeAnswer | undefined)[],
  ) => {
    const entries = products.map((product, i) => ({
      ...(product
        ? shot("2027-03-14", product)
        : freeShot("2027-03-14", ["polio"])),
      ...(answers[i] && { practice: { polio: answers[i] } }),
    }));
    return [entries, entries.toReversed()].map((list) =>
      childDoses(ctx(list, "2028-02-01"), "polio", {
        prefer: (v) => v.productId !== null,
      }).map((dose) => dose.v.practice?.polio),
    );
  };

  it.each<[string, (string | null)[], (PracticeAnswer | undefined)[]]>([
    ["ohne bevorzugten Eintrag", [null, null], [undefined, "complete"]],
    ["am anderen", ["infanrix-hexa", null], [undefined, "complete"]],
    [
      "zwei bevorzugte",
      ["infanrix-hexa", "infanrix-hexa"],
      [undefined, "complete"],
    ],
    [
      "bei drei Einträgen",
      [null, "infanrix-hexa", null],
      [undefined, undefined, "complete"],
    ],
  ])(
    "„Keine weitere Dosis nötig“ an einem Eintrag des Tages gilt in jeder Folge, %s",
    (_name, products, answers) => {
      expect(answersOfDay(products, answers)).toEqual([
        ["complete"],
        ["complete"],
      ]);
    },
  );

  it.each<[string, (string | null)[], (PracticeAnswer | undefined)[]]>([
    ["ohne bevorzugten Eintrag", [null, null], ["complete", "another"]],
    ["die Antwort nur am anderen", [null, null], [undefined, "another"]],
    ["am bevorzugten", ["infanrix-hexa", null], ["another", "complete"]],
    ["am anderen", ["infanrix-hexa", null], ["complete", "another"]],
    [
      "zwei bevorzugte",
      ["infanrix-hexa", "infanrix-hexa"],
      ["complete", "another"],
    ],
  ])(
    "verschiedene Antworten an einem Tag: „Noch eine Dosis nötig“ gilt in jeder Folge, %s",
    (_name, products, answers) => {
      expect(answersOfDay(products, answers)).toEqual([
        ["another"],
        ["another"],
      ]);
    },
  );

  it("`prefer` nennt, welcher Eintrag eines Tages zählt; ungenaue bleiben alle", () => {
    const free = (date: ISODate) => freeShot(date, ["polio"]);
    const preferred = (vaccinations: Vaccination[]) =>
      childDoses(ctx(vaccinations, "2028-02-01"), "polio", {
        prefer: (v) => v.productId !== null,
      }).map((d) => d.v);
    const [a, b, c] = [
      free("2027-03-14"),
      ipv("2027-03-14"),
      ipv("2027-03-14"),
    ];
    expect(preferred([a, b, c])).toEqual([b]);
    expect(preferred([b, a])).toEqual([b]);
    expect(preferred([a, free("2027-03-14")])).toEqual([a]);
    // Eine andere Krankheit am selben Tag ändert nichts.
    expect(preferred([a, shot("2027-03-14", "priorix")])).toEqual([a]);
    const years = [
      ipv("2027-01-01", "year"),
      { ...free("2027-01-01"), datePrecision: "year" as const },
    ];
    expect(preferred(years)).toEqual(years);
  });
});

describe("Abstände und Alter (Entwurf, „Ungenaues Datum“)", () => {
  it("Abstände gelten als eingehalten, wenn sie es sein können", () => {
    const [a, b] = polio([
      ipv("2027-01-01", "year"),
      ipv("2027-01-01", "year"),
    ]);
    expect(gapPossible(a, b, { months: 6 })).toBe(true);
    const early = polio([ipv("2027-03-14"), ipv("2027-05-08")]);
    expect(gapPossible(early[0], early[1], { days: 56 })).toBe(false);
    const onTime = polio([ipv("2027-03-14"), ipv("2027-05-09")]);
    expect(gapPossible(onTime[0], onTime[1], { days: 56 })).toBe(true);
  });

  it("ein ungenaues Datum kann auch nach dem folgenden Eintrag liegen", () => {
    const [year, day] = polio([ipv("2027-01-01", "year"), ipv("2027-02-01")]);
    expect(gapPossible(year, day, { days: 28 })).toBe(true);
  });

  it("gapAfter prüft nur in dieser Reihenfolge", () => {
    const [year, day] = polio([ipv("2027-01-01", "year"), ipv("2027-09-30")]);
    // Die Jahresdosis kann 6 Monate vor dem 30.09. liegen, aber nicht danach.
    expect(gapAfter(year, day, { months: 6 })).toBe(true);
    expect(gapAfter(day, year, { months: 6 })).toBe(false);
    expect(gapAfter(day, year, { months: 3 })).toBe(true);
  });

  it("ein Alter gilt als erreicht, wenn es erreicht sein kann", () => {
    const [before, on] = polio([ipv("2027-03-13"), ipv("2027-03-14")]);
    expect(ageReached(before, kid.birthDate, { months: 2 })).toBe(false);
    expect(ageReached(on, kid.birthDate, { months: 2 })).toBe(true);
    const [year] = polio([ipv("2028-01-01", "year")]);
    expect(ageReached(year, kid.birthDate, { months: 11 })).toBe(true);
  });
});

describe("possibleOrders (Entwurf, „Ungenaues Datum“)", () => {
  const orders = (vaccinations: Vaccination[]) =>
    possibleOrders(polio(vaccinations)).map(dates);
  const product = (dose: Dose) => dose.v.productId;

  it("bei genauen Daten gibt es nur die eingetragene Reihenfolge", () => {
    expect(orders([])).toEqual([[]]);
    expect(orders([ipv("2027-03-14"), ipv("2027-05-14")])).toEqual([
      ["2027-03-14", "2027-05-14"],
    ]);
  });

  it("ein ungenaues Datum kann vor, zwischen und hinter den genauen liegen", () => {
    expect(
      orders([ipv("2027-01-01", "year"), ipv("2027-03-14"), ipv("2027-05-14")]),
    ).toEqual([
      ["2027-01-01", "2027-03-14", "2027-05-14"],
      ["2027-03-14", "2027-01-01", "2027-05-14"],
      ["2027-03-14", "2027-05-14", "2027-01-01"],
    ]);
  });

  it("zwei ungenaue mit verschiedenem Zeitraum kommen in beiden Reihenfolgen vor", () => {
    expect(
      orders([
        ipv("2027-01-01", "year"),
        ipv("2027-03-01", "month"),
        ipv("2027-03-14"),
      ]),
    ).toEqual([
      ["2027-01-01", "2027-03-01", "2027-03-14"],
      ["2027-01-01", "2027-03-14", "2027-03-01"],
      ["2027-03-01", "2027-01-01", "2027-03-14"],
      ["2027-03-01", "2027-03-14", "2027-01-01"],
      ["2027-03-14", "2027-01-01", "2027-03-01"],
      ["2027-03-14", "2027-03-01", "2027-01-01"],
    ]);
  });

  const precisions = (vaccinations: Vaccination[]) =>
    possibleOrders(polio(vaccinations)).map((order) =>
      order.map((d) => d.v.datePrecision),
    );

  it("jede Dosis braucht einen eigenen Tag, sonst gibt es die Reihenfolge nicht", () => {
    // Vor dem 1. März liegt kein Tag von „03/2027“, vor dem 2. genau einer.
    expect(precisions([ipv("2027-03-01", "month"), ipv("2027-03-01")])).toEqual(
      [["day", "month"]],
    );
    expect(precisions([ipv("2027-03-01", "month"), ipv("2027-03-02")])).toEqual(
      [
        ["month", "day"],
        ["day", "month"],
      ],
    );
    // Zwischen zwei Tagen hintereinander ist kein Platz.
    expect(
      precisions([
        ipv("2027-01-01", "year"),
        ipv("2027-03-14"),
        ipv("2027-03-15"),
      ]),
    ).toEqual([
      ["year", "day", "day"],
      ["day", "day", "year"],
    ]);
  });

  it("mit `kindOf` sind nur Einträge gleicher Art austauschbar, etwa mit gleichem Impfstoff", () => {
    const hexa = () => shot("2027-01-01", "infanrix-hexa", "year");
    const doses = polio([hexa(), hexa(), ipv("2027-01-01", "year")]);
    const [a, b, c] = doses;
    expect(possibleOrders(doses)).toEqual([doses]);
    expect(possibleOrders(doses, { kindOf: product })).toEqual([
      [a, b, c],
      [a, c, b],
      [c, a, b],
    ]);
  });

  it("ist keine möglich, bleibt die eingetragene", () => {
    const saved = {
      ...ipv("2027-03-01", "month"),
      createdAt: "2027-03-01T08:00:00.000Z",
    };
    const doses = polio([saved, { ...saved }]);
    expect(possibleOrders(doses)).toEqual([doses]);
    expect(limitToOrder(doses)).toEqual(doses);
  });

  it("das steht auch bei vielen Einträgen schnell fest", () => {
    const saved = (v: Vaccination, day: string) => ({
      ...v,
      createdAt: `2027-${day}T08:00:00.000Z`,
    });
    // Zwei Einträge „12/2027“ vom 1. Dezember, davor zehnmal „2027“
    const doses = polio([
      ...Array.from({ length: 10 }, (_, i) =>
        saved(ipv("2027-01-01", "year"), `12-${20 + i}`),
      ),
      saved(ipv("2027-12-01", "month"), "12-01"),
      saved(ipv("2027-12-01", "month"), "12-01"),
    ]);
    expect(possibleOrders(doses)).toEqual([doses]);
  });

  it("können zwei Dosen ihre Tage tauschen, reicht eine Reihenfolge", () => {
    // „2027“ von Januar bis Juni und bis Dezember: Lag die zweite vor der ersten,
    // ging es auch umgekehrt.
    const early = {
      ...ipv("2027-01-01", "year"),
      createdAt: "2027-06-20T08:00:00.000Z",
    };
    const late = ipv("2027-01-01", "year");
    const doses = polio([early, late]);
    expect(possibleOrders(doses)).toEqual([doses]);
    // „03/2027“ kann davor, danach und mitten in „2027“ liegen.
    expect(orders([late, ipv("2027-03-01", "month")])).toHaveLength(2);
    // Mit einer Antwort der Praxis zählt, welche von beiden es war, aber nur
    // mit einer zu dieser Empfehlung.
    const answered = polio([
      early,
      { ...late, practice: { polio: "complete" as const } },
    ]);
    const known = (id: string) =>
      possibleOrders(answered, enteredOrder(answered, id));
    expect(known("polio")).toHaveLength(2);
    expect(known("hib")).toEqual([answered]);
  });

  it("höchstens 120, dabei immer die eingetragene und die nach dem spätesten Tag", () => {
    // Sechs verschiedene Impfstoffe „2027“, an verschiedenen Tagen eingetragen,
    // und drei genaue
    const years = [
      "infanrix-hexa",
      "hexyon",
      "vaxelis",
      "ipv-merieux",
      "repevax",
      "boostrix-polio",
    ].map((product, i) => ({
      ...shot("2027-01-01", product, "year"),
      createdAt: `2027-${String(((i + 2) % 6) + 7).padStart(2, "0")}-20T08:00:00.000Z`,
    }));
    const doses = polio([
      ...years,
      ipv("2027-03-14"),
      ipv("2027-05-14"),
      ipv("2027-06-14"),
    ]);
    const all = possibleOrders(doses, { kindOf: product });
    expect(all).toHaveLength(120);
    expect(all[0]).toEqual(doses);
    expect(all.at(-1)?.map((d) => d.to)).toEqual(doses.map((d) => d.to).sort());
    for (const order of all) {
      const exact = order.filter((d) => d.v.datePrecision === "day");
      expect(dates(exact)).toEqual(["2027-03-14", "2027-05-14", "2027-06-14"]);
      expect(new Set(order).size).toBe(9);
      expect(limitToOrder(order).every((d) => d.from <= d.to)).toBe(true);
    }
  });

  it("ändert das ungenaue Datum nichts, bleibt es bei einer Reihenfolge", () => {
    expect(orders([ipv("2027-01-01", "year"), ipv("2028-01-14")])).toHaveLength(
      1,
    );
    // Gleiches Ende: Die eingetragene Reihenfolge bleibt.
    expect(
      orders([ipv("2027-01-01", "year"), ipv("2027-01-01", "year")]),
    ).toHaveLength(1);
  });
});

describe("limitToOrder (Entwurf, „Ungenaues Datum“)", () => {
  const ranges = (doses: Dose[]) => doses.map((d) => [d.from, d.to]);
  const year = ipv("2027-01-01", "year");

  it("in jeder Reihenfolge liegt eine Dosis mindestens einen Tag nach der vorigen und vor der folgenden", () => {
    const [entered, between, last] = possibleOrders(
      polio([year, ipv("2027-03-14"), ipv("2027-05-14")]),
    );
    expect(ranges(limitToOrder(entered))).toEqual([
      ["2027-01-14", "2027-03-13"],
      ["2027-03-14", "2027-03-14"],
      ["2027-05-14", "2027-05-14"],
    ]);
    expect(ranges(limitToOrder(between))).toEqual([
      ["2027-03-14", "2027-03-14"],
      ["2027-03-15", "2027-05-13"],
      ["2027-05-14", "2027-05-14"],
    ]);
    expect(ranges(limitToOrder(last))).toEqual([
      ["2027-03-14", "2027-03-14"],
      ["2027-05-14", "2027-05-14"],
      ["2027-05-15", "2027-12-31"],
    ]);
  });

  it("die Grenzen gelten auch über eine ungenaue Dosis hinweg", () => {
    expect(
      ranges(
        limitToOrder(
          polio([
            year,
            ipv("2027-03-01", "month"),
            ipv("2027-03-01", "month"),
            ipv("2027-03-20"),
          ]),
        ),
      ),
    ).toEqual([
      ["2027-01-14", "2027-03-17"],
      ["2027-03-01", "2027-03-18"],
      ["2027-03-02", "2027-03-19"],
      ["2027-03-20", "2027-03-20"],
    ]);
  });

  it("genaue Daten bleiben, auch vor der Geburt neben einem ungenauen", () => {
    const exact = polio([ipv("2027-03-14"), ipv("2027-05-14")]);
    expect(limitToOrder(exact)).toEqual(exact);
    // „2027“ beginnt mit der Geburt am 14.01., eingetragen ist es davor.
    const wrong = polio([year, ipv("2027-01-05")]);
    expect(ranges(limitToOrder(wrong))).toEqual([
      ["2027-01-14", "2027-12-31"],
      ["2027-01-05", "2027-01-05"],
    ]);
  });
});

describe("countDoses (S. 61)", () => {
  it("zählt gegen die letzte zählende Dosis", () => {
    const doses = polio([
      ipv("2027-03-14"),
      ipv("2027-04-14"),
      ipv("2027-05-14"),
    ]);
    const { counted, notCounted } = countDoses(doses, { days: 56 });
    expect(dates(counted)).toEqual(["2027-03-14", "2027-05-14"]);
    expect(dates(notCounted)).toEqual(["2027-04-14"]);
  });

  it("ungenaue Daten zählen nicht beide, wenn der Abstand nie passen kann", () => {
    const count = (second: ISODate) =>
      countDoses(polio([ipv("2027-03-01", "month"), ipv(second, "month")]), {
        days: 56,
      });
    // Vom 01.03. bis zum 31.03. sind es 30 Tage, bis zum 30.04. 60.
    expect(count("2027-03-01").counted).toHaveLength(1);
    expect(count("2027-03-01").notCounted).toHaveLength(1);
    expect(count("2027-04-01").counted).toHaveLength(2);
  });

  it("drei Einträge „2027“ sind drei Dosen, zwei gleiche Tage eine", () => {
    const years = polio([
      ipv("2027-01-01", "year"),
      ipv("2027-01-01", "year"),
      ipv("2027-01-01", "year"),
    ]);
    expect(countDoses(years, { days: 56 }).counted).toHaveLength(3);
    const same = polio([ipv("2027-03-14"), ipv("2027-03-14")]);
    expect(countDoses(same, { days: 56 }).counted).toHaveLength(1);
    expect(countDoses(same, { days: 56 }).notCounted).toHaveLength(0);
  });
});

describe("countNext (S. 61; Entwurf, „Ungenaues Datum“)", () => {
  const states = (vaccinations: Vaccination[]) =>
    limitToOrder(polio(vaccinations)).reduce(
      (counts, dose) => countNext(counts, dose, { days: 28 }),
      [NO_DOSES],
    );

  it("genaue Daten: ein Stand, die zu frühe Dosis zählt nicht", () => {
    expect(
      states([ipv("2027-03-14"), ipv("2027-04-10"), ipv("2027-04-11")]),
    ).toEqual([
      {
        counted: 2,
        notCounted: 1,
        lastCounted: "2027-04-11",
        last: "2027-04-11",
      },
    ]);
  });

  it("ungenaue Daten: gezählt oder zu früh, je am frühesten Tag", () => {
    const month = ipv("2027-03-01", "month");
    expect(states([month, month])).toEqual([
      {
        counted: 2,
        notCounted: 0,
        lastCounted: "2027-03-29",
        last: "2027-03-29",
      },
      {
        counted: 1,
        notCounted: 1,
        lastCounted: "2027-03-01",
        last: "2027-03-02",
      },
    ]);
  });

  it("ein Stand mit gleich vielen Dosen und früheren Tagen genügt", () => {
    // Zählt die 2. erst am 29.03., läge die 3. am 30.; besser zählt gleich sie.
    const month = ipv("2027-03-01", "month");
    expect(states([month, month, month])).toEqual([
      {
        counted: 2,
        notCounted: 1,
        lastCounted: "2027-03-29",
        last: "2027-03-29",
      },
      {
        counted: 1,
        notCounted: 2,
        lastCounted: "2027-03-01",
        last: "2027-03-03",
      },
    ]);
  });

  it("eine zu frühe Dosis liegt am Tag nach der vorigen, bei falschen Daten am selben", () => {
    const after = (dose: Vaccination, today: ISODate) => {
      const day = "2027-03-29";
      const count = { counted: 2, notCounted: 0, lastCounted: day, last: day };
      const [next] = polio([dose], today);
      return countNext([count], next, { days: 28 });
    };
    const month = ipv("2027-03-01", "month");
    expect(after(month, "2027-05-01")).toMatchObject([
      { counted: 2, notCounted: 1, last: "2027-03-30" },
    ]);
    expect(after(month, "2027-03-29")).toMatchObject([
      { counted: 2, notCounted: 1, last: "2027-03-29" },
    ]);
  });
});

describe("doseNotes (Entwurf, „Welche Dosen zählen“ und „Ungenaues Datum“)", () => {
  const exact = polio([ipv("2027-03-14")]);

  it("ohne Anlass gibt es keinen Hinweis", () => {
    expect(doseNotes([], 0)).toEqual([]);
    expect(doseNotes(exact, 0)).toEqual([]);
  });

  it("erst die nicht zählenden, dann die übrigen, zuletzt die ungenauen Daten", () => {
    const doses = [...exact, ...polio([ipv("2027-05-01", "month")])];
    expect(doseNotes(doses, 2, { others: [{ kind: "spleen" }] })).toEqual([
      { kind: "not_counted", count: 2 },
      { kind: "spleen" },
      { kind: "imprecise" },
    ]);
  });
});
