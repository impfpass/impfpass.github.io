import { describe, expect, it } from "vitest";
import type { ISODate, Vaccination } from "@/core/model";
import { evaluate } from "@/core/rules/evaluate";
import { eb45 } from "@/core/rules/recommendations/eb45";
import { RULEBOOK } from "@/core/rules/rulebook";
import type { Recommendation } from "@/core/rules/types";
import { rec } from "@/test/gtd";
import { onTimeUntilMay, person, shot } from "@/test/rules";
import { applyHandoverAll, pendingChangesAll } from "./handover";
import { remindersFor, type GtdReminder } from "./reminders";

const CHECKLIST = [
  "Termin beim Arzt ausmachen",
  "Termin als Kalender-Aktion eintragen, Impfpass mitnehmen",
  "Nach der Impfung in ImpfPass eintragen",
];

function run(
  recommendations: Recommendation[],
  options: {
    personId?: string;
    personName?: string;
    leadMonths?: number;
    seasonDay?: string;
  } = {},
): GtdReminder[] {
  return remindersFor({
    personId: options.personId ?? "p1",
    personName: options.personName ?? "Anna",
    recommendations,
    leadMonths: options.leadMonths ?? 6,
    seasonDay: options.seasonDay ?? "09-01",
    rulebook: RULEBOOK,
  });
}

const booster = rec({
  id: "td",
  status: "protected",
  dueDate: "2030-05-04",
  reason: { kind: "booster", lastDate: "2020-05-04", intervalYears: 10 },
});

describe("remindersFor", () => {
  it("Spec 9.1: Gürtelrose zum 60. Geburtstag, Erinnerung 6 Monate vorher", () => {
    const recs = evaluate(
      person("1967-03-01"),
      [],
      [],
      "2026-11-28",
      RULEBOOK,
      {
        leadMonths: 6,
        seasonDay: "09-01",
      },
    );
    const reminders = run(recs);
    expect(reminders).toContainEqual(
      expect.objectContaining({
        title:
          "Anna: Impfung gegen Gürtelrose, 1. Dosis, Termin beim Arzt ausmachen",
        day: "2026-09-01",
        description:
          "Fällig ab 01.03.2027 (60. Geburtstag) laut STIKO, Stand Epid Bull 4/2026.",
        checklist: CHECKLIST,
      }),
    );
    const refs = reminders.map((r) => r.ref);
    expect(new Set(refs).size).toBe(refs.length);
    for (const ref of refs) expect(ref).toMatch(/^ip-[0-9a-f]{16}$/);
  });

  it("Auffrischung: Fälligkeit minus Vorlauf, mit anderem Vorlauf dieselbe ref", () => {
    const [six] = run([booster]);
    expect(six).toMatchObject({
      day: "2029-11-04",
      title:
        "Anna: Impfung gegen Tetanus und Diphtherie, Auffrischung, Termin beim Arzt ausmachen",
      description: "Fällig ab 04.05.2030 laut STIKO, Stand Epid Bull 4/2026.",
      checklist: CHECKLIST,
    });
    const [three] = run([booster], { leadMonths: 3 });
    expect(three.day).toBe("2030-02-04");
    expect(three.ref).toBe(six.ref);
  });

  it("Folgedosis: 28 Tage vor dem frühesten Termin", () => {
    const [r] = run([
      rec({
        id: "zoster",
        status: "soon",
        timing: "follow_up",
        dose: { number: 2, of: 2 },
        dueDate: "2027-01-10",
        latestDate: "2027-05-10",
        reason: { kind: "series", given: 1, total: 2 },
      }),
    ]);
    expect(r.day).toBe("2026-12-13");
    expect(r.title).toBe(
      "Anna: Impfung gegen Gürtelrose, 2. Dosis, Termin beim Arzt ausmachen",
    );
    expect(r.description).toBe(
      "Frühestens ab 10.01.2027, spätestens bis 10.05.2027 laut STIKO, Stand Epid Bull 4/2026.",
    );
  });

  it("ohne Fälligkeitsdatum fällig: sofort", () => {
    const [r] = run([
      rec({ id: "td", status: "due", dose: { number: 1, of: 3 } }),
    ]);
    expect(r.day).toBeNull();
    expect(r.description).toBe(
      "Jetzt fällig laut STIKO, Stand Epid Bull 4/2026.",
    );
  });

  it("Saison: drei Saisons am Saison-Tag", () => {
    const reminders = run([
      rec({
        id: "influenza",
        status: "protected",
        timing: "season",
        dueDate: "2027-09-01",
        reason: { kind: "season", label: "2026/27" },
      }),
    ]);
    expect(reminders.map((r) => [r.day, r.title])).toEqual([
      [
        "2027-09-01",
        "Anna: Impfung gegen Grippe, Saison 2027/28, Termin beim Arzt ausmachen",
      ],
      [
        "2028-09-01",
        "Anna: Impfung gegen Grippe, Saison 2028/29, Termin beim Arzt ausmachen",
      ],
      [
        "2029-09-01",
        "Anna: Impfung gegen Grippe, Saison 2029/30, Termin beim Arzt ausmachen",
      ],
    ]);
    expect(reminders[0].description).toBe(
      "Jährliche Impfung für die Saison 2027/28 laut STIKO, Stand Epid Bull 4/2026.",
    );
  });

  it("Saison: anderer Saison-Tag verschiebt die Tage, die refs bleiben", () => {
    const flu = (dueDate: string) =>
      rec({ id: "influenza", status: "protected", timing: "season", dueDate });
    const september = run([flu("2027-09-01")]);
    const october = run([flu("2027-10-01")], { seasonDay: "10-01" });
    expect(october.map((r) => r.ref)).toEqual(september.map((r) => r.ref));
    expect(october.map((r) => r.day)).toEqual([
      "2027-10-01",
      "2028-10-01",
      "2029-10-01",
    ]);
  });

  it("Saison: späterer frühester Termin, erste Erinnerung 28 Tage davor", () => {
    const covid = run([
      rec({
        id: "covid19",
        status: "soon",
        timing: "season",
        dueDate: "2026-11-15",
        reason: { kind: "season", label: "2026/27" },
      }),
    ]);
    expect(covid.map((r) => r.day)).toEqual([
      "2026-10-18",
      "2027-09-01",
      "2028-09-01",
    ]);
    expect(covid[0].description).toBe(
      "Jährliche Impfung für die Saison 2026/27, frühestens ab 15.11.2026 laut STIKO, Stand Epid Bull 4/2026.",
    );
    expect(covid[1].description).toBe(
      "Jährliche Impfung für die Saison 2027/28 laut STIKO, Stand Epid Bull 4/2026.",
    );

    const flu = run([
      rec({
        id: "influenza",
        status: "future",
        timing: "season",
        dueDate: "2046-01-15",
        reason: { kind: "age", age: 60 },
      }),
    ]);
    expect(flu.map((r) => [r.day, r.title])).toEqual([
      [
        "2045-12-18",
        "Anna: Impfung gegen Grippe, Saison 2045/46, Termin beim Arzt ausmachen",
      ],
      [
        "2046-09-01",
        "Anna: Impfung gegen Grippe, Saison 2046/47, Termin beim Arzt ausmachen",
      ],
      [
        "2047-09-01",
        "Anna: Impfung gegen Grippe, Saison 2047/48, Termin beim Arzt ausmachen",
      ],
    ]);
  });

  it("Saison: Fälligkeit zwischen April und Saison-Tag zählt zur kommenden Saison", () => {
    const [first] = run([
      rec({
        id: "influenza",
        status: "future",
        timing: "season",
        dueDate: "2046-06-10",
        reason: { kind: "age", age: 60 },
      }),
    ]);
    expect(first.day).toBe("2046-09-01");
    expect(first.title).toContain("Saison 2046/47");
  });

  it("ref hängt an Fälligkeit, Dosis und Person, nicht an der Reihenfolge", () => {
    const [base] = run([booster]);
    const [otherDate] = run([{ ...booster, dueDate: "2031-01-01" }]);
    const [otherDose] = run([{ ...booster, dose: { number: 2, of: 3 } }]);
    const [otherPerson] = run([booster], { personId: "p2" });
    expect(otherDate.ref).not.toBe(base.ref);
    expect(otherDose.ref).not.toBe(base.ref);
    expect(otherPerson.ref).not.toBe(base.ref);

    const zoster = rec({ id: "zoster", status: "soon", dueDate: "2027-03-01" });
    expect(run([booster, zoster])).toEqual(run([zoster, booster]));
  });

  it("die ref hängt nicht am Namen", () => {
    // Review Focus 1: Die refs bestehender Installationen bleiben gleich.
    const zoster = rec({ id: "zoster", status: "soon", dueDate: "2027-03-01" });
    const refs = (personName: string) =>
      run([booster, zoster], { personName }).map((r) => r.ref);
    expect(refs("Ben")).toEqual(refs("Anna"));
    expect(refs("Anna")).toContain("ip-e100b764a42cd87e");
  });

  it("der Titel beginnt mit dem Namen der Person", () => {
    const [r] = run([
      rec({
        id: "td",
        status: "protected",
        dueDate: "2030-05-04",
        reason: { kind: "booster", lastDate: "2020-05-04", intervalYears: 10 },
      }),
    ]);
    expect(r.title).toBe(
      "Anna: Impfung gegen Tetanus und Diphtherie, Auffrischung, Termin beim Arzt ausmachen",
    );
  });

  it("die Sammelaktion nennt die Person", () => {
    const open = rec({
      id: "hepatitis_b",
      status: "discuss",
      reason: { kind: "discuss", topic: "chronic", normalAge: null },
    });
    const [questions] = run([open], { personName: "Ben" });
    expect(questions.title).toBe(
      "Ben: Beim nächsten Arztbesuch nach Impfungen fragen",
    );
  });

  it("jede Erinnerung trägt die personId", () => {
    const flu = rec({
      id: "influenza",
      status: "soon",
      timing: "season",
      dueDate: "2027-09-01",
      reason: { kind: "age", age: 60 },
    });
    const reminders = run([booster, flu], { personId: "p7" });
    expect(reminders.length).toBeGreaterThan(1);
    for (const r of reminders) expect(r.personId).toBe("p7");
  });

  it("keine Erinnerung ohne Empfehlung oder ohne nächsten Termin", () => {
    expect(
      run([
        rec({ id: "td", status: "not_applicable", dueDate: "2030-01-01" }),
        rec({ id: "mmr", status: "declined", dueDate: "2030-01-01" }),
        rec({ id: "polio", status: "not_needed", dueDate: "2030-01-01" }),
        rec({ id: "hepatitis_b", status: "protected" }),
        rec({ id: "pneumococcal", status: "future" }),
      ]),
    ).toEqual([]);
  });

  it("offene Arztkarte: die Erinnerung nach Alter geht trotzdem mit, unverändert", () => {
    // Die Karte trägt die Fundstelle des Beschlusses (EB 45/2025); die
    // Erinnerung nach Alter nennt die Fundstelle der Regel nach Alter, damit
    // das Umschalten der Grunderkrankung sie nicht ändert.
    const discuss = run([
      rec({
        id: "zoster",
        status: "discuss",
        dueDate: "2027-03-01",
        dose: { number: 1, of: 2 },
        reason: { kind: "discuss", topic: "chronic", normalAge: 60 },
        source: eb45(4, "Beschluss – Empfehlung"),
      }),
    ]);
    const [byAge] = run([
      rec({
        id: "zoster",
        status: "future",
        dueDate: "2027-03-01",
        dose: { number: 1, of: 2 },
        reason: { kind: "age", age: 60 },
      }),
    ]);
    expect(discuss).toHaveLength(2);
    expect(discuss).toContainEqual(byAge);
    expect(byAge).toMatchObject({
      day: "2026-09-01",
      description:
        "Fällig ab 01.03.2027 (60. Geburtstag) laut STIKO, Stand Epid Bull 4/2026.",
    });
  });

  describe("Sammelaktion für offene Arztfragen", () => {
    const zoster = rec({
      id: "zoster",
      status: "discuss",
      dueDate: "2027-03-01",
      dose: { number: 1, of: 2 },
      reason: { kind: "discuss", topic: "chronic", normalAge: 60 },
    });
    const hepatitisB = rec({
      id: "hepatitis_b",
      status: "discuss",
      reason: { kind: "discuss", topic: "chronic", normalAge: null },
    });
    const varicella = rec({
      id: "varicella",
      status: "discuss",
      reason: { kind: "discuss", topic: "serology", normalAge: null },
    });
    const questionsOf = (reminders: GtdReminder[]) =>
      reminders.find(
        (r) =>
          r.title === "Anna: Beim nächsten Arztbesuch nach Impfungen fragen",
      );

    it("fasst alle offenen Fragen in einer Aktion für sofort zusammen, ohne Ich-Form", () => {
      const questions = questionsOf(run([varicella, zoster, hepatitisB]));
      expect(questions).toEqual({
        ref: expect.stringMatching(/^ip-[0-9a-f]{16}$/),
        personId: "p1",
        day: null,
        title: "Anna: Beim nächsten Arztbesuch nach Impfungen fragen",
        description:
          "Die STIKO empfiehlt diese Impfungen bei manchen Erkrankungen früher oder zusätzlich. Ob das für Anna gilt, entscheidet die Ärztin oder der Arzt.",
        checklist: [
          "Gürtelrose schon jetzt?",
          "Hepatitis B wegen einer Erkrankung?",
          "Windpocken: Bluttest, ob Schutz besteht?",
          "Antworten in ImpfPass eintragen",
        ],
      });
    });

    it("bekommt eine neue ref, wenn sich die Fragen ändern (Entscheidung 6)", () => {
      const all = questionsOf(run([zoster, hepatitisB, varicella]));
      const fewer = questionsOf(run([zoster, varicella]));
      const reordered = questionsOf(run([hepatitisB, varicella, zoster]));
      expect(fewer?.ref).not.toBe(all?.ref);
      expect(reordered?.ref).toBe(all?.ref);
    });

    it("fehlt ohne offene Fragen", () => {
      expect(questionsOf(run([booster]))).toBeUndefined();
    });
  });

  it("sortiert sofort zuerst, dann nach Tag", () => {
    const reminders = run([
      booster,
      rec({ id: "zoster", status: "soon", dueDate: "2027-03-01" }),
      rec({ id: "polio", status: "due", dose: { number: 1, of: 3 } }),
    ]);
    expect(reminders.map((r) => r.day)).toEqual([
      null,
      "2026-09-01",
      "2029-11-04",
    ]);
  });
});

describe("Übergabe, wenn ein Kind Impfungen bekommt", () => {
  const anna = person("2027-01-14");
  const remindersOn = (today: ISODate, vaccinations: Vaccination[]) =>
    remindersFor({
      personId: "p1",
      personName: "Anna",
      recommendations: evaluate(anna, vaccinations, [], today, RULEBOOK, {
        leadMonths: 6,
        seasonDay: "09-01",
      }),
      leadMonths: 6,
      seasonDay: "09-01",
      rulebook: RULEBOOK,
      child: { birthDate: anna.birthDate, today, vaccinations },
    });
  const before = remindersOn("2027-01-20", []);
  const AT = "2027-01-20T10:00:00.000Z";
  const handedOver = applyHandoverAll(
    [],
    { upserts: before, cancels: [] },
    AT,
  ).put;
  const refOn = (day: ISODate) => before.find((r) => r.day === day)?.ref;

  /** Was am Tag `today` nach diesen Impfungen zu übergeben ist. */
  function changesOn(today: ISODate, vaccinations: Vaccination[]) {
    const reminders = remindersOn(today, vaccinations);
    const changes = pendingChangesAll(reminders, handedOver, []);
    // Keine Kennung zweimal, und nach der Übergabe ist nichts mehr offen.
    const refs = [...changes.upserts.map((r) => r.ref), ...changes.cancels];
    expect(new Set(refs).size).toBe(refs.length);
    const { put } = applyHandoverAll(handedOver, changes, AT);
    expect(pendingChangesAll(reminders, put, [])).toEqual({
      upserts: [],
      cancels: [],
    });
    return changes;
  }
  /** Am 20.03., nachdem es am 14.03. diese Impfstoffe gab. */
  const changesAfter = (...products: string[]) =>
    changesOn(
      "2027-03-20",
      products.map((product) => shot("2027-03-14", product)),
    );

  // Der RSV-Schutz fehlt noch, auch er ist nach dem Impftag eine neue Aktion.
  const RSV = {
    day: "2026-12-17",
    description:
      "Fällig ab 14.01.2027 laut STIKO:\n- RSV-Schutz (Antikörper) (spätestens 31.03.2027)",
  };

  it("behält der Rest seinen Termin, gibt es trotzdem eine neue Aktion dafür: Die alte kann schon abgehakt sein", () => {
    const old = [refOn("2026-12-17"), refOn("2027-02-14")];
    const { upserts, cancels } = changesAfter("infanrix-hexa");
    expect(upserts).toMatchObject([
      RSV,
      {
        day: "2027-02-14",
        description:
          "Fällig ab 14.03.2027 laut STIKO:\n- Meningokokken B, 1. Dosis\n- Pneumokokken, 1. Dosis\n- Rotaviren, 1. Dosis (spätestens 08.04.2027)",
        checklist: CHECKLIST,
      },
      {
        day: "2027-04-16",
        description:
          "Fällig ab 14.05.2027 laut STIKO:\n- Sechsfach-Impfung, 2. Dosis",
      },
    ]);
    for (const { ref } of upserts) expect(old).not.toContain(ref);
    expect(cancels).toEqual(old.sort());
  });

  /** Alles ist seit dem Tag `from` übergeben, danach folgt eine Übergabe nach der anderen. */
  function handOverSince(from: ISODate, given: Vaccination[]) {
    const linesOf = (r: GtdReminder) => r.description.split("\n").slice(1);
    const known = remindersOn(from, given);
    const start = { upserts: known, cancels: [] };
    let states = applyHandoverAll([], start, AT).put;
    const lines = new Map(known.map((r) => [r.ref, linesOf(r)]));
    /** Übergibt, was am Tag `today` ansteht: Zeilen neuer, geänderter und weggefallener Aktionen. */
    return (today: ISODate, vaccinations: Vaccination[]) => {
      const reminders = remindersOn(today, vaccinations);
      const { upserts, cancels } = pendingChangesAll(reminders, states, []);
      const result = {
        added: upserts.filter((r) => !lines.has(r.ref)).map(linesOf),
        changed: upserts.filter((r) => lines.has(r.ref)).map(linesOf),
        gone: cancels.map((ref) => lines.get(ref)),
      };
      const { put } = applyHandoverAll(states, { upserts, cancels }, AT);
      if (put.length > 0) states = put;
      for (const r of upserts) lines.set(r.ref, linesOf(r));
      return result;
    };
  }

  it("beginnen die Rotaviren mit 6 Wochen, ist der Rest nach dem Termin mit 2 Monaten trotzdem eine neue Aktion", () => {
    // Am 14.03. fehlt Meningokokken B. Mit der 2. Dosis Rotaviren liegt der
    // gemeinsame Termin erst am 25.03.
    const start = [
      shot("2027-01-14", "beyfortus"),
      shot("2027-02-25", "rotarix"),
    ];
    const visit = ["infanrix-hexa", "prevenar-20"].map((id) =>
      shot("2027-03-14", id),
    );
    const ROTA_2 = "- Rotaviren, 2. Dosis (spätestens 01.07.2027)";
    const handOver = handOverSince("2027-02-25", start);
    const partly = [...start, ...visit];
    expect(handOver("2027-03-14", partly)).toEqual({
      added: [
        ["- Meningokokken B, 1. Dosis", ROTA_2],
        ["- Pneumokokken, 2. Dosis", "- Sechsfach-Impfung, 2. Dosis"],
      ],
      changed: [],
      gone: [
        [
          "- Meningokokken B, 1. Dosis",
          "- Pneumokokken, 1. Dosis",
          ROTA_2,
          "- Sechsfach-Impfung, 1. Dosis",
        ],
      ],
    });
    const nothing = { added: [], changed: [], gone: [] };
    expect(handOver("2027-03-24", partly)).toEqual(nothing);

    // Gab es Meningokokken B am 14.03. auch, fehlt nichts, was schon möglich war.
    const complete = [...partly, shot("2027-03-14", "bexsero")];
    const { added, gone } = handOverSince("2027-02-25", start)(
      "2027-03-14",
      complete,
    );
    expect(added.flat()).not.toContain(ROTA_2);
    expect(gone).toEqual([]);
  });

  it("vom ersten Teil bis zum Rest: einmal eine neue Aktion, danach ändert sich nur ihr Text", () => {
    const handOver = handOverSince("2027-01-20", []);
    const NOTHING = { added: [], changed: [], gone: [] };
    const RSV_LINES = ["- RSV-Schutz (Antikörper) (spätestens 31.03.2027)"];
    const [MEN_B, PNEUMO, ROTA] = [
      "- Meningokokken B, 1. Dosis",
      "- Pneumokokken, 1. Dosis",
      "- Rotaviren, 1. Dosis (spätestens 08.04.2027)",
    ];
    const SIX = "- Sechsfach-Impfung, 2. Dosis";

    const given = [shot("2027-03-14", "infanrix-hexa")];
    const first = handOver("2027-03-14", given);
    expect(first.added).toEqual([RSV_LINES, [MEN_B, PNEUMO, ROTA], [SIX]]);
    expect(first.changed).toEqual([]);
    expect(first.gone).toHaveLength(2);
    expect(first.gone).toEqual(
      expect.arrayContaining([
        RSV_LINES,
        [MEN_B, PNEUMO, ROTA, "- Sechsfach-Impfung, 1. Dosis"],
      ]),
    );
    expect(handOver("2027-03-27", given)).toEqual(NOTHING);

    // Nachgetragen, gegeben vor dem Termin: Weg fällt nur der RSV-Schutz.
    given.push(shot("2027-01-20", "beyfortus"));
    expect(handOver("2027-03-27", given)).toEqual({
      ...NOTHING,
      gone: [RSV_LINES],
    });

    // Noch einmal nur ein Teil: dieselbe Aktion mit kürzerer Liste. Die 2. Dosen
    // haben jetzt einen späteren gemeinsamen Termin.
    given.push(shot("2027-03-28", "prevenar-20"));
    expect(handOver("2027-03-28", given)).toEqual({
      added: [["- Pneumokokken, 2. Dosis", SIX]],
      changed: [[MEN_B, ROTA]],
      gone: [[SIX]],
    });

    given.push(shot("2027-03-29", "bexsero"), shot("2027-03-29", "rotarix"));
    const last = handOver("2027-03-29", given);
    expect(last.gone).toContainEqual([MEN_B, ROTA]);
    expect(last.added.flat().join()).not.toContain("1. Dosis");
  });

  it("kommen Dosen zu einem übergebenen Termin dazu, ändert sich die Aktion", () => {
    const ref = refOn("2027-11-16");
    expect(before.find((r) => r.ref === ref)?.description).toBe(
      "Fällig ab 14.12.2027 laut STIKO:\n- Masern, Mumps, Röteln, 1. Dosis\n- Windpocken, 1. Dosis",
    );
    const { upserts } = changesOn("2027-05-15", onTimeUntilMay());
    expect(upserts.filter((r) => r.ref === ref)).toMatchObject([
      {
        day: "2027-11-16",
        description:
          "Fällig ab 14.12.2027 laut STIKO:\n- Masern, Mumps, Röteln, 1. Dosis\n- Pneumokokken, 3. Dosis\n- Sechsfach-Impfung, 3. Dosis\n- Windpocken, 1. Dosis",
      },
    ]);
  });

  it("hat der Rest einen früheren Termin, ist er neu, und die alte Aktion wird zurückgezogen", () => {
    const { upserts, cancels } = changesAfter(
      "infanrix-hexa",
      "prevenar-20",
      "bexsero",
    );
    expect(upserts.map((r) => [r.day, r.description.split("\n")[0]])).toEqual([
      ["2026-12-17", "Fällig ab 14.01.2027 laut STIKO:"],
      ["2027-01-28", "Fällig ab 25.02.2027 laut STIKO:"],
      ["2027-04-16", "Fällig ab 14.05.2027 laut STIKO:"],
    ]);
    expect(cancels).toEqual([refOn("2026-12-17"), refOn("2027-02-14")].sort());
  });
});
