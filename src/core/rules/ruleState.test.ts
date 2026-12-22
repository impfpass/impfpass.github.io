import { describe, expect, it } from "vitest";
import { person, shot } from "@/test/rules";
import type { Change, Recommendation, Rulebook } from "./types";
import { ruleStateSchema } from "../formats/schemas";
import type { Notice, Person, RuleState, Vaccination } from "../model";
import { evaluate } from "./evaluate";
import { RULEBOOK } from "./rulebook";
import { compareSnapshots, nextRuleState, snapshotOf } from "./ruleState";

function rec(id: string, over: Partial<Recommendation> = {}): Recommendation {
  return {
    id: id as Recommendation["id"],
    diseases: [],
    status: "due",
    dueDate: "2027-01-01",
    latestDate: null,
    dose: null,
    timing: "normal",
    reason: { kind: "none" },
    source: {
      edition: "",
      date: "2026-01-01",
      section: "",
      page: null,
      url: "",
    },
    ...over,
  };
}

function book(version: string, changes: Rulebook["changes"] = []): Rulebook {
  return {
    version,
    edition: "",
    sources: [],
    changes,
    rules: [],
    childRules: [],
  };
}

const v1 = book("2026-12-01.1");
const v2 = book("2027-01-15.1", [
  {
    version: "2027-01-15.1",
    ids: ["c"],
    validSince: "2027-01-15",
    text: "Die STIKO empfiehlt …",
  },
]);
const recsV1 = [rec("b"), rec("a")];
const recsV2 = [rec("a"), rec("b"), rec("c")];
const stateV1: RuleState = nextRuleState(null, "p1", recsV1, v1);

const kinds = (s: RuleState) =>
  s.notices.map((n) => [n.kind, n.recommendationId]);

describe("Neu-Erkennung", () => {
  it("erste Auswertung legt den Stand ohne Hinweise an", () => {
    const s = nextRuleState(null, "p1", recsV1, v1);
    expect(s).toMatchObject({ seenVersion: "2026-12-01.1", notices: [] });
    expect(s.snapshot.map((e) => e.id)).toEqual(["a", "b"]);
  });

  it("neu zutreffend ergibt „Neu“ mit Text und Datum aus der Änderungsliste", () => {
    const s = nextRuleState(stateV1, "p1", recsV2, v2);
    expect(s.notices).toEqual([
      {
        kind: "new",
        recommendationId: "c",
        text: "Die STIKO empfiehlt …",
        validSince: "2027-01-15",
      },
    ]);
    expect(s.seenVersion).toBe("2027-01-15.1");
  });

  it("anderes Fälligkeitsdatum oder andere Dosis ergibt „Geändert“", () => {
    const withDate = [rec("a", { dueDate: "2027-06-01" }), rec("b")];
    expect(kinds(nextRuleState(stateV1, "p1", withDate, v2))).toEqual([
      ["changed", "a"],
    ]);
    const withDose = [rec("a", { dose: { number: 2, of: 3 } }), rec("b")];
    expect(kinds(nextRuleState(stateV1, "p1", withDose, v2))).toEqual([
      ["changed", "a"],
    ]);
  });

  it("weggefallene Empfehlung ergibt „Entfällt“", () => {
    const s = nextRuleState(stateV1, "p1", [rec("a")], v2);
    expect(kinds(s)).toEqual([["dropped", "b"]]);
  });

  it("ohne Eintrag in der Änderungsliste ist der Text null", () => {
    const s = nextRuleState(stateV1, "p1", recsV2, book("2027-01-15.1"));
    expect(s.notices).toEqual([
      { kind: "new", recommendationId: "c", text: null, validSince: null },
    ]);
  });

  it("nimmt den jüngsten passenden Eintrag und ignoriert bereits gesehene", () => {
    const rb = book("2027-03-01.1", [
      {
        version: "2026-12-01.1",
        ids: ["c"],
        validSince: "2026-12-01",
        text: "alt",
      },
      {
        version: "2027-03-01.1",
        ids: ["c"],
        validSince: "2027-03-01",
        text: "neu",
      },
      {
        version: "2027-01-15.1",
        ids: ["c"],
        validSince: "2027-01-15",
        text: "mittel",
      },
    ]);
    const s = nextRuleState(stateV1, "p1", recsV2, rb);
    expect(s.notices[0]).toMatchObject({
      text: "neu",
      validSince: "2027-03-01",
    });
  });

  it("Saison-Impfung: neues Datum ist keine Änderung", () => {
    const before = nextRuleState(
      null,
      "p1",
      [rec("a", { timing: "season", dueDate: "2026-09-01" })],
      v1,
    );
    const s = nextRuleState(
      before,
      "p1",
      [rec("a", { timing: "season", dueDate: "2027-09-01" })],
      v2,
    );
    expect(s.notices).toEqual([]);
  });

  it("Älterwerden ist kein „Neu“: anderer Status bei gleicher Version", () => {
    const before = nextRuleState(
      null,
      "p1",
      [rec("a", { status: "future" })],
      v1,
    );
    const s = nextRuleState(before, "p1", [rec("a", { status: "due" })], v1);
    expect(s.notices).toEqual([]);
  });

  it("leerer Schnappschuss (etwa unter 18) ergibt mit neuerem Regelwerk keine Hinweise", () => {
    const empty = nextRuleState(null, "p1", [], v1);
    expect(empty.snapshot).toEqual([]);
    const s = nextRuleState(empty, "p1", recsV2, v2);
    expect(s.notices).toEqual([]);
    expect(s.seenVersion).toBe("2027-01-15.1");
    expect(s.snapshot.map((e) => e.id)).toEqual(["a", "b", "c"]);
  });

  it("abgelehnte Empfehlungen stehen nicht im Schnappschuss", () => {
    const snap = snapshotOf([
      rec("a", { status: "declined" }),
      rec("b", { status: "not_needed" }),
      rec("c", { status: "not_applicable" }),
      rec("d", { status: "discuss", dose: { number: 2, of: 3 } }),
    ]);
    expect(snap).toEqual([
      { id: "d", dueDate: "2027-01-01", dose: 2, season: false },
    ]);
  });

  it("gleiche Version: Schnappschuss neu, alte Hinweise bleiben", () => {
    const withNotice = nextRuleState(stateV1, "p1", recsV2, v2);
    const s = nextRuleState(
      withNotice,
      "p1",
      [rec("a", { dueDate: "2028-01-01" }), rec("b"), rec("c")],
      v2,
    );
    expect(s.notices).toEqual(withNotice.notices);
    expect(s.seenVersion).toBe("2027-01-15.1");
    expect(s.snapshot.find((e) => e.id === "a")?.dueDate).toBe("2028-01-01");
  });

  it("älteres Regelwerk behält die größere seenVersion", () => {
    const withNotice = nextRuleState(stateV1, "p1", recsV2, v2);
    const s = nextRuleState(withNotice, "p1", recsV1, v1);
    expect(s.seenVersion).toBe("2027-01-15.1");
  });

  it("ein neuerer Hinweis ersetzt den älteren zur selben Empfehlung", () => {
    const first = nextRuleState(stateV1, "p1", recsV2, v2);
    const rb3 = book("2027-03-01.1", [
      {
        version: "2027-03-01.1",
        ids: ["c"],
        validSince: "2027-03-01",
        text: "c neu",
      },
    ]);
    const s = nextRuleState(
      first,
      "p1",
      [rec("a"), rec("b"), rec("c", { dueDate: "2028-01-01" })],
      rb3,
    );
    expect(s.notices).toEqual([
      {
        kind: "changed",
        recommendationId: "c",
        text: "c neu",
        validSince: "2027-03-01",
      },
    ]);
  });
});

describe("Hinweise bei Kindern und beim Wechsel mit 18 (Entwurf, „Hinweise auf neue Regeln“)", () => {
  const unread: Notice = {
    kind: "changed",
    recommendationId: "a",
    text: "ungelesen",
    validSince: null,
  };
  const childV1 = nextRuleState(null, "p1", recsV1, v1, true);
  const adultV1 = nextRuleState(null, "p1", recsV1, v1, false);

  it("Kind: nur eingetragene Regeländerungen ergeben Hinweise", () => {
    expect(childV1.child).toBe(true);
    // „a“ entfällt, „b“ hat einen anderen Termin, „c“ ist neu und eingetragen.
    const recs = [rec("b", { dueDate: "2028-01-01" }), rec("c")];
    const s = nextRuleState(childV1, "p1", recs, v2, true);
    expect(s.notices).toEqual([
      {
        kind: "new",
        recommendationId: "c",
        text: "Die STIKO empfiehlt …",
        validSince: "2027-01-15",
      },
    ]);
    expect(s).toMatchObject({ seenVersion: "2027-01-15.1", child: true });
    expect(kinds(nextRuleState(adultV1, "p1", recs, v2, false))).toEqual([
      ["dropped", "a"],
      ["changed", "b"],
      ["new", "c"],
    ]);
  });

  it("Kind: ein schon gesehener Eintrag ergibt keinen Hinweis", () => {
    const seen = nextRuleState(null, "p1", recsV1, v2, true);
    const v3 = book("2027-03-01.1", v2.changes);
    const s = nextRuleState(seen, "p1", recsV2, v3, true);
    expect(s.notices).toEqual([]);
    expect(s.seenVersion).toBe("2027-03-01.1");
  });

  it("Kind mit leerem Schnappschuss nach dem Update: keine Hinweise", () => {
    // So stand ein Kinderprofil bis Version 1.3 da, ohne „child“.
    const before: RuleState = {
      personId: "p1",
      seenVersion: "2026-12-01.1",
      snapshot: [],
      notices: [],
    };
    const s = nextRuleState(before, "p1", recsV2, v2, true);
    expect(s).toMatchObject({
      seenVersion: "2027-01-15.1",
      notices: [],
      child: true,
    });
    expect(s.snapshot).toHaveLength(3);
  });

  it("Wechsel von Kind zu Erwachsenem und zurück mit neuerem Regelwerk: Stand übernommen, keine Hinweise", () => {
    const grown = nextRuleState(childV1, "p1", recsV2, v2, false);
    expect(grown).toEqual({
      personId: "p1",
      seenVersion: "2027-01-15.1",
      snapshot: snapshotOf(recsV2),
      notices: [],
      child: false,
    });
    const v3 = book("2027-03-01.1", [
      { ...v2.changes[0], version: "2027-03-01.1", ids: ["a", "b", "c"] },
    ]);
    const back = nextRuleState(
      grown,
      "p1",
      [rec("c", { dose: null })],
      v3,
      true,
    );
    expect(back).toMatchObject({
      seenVersion: "2027-03-01.1",
      notices: [],
      child: true,
    });
  });

  it("Wechsel bei gleichem Regelwerk: danach gilt der neue Stand", () => {
    const grown = nextRuleState(childV1, "p1", [rec("b")], v1, false);
    expect(grown).toMatchObject({
      seenVersion: v1.version,
      notices: [],
      child: false,
    });
    // Das nächste Regelwerk vergleicht mit dem Stand des Erwachsenen.
    expect(kinds(nextRuleState(grown, "p1", recsV2, v2, false))).toEqual([
      ["new", "a"],
      ["new", "c"],
    ]);
  });

  it("beim Wechsel verschwinden ungelesene Hinweise, sonst bleiben sie", () => {
    const state = { ...childV1, notices: [unread] };
    expect(nextRuleState(state, "p1", recsV1, v1, false).notices).toEqual([]);
    expect(nextRuleState(state, "p1", recsV1, v2, false).notices).toEqual([]);
    expect(nextRuleState(state, "p1", recsV1, v1, true).notices).toEqual([
      unread,
    ]);
    expect(nextRuleState(state, "p1", recsV1, v2, true).notices).toEqual([
      unread,
    ]);
  });

  it("ohne gespeichertes „child“ gilt ein nicht leerer Schnappschuss als der eines Erwachsenen", () => {
    const old: RuleState = {
      personId: "p1",
      seenVersion: adultV1.seenVersion,
      snapshot: adultV1.snapshot,
      notices: [],
    };
    expect(kinds(nextRuleState(old, "p1", recsV2, v2, false))).toEqual([
      ["new", "c"],
    ]);
    expect(nextRuleState(old, "p1", recsV2, v2, true).notices).toEqual([]);
  });

  it("„Neu“ entfällt bei schon geschützter Impfung", () => {
    const recs = [...recsV1, rec("c", { status: "protected", dueDate: null })];
    for (const child of [true, false]) {
      const before = child ? childV1 : adultV1;
      const s = nextRuleState(before, "p1", recs, v2, child);
      expect(s.notices).toEqual([]);
      expect(s.snapshot.map((e) => e.id)).toEqual(["a", "b", "c"]);
    }
  });

  it("„Geändert“ kommt auch bei geschützter Impfung", () => {
    const recs = [rec("a", { status: "protected", dueDate: null }), rec("b")];
    expect(kinds(nextRuleState(adultV1, "p1", recs, v2, false))).toEqual([
      ["changed", "a"],
    ]);
  });

  it("expired zählt nicht als zutreffend", () => {
    expect(
      snapshotOf([rec("a", { status: "expired" }), rec("b")]).map((e) => e.id),
    ).toEqual(["b"]);
  });
});

describe("Einträge der Änderungsliste für eine der beiden Listen", () => {
  const bookFor = (...audiences: Change["audience"][]) =>
    book(
      "2027-03-01.1",
      audiences.map((audience, i) => ({
        version: `2027-0${i + 1}-01.1`,
        ids: ["c"],
        validSince: "2027-01-01",
        text: audience ?? "beide",
        ...(audience && { audience }),
      })),
    );
  const textsFor = (rulebook: Rulebook, child: boolean) => {
    const before = nextRuleState(null, "p1", recsV1, v1, child);
    return nextRuleState(before, "p1", recsV2, rulebook, child).notices.map(
      (n) => n.text,
    );
  };

  it.each<[string, Rulebook, (string | null)[], (string | null)[]]>([
    ["nur Erwachsene", bookFor("adult"), ["adult"], []],
    // Bei Erwachsenen ist auch eine Änderung ohne Eintrag ein Hinweis.
    ["nur Kinder", bookFor("child"), [null], ["child"]],
    ["ohne Angabe", bookFor(undefined), ["beide"], ["beide"]],
    [
      "der jüngere Eintrag der anderen Liste verdeckt den eigenen nicht",
      bookFor("child", "adult"),
      ["adult"],
      ["child"],
    ],
    ["umgekehrt ebenso", bookFor("adult", "child"), ["adult"], ["child"]],
  ])("%s", (_name, rulebook, adult, child) => {
    expect(textsFor(rulebook, false)).toEqual(adult);
    expect(textsFor(rulebook, true)).toEqual(child);
  });

  it("Kind: Eine neue Dosis gegen Polio ergibt keinen Hinweis aus dem Eintrag für Erwachsene", () => {
    const child = person("2026-01-10");
    const recsWith = (...dates: string[]) =>
      evaluate(
        child,
        dates.map((date) => shot(date, "infanrix-hexa")),
        [],
        "2026-12-22",
        RULEBOOK,
        { leadMonths: 6, seasonDay: "09-01" },
      );
    const before = nextRuleState(
      null,
      child.id,
      recsWith("2026-03-10"),
      { ...RULEBOOK, version: "2026-12-01.1" },
      true,
    );
    const recs = recsWith("2026-03-10", "2026-05-10");
    expect(compareSnapshots(before.snapshot, snapshotOf(recs))).toContainEqual({
      kind: "changed",
      id: "polio",
    });
    expect(
      nextRuleState(before, child.id, recs, RULEBOOK, true).notices,
    ).toEqual([]);
  });
});

describe("ungelesene Hinweise", () => {
  const notice = (kind: Notice["kind"], recommendationId: string): Notice => ({
    kind,
    recommendationId,
    text: null,
    validSince: null,
  });
  const recs = [...recsV1, rec("c", { status: "not_applicable" })];

  it.each([
    ["gleiches Regelwerk", v1],
    ["neueres Regelwerk", book("2027-01-15.1")],
  ])(
    "%s: bleiben nur, solange es die Seite der Empfehlung gibt",
    (_name, rulebook) => {
      const state: RuleState = {
        ...stateV1,
        notices: [
          notice("new", "weg"),
          notice("changed", "auch_weg"),
          // Auf „Entfällt“ folgt kein Link.
          notice("dropped", "entfallen"),
          notice("new", "a"),
          notice("changed", "c"),
        ],
      };
      expect(kinds(nextRuleState(state, "p1", recs, rulebook))).toEqual([
        ["dropped", "entfallen"],
        ["new", "a"],
        ["changed", "c"],
      ]);
    },
  );

  it("ohne früheren Schnappschuss gilt dasselbe", () => {
    const state: RuleState = {
      ...stateV1,
      snapshot: [],
      notices: [notice("new", "weg"), notice("new", "a")],
    };
    expect(kinds(nextRuleState(state, "p1", recs, v2))).toEqual([["new", "a"]]);
  });
});

it("die Felder stehen in der Reihenfolge, in der sie aus der Datenbank kommen", () => {
  // Die App vergleicht den Text. Bei anderer Folge speicherte sie bei jedem Start.
  const from13 = { ...stateV1 };
  delete from13.child;
  const states: [string, RuleState][] = [
    ["erster Stand", stateV1],
    ["gleiches Regelwerk", nextRuleState(stateV1, "p1", recsV1, v1)],
    ["neueres Regelwerk", nextRuleState(stateV1, "p1", recsV2, v2)],
    ["Wechsel", nextRuleState(stateV1, "p1", recsV1, v1, true)],
    ["Stand aus 1.3", nextRuleState(from13, "p1", recsV1, v1)],
  ];
  for (const [name, state] of states)
    expect(JSON.stringify(state), name).toBe(
      JSON.stringify(ruleStateSchema.parse(state)),
    );
});

describe("Erwachsene nach dem Update von 1.3: nur, was sie betrifft", () => {
  const TODAY = "2026-12-22";
  const NEW_IDS = ["meningococcal_acwy", "hpv"];
  const recsOf = (who: Person, vaccinations: Vaccination[]) =>
    evaluate(who, vaccinations, [], TODAY, RULEBOOK, {
      leadMonths: 6,
      seasonDay: "09-01",
    });

  /**
   * Stand aus Version 1.3: ohne die neuen Empfehlungen, und mit drei Dosen oder
   * weniger rechnete Polio wie heute, ab vier galt es immer als vollständig.
   */
  function stateOf13(who: Person, vaccinations: Vaccination[]): RuleState {
    const polioDoses = vaccinations.filter((v) => v.diseases.includes("polio"));
    const recs = recsOf(who, vaccinations)
      .filter((r) => !NEW_IDS.includes(r.id))
      .map((r) =>
        r.id === "polio" && polioDoses.length >= 4
          ? { ...r, status: "protected" as const, dueDate: null }
          : r,
      );
    const { personId, seenVersion, snapshot, notices } = nextRuleState(
      null,
      who.id,
      recs,
      { ...RULEBOOK, version: "2026-11-27.2" },
    );
    return { personId, seenVersion, snapshot, notices };
  }

  const infantPolio = (year: number) =>
    ["06", "08", "10", "12"].map((month) =>
      shot(`${year}-${month}-01`, "polio-oral"),
    );

  it.each<[string, Person, Vaccination[], [string, string][]]>([
    [
      "20 Jahre, ohne ACWY",
      person("2006-05-10"),
      [],
      [["new", "meningococcal_acwy"]],
    ],
    [
      "20 Jahre, ACWY mit 12",
      person("2006-05-10"),
      [shot("2018-06-01", "nimenrix")],
      [],
    ],
    [
      "40 Jahre, vier Polio-Dosen als Baby",
      person("1986-04-01"),
      infantPolio(1986),
      [["changed", "polio"]],
    ],
    [
      "40 Jahre, vier Polio-Dosen als Baby und die Auffrischung",
      person("1986-04-01"),
      [...infantPolio(1986), shot("1996-05-01", "imovax-polio")],
      [],
    ],
    [
      "30 Jahre, eine HPV-Dosis mit 16",
      person("1996-03-01"),
      [shot("2012-06-01", "gardasil")],
      [["new", "hpv"]],
    ],
    [
      "30 Jahre, zwei HPV-Dosen mit 12",
      person("1996-03-01"),
      [shot("2008-06-01", "gardasil"), shot("2008-12-01", "gardasil")],
      [],
    ],
    ["40 Jahre, nichts eingetragen", person("1986-04-01"), [], []],
  ])("%s", (_name, who, vaccinations, expected) => {
    const s = nextRuleState(
      stateOf13(who, vaccinations),
      who.id,
      recsOf(who, vaccinations),
      RULEBOOK,
      false,
    );
    expect(kinds(s)).toEqual(expected);
    for (const n of s.notices) {
      const change = RULEBOOK.changes.find((c) =>
        c.ids.includes(n.recommendationId),
      );
      expect(n).toMatchObject({
        text: change?.text,
        validSince: "2026-01-22",
      });
    }
    expect(s).toMatchObject({ seenVersion: RULEBOOK.version, child: false });
  });
});

describe("compareSnapshots", () => {
  it("liefert neu, geändert und entfallen", () => {
    const e = (id: string, dueDate: string | null = null) => ({
      id,
      dueDate,
      dose: null,
      season: false,
    });
    expect(
      compareSnapshots(
        [e("a"), e("b", "2027-01-01")],
        [e("b", "2027-02-01"), e("c")],
      ),
    ).toEqual([
      { kind: "dropped", id: "a" },
      { kind: "changed", id: "b" },
      { kind: "new", id: "c" },
    ]);
  });
});
