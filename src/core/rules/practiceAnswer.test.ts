import { describe, expect, it } from "vitest";
import { addDays, addYears } from "@/core/dates";
import type {
  DatePrecision,
  Decision,
  ISODate,
  Person,
  PracticeAnswer,
  Vaccination,
} from "@/core/model";
import { keepCreatedAt } from "@/core/createdAt";
import { withAnswer } from "@/core/practice";
import { freeShot, person, run, shot } from "@/test/rules";
import { childHepatitisBRule } from "./child/hepatitisB";
import { childPertussisRule } from "./child/pertussis";
import { childPolioRule } from "./child/polio";
import { childTdRule } from "./child/td";
import { evaluate } from "./evaluate";
import { RULEBOOK } from "./rulebook";
import type { RecommendationId, Rule } from "./types";

type Answers = Partial<Record<RecommendationId, PracticeAnswer>>;

const dose = (
  date: ISODate,
  productId: string,
  practice?: Answers,
): Vaccination => ({ ...shot(date, productId), ...(practice && { practice }) });
const hexa = (date: ISODate, practice?: Answers) =>
  dose(date, "infanrix-hexa", practice);

const another = (...ids: RecommendationId[]): Answers =>
  Object.fromEntries(ids.map((id) => [id, "another"]));

/** Ergebnisse des echten Regelwerks nach Empfehlung. */
function recommendations(
  who: Person,
  vaccinations: Vaccination[],
  today: ISODate,
  decisions: Decision[] = [],
) {
  const recs = evaluate(who, vaccinations, decisions, today, RULEBOOK, {
    leadMonths: 6,
    seasonDay: "09-01",
  });
  return (id: RecommendationId) => recs.find((r) => r.id === id);
}

const nextDose = (dueDate: ISODate, number: number, of = number) => ({
  dueDate,
  latestDate: null,
  dose: { number, of },
  timing: "follow_up",
  reason: { kind: "catch_up", given: number - 1, total: of },
  source: { page: 40, section: "Kap. 4.5 Impfabstände" },
});

describe("„Noch eine Dosis nötig“ an der letzten Dosis, ab 18 (Entwurf, „Unklare Fälle“)", () => {
  // Dosen mit 2 und 3 Monaten und zwei in der Jugend, 3 Monate auseinander
  const teen = person("2008-12-22");
  const series = () => [hexa("2009-02-22"), hexa("2009-03-22")];
  const revaxis = (date: ISODate, practice?: Answers) =>
    dose(date, "revaxis", practice);

  it("Td und Polio: Die nächste Dosis war 6 Monate nach der letzten fällig (Epid Bull 4/2026, S. 40)", () => {
    const at = recommendations(
      teen,
      [
        // Eine Impfung gegen anderes danach und die Folge der Liste ändern nichts.
        dose("2025-01-01", "engerix-b"),
        revaxis("2024-04-10", another("td", "polio")),
        revaxis("2024-01-10"),
        ...series(),
      ],
      "2026-12-22",
    );
    for (const id of ["td", "polio"] as const) {
      expect(at(id)).toMatchObject({
        status: "due",
        ...nextDose("2024-10-10", 4),
      });
      // Regeln für Erwachsene nennen weder „überfällig ab“ noch Hinweise.
      expect(at(id)).not.toHaveProperty("overdueFrom");
      expect(at(id)).not.toHaveProperty("notes");
    }
  });

  it.each([
    ["2048-01-10", "soon"],
    ["2048-05-31", "soon"],
    ["2048-06-01", "due"],
    ["2060-01-01", "due"],
  ])(
    "der Abstand gilt auch kurz nach dem 18. Geburtstag (Epid Bull 4/2026, S. 40): heute %s → %s",
    (today, status) => {
      const ids = ["td", "polio", "hepatitis_b"] as const;
      const at = recommendations(
        person("2030-01-10"),
        [
          hexa("2046-02-01"),
          hexa("2046-03-01"),
          hexa("2047-12-01", another(...ids)),
        ],
        today,
      );
      for (const id of ids)
        expect(at(id)).toMatchObject({ status, ...nextDose("2048-06-01", 4) });
      expect(at("pertussis")).toMatchObject({ status, dueDate: "2048-06-01" });
    },
  );

  it("sie geht nicht verloren, wenn erst die 4. Dosis sie trägt (Epid Bull 4/2026, S. 40)", () => {
    const at = recommendations(
      person("2030-01-10"),
      [
        hexa("2047-07-01"),
        hexa("2047-08-01"),
        hexa("2047-09-01"),
        hexa("2047-10-01", another("td", "polio")),
      ],
      "2048-01-10",
    );
    for (const id of ["td", "polio"] as const)
      expect(at(id)).toMatchObject({
        status: "soon",
        ...nextDose("2048-04-01", 5),
      });
  });

  it("steht sie an einem ungenauen Datum, sagt ein Hinweis, dass der Termin ungefähr ist (Epid Bull 4/2026, S. 40)", () => {
    const ids = ["td", "polio", "pertussis", "hepatitis_b"] as const;
    const at = recommendations(
      person("2030-01-10"),
      [
        hexa("2047-07-01"),
        hexa("2047-08-01"),
        {
          ...shot("2047-09-01", "infanrix-hexa", "month"),
          practice: another(...ids),
        },
      ],
      "2048-01-10",
    );
    for (const id of ids)
      expect(at(id)).toMatchObject({
        dueDate: "2048-03-01",
        notes: [{ kind: "imprecise" }],
      });
  });

  it("mit einer weiteren Dosis schließt diese die Serie ab (Epid Bull 4/2026, S. 68)", () => {
    const at = recommendations(
      teen,
      [
        ...series(),
        revaxis("2024-01-10"),
        revaxis("2024-04-10", another("td", "polio")),
        revaxis("2024-10-10"),
      ],
      "2026-12-22",
    );
    expect(at("td")).toMatchObject({
      status: "protected",
      dueDate: "2034-10-10",
      reason: { kind: "booster", lastDate: "2024-10-10" },
    });
    expect(at("polio")).toMatchObject({
      status: "protected",
      dueDate: "2034-10-10",
      reason: { kind: "polio_booster" },
    });
  });

  it("hatte schon eine frühere Dosis die Serie abgeschlossen, fehlt keine (Epid Bull 4/2026, S. 18)", () => {
    const at = recommendations(
      teen,
      [
        hexa("2009-02-22"),
        hexa("2009-04-22"),
        hexa("2009-11-22"),
        revaxis("2024-04-10", another("polio")),
      ],
      "2026-12-22",
    );
    expect(at("polio")).toMatchObject({
      status: "overdue",
      dueDate: "2019-11-22",
      dose: null,
    });
  });

  it.each([
    ["revaxis", "repevax"],
    ["repevax", "revaxis"],
  ])(
    "sind an einem Tag zwei Impfungen eingetragen, gilt die Antwort für den Tag (Epid Bull 4/2026, S. 40): %s, %s",
    (first, second) => {
      const day = "2024-07-01";
      const answer = another("td", "polio");
      for (const sameDay of [
        [dose(day, first, answer), dose(day, second)],
        [dose(day, first), dose(day, second, answer)],
      ]) {
        const early = [...series(), revaxis("2024-04-01")];
        const open = recommendations(
          teen,
          [...early, ...sameDay],
          "2026-12-22",
        );
        expect(open("td")).toMatchObject(nextDose("2025-01-01", 4));
        expect(open("polio")).toMatchObject(nextDose("2025-01-01", 4));
        // Danach zählt der Tag als eine Dosis, und erst die letzte schließt ab.
        const later = recommendations(
          teen,
          [...series(), ...sameDay, revaxis("2025-01-01")],
          "2026-12-22",
        );
        expect(later("polio")).toMatchObject({
          status: "protected",
          dueDate: "2035-01-01",
          reason: { kind: "polio_booster" },
        });
      }
    },
  );

  it("stehen an einem Tag beide Antworten, gilt „Noch eine Dosis nötig“, gleich welche zuerst in der Liste steht (Epid Bull 4/2026, S. 13, S. 40)", () => {
    const early = [
      dose("2026-01-01", "engerix-b"),
      dose("2026-02-01", "engerix-b"),
    ];
    const yes = dose("2026-03-01", "engerix-b", another("hepatitis_b"));
    const no = dose("2026-03-01", "hbvaxpro", { hepatitis_b: "complete" });
    const at = (...sameDay: Vaccination[]) =>
      recommendations(
        teen,
        [...early, ...sameDay],
        "2026-12-22",
      )("hepatitis_b");
    // Nur mit der anderen Antwort ist die Serie abgeschlossen.
    expect(at(no)).toMatchObject({
      status: "protected",
      reason: { kind: "complete" },
    });
    for (const sameDay of [
      [yes, no],
      [no, yes],
    ])
      expect(at(...sameDay)).toMatchObject(nextDose("2026-09-01", 4));
  });

  it("ein Eintrag „2024“ ist eine andere Dosis als die vom 1. Januar 2024 (Epid Bull 4/2026, S. 68)", () => {
    const exact = (practice?: Answers) => revaxis("2024-01-01", practice);
    const year = (practice?: Answers): Vaccination => ({
      ...shot("2024-01-01", "repevax", "year"),
      ...(practice && { practice }),
    });
    for (const pair of [
      [exact(another("td")), year()],
      [exact(), year(another("td"))],
    ])
      expect(
        recommendations(
          teen,
          [hexa("2009-02-22"), ...pair, revaxis("2025-01-01")],
          "2026-12-22",
        )("td"),
      ).toMatchObject({
        dueDate: "2035-01-01",
        reason: { kind: "booster", lastDate: "2025-01-01" },
      });
  });

  it("Hepatitis B: Die nächste Dosis geht der Karte bei chronischer Erkrankung vor (Epid Bull 4/2026, S. 40)", () => {
    const vaccinations = [
      dose("2026-01-01", "engerix-b"),
      dose("2026-02-01", "engerix-b"),
      dose("2026-03-01", "engerix-b", another("hepatitis_b")),
    ];
    for (const who of [
      teen,
      person("2008-12-22", { chronicIllness: true }),
      person("2008-12-22", { job: { patients: true } }),
    ])
      expect(
        recommendations(who, vaccinations, "2026-12-22")("hepatitis_b"),
      ).toMatchObject({ status: "due", ...nextDose("2026-09-01", 4) });
  });

  it("„Möchte ich nicht“ bleibt, ebenso „trifft nicht zu“ (Entwurf, „Unklare Fälle“)", () => {
    const at = recommendations(
      teen,
      [
        ...series(),
        revaxis("2024-01-10"),
        revaxis("2024-04-10", another("td", "polio")),
        dose("2024-04-10", "engerix-b", another("tbe", "varicella")),
      ],
      "2026-12-22",
      [
        {
          personId: teen.id,
          recommendationId: "td",
          kind: "declined",
          at: "2026-12-22T10:00:00.000Z",
        },
      ],
    );
    expect(at("td")).toMatchObject({
      status: "declined",
      ...nextDose("2024-10-10", 4),
    });
    expect(at("tbe")?.status).toBe("not_applicable");
    expect(at("varicella")?.status).toBe("not_applicable");
    // Ohne die Dosis mit der Antwort gibt es hier keinen Grund für Hepatitis B.
    expect(
      recommendations(
        teen,
        [dose("2024-04-10", "engerix-b", another("hepatitis_b"))],
        "2026-12-22",
      )("hepatitis_b")?.status,
    ).toBe("not_applicable");
  });

  it("nennt dieselbe Dosis wie die Regel für Kinder am Tag davor (Entwurf, „Was am 18. Geburtstag passiert“)", () => {
    const rules: Rule[] = [
      childTdRule,
      childPertussisRule,
      childPolioRule,
      childHepatitisBRule,
    ];
    const birthDate = "2030-03-31";
    const who = person(birthDate, { preterm: true });
    const birthday = addYears(birthDate, 18);
    // Ab 11 Jahren schließt bei Keuchhusten schon die 1. Dosis ab (S. 67).
    for (const [open, ...dates] of [
      [4, "2030-04-02", "2030-05-02", "2030-06-02"],
      [4, "2030-06-01", "2030-07-01", "2030-08-01"],
      [4, "2031-06-01", "2031-08-01", "2031-08-10"],
      [3, "2047-09-01", "2047-10-01", "2048-03-30"],
    ] as const) {
      const vaccinations = dates.map((date, i) =>
        hexa(
          date,
          i === 2 ? another(...rules.map((rule) => rule.id)) : undefined,
        ),
      );
      const at = recommendations(who, vaccinations, birthday);
      const results = rules.map((rule) => ({
        id: rule.id,
        ...run(rule, {
          person: who,
          vaccinations,
          today: addDays(birthday, -1),
        }),
      }));
      const next = results.filter((result) => result.dose);
      expect(next).toHaveLength(open);
      for (const { id, dueDate, dose, timing, reason, source } of next)
        expect(at(id)).toMatchObject({
          dueDate,
          dose,
          timing,
          reason,
          source,
        });
    }
  });
});

describe("„Noch eine Dosis nötig“ an einer früheren Dosis, ab 18: Sie zählt als gegeben (Epid Bull 4/2026, S. 40, S. 61)", () => {
  const who = person("2008-12-22");
  const today = "2026-12-22";
  const at = (...vaccinations: Vaccination[]) =>
    recommendations(who, vaccinations, today);
  const engerix = (date: ISODate, practice?: Answers) =>
    dose(date, "engerix-b", practice);
  const revaxis = (date: ISODate, practice?: Answers) =>
    dose(date, "revaxis", practice);

  it("Hepatitis B bleibt vollständig wie am Tag vor dem 18. Geburtstag", () => {
    const vaccinations = [
      engerix("2022-01-10"),
      engerix("2022-02-10", another("hepatitis_b")),
      engerix("2022-08-10"),
      engerix("2022-09-10"),
    ];
    for (const day of [addDays(today, -1), today])
      expect(
        recommendations(who, vaccinations, day)("hepatitis_b"),
      ).toMatchObject({ status: "protected", reason: { kind: "complete" } });
  });

  it("Td und Polio: Die verlangte Dosis ist die dritte und schließt ab", () => {
    const rec = at(
      revaxis("2022-01-10"),
      revaxis("2022-02-10", another("td", "polio")),
      revaxis("2022-08-10"),
    );
    expect(rec("td")).toMatchObject({
      status: "protected",
      dueDate: "2032-08-10",
      reason: { kind: "booster", lastDate: "2022-08-10" },
    });
    expect(rec("polio")).toMatchObject({
      status: "protected",
      dueDate: "2032-08-10",
      reason: { kind: "series", given: 3, total: 4 },
    });
  });

  it("Polio: Sie schließt nicht ab, die Dosis danach ist also keine Auffrischung", () => {
    expect(
      at(
        revaxis("2020-01-10"),
        revaxis("2020-02-10"),
        revaxis("2020-03-10", another("polio")),
        revaxis("2025-03-10"),
      )("polio"),
    ).toMatchObject({
      status: "protected",
      dueDate: "2035-03-10",
      reason: { kind: "polio_booster" },
    });
  });

  it.each([
    ["4 Wochen", "2010-04-10", "polio_booster"],
    ["einen Tag zu wenig", "2010-09-09", "polio_booster"],
    ["6 Monate", "2010-09-10", "complete"],
  ])(
    "Polio: Erst die Dosis mit dem langen Abstand schließt ab, davor gibt es keine Auffrischung: %s danach folgt die nächste",
    (_name, next, kind) => {
      const last = "2020-03-10";
      const result = at(
        revaxis("2010-02-10"),
        revaxis("2010-03-10", another("polio")),
        revaxis(next),
        revaxis(last),
      )("polio");
      expect(result?.reason.kind).toBe(kind);
      expect(result?.dueDate).toBe(kind === "complete" ? null : "2030-03-10");
    },
  );

  it.each([
    ["5 Monate danach", revaxis("2022-07-10"), "2032-07-10"],
    ["einen Tag weniger", revaxis("2022-07-09"), "2023-01-09"],
    [
      "nur mit dem Monat bekannt, kann passen",
      shot("2022-07-10", "revaxis", "month"),
      "2032-07-01",
    ],
    [
      "nur gegen Tetanus",
      { ...freeShot("2022-08-10", ["tetanus"]) },
      "2023-02-10",
    ],
  ])(
    "abgeschlossen ist die Serie nur mit dem langen Abstand und gegen beide Krankheiten: %s",
    (_name, last, dueDate) => {
      expect(
        at(
          revaxis("2022-01-10"),
          revaxis("2022-02-10", another("td")),
          last,
        )("td")?.dueDate,
      ).toBe(dueDate);
    },
  );

  it("Hepatitis A: Trägt auch die Dosis danach „Noch eine Dosis nötig“, zählt keine von beiden (S. 23)", () => {
    const vaqta = (date: ISODate, practice?: Answers) =>
      dose(date, "vaqta", practice);
    const answer = another("hepatitis_a");
    const rec = recommendations(
      person("2007-07-20", { job: { patients: true, bloodContact: true } }),
      [
        vaqta("2030-09-06"),
        vaqta("2031-01-06", answer),
        vaqta("2032-01-07", answer),
      ],
      "2032-12-22",
    )("hepatitis_a");
    expect(rec?.dose).toEqual({ number: 2, of: 2 });
  });

  it("Hepatitis A: „2018“ stand bei der Antwort schon da und ist nicht die verlangte Dosis (S. 23)", () => {
    const rec = at(
      shot("2018-01-01", "twinrix", "year"),
      dose("2018-05-08", "twinrix", another("hepatitis_a")),
    )("hepatitis_a");
    expect(rec?.dose).toEqual({ number: 2, of: 3 });
  });

  it("Hepatitis B: Folgt die nächste schon nach 4 Wochen, fehlt der lange Abstand weiter", () => {
    expect(
      at(
        engerix("2026-01-10"),
        engerix("2026-02-10"),
        engerix("2026-03-10", another("hepatitis_b")),
        engerix("2026-04-10"),
      )("hepatitis_b"),
    ).toMatchObject({
      dueDate: "2027-01-10",
      dose: { number: 4, of: 4 },
      reason: { kind: "rapid" },
    });
  });

  it("Hepatitis B: Eine nach der Antwort eingetragene Dosis „2024“ ist die verlangte, mit 17 wie mit 18 (S. 40)", () => {
    const year = (day: ISODate, practice?: Answers) => ({
      ...shot("2024-01-01", "engerix-b", "year"),
      createdAt: `${day}T10:00:00.000Z`,
      updatedAt: `${day}T10:00:00.000Z`,
      practice,
    });
    const pair = [
      year("2024-02-12", another("hepatitis_b")),
      year("2024-10-08"),
    ];
    for (const birthDate of ["2008-12-22", "2008-12-23"])
      for (const list of [pair, pair.toReversed()])
        expect(
          recommendations(
            person(birthDate),
            [engerix("2023-05-10"), engerix("2023-11-10"), ...list],
            today,
          )("hepatitis_b"),
        ).toMatchObject({ status: "protected", dose: null });
  });

  it.each([
    ["Hepatitis B", "hepatitis_b", "engerix-b"],
    ["Tetanus und Diphtherie", "td", "repevax"],
    ["Kinderlähmung", "polio", "repevax"],
  ] as const)(
    "%s: Eine nach der Antwort eingetragene Dosis „2024“ kam nach der beantworteten vom 12.02.2024, mit 17 wie mit 18 (S. 40)",
    (_name, id, productId) => {
      // „2024“ kann ab dem 12.07. gewesen sein, 5 Monate nach der beantworteten.
      // Dann sind es drei Dosen mit dem langen Abstand vor der letzten.
      const at = (date: ISODate, day: ISODate, practice?: Answers) => ({
        ...dose(date, productId, practice),
        createdAt: `${date}T10:00:00.000Z`,
        updatedAt: `${day}T10:00:00.000Z`,
      });
      const list = [
        at("2023-05-10", "2023-05-10"),
        at("2024-02-12", "2024-02-13", another(id)),
        {
          ...at("2024-01-01", "2024-11-08"),
          datePrecision: "year" as const,
          createdAt: "2024-11-08T10:00:00.000Z",
        },
      ];
      for (const birthDate of ["2008-12-22", "2008-12-23"])
        expect(
          recommendations(person(birthDate), list, today)(id),
        ).toMatchObject({ status: "protected", dose: null });
    },
  );

  it("Tetanus und Diphtherie: Fragt die später eingetragene „2024“ bei Kinderlähmung nach, bleibt sie hier die verlangte (S. 40)", () => {
    // Die Antwort zu Tetanus kam vor dem Eintrag der zweiten „2024“. Mit ihr sind
    // es vier Dosen, die Auffrischung ist 10 Jahre nach „2024“ dran (S. 68).
    const year = (
      enteredOn: ISODate,
      answeredOn: ISODate,
      id: "td" | "polio",
    ) => ({
      ...shot("2024-01-01", "repevax", "year"),
      createdAt: `${enteredOn}T10:00:00.000Z`,
      updatedAt: `${answeredOn}T10:00:00.000Z`,
      practice: another(id),
    });
    const pair = [
      year("2025-01-10", "2026-01-02", "td"),
      year("2026-05-01", "2026-05-01", "polio"),
    ];
    for (const list of [pair, pair.toReversed()])
      expect(
        recommendations(
          person("2008-12-22"),
          [
            dose("2023-01-10", "repevax"),
            dose("2023-03-10", "repevax"),
            ...list,
          ],
          today,
        )("td"),
      ).toMatchObject({
        status: "protected",
        dueDate: "2034-01-01",
        dose: null,
      });
  });

  it("Polio: Eine nach der Antwort eingetragene Dosis „2010“ kam danach und schließt zu früh nicht ab, die Auffrischung fehlt mit 17 wie mit 18 (S. 40)", () => {
    const polio = (date: ISODate, day: ISODate, practice?: Answers) => ({
      ...dose(date, "repevax", practice),
      createdAt: `${day}T10:00:00.000Z`,
      updatedAt: `${day}T10:00:00.000Z`,
    });
    // Bis zum 03.05.2010 eingetragen, also keine 5 Monate nach dem 13.01.
    const list = [
      polio("2009-05-18", "2009-05-18"),
      polio("2009-10-25", "2009-10-25"),
      polio("2010-01-13", "2010-01-18", another("polio")),
      { ...polio("2010-01-01", "2010-05-03"), datePrecision: "year" as const },
      polio("2016-05-14", "2016-05-14"),
    ];
    for (const birthDate of ["2008-12-22", "2008-12-23"])
      expect(
        recommendations(person(birthDate), list, today)("polio"),
      ).toMatchObject({ status: expect.stringMatching(/overdue|due/) });
  });

  it("Polio: „Keine weitere Dosis nötig“ an einer Dosis „2014“ schließt ab, auch wenn ihr Datum sie an die 2. Stelle setzt, mit 17 wie mit 18 (Entwurf, „Unklare Fälle“)", () => {
    const polio = (date: ISODate, day: ISODate, practice?: Answers) => ({
      ...dose(date, "repevax", practice),
      createdAt: `${day}T10:00:00.000Z`,
      updatedAt: `${day}T10:00:00.000Z`,
    });
    // „2014“ kam nach dem 02.03. und schloss ab, 2019 war die Auffrischung.
    const at = (precision: DatePrecision) => {
      const list = [
        polio("2013-08-31", "2013-08-31"),
        polio("2014-02-02", "2014-02-02"),
        polio("2014-03-02", "2014-03-02", another("polio")),
        {
          ...polio("2014-01-01", "2014-05-05", { polio: "complete" }),
          datePrecision: precision,
        },
        polio("2019-05-08", "2019-05-08"),
      ];
      return ["2008-12-22", "2008-12-23"].map((birthDate) =>
        recommendations(person(birthDate), list, today)("polio"),
      );
    };
    for (const rec of at("year"))
      expect(rec).toMatchObject({ status: "protected", dueDate: null });
    // Genau am 1. Januar war sie die 2. Dosis, danach fragt die App nicht.
    expect(at("day")[0]).toMatchObject({ dueDate: "2029-05-08" });
  });

  it("Polio: Kannte die Praxis beide Dosen „2014“, schließt keine davon die Serie ab, die Auffrischung fehlt mit 17 wie mit 18 (S. 40)", () => {
    const polio = (
      date: ISODate,
      precision: "day" | "month" | "year",
      practice?: Answers,
    ) => ({ ...shot(date, "repevax", precision), practice });
    const early = [polio("2013-09-01", "month"), polio("2014-03-01", "month")];
    const pair = [
      polio("2014-01-01", "year", another("polio")),
      polio("2014-01-01", "year"),
    ];
    // Erst die Dosis von 2020 schließt ab: Auffrischung mit 17 nach 5 Jahren,
    // mit 18 nach 10.
    const last = polio("2020-12-16", "day");
    for (const [birthDate, dueDate] of [
      ["2008-12-23", "2025-12-16"],
      ["2008-12-22", "2030-12-16"],
    ] as const)
      expect(
        recommendations(
          person(birthDate),
          [...early, ...pair, last],
          today,
        )("polio"),
      ).toMatchObject({ dueDate, dose: null });
  });

  describe("„2024“ und der 1. Januar 2024: „2024“ kam danach, mit 17 wie mit 18, gleich in welcher Folge beide in der Liste stehen (S. 40)", () => {
    const early = [revaxis("2023-10-10"), revaxis("2023-11-10")];
    const newYear = (practice?: Answers) => revaxis("2024-01-01", practice);
    const year = (practice?: Answers) => ({
      ...shot("2024-01-01", "revaxis", "year"),
      practice,
    });
    const td = (...pair: Vaccination[]) =>
      ["2008-12-22", "2008-12-23"].flatMap((birthDate) =>
        [pair, pair.toReversed()].map((list) =>
          recommendations(person(birthDate), [...early, ...list], today)("td"),
        ),
      );

    it("steht die Antwort an „2024“, fehlt noch die Dosis danach", () => {
      // 4 Wochen und 6 Monate nach Neujahr
      for (const rec of td(newYear(), year(another("td"))))
        expect(rec).toMatchObject(nextDose("2024-07-29", 5));
    });

    it("steht sie am 1. Januar, kann „2024“ die verlangte Dosis gewesen sein", () => {
      for (const rec of td(newYear(another("td")), year()))
        expect(rec).toMatchObject({ status: "protected", dose: null });
    });
  });
});

describe("zwei Einträge „2020“ mit verschiedenen Antworten: „Noch eine Dosis nötig“ gilt für die spätere, gleich in welcher Folge sie in der Liste stehen (S. 13, S. 40)", () => {
  const year = (productId: string, practice?: Answers): Vaccination => ({
    ...shot("2020-01-01", productId, "year"),
    ...(practice && { practice }),
  });

  /** Mit 18 und am Tag davor, in beiden Folgen der Liste. */
  const results = (
    id: RecommendationId,
    productId: string,
    other?: PracticeAnswer,
  ) => {
    const pair = [
      year(productId, other && { [id]: other }),
      year(productId, another(id)),
    ];
    return ["2008-12-22", "2008-12-23"].map((birthDate) =>
      [pair, pair.toReversed()].map((list) =>
        recommendations(person(birthDate), list, "2026-12-22")(id),
      ),
    );
  };

  it.each<[string, RecommendationId, string, PracticeAnswer | undefined]>([
    ["Td", "td", "revaxis", "complete"],
    ["Td, eine ohne Antwort", "td", "revaxis", undefined],
    ["Polio", "polio", "revaxis", "complete"],
    ["Hepatitis B", "hepatitis_b", "engerix-b", "complete"],
    ["Hepatitis B, eine ohne Antwort", "hepatitis_b", "engerix-b", undefined],
    ["HPV", "hpv", "gardasil-9", "complete"],
    ["HPV, eine ohne Antwort", "hpv", "gardasil-9", undefined],
  ])("%s", (_name, id, productId, other) => {
    for (const [listed, reversed] of results(id, productId, other))
      expect(listed).toEqual(reversed);
  });

  it("ohne Antwort an der früheren fehlt noch eine Dosis, mit 17 wie mit 18", () => {
    for (const rec of results("hpv", "gardasil-9").flat())
      expect(rec?.dose).toEqual({ number: 3, of: 3 });
  });

  it("„Keine weitere Dosis nötig“ an der früheren schließt die Serie ab, mit 17 wie mit 18", () => {
    for (const rec of results("hepatitis_b", "engerix-b", "complete").flat())
      expect(rec).toMatchObject({ status: "protected", dose: null });
  });
});

describe("Keuchhusten und Td, wenn nur eine von beiden „Noch eine Dosis nötig“ trägt", () => {
  it("nur Td: Keuchhusten kommt mit der nächsten Td-Impfung (Epid Bull 4/2026, S. 16)", () => {
    const at = recommendations(
      person("2008-12-22"),
      [
        hexa("2009-02-22"),
        hexa("2009-03-22"),
        dose("2024-01-10", "revaxis"),
        dose("2026-09-10", "revaxis", another("td", "polio")),
      ],
      "2026-12-22",
    );
    expect(at("td")).toMatchObject({ status: "soon", dueDate: "2027-03-10" });
    expect(at("pertussis")).toMatchObject({
      status: "soon",
      dueDate: "2027-03-10",
      dose: null,
      reason: { kind: "with_td" },
    });
  });

  it("nur Keuchhusten: 6 Monate nach dieser Dosis, Td bleibt (Epid Bull 4/2026, S. 40, S. 68)", () => {
    const at = recommendations(
      person("2008-12-23"),
      [
        dose("2018-10-01", "boostrix-polio"),
        dose("2018-11-01", "boostrix-polio"),
        dose("2019-01-01", "boostrix-polio", another("pertussis")),
      ],
      "2026-12-23",
    );
    expect(at("pertussis")).toMatchObject({
      status: "due",
      ...nextDose("2019-07-01", 4),
    });
    expect(at("td")).toMatchObject({
      status: "protected",
      dueDate: "2029-01-01",
      reason: { kind: "booster", lastDate: "2019-01-01" },
    });
  });

  it("nach einer weiteren Dosis nennen beide denselben Termin (Epid Bull 4/2026, S. 16)", () => {
    const at = recommendations(
      person("2008-12-23"),
      [
        dose("2018-10-01", "boostrix"),
        dose("2018-11-01", "boostrix", another("pertussis")),
        dose("2019-06-01", "boostrix"),
      ],
      "2026-12-23",
    );
    // Für Td zählen drei Dosen, auch die mit der Antwort zu Keuchhusten.
    expect(at("td")?.dueDate).toBe("2029-06-01");
    expect(at("pertussis")).toMatchObject({
      status: "future",
      dueDate: "2029-06-01",
      reason: { kind: "with_td" },
    });
  });

  it("auch wenn die Antwort zu Td an einer früheren Dosis steht (Epid Bull 4/2026, S. 16)", () => {
    const at = recommendations(
      person("2008-12-23"),
      [
        dose("2018-10-01", "boostrix"),
        dose("2018-11-01", "boostrix", another("td")),
        dose("2019-06-01", "boostrix"),
      ],
      "2026-12-23",
    );
    // Für Td zählen drei Dosen: Die dritte ist die, die die Praxis verlangt hat.
    for (const id of ["td", "pertussis"] as const)
      expect(at(id)?.dueDate).toBe("2029-06-01");
  });

  it("hatte schon eine frühere Dosis den Schutz abgeschlossen, zählt die mit der Antwort nicht (Epid Bull 4/2026, S. 17, S. 67)", () => {
    const at = recommendations(
      person("2008-12-23", { job: { patients: true } }),
      [
        dose("2020-12-23", "boostrix"),
        dose("2021-06-01", "boostrix", another("pertussis")),
      ],
      "2026-12-23",
    );
    expect(at("pertussis")).toMatchObject({
      status: "protected",
      dueDate: "2030-12-23",
      dose: null,
    });
  });

  it("bei Arbeit mit Patienten geht die Antwort den 10 Jahren vor (Epid Bull 4/2026, S. 17, S. 40)", () => {
    const at = recommendations(
      person("2008-12-23", { job: { patients: true } }),
      [
        dose("2018-10-01", "boostrix"),
        dose("2018-11-01", "boostrix"),
        dose("2019-01-01", "boostrix", another("pertussis")),
      ],
      "2026-12-23",
    );
    expect(at("pertussis")).toMatchObject(nextDose("2019-07-01", 4));
  });
});

describe("„Noch eine Dosis nötig“ an einer Dosis gegen nur eine der beiden Krankheiten", () => {
  const who = person("2030-01-10");
  const dayBefore = "2048-01-09";
  const birthday = "2048-01-10";
  // Drei Dosen in 2 Monaten: Für sich allein ist die Serie unklar.
  const close = () => [
    hexa("2047-07-01"),
    hexa("2047-08-01"),
    hexa("2047-09-01"),
  ];
  const free = (
    date: ISODate,
    disease: "tetanus" | "diphtheria",
    practice?: Answers,
  ): Vaccination => ({
    ...freeShot(date, [disease]),
    ...(practice && { practice }),
  });

  it.each(["tetanus", "diphtheria"] as const)(
    "gegen %s, die andere ist für sich unklar: Mit 18 fehlt die Dosis 6 Monate nach der beantworteten (Epid Bull 4/2026, S. 40)",
    (disease) => {
      const vaccinations = [
        ...close(),
        free("2047-10-01", disease, another("td")),
      ];
      expect(recommendations(who, vaccinations, dayBefore)("td")).toMatchObject(
        { status: "discuss", reason: { topic: "unclear" } },
      );
      const at = recommendations(who, vaccinations, birthday);
      expect(at("td")).toMatchObject({
        status: "soon",
        ...nextDose("2048-04-01", 5),
      });
      expect(at("pertussis")).toMatchObject({
        status: "soon",
        dueDate: "2048-04-01",
        reason: { kind: "with_td" },
      });
    },
  );

  it("nach der verlangten Dosis folgt die Auffrischung (Epid Bull 4/2026, S. 68)", () => {
    const at = recommendations(
      who,
      [
        ...close(),
        free("2047-10-01", "tetanus", another("td")),
        dose("2048-04-01", "revaxis"),
      ],
      "2048-04-01",
    );
    for (const id of ["td", "pertussis"] as const)
      expect(at(id)?.dueDate).toBe("2058-04-01");
  });

  it("fehlt gegen Diphtherie mehr als gegen Tetanus, bleibt es bei ihrem Termin (Epid Bull 4/2026, S. 16)", () => {
    const vaccinations = [
      hexa("2047-07-01"),
      hexa("2047-08-01"),
      free("2047-09-01", "tetanus"),
      free("2047-10-01", "tetanus", another("td")),
    ];
    const before = recommendations(who, vaccinations, dayBefore)("td");
    expect(before).toMatchObject({
      dueDate: "2048-02-01",
      dose: { number: 3, of: 3 },
    });
    expect(recommendations(who, vaccinations, birthday)("td")).toMatchObject({
      dueDate: "2048-02-01",
      dose: { number: 3, of: 3 },
    });
  });

  it("hatte schon eine frühere Dosis gegen Tetanus abgeschlossen, fehlt keine (Epid Bull 4/2026, S. 18)", () => {
    const at = recommendations(
      who,
      [
        free("2046-01-01", "tetanus"),
        free("2046-02-01", "tetanus"),
        ...close(),
        free("2047-10-01", "tetanus", another("td")),
      ],
      birthday,
    );
    expect(at("td")).toMatchObject({
      status: "protected",
      dueDate: "2057-09-01",
    });
  });
});

describe("Antwort bei ungenauem Datum (Entwurf, „Unklare Fälle“)", () => {
  // Am 20.05.2028 eingetragen: Drei Dosen „2028“ passen bis dahin, der lange
  // Abstand vor der letzten nicht. Bis Dezember passt auch er.
  const today = "2028-12-01";
  const later = "2028-12-01T10:00:00.000Z";
  const parts = ["td", "pertussis", "polio", "hepatitis_b"] as const;
  const entries = [1, 2, 3].map((i) => ({
    ...shot("2028-01-01", "infanrix-hexa", "year"),
    id: `v${i}`,
    createdAt: "2028-05-20T10:00:00.000Z",
    updatedAt: "2028-05-20T10:00:00.000Z",
  }));
  const results = (vaccinations: Vaccination[]) => {
    const rec = recommendations(person("2027-01-14"), vaccinations, today);
    return parts.map((id) => rec(id));
  };
  const unclear = parts.map((id) => ({
    id,
    status: "discuss",
    reason: { topic: "unclear" },
  }));
  const answer = (
    vaccinations: Vaccination[],
    value: PracticeAnswer | null,
  ) => {
    const targets = results(entries).flatMap((rec) =>
      rec?.reason.kind === "discuss" &&
      rec.reason.topic === "unclear" &&
      rec.reason.answerFor !== null
        ? [
            {
              recommendationId: rec.id,
              vaccinationId: rec.reason.answerFor,
              diseases: rec.diseases,
            },
          ]
        : [],
    );
    const changed = withAnswer(vaccinations, targets, value, later);
    expect(changed).toHaveLength(1);
    return vaccinations.map((v) => changed.find((c) => c.id === v.id) ?? v);
  };

  it("zurückgenommen ist es wieder unklar, nicht geschützt", () => {
    expect(results(entries)).toMatchObject(unclear);
    const asked = answer(entries, "another");
    expect(results(asked)).toMatchObject(
      parts.map((id) => ({ id, status: "overdue" })),
    );
    expect(results(answer(asked, null))).toEqual(results(entries));
  });

  describe("später auf „2028“ berichtigt: Weiteres Speichern verschiebt die Grenze nicht (Epid Bull 4/2026, S. 40)", () => {
    // Zuerst am 01.12.2027 gespeichert, am 19.03.2028 auf „2028“ geändert: Bis
    // dahin lag die Dosis nie 6 Monate nach der vorigen.
    const ids = ["td", "pertussis", "polio"] as const;
    const kid = person("2020-01-14");
    const [first, second] = ["2027-09-14", "2027-11-20"].map((date) =>
      shot(date, "boostrix-polio"),
    );
    const typed: Vaccination = {
      ...shot("2027-01-01", "boostrix-polio", "year"),
      createdAt: "2027-12-01T10:00:00.000Z",
      updatedAt: "2027-12-01T10:00:00.000Z",
    };
    const change = (
      old: Vaccination,
      next: Partial<Vaccination>,
      now: string,
    ) => keepCreatedAt(old, { ...old, ...next, updatedAt: now });
    const corrected = {
      date: "2028-01-01",
      updatedAt: "2028-03-19T10:00:00.000Z",
    };
    const status = (last: Vaccination) => {
      const rec = recommendations(kid, [first, second, last], today);
      return ids.map((id) => rec(id)?.status);
    };
    const allUnclear = ["discuss", "discuss", "discuss"];

    describe.each([
      ["vor 1.4 berichtigt", { ...typed, ...corrected }],
      ["jetzt berichtigt", change(typed, corrected, corrected.updatedAt)],
    ])("%s", (_name, last) => {
      const answerTd = (v: Vaccination, value: PracticeAnswer | null) =>
        withAnswer(
          [first, second, v],
          [
            {
              recommendationId: "td",
              vaccinationId: v.id,
              diseases: ["tetanus", "diphtheria"],
            },
          ],
          value,
          later,
        )[0];

      it("vorher ist alles unklar", () => {
        expect(status(last)).toEqual(allUnclear);
      });

      it("eine Notiz ändert nichts", () => {
        expect(status(change(last, { note: "links" }, later))).toEqual(
          allUnclear,
        );
      });

      it("eine Antwort nur bei Tetanus und Diphtherie lässt die anderen unklar", () => {
        const [td, ...others] = status(answerTd(last, "another"));
        expect(td).not.toBe("discuss");
        expect(td).not.toBe("protected");
        expect(others).toEqual(["discuss", "discuss"]);
      });

      it("zurückgenommen ist wieder alles unklar", () => {
        expect(status(answerTd(answerTd(last, "another"), null))).toEqual(
          allUnclear,
        );
      });
    });
  });

  it("eine geänderte Charge ändert nichts", () => {
    const edited = entries.map((v, i) =>
      i === 2 ? { ...v, batch: "AB12", updatedAt: later } : v,
    );
    expect(results(edited)).toEqual(results(entries));
  });
});
