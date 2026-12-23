import { describe, expect, it } from "vitest";
import { person, shot } from "@/test/rules";
import { T } from "@/texts";
import { evaluate } from "./evaluate";
import { RULEBOOK } from "./rulebook";

describe("RULEBOOK", () => {
  it("jede Empfehlungs-ID kommt je Liste genau einmal vor, jede Regel hat eine Fundstelle mit URL", () => {
    expect(RULEBOOK.rules.map((r) => r.id)).toEqual([
      "td",
      "pertussis",
      "polio",
      "mmr",
      "varicella",
      "hepatitis_b",
      "hepatitis_a",
      "influenza",
      "covid19",
      "pneumococcal",
      "zoster",
      "rsv",
      "tbe",
      "meningococcal_acwy",
      "hpv",
    ]);
    expect(RULEBOOK.childRules.map((r) => r.id)).toEqual([
      "td",
      "pertussis",
      "polio",
      "hib",
      "hepatitis_b",
      "pneumococcal",
      "meningococcal_b",
      "rotavirus",
      "rsv_antibody",
      "mmr",
      "varicella",
      "meningococcal_acwy",
      "hpv",
      "influenza",
      "covid19",
      "hepatitis_a",
      "tbe",
    ]);
    for (const rule of [...RULEBOOK.rules, ...RULEBOOK.childRules]) {
      expect(rule.source.url).toMatch(/^https:\/\//);
      expect(rule.source.edition).not.toBe("");
    }
  });

  it("nennt die Quellen beider Listen mit Adresse", () => {
    expect(RULEBOOK.sources.map((s) => s.label)).toEqual([
      "STIKO-Empfehlungen 2026, Epid. Bull. 4/2026",
      "COVID-19-Beschluss, Epid. Bull. 28/2026",
      "Herpes-zoster-Beschluss, Epid. Bull. 45/2025",
      "Fachinformation FSME-IMMUN 0,5 ml Erwachsene",
      "Fachinformation Encepur Erwachsene",
      "Reiseimpfempfehlungen STIKO/DTG 2026, Epid. Bull. 27/2026",
      "RSV-Beschluss, Epid. Bull. 37/2026",
      "Fachinformation Gardasil 9",
      "Fachinformation FSME-IMMUN 0,25 ml Junior",
      "Fachinformation Encepur Kinder",
    ]);
    const urls = RULEBOOK.sources.map((s) => s.url);
    expect(new Set(urls).size).toBe(urls.length);
    for (const url of urls) expect(url).toMatch(/^https:\/\//);
    for (const rule of [...RULEBOOK.rules, ...RULEBOOK.childRules])
      expect(urls).toContain(rule.source.url);
  });

  it("„Gilt seit“ nennt die Ausgabe, auf der die geänderte Regel beruht", () => {
    expect(RULEBOOK.version).toBe("2026-12-22.1");
    expect(RULEBOOK.changes).toEqual([
      {
        version: "2026-11-27.2",
        ids: ["hepatitis_a"],
        validSince: "2026-07-02",
        audience: "adult",
        text: expect.stringMatching(/./),
      },
      {
        version: "2026-11-27.2",
        ids: ["hepatitis_b"],
        validSince: "2026-01-22",
        audience: "adult",
        text: expect.stringMatching(/./),
      },
      {
        version: "2026-12-22.1",
        ids: ["meningococcal_acwy"],
        validSince: "2026-01-22",
        audience: "adult",
        text: "Die STIKO empfiehlt die Impfung gegen Meningokokken ACWY bis zum 25. Geburtstag, wenn sie in der Jugend versäumt wurde.",
      },
      {
        version: "2026-12-22.1",
        ids: ["hpv"],
        validSince: "2026-01-22",
        audience: "adult",
        text: "ImpfPass erinnert an fehlende Dosen einer HPV-Serie, die vor dem 18. Geburtstag begonnen wurde.",
      },
      {
        version: "2026-12-22.1",
        ids: ["polio"],
        validSince: "2026-01-22",
        audience: "adult",
        text: "ImpfPass erkennt jetzt, wenn nach der Grundimmunisierung gegen Kinderlähmung die Auffrischung fehlt.",
      },
    ]);
  });

  it("jede Empfehlung beider Listen hat einen Namen (Entwurf, „Namen“)", () => {
    for (const { id } of [...RULEBOOK.rules, ...RULEBOOK.childRules])
      expect(T.rec.names).toHaveProperty(id);
    expect(T.rec.names).toMatchObject({
      hib: "Hib",
      rotavirus: "Rotaviren",
      meningococcal_b: "Meningokokken B",
      meningococcal_acwy: "Meningokokken ACWY",
      hpv: "HPV",
      rsv_antibody: "RSV-Schutz (Antikörper)",
    });
  });

  it("den Satz „früher bei Erkrankungen“ tragen nur Regeln mit Altersgrenze", () => {
    expect(
      RULEBOOK.rules.filter((r) => r.discussEarlier).map((r) => r.id),
    ).toEqual(["influenza", "covid19", "pneumococcal", "zoster", "rsv"]);
    // Nur Kindern unter 12 nennt die Seite, für wen die Impfung früher kommt.
    expect(
      RULEBOOK.childRules
        .filter((r) => r.discussEarlierUntil !== undefined)
        .map((r) => [r.id, r.discussEarlierUntil]),
    ).toEqual([["meningococcal_acwy", 12]]);
  });

  it("Version hat die Form YYYY-MM-DD.N", () => {
    expect(RULEBOOK.version).toMatch(/^\d{4}-\d{2}-\d{2}\.\d+$/);
    expect(RULEBOOK.edition).toBe(
      "Epid. Bull. 4/2026, geprüft bis Epid. Bull. 50/2026",
    );
  });

  it("eine Beispielperson ergibt eine plausible Gesamtauswertung", () => {
    const p = person("1960-05-10", { fsme: "yes" });
    const vs = [
      shot("1990-01-01", "td-pur", "year"),
      shot("2000-01-01", "td-pur", "year"),
      shot("2014-03-01", "td-pur"),
      shot("2026-10-01", "shingrix"),
    ];
    const recs = evaluate(p, vs, [], "2026-11-27", RULEBOOK, {
      leadMonths: 6,
      seasonDay: "09-01",
    });
    const status = Object.fromEntries(recs.map((r) => [r.id, r.status]));
    expect(recs).toHaveLength(15);
    expect(status).toMatchObject({
      td: "overdue",
      pertussis: "due",
      zoster: "soon",
      influenza: "due",
      covid19: "future",
      rsv: "future",
      mmr: "not_applicable",
      tbe: "due",
      hepatitis_a: "not_applicable",
      meningococcal_acwy: "not_applicable",
      hpv: "not_applicable",
    });
  });
});

it("„Möchte ich nicht“ blendet eine angefangene Hepatitis-A-Serie aus", () => {
  const p = person("1985-05-05");
  const recs = evaluate(
    p,
    [shot("2026-03-27", "havrix")],
    [
      {
        personId: p.id,
        recommendationId: "hepatitis_a",
        kind: "declined",
        at: "2026-11-27T10:00:00.000Z",
      },
    ],
    "2026-11-27",
    RULEBOOK,
    { leadMonths: 6, seasonDay: "09-01" },
  );
  expect(recs.find((r) => r.id === "hepatitis_a")?.status).toBe("declined");
});

const ruleSources = import.meta.glob<string>(
  ["./recommendations/*.ts", "./child/*.ts", "!./**/*.test.ts"],
  { query: "?raw", import: "default", eager: true },
);

it("Fundstellen schreiben die STIKO-Kategorie aus („Kategorie S“ statt nur „S“)", () => {
  // Sonst liest sich die Anzeige als „RSV, S, S. 18“.
  const bare = /"[^"]*, [SBI]"/g;
  const offenders = Object.entries(ruleSources).flatMap(([file, code]) =>
    (code.match(bare) ?? []).map((m) => `${file}: ${m}`),
  );
  expect(Object.keys(ruleSources).length).toBeGreaterThan(10);
  expect(offenders).toEqual([]);
});
