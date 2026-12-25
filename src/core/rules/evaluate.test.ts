import { addDays, addYears } from "@/core/dates";
import type {
  DatePrecision,
  Decision,
  ISODate,
  Person,
  PracticeAnswer,
  Vaccination,
} from "@/core/model";
import { freeShot, person, run, shot } from "@/test/rules";
import { childTbeRule } from "./child/tbe";
import { evaluate } from "./evaluate";
import { hpvRule } from "./recommendations/hpv";
import { RULEBOOK } from "./rulebook";
import type {
  Recommendation,
  RecommendationId,
  Rule,
  Rulebook,
  SourceRef,
} from "./types";

const source: SourceRef = {
  edition: "Test 1/2026",
  date: "2026-01-01",
  section: "Test",
  page: null,
  url: "https://example.org/",
};
// Liefert immer "due"; die Zahl der berücksichtigten Impfungen steht im Grund.
const dueRule: Rule = {
  id: "td",
  diseases: ["tetanus", "diphtheria"],
  source,
  evaluate: (ctx) => ({
    status: "due",
    dueDate: null,
    latestDate: null,
    dose: null,
    timing: "normal",
    reason:
      ctx.vaccinations.length > 0
        ? { kind: "series", given: ctx.vaccinations.length, total: 9 }
        : { kind: "booster", lastDate: "2000-01-01", intervalYears: 10 },
  }),
};
const naRule: Rule = {
  id: "tbe",
  diseases: ["tbe"],
  source,
  evaluate: () => ({
    status: "not_applicable",
    dueDate: null,
    latestDate: null,
    dose: null,
    timing: "normal",
    reason: { kind: "none" },
  }),
};
const book: Rulebook = {
  version: "2026-01-01.1",
  edition: "Test",
  sources: [],
  changes: [],
  rules: [dueRule, naRule],
  childRules: [],
};
const opts = { leadMonths: 6, seasonDay: "09-01" };
const decision = (
  recommendationId: string,
  kind: Decision["kind"],
): Decision => ({
  personId: "p1",
  recommendationId,
  kind,
  at: "2026-11-01T10:00:00.000Z",
});

describe("evaluate", () => {
  it("ergänzt id, diseases und source der Regel in der Reihenfolge des Regelwerks", () => {
    const result = evaluate(
      person("1980-01-01"),
      [],
      [],
      "2026-11-27",
      book,
      opts,
    );
    expect(result.map((r) => r.id)).toEqual(["td", "tbe"]);
    expect(result[0].diseases).toEqual(["tetanus", "diphtheria"]);
    expect(result[0].source).toBe(source);
  });

  it("„Möchte ich nicht“ und „Nicht nötig“ überschreiben den Status, „trifft nicht zu“ bleibt", () => {
    const p = person("1980-01-01");
    const declined = evaluate(
      p,
      [],
      [decision("td", "declined"), decision("tbe", "declined")],
      "2026-11-27",
      book,
      opts,
    );
    expect(declined.map((r) => r.status)).toEqual([
      "declined",
      "not_applicable",
    ]);
    expect(declined[0].reason).toEqual({
      kind: "booster",
      lastDate: "2000-01-01",
      intervalYears: 10,
    });
    const notNeeded = evaluate(
      p,
      [],
      [decision("td", "not_needed")],
      "2026-11-27",
      book,
      opts,
    );
    expect(notNeeded.map((r) => r.status)).toEqual([
      "not_needed",
      "not_applicable",
    ]);
  });

  it("Arzt-Entscheidungen ändern den Status nicht selbst", () => {
    const result = evaluate(
      person("1980-01-01"),
      [],
      [decision("td", "doctor_recommends")],
      "2026-11-27",
      book,
      opts,
    );
    expect(result[0].status).toBe("due");
  });

  it("Entscheidungen zu unbekannten Empfehlungen stören nicht", () => {
    const result = evaluate(
      person("1980-01-01"),
      [],
      [decision("gibtsnicht", "declined")],
      "2026-11-27",
      book,
      opts,
    );
    expect(result.map((r) => r.status)).toEqual(["due", "not_applicable"]);
  });

  it("Impfungen anderer Personen und Einträge nach heute zählen nicht", () => {
    const own = shot("2026-11-27", "td-immun");
    const other = { ...shot("2020-01-01", "td-immun"), personId: "p2" };
    const future = shot("2026-11-28", "td-immun");
    const result = evaluate(
      person("1980-01-01"),
      [own, other, future],
      [],
      "2026-11-27",
      book,
      opts,
    );
    expect(result[0].reason).toEqual({ kind: "series", given: 1, total: 9 });
  });

  describe("Antwort der Praxis", () => {
    const counting: Rulebook = {
      ...book,
      rules: [dueRule, { ...dueRule, id: "mmr", diseases: ["measles"] }],
    };
    const answered = (
      date: string,
      practice: Record<string, PracticeAnswer>,
    ): Vaccination => ({ ...shot(date, "td-immun"), practice });
    /** Wie viele Impfungen jede Regel sieht. */
    const seen = (...vaccinations: Vaccination[]) =>
      evaluate(
        person("1980-01-01"),
        vaccinations,
        [],
        "2026-12-22",
        counting,
        opts,
      ).map((r) => (r.reason.kind === "series" ? r.reason.given : 0));

    it("bei Erwachsenen zählt eine Dosis mit „Noch eine Dosis nötig“ für diese Empfehlung erst, wenn die verlangte mit langem Abstand gefolgt ist (Epid Bull 4/2026, S. 40)", () => {
      const soon = shot("2020-03-01", "td-immun");
      const later = shot("2020-09-01", "td-immun");
      const td = answered("2020-02-01", { td: "another" });
      const both = answered("2020-02-01", { td: "another", mmr: "another" });
      expect(seen(td)).toEqual([0, 1]);
      expect(seen(td, soon)).toEqual([1, 2]);
      expect(seen(td, later)).toEqual([2, 2]);
      expect(seen(both)).toEqual([0, 0]);
      expect(seen(both, soon)).toEqual([1, 1]);
      expect(seen(both, later)).toEqual([2, 2]);
    });

    it("eine Regel, die die Antwort selbst auswertet, bekommt jede Dosis (Fachinformation Gardasil 9)", () => {
      const p = person("2008-12-22");
      const vaccinations = [
        shot("2026-06-01", "gardasil-9"),
        shot("2026-08-01", "gardasil-9"),
        {
          ...shot("2026-10-15", "gardasil-9"),
          practice: { hpv: "another" as const },
        },
      ];
      const [result] = evaluate(
        p,
        vaccinations,
        [],
        "2026-12-22",
        { ...book, rules: [hpvRule] },
        opts,
      );
      expect(result).toMatchObject({
        ...run(hpvRule, { person: p, vaccinations, today: "2026-12-22" }),
        dueDate: "2027-01-15",
        dose: { number: 4, of: 4 },
      });
    });

    it("mit „Keine weitere Dosis nötig“ oder ohne Antwort zählt sie", () => {
      expect(
        seen(
          shot("2020-01-01", "td-immun"),
          answered("2020-02-01", { td: "complete" }),
          answered("2020-03-01", {}),
        ),
      ).toEqual([3, 3]);
    });
  });
});

describe("Kinder und Erwachsene, mit dem echten Regelwerk", () => {
  const CHILD_IDS = RULEBOOK.childRules.map((r) => r.id);
  const ADULT_IDS = RULEBOOK.rules.map((r) => r.id);
  const at = (
    who: Person,
    today: ISODate,
    vaccinations: Vaccination[] = [],
    decisions: Decision[] = [],
  ) => evaluate(who, vaccinations, decisions, today, RULEBOOK, opts);
  const idsOf = (recs: Recommendation[]) => recs.map((r) => r.id);
  const find = (recs: Recommendation[], id: RecommendationId) =>
    recs.find((r) => r.id === id);
  const anna = person("2027-01-14");

  it("nimmt unter 18 die Kinderregeln, ab dem 18. Geburtstag die für Erwachsene", () => {
    const child = at(anna, "2045-01-13");
    expect(idsOf(child)).toEqual(CHILD_IDS);
    expect(find(child, "hepatitis_b")?.status).toBe("overdue");
    const adult = at(anna, "2045-01-14");
    expect(idsOf(adult)).toEqual(ADULT_IDS);
    expect(find(adult, "hepatitis_b")?.status).toBe("not_applicable");
  });

  it("Geburt am 29. Februar: Wechsel am 28. Februar, genau eine Liste je Tag", () => {
    const leap = person("2028-02-29");
    expect(idsOf(at(leap, "2046-02-27"))).toEqual(CHILD_IDS);
    expect(idsOf(at(leap, "2046-02-28"))).toEqual(ADULT_IDS);
    expect(idsOf(at(leap, "2046-03-01"))).toEqual(ADULT_IDS);
  });

  it("Anna ohne Einträge am 14.01.2027 (Entwurf, „Beispiel“)", () => {
    const planned = at(anna, "2027-01-14")
      .filter((r) => r.status !== "not_applicable")
      .map((r) => [
        r.id,
        r.status,
        r.dose?.number ?? null,
        r.dueDate,
        r.overdueFrom,
        r.latestDate,
      ]);
    const infant = [1, "2027-03-14", "2027-04-14", null];
    const live = [1, "2027-12-14", "2028-01-14", null];
    expect(planned).toEqual([
      ["td", "future", ...infant],
      ["pertussis", "future", ...infant],
      ["polio", "future", ...infant],
      ["hib", "future", ...infant],
      ["hepatitis_b", "future", ...infant],
      ["pneumococcal", "future", ...infant],
      ["meningococcal_b", "future", ...infant],
      ["rotavirus", "future", 1, "2027-02-25", null, "2027-04-08"],
      ["rsv_antibody", "due", null, "2027-01-14", "2027-01-24", "2027-03-31"],
      ["mmr", "future", ...live],
      ["varicella", "future", ...live],
      ["meningococcal_acwy", "future", null, "2039-01-14", "2042-01-14", null],
      // Steht nicht in der Tabelle: ab 9 Jahren, überfällig ab 15 (S. 25)
      ["hpv", "future", 1, "2036-01-14", "2042-01-14", null],
    ]);
  });

  it("„Möchte ich nicht“ geht auch „nicht mehr vorgesehen“ und „unklar“ vor", () => {
    const hib = (decisions: Decision[]) =>
      find(at(anna, "2032-01-14", [], decisions), "hib")?.status;
    expect(hib([])).toBe("expired");
    expect(hib([decision("hib", "declined")])).toBe("declined");
    expect(hib([decision("hib", "not_needed")])).toBe("not_needed");

    // Mit 2, 4 und 6 Monaten: Der lange Abstand vor der letzten Dosis fehlt.
    const early = ["2027-03-14", "2027-05-14", "2027-07-14"].map((date) =>
      shot(date, "infanrix-hexa"),
    );
    const td = (decisions: Decision[]) =>
      find(at(anna, "2027-08-01", early, decisions), "td");
    expect(td([])).toMatchObject({
      status: "discuss",
      reason: { topic: "unclear" },
    });
    expect(td([decision("td", "declined")])?.status).toBe("declined");
    expect(td([decision("td", "not_needed")])?.status).toBe("not_needed");
  });

  it.each(["day", "month", "year"] as const)(
    "Dosen vor der Geburt stören nicht (Genauigkeit %s)",
    (precision) => {
      const before = [
        "infanrix-hexa",
        "prevenar-20",
        "bexsero",
        "rotarix",
        "beyfortus",
        "priorix-tetra",
        "nimenrix",
        "gardasil-9",
        "vaxigrip",
        "encepur",
        "havrix",
      ].map((id) => shot("2026-12-01", id, precision));
      for (const today of ["2027-01-14", "2027-06-01", "2032-01-14"])
        expect(idsOf(at(anna, today, before))).toEqual(CHILD_IDS);
      expect(idsOf(at(anna, "2045-01-14", before))).toEqual(ADULT_IDS);
    },
  );

  it("vor dem Geburtsdatum gelten die Kinderregeln", () => {
    expect(idsOf(at(anna, "2026-12-31"))).toEqual(CHILD_IDS);
  });

  it("Kinderregeln sehen auch eine Dosis mit „Noch eine Dosis nötig“ (Entwurf, „Unklare Fälle“)", () => {
    const vaccinations: Vaccination[] = [
      shot("2027-03-14", "infanrix-hexa"),
      shot("2027-05-14", "infanrix-hexa"),
      { ...shot("2027-07-14", "infanrix-hexa"), practice: { td: "another" } },
    ];
    // 6 Monate nach der beantworteten Dosis; ohne sie wäre es der 14.12.2027.
    expect(find(at(anna, "2027-08-01", vaccinations), "td")).toMatchObject({
      status: "future",
      dueDate: "2028-01-14",
      dose: { number: 4 },
    });
  });

  it("Impfungen anderer Personen und Einträge nach heute zählen auch bei Kindern nicht", () => {
    const other = { ...shot("2027-03-14", "prevenar-20"), personId: "p2" };
    const later = shot("2027-04-02", "prevenar-20");
    const recs = at(anna, "2027-04-01", [other, later]);
    expect(find(recs, "pneumococcal")).toMatchObject({
      status: "due",
      dose: { number: 1 },
    });
  });

  it("Einträge mit derselben Jahreszahl zählen am 18. Geburtstag wie am Tag davor (Epid Bull 4/2026, S. 15, S. 18, S. 68)", () => {
    const year = (y: number, id: string) => shot(`${y}-01-01`, id, "year");
    const who = person("2027-01-14", { fsme: "yes" });
    const vaccinations = [
      ...[1, 2, 3].map(() => year(2027, "infanrix-hexa")),
      ...[1, 2].map(() => year(2037, "boostrix-polio")),
      ...[1, 2].map(() => year(2028, "priorix")),
      ...[1, 2, 3].map(() => year(2043, "fsme-immun")),
    ];
    const next = (today: ISODate) => {
      const recs = at(who, today, vaccinations);
      return (
        ["td", "pertussis", "polio", "hepatitis_b", "mmr", "tbe"] as const
      )
        .map((id) => find(recs, id))
        .map((rec) => [rec?.id, rec?.status, rec?.dueDate, rec?.dose]);
    };
    const expected = (pertussis: string) => [
      ["td", "protected", "2047-01-01", null],
      ["pertussis", pertussis, "2047-01-01", null],
      ["polio", "protected", null, null],
      ["hepatitis_b", "protected", null, null],
      ["mmr", "protected", null, null],
      ["tbe", "protected", "2046-01-01", null],
    ];
    expect(next("2045-01-13")).toEqual(expected("protected"));
    // Bei Erwachsenen kommt Keuchhusten mit der nächsten Td-Impfung.
    expect(next("2045-01-14")).toEqual(expected("future"));
  });

  describe("offene Serie bei Erwachsenen: Hängt der Termin an einer ungenauen Dosis, sagt das ein Hinweis (Epid Bull 4/2026, S. 11, S. 13, S. 68)", () => {
    const who = person("1975-05-05", {
      fsme: "yes",
      job: { patients: true },
    });
    const notesOf = (id: RecommendationId, ...vaccinations: Vaccination[]) => {
      const rec = find(at(who, "2026-12-23", vaccinations), id);
      expect(rec?.dueDate).toEqual(expect.any(String));
      return rec?.notes;
    };

    it.each<[RecommendationId, string]>([
      ["hepatitis_a", "twinrix"],
      ["hepatitis_b", "engerix-b"],
      ["tbe", "encepur"],
      ["mmr", "priorix"],
      ["varicella", "varivax"],
      ["zoster", "shingrix"],
    ])("%s", (id, productId) => {
      for (const precision of ["year", "month"] as const)
        expect(notesOf(id, shot("2026-01-01", productId, precision))).toEqual([
          { kind: "imprecise" },
        ]);
      expect(notesOf(id, shot("2026-01-01", productId))).toBeUndefined();
    });

    it.each<[RecommendationId, string]>([
      ["hepatitis_a", "twinrix"],
      ["hepatitis_b", "engerix-b"],
      ["tbe", "encepur"],
    ])("%s: Eine frühere ungenaue Dosis ändert nichts", (id, productId) => {
      expect(
        notesOf(
          id,
          shot("2026-01-01", productId, "month"),
          shot("2026-03-01", productId),
        ),
      ).toBeUndefined();
    });

    it.each<[RecommendationId, string]>([
      ["hepatitis_a", "twinrix"],
      ["hepatitis_b", "engerix-b"],
    ])(
      "%s nach dem Schnellschema: Der Termin hängt an der 1. Dosis (Epid Bull 27/2026, S. 62, S. 66)",
      (id, productId) => {
        const rapid = (first: DatePrecision, third: DatePrecision) =>
          notesOf(
            id,
            shot("2026-02-01", productId, first),
            shot("2026-03-10", productId),
            shot("2026-04-01", productId, third),
          );
        expect(rapid("month", "day")).toEqual([{ kind: "imprecise" }]);
        expect(rapid("day", "month")).toBeUndefined();
      },
    );
  });

  it.each<[string, ISODate[], boolean]>([
    ["1 Monat", ["2009-03-10", "2009-04-10", "2009-05-10"], false],
    [
      "einen Tag weniger als 6 Monate",
      ["2009-03-10", "2009-05-10", "2009-11-09"],
      false,
    ],
    ["6 Monate", ["2009-03-10", "2009-05-10", "2009-11-10"], true],
  ])(
    "Polio: Ob eine späte vierte Dosis die Auffrischung ist, bleibt am 18. Geburtstag wie am Tag davor (Epid Bull 4/2026, S. 32, S. 68): 3. Dosis %s nach der 2.",
    (_name, baby, boosted) => {
      const four = [
        ...baby.map((date) => shot(date, "infanrix-hexa")),
        shot("2014-02-01", "repevax"),
      ];
      const statusAt = (today: ISODate, vaccinations: Vaccination[]) =>
        find(at(person("2009-01-10"), today, vaccinations), "polio")?.status;
      for (const today of ["2027-01-09", "2027-01-10"]) {
        expect(statusAt(today, four)).toBe(boosted ? "protected" : "overdue");
        expect(statusAt(today, [...four, shot("2020-03-01", "repevax")])).toBe(
          "protected",
        );
      }
    },
  );

  describe("Polio: Bei ungenauem Datum fehlt die Auffrischung am 18. Geburtstag wie am Tag davor (Epid Bull 4/2026, S. 32, S. 68)", () => {
    /** „2014“, „2014-10“ oder ein genauer Tag; `savedOn` ist der Tag des Eintragens. */
    const ipv = (date: string, savedOn?: ISODate): Vaccination => {
      const [, month, day] = date.split("-");
      const precision = day ? "day" : month ? "month" : "year";
      const v = shot(
        `${date.slice(0, 4)}-${month ?? "01"}-${day ?? "01"}`,
        "ipv-merieux",
        precision,
      );
      if (!savedOn) return v;
      const savedAt = `${savedOn}T10:00:00.000Z`;
      return { ...v, createdAt: savedAt, updatedAt: savedAt };
    };
    const another = (v: Vaccination, answeredOn: ISODate): Vaccination => ({
      ...v,
      updatedAt: `${answeredOn}T11:00:00.000Z`,
      practice: { polio: "another" },
    });

    it.each<[string, ISODate, Vaccination[]]>([
      [
        "die 3. Dosis „2014“ schloss frühestens am 12.02.2014 ab, die 4. kam keine 2 Jahre danach",
        "2011-10-17",
        ["2012-10-16", "2013-08-12", "2014", "2016-01-14"].map((d) => ipv(d)),
      ],
      [
        "die 3. Dosis „September 2018“ schloss frühestens am 25.09.2018 ab",
        "2016-07-19",
        ["2017-07-18", "2018-03-25", "2018-09", "2020-09-20"].map((d) =>
          ipv(d),
        ),
      ],
      [
        "„2011“ ist auch als letzte Dosis des Jahres keine 6 Monate nach der vom 11.07.2011",
        "2011-01-15",
        ["2011", "2011-03-11", "2011-05-12", "2011-07-11", "2015"].map((d) =>
          ipv(d),
        ),
      ],
      [
        "zwei ungenaue Dosen, von denen keine eine Auffrischung sein kann",
        "2008-06-15",
        [
          ipv("2013-09-23"),
          ipv("2014-04-19"),
          ipv("2014", "2014-10-17"),
          ipv("2015-04-09"),
          ipv("2016", "2016-04-30"),
        ],
      ],
      [
        "zwei Dosen „2020“: Die 3. schloss frühestens am 01.06.2020 ab",
        "2008-06-15",
        [
          ipv("2019-06-07"),
          ipv("2020", "2020-07-02"),
          ipv("2020", "2020-08-02"),
          ipv("2022-01-05"),
          ipv("2020-12", "2022-04-17"),
        ],
      ],
      [
        "„2010“ stand bei der Antwort der Praxis schon da, die verlangte Dosis kam also erst 2016",
        "2008-06-15",
        [
          ipv("2009-05-18", "2016-06-01"),
          ipv("2009-10-25"),
          another(ipv("2010-01-13"), "2010-05-03"),
          ipv("2010", "2010-05-03"),
          ipv("2016-05-14"),
        ],
      ],
      [
        "„2009“ stand bei der Antwort der Praxis schon da, die verlangte Dosis kam also erst 2013",
        "2008-06-15",
        [
          ipv("2008-09-08"),
          ipv("2008-10", "2009-01-01"),
          another(ipv("2009-03-22"), "2009-06-18"),
          ipv("2009", "2009-06-18"),
          ipv("2013"),
        ],
      ],
      [
        "„2009“ stand schon da, als die Praxis an der letzten Dosis noch eine verlangt hat",
        "2008-06-15",
        [
          ipv("2009", "2009-12-20"),
          ipv("2009-03-10", "2009-12-20"),
          ipv("2009-05-10", "2009-12-20"),
          ipv("2016-05-10", "2016-05-10"),
          another(ipv("2016-06-10", "2016-06-10"), "2016-06-10"),
        ],
      ],
    ])("%s", (_name, birthDate, vaccinations) => {
      const birthday = addYears(birthDate, 18);
      const kindAt = (today: ISODate) =>
        find(at(person(birthDate), today, vaccinations), "polio")?.reason.kind;
      expect(kindAt(addDays(birthday, -1))).toMatch(/^booster_(age|range)$/);
      expect(kindAt(birthday)).toBe("polio_booster");
    });
  });

  it("Hepatitis B mit einer Dosis „2009“ neben zwei genauen ist am 18. Geburtstag vollständig wie am Tag davor (Epid Bull 4/2026, S. 40)", () => {
    const vaccinations = [
      shot("2009-01-01", "infanrix-hexa", "year"),
      shot("2009-03-15", "infanrix-hexa"),
      shot("2009-05-15", "infanrix-hexa"),
    ];
    for (const today of ["2027-01-09", "2027-01-10"])
      expect(
        find(at(person("2009-01-10"), today, vaccinations), "hepatitis_b"),
      ).toMatchObject({
        status: "protected",
        dueDate: null,
        reason: { kind: "complete" },
      });
  });

  it("Hepatitis B: Zwei Dosen „2008“ zählen ab der Geburt, der lange Abstand fehlt am 18. Geburtstag wie am Tag davor (Epid Bull 4/2026, S. 40)", () => {
    const at18 = (third: ISODate, today: ISODate) =>
      find(
        at(person("2008-09-14"), today, [
          shot("2008-01-01", "infanrix-hexa", "year"),
          shot("2008-01-01", "infanrix-hexa", "year"),
          shot(third, "infanrix-hexa"),
        ]),
        "hepatitis_b",
      )?.status;
    for (const today of ["2026-09-13", "2026-09-14"])
      expect(at18("2008-11-20", today)).not.toBe("protected");
    expect(at18("2009-06-20", "2026-09-14")).toBe("protected");
  });

  describe("kein Termin vor der Geburt (Entwurf, „Ungenaues Datum“)", () => {
    const birthDate = "2025-06-10";
    const kid = person(birthDate, { fsme: "yes" });
    const datesOf = (
      who: Person,
      id: RecommendationId,
      vaccination: Vaccination,
      today: ISODate = "2026-12-23",
    ) => {
      const { status, dueDate, latestDate, overdueFrom } =
        find(at(who, today, [vaccination]), id) ?? {};
      return { status, dueDate, latestDate, overdueFrom };
    };

    it("ist nur das Geburtsjahr eingetragen, liegen die Tage frühestens auf der Geburt", () => {
      expect(
        datesOf(kid, "tbe", shot("2025-01-01", "fsme-immun", "year")),
      ).toEqual({
        status: "overdue",
        dueDate: birthDate,
        latestDate: birthDate,
        overdueFrom: birthDate,
      });
      expect(
        datesOf(kid, "hepatitis_a", shot("2025-01-01", "twinrix", "year")),
      ).toEqual({
        status: "due",
        dueDate: birthDate,
        latestDate: null,
        overdueFrom: undefined,
      });
    });

    it("bei einer genauen Dosis vor dem Geburtsdatum ändern sich nur die Tage davor", () => {
      expect(datesOf(kid, "hepatitis_a", shot("2024-11-01", "havrix"))).toEqual(
        {
          status: "due",
          dueDate: birthDate,
          latestDate: null,
          overdueFrom: undefined,
        },
      );
      expect(datesOf(kid, "tbe", shot("2025-04-20", "fsme-immun"))).toEqual({
        status: "overdue",
        dueDate: birthDate,
        latestDate: "2025-07-20",
        overdueFrom: "2025-07-21",
      });
    });

    it("ein Termin am Tag der Geburt oder danach bleibt", () => {
      expect(
        datesOf(kid, "hepatitis_a", shot("2024-12-10", "havrix")).dueDate,
      ).toBe(birthDate);
      expect(
        datesOf(kid, "hepatitis_a", shot("2024-12-11", "havrix")).dueDate,
      ).toBe("2025-06-11");
      const vaccinations = [shot("2026-07-01", "fsme-immun")];
      const today = "2026-12-23";
      expect(find(at(kid, today, vaccinations), "tbe")).toMatchObject({
        ...run(childTbeRule, { person: kid, vaccinations, today }),
        dueDate: "2026-08-01",
        latestDate: "2026-10-01",
        overdueFrom: "2026-10-02",
      });
    });

    it("für Erwachsene bleibt der Termin, wie die Regel ihn nennt", () => {
      const entry = shot("2025-01-01", "twinrix", "year");
      const dueDate = (today: ISODate) =>
        datesOf(kid, "hepatitis_a", entry, today).dueDate;
      expect(dueDate("2043-06-09")).toBe(birthDate);
      expect(dueDate("2043-06-10")).toBe("2025-02-01");
    });
  });
});

describe("Die Reihenfolge der Liste entscheidet nie", () => {
  const all = (
    who: Person,
    today: ISODate,
    vaccinations: Vaccination[],
  ): Recommendation[] =>
    evaluate(who, vaccinations, [], today, RULEBOOK, {
      leadMonths: 6,
      seasonDay: "09-01",
    });
  const enteredOn = (day: ISODate, v: Vaccination): Vaccination => ({
    ...v,
    createdAt: `${day}T12:00:00.000Z`,
    updatedAt: `${day}T12:00:00.000Z`,
  });

  it("zwei Einträge „2023“ mit verschiedenen Antworten der Praxis", () => {
    const hexa = (day: ISODate, pertussis: PracticeAnswer) =>
      enteredOn(day, {
        ...shot("2023-01-01", "infanrix-hexa", "year"),
        practice: { pertussis, polio: "another" },
      });
    const list = [
      hexa("2023-08-02", "complete"),
      hexa("2026-06-04", "another"),
    ];
    const who = person("2012-01-27");
    expect(all(who, "2026-06-04", list.toReversed())).toEqual(
      all(who, "2026-06-04", list),
    );
  });

  it("zwei Einträge desselben Tages neben einem nur mit Jahr", () => {
    const twinrix = (
      day: ISODate,
      date: ISODate,
      precision: DatePrecision,
      hepatitis_b: PracticeAnswer,
    ) =>
      enteredOn(day, {
        ...shot(date, "twinrix", precision),
        practice: { hepatitis_b },
      });
    const list = [
      twinrix("2022-02-21", "2021-09-07", "day", "another"),
      twinrix("2022-04-20", "2021-01-01", "year", "another"),
      twinrix("2022-05-21", "2021-09-07", "day", "complete"),
    ];
    const who = person("2010-08-20");
    expect(all(who, "2022-05-21", list.toReversed())).toEqual(
      all(who, "2022-05-21", list),
    );
  });

  it("„Noch eine Dosis nötig“ gilt der Impfung, zu der die Praxis das gesagt hat", () => {
    // Zu Polio fehlt nach allen drei Dosen noch eine. Dass die Praxis das an einem
    // später eingetragenen auch zu Hib gesagt hat, ändert daran nichts.
    const hexa = (day: ISODate, practice?: Vaccination["practice"]) => ({
      ...enteredOn(day, shot("2029-01-01", "infanrix-hexa", "year")),
      updatedAt: "2034-01-01T12:00:00.000Z",
      ...(practice && { practice }),
    });
    const list = [
      hexa("2032-09-07", { hib: "another" }),
      hexa("2030-05-07", { polio: "another" }),
      hexa("2030-07-25"),
    ];
    const kid = person("2028-11-05");
    // Auch mit 18 fehlt sie noch, dort heißt es „fällig“.
    for (const [today, status] of [
      ["2034-11-04", "overdue"],
      ["2046-11-05", "due"],
    ])
      for (const entries of [list, list.toReversed()])
        expect(
          all(kid, today, entries).find((r) => r.id === "polio"),
        ).toMatchObject({ status, dose: { number: 4, of: 4 } });
  });

  it("Keuchhusten bei Erwachsenen kommt mit Tetanus und Diphtherie, auch wenn dort die Praxis noch eine Dosis verlangt", () => {
    const list: Vaccination[] = [
      {
        ...enteredOn("2032-12-16", freeShot("2025-01-01", ["tetanus"])),
        datePrecision: "month",
        practice: { td: "another" },
      },
      {
        ...enteredOn("2027-04-22", shot("2025-01-01", "td-immun", "year")),
        practice: { td: "another" },
      },
      {
        ...enteredOn("2030-01-23", shot("2025-01-01", "infanrix-hexa", "year")),
        practice: { polio: "another" },
      },
    ];
    for (const entries of [list, list.toReversed()]) {
      const results = all(person("2009-05-10"), "2033-07-30", entries);
      const dueDate = (id: string) => results.find((r) => r.id === id)?.dueDate;
      expect(dueDate("td")).toBe("2025-07-29");
      expect(dueDate("pertussis")).toBe(dueDate("td"));
    }
  });

  it("auch nicht bei gleichem Zeitpunkt, wie ihn der Import vom PC setzt", () => {
    // Welche der drei die Frage an die Praxis betrifft, muss feststehen.
    const list = [1, 2, 3].map(() =>
      enteredOn("2022-09-20", shot("2022-01-01", "infanrix-hexa", "year")),
    );
    const baby = person("2022-03-10");
    const results = all(baby, "2022-09-20", list);
    expect(results.find((r) => r.id === "td")?.reason).toHaveProperty(
      "answerFor",
    );
    expect(all(baby, "2022-09-20", list.toReversed())).toEqual(results);
  });
});

describe("„2019“ neben dem 01.01.2019: Der Termin ist bei jeder Auffrischung ungefähr (Epid Bull 4/2026, S. 8, S. 18, S. 68)", () => {
  it.each([["1990-03-01"], ["2009-03-01"]])("geboren am %s", (birthDate) => {
    const results = evaluate(
      person(birthDate),
      [
        shot("2018-01-10", "repevax"),
        shot("2018-03-10", "repevax"),
        shot("2019-01-01", "repevax"),
        shot("2019-01-01", "repevax", "year"),
      ],
      [],
      "2026-12-23",
      RULEBOOK,
      { leadMonths: 6, seasonDay: "09-01" },
    );
    for (const id of ["td", "polio"])
      expect(results.find((r) => r.id === id)?.notes).toContainEqual({
        kind: "imprecise",
      });
  });
});
