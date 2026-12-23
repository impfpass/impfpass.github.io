import { describe, expect, it } from "vitest";
import type { Decision, ISODate, Person, Vaccination } from "@/core/model";
import {
  applyCalendarChanges,
  calendarEvents,
  pendingCalendarChanges,
} from "@/core/calendar/events";
import { formatDate } from "@/core/dates";
import { sha256Hex } from "@/core/formats/sha256";
import { remindersFor as gtdRemindersFor } from "@/core/gtd/reminders";
import { evaluate } from "@/core/rules/evaluate";
import { RULEBOOK } from "@/core/rules/rulebook";
import type { Recommendation, RecommendationId } from "@/core/rules/types";
import { rec } from "@/test/gtd";
import { freeShot, onTimeUntilMay, person, shot } from "@/test/rules";
import { T } from "@/texts";
import { remindersFor, type Reminder, type RemindersInput } from "./reminders";

const input = (recommendations: Recommendation[]) => ({
  personId: "p1",
  personName: "Anna",
  recommendations,
  leadMonths: 6,
  seasonDay: "09-01",
  rulebook: RULEBOOK,
});

const dueNow = rec({ id: "td", status: "due" });
const booster = rec({
  id: "td",
  status: "protected",
  dueDate: "2030-05-04",
  reason: { kind: "booster", lastDate: "2020-05-04", intervalYears: 10 },
});
const season = rec({
  id: "influenza",
  status: "future",
  timing: "season",
  dueDate: "2027-09-01",
});
const question = rec({
  id: "pneumococcal",
  status: "discuss",
  reason: { kind: "discuss", topic: "chronic", normalAge: null },
});

describe("remindersFor mit übergebenen Texten", () => {
  it("nutzt die übergebenen Texte für Titel, Beschreibung und Checkliste", () => {
    const [one] = remindersFor(input([dueNow]), T.calendar.reminders);
    expect(one.title).toBe(
      "Anna: Impfung gegen Tetanus und Diphtherie, Termin beim Arzt ausmachen",
    );
    expect(one.checklist).toEqual([
      "Termin beim Arzt ausmachen",
      "Impfpass zum Termin mitnehmen",
      "Nach der Impfung in ImpfPass eintragen",
    ]);
    expect(one.description).toBe("Jetzt fällig laut STIKO (Epid Bull 4/2026).");
  });

  it("die ref hängt nicht an den Texten", () => {
    const recs = [dueNow, booster, season, question];
    const calendar = remindersFor(input(recs), T.calendar.reminders);
    const gtd = gtdRemindersFor(input(recs));
    expect(calendar.length).toBeGreaterThan(3);
    expect(calendar.map((r) => r.ref)).toEqual(gtd.map((r) => r.ref));
    expect(calendar.map((r) => r.day)).toEqual(gtd.map((r) => r.day));
    expect(calendar.map((r) => r.title)).toEqual(gtd.map((r) => r.title));
  });

  it("kein Kalender-Text enthält GTD oder die Versionszeile", () => {
    const all = remindersFor(
      input([dueNow, booster, season, question]),
      T.calendar.reminders,
    );
    // Einzel-, Saison- und Sammel-Erinnerung sind dabei.
    expect(all.some((r) => r.title.includes("Saison"))).toBe(true);
    expect(all.some((r) => r.title.includes("Arztbesuch"))).toBe(true);
    const text = JSON.stringify(all);
    expect(text).not.toMatch(/\bGTD\b/);
    expect(text).not.toMatch(/, Stand /);
    expect(text).not.toMatch(/Kalender-Aktion/);
  });
});

describe("Empfehlungen eines Kindes", () => {
  // Chronisch krank, damit auch Karten zum Besprechen dabei sind.
  const child = person("2027-01-14", { chronicIllness: true, fsme: "yes" });
  const recsOn = (today: string, vaccinations = [] as Vaccination[]) =>
    evaluate(child, vaccinations, [], today, RULEBOOK, {
      leadMonths: 6,
      seasonDay: "09-01",
    });
  /** Mit 2, 4 und 6 Monaten: ein unklarer Fall. */
  const unclear = ["2027-03-14", "2027-05-14", "2027-07-14"].map((date) =>
    shot(date, "infanrix-hexa"),
  );

  it.each([
    "2027-01-14",
    "2027-04-10",
    "2027-08-01",
    "2029-01-14",
    "2032-01-14",
    "2039-01-14",
    "2045-01-13",
  ])("ergeben am %s Erinnerungen mit eigener Kennung je Termin", (today) => {
    for (const vaccinations of [[], unclear]) {
      const recs = recsOn(today, vaccinations);
      for (const reminders of [
        remindersFor(input(recs), T.calendar.reminders),
        gtdRemindersFor(input(recs)),
      ]) {
        expect(reminders.length).toBeGreaterThan(0);
        expect(new Set(reminders.map((r) => r.ref)).size).toBe(
          reminders.length,
        );
      }
    }
  });

  it("„nicht mehr vorgesehen“ ergibt keine", () => {
    const expired = recsOn("2032-01-14").filter((r) => r.status === "expired");
    expect(expired.map((r) => r.id)).toEqual(["hib", "rotavirus"]);
    expect(remindersFor(input(expired), T.calendar.reminders)).toEqual([]);
  });
});

it.each([
  [
    "Kalender",
    T.calendar.reminders,
    "Jetzt fällig, spätestens bis 09.05.2033 laut STIKO (Epid Bull 4/2026).",
  ],
  [
    "GTD",
    null,
    "Jetzt fällig, spätestens bis 09.05.2033 laut STIKO, Stand Epid Bull 4/2026.",
  ],
])(
  "Meningokokken ACWY von 18 bis 24 nennt den Tag vor dem 25. Geburtstag, Ziel %s",
  (_, texts, description) => {
    const recs = evaluate(
      person("2008-05-10"),
      [],
      [],
      "2026-12-23",
      RULEBOOK,
      { leadMonths: 6, seasonDay: "09-01" },
    );
    const all = texts
      ? remindersFor(input(recs), texts)
      : gtdRemindersFor(input(recs));
    expect(all.filter((r) => r.title.includes("ACWY"))).toMatchObject([
      { day: null, description },
    ]);
  },
);

// Anna, geboren 2027-01-14, nichts eingetragen
const BIRTH = "2027-01-14";
const ANNA = person(BIRTH);

/** Die Bildung der Kennung noch einmal, damit eine Änderung auffällt. */
const refOf = (...key: (string | number | null)[]) =>
  `ip-${sha256Hex(JSON.stringify(["p1", ...key])).slice(0, 16)}`;

/** Die Eingabe, wie `AppData.tsx` sie für ein Profil unter 18 zusammenstellt. */
function childInput(
  today: ISODate,
  options: {
    vaccinations?: Vaccination[];
    decisions?: Decision[];
    who?: Person;
    leadMonths?: number;
  } = {},
): RemindersInput {
  const { vaccinations = [], decisions = [], who = ANNA } = options;
  const lead = { leadMonths: options.leadMonths ?? 6, seasonDay: "09-01" };
  return {
    ...input(evaluate(who, vaccinations, decisions, today, RULEBOOK, lead)),
    ...lead,
    child: { birthDate: who.birthDate, today, vaccinations },
  };
}

/** Dieselbe Eingabe mit selbst gebauten Empfehlungen. */
const withRecs = (
  today: ISODate,
  recommendations: Recommendation[],
): RemindersInput => ({
  ...input(recommendations),
  child: { birthDate: BIRTH, today, vaccinations: [] },
});

const infanrix = (...dates: ISODate[]) =>
  dates.map((date) => shot(date, "infanrix-hexa"));

const refsOf = (reminders: Reminder[]) => reminders.map((r) => r.ref);
const refsAndDays = (reminders: Reminder[]) =>
  reminders.map((r) => [r.ref, r.day]);
const linesOf = (r: Reminder) =>
  r.description.split("\n").filter((line) => line.startsWith("- "));
/** Letzte Zeile der gemeinsamen Erinnerungen, nur im Kalender. */
const NOTE =
  "Bis zum Termin können weitere Impfungen dazukommen. Was aktuell ansteht, zeigt ImpfPass.";
const isJoint = (r: Reminder) => r.title.includes("Impftermin");
const isQuestions = (r: Reminder) => r.title.includes("Arztbesuch");

const TARGETS: [string, (input: RemindersInput) => Reminder[]][] = [
  ["Kalender", (i) => remindersFor(i, T.calendar.reminders)],
  ["GTD", gtdRemindersFor],
];

describe.each(TARGETS)("Erinnerungen eines Kindes, Ziel %s", (target, run) => {
  const joint = (i: RemindersInput) => run(i).filter(isJoint);
  const withRef = (i: RemindersInput, ref: string) =>
    run(i).filter((r) => r.ref === ref);

  describe("vor dem 2. Geburtstag eine Erinnerung je Arzttermin", () => {
    it("fasst zusammen, was höchstens 28 Tage nach dem frühesten Termin fällig wird", () => {
      expect(refsAndDays(run(childInput("2027-01-20")))).toEqual([
        [refOf("appointment", "2027-01-14"), "2026-12-17"],
        [refOf("appointment", "2027-03-14"), "2027-02-14"],
        [refOf("appointment", "2027-12-14"), "2027-11-16"],
        [refOf("hpv", 1, "2036-01-14"), "2035-07-14"],
        [refOf("meningococcal_acwy", null, "2039-01-14"), "2038-07-14"],
      ]);
    });

    it("die 28 Tage zählen ab dem frühesten Termin, der letzte Tag gehört noch dazu", () => {
      const reminders = joint(
        withRecs("2027-01-20", [
          rec({ id: "mmr", dueDate: "2027-04-27" }), // 28 Tage nach dem 30.03.
          rec({ id: "varicella", dueDate: "2027-04-28" }),
          rec({ id: "rotavirus", dueDate: "2027-03-01" }),
          rec({ id: "pneumococcal", dueDate: "2027-03-20" }),
          rec({ id: "meningococcal_b", dueDate: "2027-03-29" }), // 28 Tage nach dem 01.03.
          rec({ id: "hepatitis_a", dueDate: "2027-03-30" }),
        ]),
      );
      expect(reminders.map((r) => [r.day, linesOf(r)])).toEqual([
        ["2027-03-01", ["- Meningokokken B", "- Pneumokokken", "- Rotaviren"]],
        ["2027-03-30", ["- Hepatitis A", "- Masern, Mumps, Röteln"]],
        ["2027-03-31", ["- Windpocken"]],
      ]);
    });

    it.each<[string, Partial<Recommendation>, ISODate, boolean]>([
      ["spätester Tag", { latestDate: "2027-04-20" }, "2027-04-20", true],
      ["ein Tag danach", { latestDate: "2027-04-20" }, "2027-04-21", false],
      [
        "Tag vor „überfällig“",
        { overdueFrom: "2027-04-20" },
        "2027-04-19",
        true,
      ],
      ["ab da überfällig", { overdueFrom: "2027-04-20" }, "2027-04-20", false],
      ["nie überfällig", { overdueFrom: null }, "2027-04-28", true],
    ])(
      "der Termin passt für jede Impfung darin, sonst beginnt eine neue Gruppe: %s",
      (_, limit, dueDate, together) => {
        // Die Grenze steht einmal bei der ersten, einmal bei einer späteren Impfung.
        for (const [first, second] of [
          [limit, {}],
          [{}, limit],
        ]) {
          const reminders = joint(
            withRecs("2027-03-01", [
              rec({ id: "rotavirus", dueDate: "2027-04-01", ...first }),
              rec({ id: "rsv_antibody", dueDate: "2027-04-02", ...second }),
              rec({ id: "pneumococcal", dueDate }),
            ]),
          );
          expect(refsOf(reminders)).toEqual(
            (together ? [dueDate] : ["2027-04-02", dueDate]).map((day) =>
              refOf("appointment", day),
            ),
          );
        }
      },
    );

    it("was am selben Tag fällig wird, gehört zusammen, auch wenn es ab da überfällig ist: Sonst hätten zwei Erinnerungen dieselbe Kennung", () => {
      // So liegt der Termin nach einer Dosis vor dem Geburtsdatum.
      const late = rec({
        id: "hepatitis_b",
        dueDate: BIRTH,
        overdueFrom: BIRTH,
      });
      const open = rec({ id: "hepatitis_a", dueDate: BIRTH });
      const next = rec({ id: "pneumococcal", dueDate: "2027-01-15" });
      for (const recs of [
        [late, open, next],
        [next, open, late],
      ]) {
        const reminders = joint(withRecs("2027-03-01", recs));
        expect(reminders.map((r) => [r.ref, linesOf(r)])).toEqual([
          [refOf("appointment", BIRTH), ["- Hepatitis A", "- Hepatitis B"]],
          [refOf("appointment", "2027-01-15"), ["- Pneumokokken"]],
        ]);
      }
    });

    it("RotaTeq nach Plan: Die 3. Dosis wartet nicht auf den Termin mit 4 Monaten, bis dahin wäre sie überfällig", () => {
      const vaccinations = [
        shot("2027-02-25", "rotateq"),
        shot("2027-03-25", "rotateq"),
        ...["infanrix-hexa", "prevenar-20", "bexsero"].map((id) =>
          shot("2027-03-14", id),
        ),
      ];
      const reminders = joint(childInput("2027-04-01", { vaccinations }));
      expect(
        reminders.slice(0, 2).map((r) => [r.ref, r.day, linesOf(r)]),
      ).toEqual([
        [
          refOf("appointment", "2027-04-22"),
          "2027-03-25",
          ["- Rotaviren, 3. Dosis (spätestens 26.08.2027)"],
        ],
        [
          refOf("appointment", "2027-05-14"),
          "2027-04-16",
          [
            "- Meningokokken B, 2. Dosis",
            "- Pneumokokken, 2. Dosis",
            "- Sechsfach-Impfung, 2. Dosis",
          ],
        ],
      ]);
    });

    it("Rotarix spät begonnen: Die 2. Dosis steht nicht in einem Termin nach ihrem letzten Tag", () => {
      const vaccinations = [
        "rotarix",
        "infanrix-hexa",
        "prevenar-20",
        "bexsero",
      ].map((id) => shot("2027-05-27", id)); // mit 19 Wochen
      const reminders = joint(childInput("2027-06-01", { vaccinations }));
      expect(reminders.slice(0, 2).map((r) => [r.ref, linesOf(r)])).toEqual([
        [
          refOf("appointment", "2027-06-24"),
          ["- Rotaviren, 2. Dosis (spätestens 01.07.2027)"],
        ],
        [
          refOf("appointment", "2027-07-27"),
          [
            "- Meningokokken B, 2. Dosis",
            "- Pneumokokken, 2. Dosis",
            "- Sechsfach-Impfung, 2. Dosis",
          ],
        ],
      ]);
    });

    // Einen Termin im Kalender ändert die App nicht mehr, das GTD bekommt die neue Liste.
    const end = target === "Kalender" ? `\n${NOTE}` : "";

    it("Titel und Beschreibung", () => {
      const [rsv, first] = run(childInput("2027-01-20"));
      expect(first).toMatchObject({
        title: "Anna: Impftermin beim Kinderarzt ausmachen (ab 14.03.2027)",
        description:
          "Fällig ab 14.03.2027 laut STIKO:\n- Meningokokken B, 1. Dosis\n- Pneumokokken, 1. Dosis\n- Rotaviren, 1. Dosis (spätestens 08.04.2027)\n- Sechsfach-Impfung, 1. Dosis" +
          end,
        checklist: [
          "Termin beim Arzt ausmachen",
          target === "GTD"
            ? "Termin als Kalender-Aktion eintragen, Impfpass mitnehmen"
            : "Impfpass zum Termin mitnehmen",
          "Nach der Impfung in ImpfPass eintragen",
        ],
      });
      // Auch eine einzige Impfung ist eine gemeinsame Erinnerung.
      expect(rsv).toMatchObject({
        title: "Anna: Impftermin beim Kinderarzt ausmachen (ab 14.01.2027)",
        description:
          "Fällig ab 14.01.2027 laut STIKO:\n- RSV-Schutz (Antikörper) (spätestens 31.03.2027)" +
          end,
      });
    });

    it(`der Satz „${NOTE}“ steht nur im Kalender, und dort nur in gemeinsamen Erinnerungen`, () => {
      const vaccinations = infanrix("2029-04-01", "2029-06-01");
      const who = person(BIRTH, {
        chronicIllness: true,
        job: { animalContact: true },
      });
      const all = run(childInput("2029-06-01", { vaccinations, who }));
      const withNote = all.filter((r) => JSON.stringify(r).includes(NOTE));
      expect(all.filter(isJoint)).toHaveLength(2);
      expect(all.length).toBeGreaterThan(8);
      expect(withNote).toEqual(
        target === "Kalender" ? all.filter(isJoint) : [],
      );
    });

    it("die Kennung hängt nur an Profil und Termin", () => {
      const at = childInput("2027-01-20");
      const ref = "ip-1ada241f7432daec"; // mit SHA-256 nachgerechnet
      expect(refOf("appointment", "2027-03-14")).toBe(ref);
      expect(refsOf(run(at))).toContain(ref);
      expect(refsAndDays(run(childInput("2027-01-21")))).toEqual(
        refsAndDays(run(at)),
      );
      expect(refsOf(run({ ...at, personName: "Ben" }))).toEqual(
        refsOf(run(at)),
      );
      expect(refsOf(run({ ...at, personId: "p2" }))).not.toContain(ref);
      // Fällt etwas weg, das den Termin nicht verschiebt, bleibt sie auch.
      const fewer = at.recommendations.filter((r) => r.id !== "rotavirus");
      expect(
        withRef({ ...at, recommendations: fewer }, ref).map(linesOf),
      ).toEqual([
        [
          "- Meningokokken B, 1. Dosis",
          "- Pneumokokken, 1. Dosis",
          "- Sechsfach-Impfung, 1. Dosis",
        ],
      ]);
    });

    it("Überfälliges bleibt mit seinem Termin dabei", () => {
      expect(refsAndDays(joint(childInput("2028-03-20")))).toEqual([
        [refOf("appointment", "2027-03-14"), "2027-02-14"],
        [refOf("appointment", "2027-12-14"), "2027-11-16"],
      ]);
    });

    it("ab 15 heißt es „beim Arzt“, die Kennung bleibt", () => {
      const before = joint(childInput("2042-01-13"));
      const after = joint(childInput("2042-01-14"));
      const titles = (who: string) =>
        ["14.03.2027", "14.12.2027"].map(
          (day) => `Anna: Impftermin beim ${who} ausmachen (ab ${day})`,
        );
      expect(before.map((r) => r.title)).toEqual(titles("Kinderarzt"));
      expect(after.map((r) => r.title)).toEqual(titles("Arzt"));
      expect(refsOf(before)).toEqual([
        refOf("appointment", "2027-03-14"),
        refOf("appointment", "2027-12-14"),
      ]);
      expect(refsOf(after)).toEqual(refsOf(before));
    });

    it.each([
      ["nie geimpft", []],
      ["zwei Dosen gegeben", infanrix("2027-03-14", "2027-05-14")],
    ])(
      "am 2. Geburtstag bleiben die Kennungen offener Erinnerungen: %s",
      (_, vaccinations) => {
        const before = run(childInput("2029-01-13", { vaccinations }));
        const after = run(childInput("2029-01-14", { vaccinations }));
        expect(before.filter(isJoint)).toHaveLength(2);
        expect(refsAndDays(after)).toEqual(refsAndDays(before));
      },
    );

    it("am Tag vor dem 2. Geburtstag fällig: gemeinsam, am Geburtstag selbst: einzeln", () => {
      const reminders = run(
        withRecs("2028-10-01", [
          rec({ id: "tbe", dueDate: "2029-01-13" }),
          rec({ id: "hepatitis_a", dueDate: "2029-01-14" }),
        ]),
      );
      expect(refsOf(reminders).sort()).toEqual(
        [
          refOf("appointment", "2029-01-13"),
          refOf("hepatitis_a", null, "2029-01-14"),
        ].sort(),
      );
    });

    it("ungeimpft am 5. Geburtstag: gemeinsame Erinnerung mit gleicher Kennung, die Zeilen nennen einzelne Impfungen", () => {
      const lines = (today: ISODate) =>
        withRef(childInput(today), refOf("appointment", "2027-03-14")).map(
          linesOf,
        );
      expect(lines("2032-01-13")).toEqual([
        ["- Meningokokken B, 1. Dosis", "- Sechsfach-Impfung, 1. Dosis"],
      ]);
      expect(lines("2032-01-14")).toEqual([
        [
          "- Hepatitis B, 1. Dosis",
          "- Keuchhusten, 1. Dosis",
          "- Kinderlähmung (Polio), 1. Dosis",
          "- Tetanus und Diphtherie, 1. Dosis",
        ],
      ]);
    });

    it("liegen Teile einer Karte in verschiedenen Terminen, stehen sie einzeln da", () => {
      const part = (id: RecommendationId, dueDate: ISODate | null) =>
        rec({ id, status: "protected", dueDate });
      const reminders = joint(
        withRecs("2027-02-01", [
          part("td", "2027-06-01"),
          part("pertussis", "2027-06-01"),
          part("polio", "2027-09-01"),
          part("hib", "2027-09-01"),
          part("hepatitis_b", null),
        ]),
      );
      expect(reminders.map(linesOf)).toEqual([
        ["- Keuchhusten", "- Tetanus und Diphtherie"],
        ["- Hib", "- Kinderlähmung (Polio)"],
      ]);
    });

    it("Abgelehntes und Karten zum Besprechen gehören nicht dazu", () => {
      const [, first] = joint(
        childInput("2027-01-20", {
          decisions: [
            {
              personId: "p1",
              recommendationId: "hepatitis_b",
              kind: "declined",
              at: "2027-01-15T10:00:00.000Z",
            },
          ],
        }),
      );
      expect(linesOf(first)).toContain("- Kombinationsimpfung, 1. Dosis");
      expect(first.description).not.toContain("Hepatitis B");
      const discuss = rec({
        id: "tbe",
        status: "discuss",
        dueDate: "2028-06-01",
        reason: { kind: "discuss", topic: "chronic", normalAge: 1 },
      });
      const reminders = run(withRecs("2027-01-20", [discuss]));
      expect(reminders.filter(isJoint)).toEqual([]);
      expect(refsOf(reminders)).toContain(refOf("tbe", null, "2028-06-01"));
    });
  });

  describe("hat das Kind bei einem Termin nur einen Teil bekommen, ist die Erinnerung an den Rest eine neue", () => {
    /** Zeilen und Kennung der Erinnerung, die Meningokokken B nennt. */
    const menB = (today: ISODate, vaccinations: Vaccination[]) =>
      joint(childInput(today, { vaccinations }))
        .filter((r) => r.description.includes("Meningokokken B, 1. Dosis"))
        .map((r) => [r.ref, r.day, linesOf(r)]);

    it("die Kennung nennt dann auch den ersten Impftag seit dem Termin", () => {
      const given = infanrix("2027-03-14");
      const rest = [
        "- Meningokokken B, 1. Dosis",
        "- Pneumokokken, 1. Dosis",
        "- Rotaviren, 1. Dosis (spätestens 08.04.2027)",
      ];
      expect(menB("2027-03-14", [])).toEqual([
        [
          refOf("appointment", "2027-03-14"),
          "2027-02-14",
          [...rest, "- Sechsfach-Impfung, 1. Dosis"],
        ],
      ]);
      const after = [
        [refOf("appointment", "2027-03-14", "2027-03-14"), "2027-02-14", rest],
      ];
      expect(menB("2027-03-14", given)).toEqual(after);
      expect(menB("2027-04-08", given)).toEqual(after);
    });

    // Fällig bleibt in jedem Fall der 14.03.
    it.each<[string, Vaccination[], ISODate | null]>([
      ["am Tag davor", [shot("2027-03-13", "beyfortus")], null],
      ["am Termin", [shot("2027-03-14", "beyfortus")], "2027-03-14"],
      ["heute", [shot("2027-05-10", "beyfortus")], "2027-05-10"],
      ["erst morgen", [shot("2027-05-11", "beyfortus")], null],
      [
        "zweimal, es zählt die erste",
        [shot("2027-04-20", "beyfortus"), shot("2027-03-20", "engerix-b")],
        "2027-03-20",
      ],
      [
        "davor und danach",
        [shot("2027-03-01", "beyfortus"), shot("2027-03-20", "engerix-b")],
        "2027-03-20",
      ],
      [
        "„April 2027“ liegt ganz danach",
        [shot("2027-04-20", "beyfortus", "month")],
        "2027-04-01",
      ],
      [
        "„März 2027“ beginnt davor",
        [shot("2027-03-20", "beyfortus", "month")],
        null,
      ],
      ["„2027“ beginnt davor", [shot("2027-04-01", "beyfortus", "year")], null],
      ["Grippe", [shot("2027-04-01", "influvac")], null],
      ["COVID-19", [shot("2027-04-01", "comirnaty")], null],
      ["erst ab 9 vorgesehen: HPV", [shot("2027-04-01", "gardasil-9")], null],
      [
        "erst ab 12 vorgesehen: Meningokokken ACWY",
        [shot("2027-04-01", "nimenrix")],
        null,
      ],
      [
        "keine Empfehlung für Kinder: Tollwut",
        [freeShot("2027-04-01", ["rabies"])],
        null,
      ],
    ])("es zählt, was seit dem Termin gegeben ist: %s", (_, given, day) => {
      expect(menB("2027-05-10", given).map(([ref]) => ref)).toEqual([
        refOf("appointment", "2027-03-14", ...(day ? [day] : [])),
      ]);
    });

    it("eine Angabe nur mit Jahr zählt, wenn das ganze Jahr nach dem Termin liegt", () => {
      const refs = (year: string) =>
        refsOf(
          joint(
            childInput("2028-02-01", {
              vaccinations: [shot(`${year}-01-01`, "beyfortus", "year")],
            }),
          ),
        );
      expect(refs("2028")).toContain(
        refOf("appointment", "2027-12-14", "2028-01-01"),
      );
      expect(refs("2027")).toContain(refOf("appointment", "2027-12-14"));
    });

    it("ein zweiter Impftag, an dem wieder etwas fehlt, ändert die Kennung nicht noch einmal", () => {
      const first = infanrix("2027-03-14");
      const second = shot("2027-03-29", "prevenar-20");
      const [[ref, , lines]] = menB("2027-03-29", [...first, second]);
      expect(ref).toBe(refOf("appointment", "2027-03-14", "2027-03-14"));
      expect(lines).toEqual([
        "- Meningokokken B, 1. Dosis",
        "- Rotaviren, 1. Dosis (spätestens 08.04.2027)",
      ]);
    });

    it("wird die gezählte Impfung gelöscht, gilt wieder die frühere Kennung", () => {
      const beyfortus = shot("2027-01-14", "beyfortus");
      const [counted] = infanrix("2027-03-14");
      const refs = (...given: Vaccination[]) =>
        menB("2027-03-20", [beyfortus, ...given]).map(([ref]) => ref);
      expect(refs(counted)).toEqual([
        refOf("appointment", "2027-03-14", "2027-03-14"),
      ]);
      expect(refs()).toEqual([refOf("appointment", "2027-03-14")]);
    });

    it("ebenso, wenn nur noch fehlt, was am gezählten Tag nicht möglich war", () => {
      const partly = [
        shot("2027-02-25", "rotarix"),
        ...["infanrix-hexa", "prevenar-20"].map((id) => shot("2027-03-14", id)),
      ];
      const refs = (today: ISODate, vaccinations: Vaccination[]) =>
        joint(childInput(today, { vaccinations }))
          .filter((r) => r.description.includes("Rotaviren, 2. Dosis"))
          .map((r) => r.ref);
      expect(refs("2027-03-14", partly)).toEqual([
        refOf("appointment", "2027-03-25", "2027-03-14"),
      ]);
      // Die 2. Dosis Rotaviren ist erst ab dem 25.03. möglich.
      const next = [...partly, shot("2027-03-20", "bexsero")];
      expect(refs("2027-03-20", next)).toEqual([
        refOf("appointment", "2027-03-25"),
      ]);
    });

    it.each([
      ["Rotarix", ["2027-02-25", "2027-03-25"], "rotarix"],
      ["RotaTeq", ["2027-02-25", "2027-03-25", "2027-04-22"], "rotateq"],
    ])(
      "nach Plan geimpft, %s: An keinem Impftag wird eine Kennung ersetzt",
      (_, rota, id) => {
        const visits: [ISODate, string[]][] = [
          ["2027-01-14", ["beyfortus"]],
          ...rota.map((day): [ISODate, string[]] => [day, [id]]),
          ["2027-03-14", ["infanrix-hexa", "prevenar-20", "bexsero"]],
          ["2027-05-14", ["infanrix-hexa", "prevenar-20", "bexsero"]],
          [
            "2027-12-14",
            ["infanrix-hexa", "prevenar-20", "priorix", "varivax"],
          ],
          ["2028-01-14", ["bexsero"]],
          ["2028-04-14", ["priorix", "varivax"]],
        ];
        const shots = visits.flatMap(([day, ids]) =>
          ids.map((x) => shot(day, x)),
        );
        let seen = 0;
        for (const [day] of visits) {
          const vaccinations = shots.filter((v) => v.date <= day);
          for (const r of joint(childInput(day, { vaccinations }))) {
            const due = /ab (\d\d)\.(\d\d)\.(\d{4})\)$/.exec(r.title)!;
            expect(r.ref).toBe(
              refOf("appointment", `${due[3]}-${due[2]}-${due[1]}`),
            );
            seen += 1;
          }
        }
        expect(seen).toBeGreaterThan(8);
      },
    );
  });

  describe("ab dem 2. Geburtstag eine Erinnerung je Impfung", () => {
    const PARTS = ["td", "pertussis", "polio", "hepatitis_b", "hib"] as const;
    // Hib ist mit der 1. Dosis abgeschlossen.
    const catchUp = infanrix("2029-04-01", "2029-06-01");
    const REF = "ip-405bcae52aceabd6"; // mit SHA-256 nachgerechnet

    it("3. Dosis am 01.12.2029: eine Erinnerung für die vier offenen Bestandteile, 28 Tage vorher", () => {
      const at = childInput("2029-06-01", { vaccinations: catchUp });
      expect(refOf("combination", 3, "2029-12-01")).toBe(REF);
      expect(withRef(at, REF)).toMatchObject([
        {
          day: "2029-11-03",
          title:
            "Anna: Kombinationsimpfung, 3. Dosis, Termin beim Arzt ausmachen",
          description:
            target === "GTD"
              ? "Frühestens ab 01.12.2029 laut STIKO, Stand Epid Bull 4/2026."
              : "Frühestens ab 01.12.2029 laut STIKO (Epid Bull 4/2026).",
        },
      ]);
      expect(withRef(at, REF)[0].checklist).toHaveLength(3);
      const refs = refsOf(run(at));
      for (const id of PARTS)
        expect(refs).not.toContain(refOf(id, 3, "2029-12-01"));
    });

    it("am 5. Geburtstag bleibt die Kennung dieser Erinnerung gleich", () => {
      const at = (today: ISODate) =>
        run(childInput(today, { vaccinations: catchUp }));
      const before = at("2032-01-13");
      const after = at("2032-01-14");
      expect(refsOf(before)).toContain(REF);
      expect(after.find((r) => r.ref === REF)).toEqual(
        before.find((r) => r.ref === REF),
      );
      // Meningokokken B vom 14.03.2027 sind ab heute nicht mehr vorgesehen.
      const menB = refOf("appointment", "2027-03-14", "2029-04-01");
      expect(refsOf(before)).toContain(menB);
      expect(refsAndDays(after)).toEqual(
        refsAndDays(before).filter(([ref]) => ref !== menB),
      );
    });

    const second = (id: RecommendationId, dueDate: ISODate) =>
      rec({
        id,
        dose: { number: 2, of: 3 },
        timing: "follow_up",
        dueDate,
      });

    it("vor dem 5. Geburtstag fällig: eine Erinnerung, ab dem Geburtstag jeder Bestandteil einzeln", () => {
      const at = (dueDate: ISODate) =>
        run(
          withRecs(
            "2031-10-01",
            PARTS.map((id) => second(id, dueDate)),
          ),
        );
      expect(at("2032-01-13")).toMatchObject([
        {
          ref: refOf("combination", 2, "2032-01-13"),
          title:
            "Anna: Sechsfach-Impfung, 2. Dosis, Termin beim Arzt ausmachen",
        },
      ]);
      expect(refsOf(at("2032-01-14")).sort()).toEqual(
        PARTS.map((id) => refOf(id, 2, "2032-01-14")).sort(),
      );
    });

    it("eine geschützte Karte wird nicht zusammengefasst, auch bei gleichem Termin", () => {
      const reminders = run(
        withRecs(
          "2029-10-01",
          PARTS.map((id) => ({
            ...second(id, "2029-12-01"),
            status: "protected",
          })),
        ),
      );
      expect(refsOf(reminders).sort()).toEqual(
        PARTS.map((id) => refOf(id, 2, "2029-12-01")).sort(),
      );
    });

    it("ein Bestandteil mit anderem Termin behält seine eigene Erinnerung", () => {
      const reminders = run(
        withRecs("2029-10-01", [
          ...PARTS.slice(0, 4).map((id) => second(id, "2029-12-01")),
          second("hib", "2030-01-01"),
        ]),
      );
      expect(refsAndDays(reminders)).toEqual([
        [refOf("combination", 2, "2029-12-01"), "2029-11-03"],
        [refOf("hib", 2, "2030-01-01"), "2029-12-04"],
      ]);
    });

    // Nach Plan geimpft: Alle fünf sind „geschützt“ und damit eine Karte.
    const complete = infanrix("2027-03-14", "2027-05-14", "2027-12-14");

    it.each([
      [6, "2031-07-14", "2035-07-14"],
      [3, "2031-10-14", "2035-10-14"],
    ])(
      "Auffrischungen mit 5 und 9 Jahren kommen einzeln, mit dem eingestellten Vorlauf: %i Monate",
      (leadMonths, with5, with9) => {
        const at = childInput("2029-02-01", {
          vaccinations: complete,
          leadMonths,
        });
        const daysOf = (ref: string) => withRef(at, ref).map((r) => r.day);
        expect(daysOf(refOf("td", null, "2032-01-14"))).toEqual([with5]);
        expect(daysOf(refOf("pertussis", null, "2032-01-14"))).toEqual([with5]);
        expect(daysOf(refOf("polio", null, "2036-01-14"))).toEqual([with9]);
      },
    );

    // Drei Dosen erst nach dem 5. Geburtstag: die Auffrischung folgt 5 bis 10 Jahre danach.
    const late = ["2032-02-01", "2032-03-01", "2032-09-01"].map((date) =>
      shot(date, "boostrix-polio"),
    );

    it.each<[string, RecommendationId, string, Vaccination[], ISODate]>([
      ["booster_age", "td", "Tetanus und Diphtherie", complete, "2032-01-14"],
      ["booster_age", "pertussis", "Keuchhusten", complete, "2032-01-14"],
      ["booster_age", "polio", "Kinderlähmung (Polio)", complete, "2036-01-14"],
      ["booster_range", "td", "Tetanus und Diphtherie", late, "2037-09-01"],
      ["booster_range", "pertussis", "Keuchhusten", late, "2037-09-01"],
    ])(
      "der Titel nennt die Auffrischung: %s, %s",
      (kind, id, name, vaccinations, due) => {
        const at = childInput(
          vaccinations === late ? "2032-10-01" : "2029-02-01",
          {
            vaccinations,
          },
        );
        expect(at.recommendations.find((r) => r.id === id)?.reason.kind).toBe(
          kind,
        );
        const source =
          target === "GTD"
            ? ", Stand Epid Bull 4/2026."
            : " (Epid Bull 4/2026).";
        expect(withRef(at, refOf(id, null, due))).toMatchObject([
          {
            title: `Anna: Impfung gegen ${name}, Auffrischung, Termin beim Arzt ausmachen`,
            description: `Fällig ab ${formatDate(due, "day")} laut STIKO${source}`,
          },
        ]);
      },
    );

    it("Abgelaufenes und „geschützt ohne Termin“ ergeben nichts", () => {
      const at = childInput("2032-01-14", { vaccinations: complete });
      const silent = at.recommendations.filter(
        (r) =>
          r.status === "expired" ||
          (r.status === "protected" && r.dueDate === null),
      );
      expect(silent.map((r) => `${r.id} ${r.status}`)).toEqual([
        "hib protected",
        "hepatitis_b protected",
        "pneumococcal expired",
        "meningococcal_b expired",
        "rotavirus expired",
      ]);
      expect(run({ ...at, recommendations: silent })).toEqual([]);
    });
  });

  describe("jährliche Impfungen", () => {
    const who = person(BIRTH, { job: { animalContact: true } });
    const flu = (today: ISODate, ...dates: ISODate[]) =>
      run(
        childInput(today, {
          who,
          vaccinations: dates.map((date) => shot(date, "influvac")),
        }),
      ).filter((r) => r.title.includes("Grippe"));
    const season = (label: string) => refOf("influenza", null, label);

    it("Grippe bleibt eine eigene Erinnerung; bei ausstehender 2. Dosis bleiben die nächsten Saisons mit gleicher Kennung", () => {
      expect(refsAndDays(flu("2027-09-10"))).toEqual([
        [season("2027/28"), "2027-09-01"],
        [season("2028/29"), "2028-09-01"],
        [season("2029/30"), "2029-09-01"],
      ]);
      const pending = flu("2027-10-10", "2027-10-05");
      expect(refsAndDays(pending)).toEqual([
        [refOf("influenza", 2, "2027-11-02"), "2027-10-05"],
        [season("2028/29"), "2028-09-01"],
        [season("2029/30"), "2029-09-01"],
        [season("2030/31"), "2030-09-01"],
      ]);
      expect(pending[0].title).toBe(
        "Anna: Impfung gegen Grippe, 2. Dosis, Termin beim Arzt ausmachen",
      );
      // Mit der 2. Dosis entfällt nur deren Erinnerung.
      expect(flu("2027-11-10", "2027-10-05", "2027-11-02")).toEqual(
        pending.slice(1),
      );
    });

    it("keine gemeinsame Erinnerung nennt Grippe oder COVID-19", () => {
      const at = childInput("2027-10-10", {
        who,
        vaccinations: [shot("2027-10-05", "influvac")],
        decisions: [
          {
            personId: "p1",
            recommendationId: "covid19",
            kind: "doctor_recommends",
            at: "2027-08-01T10:00:00.000Z",
          },
        ],
      });
      const text = JSON.stringify(joint(at));
      expect(text).toContain("Sechsfach-Impfung");
      expect(text).not.toMatch(/Grippe|COVID/);
      expect(refsOf(run(at))).toContain(refOf("covid19", null, "2027/28"));
    });
  });

  describe("Fragen an die Praxis", () => {
    const UNCLEAR =
      "Aus dem Impfpass lässt sich hier nicht ablesen, wie es weitergeht. Das entscheidet die Praxis.";
    const CHRONIC =
      "Die STIKO empfiehlt diese Impfungen bei manchen Erkrankungen früher oder zusätzlich. Ob das für Anna gilt, entscheidet die Ärztin oder der Arzt.";
    const ANSWER = "Antworten in ImpfPass eintragen";
    // Mit 2, 4 und 6 Monaten: Der Abstand vor der letzten Dosis ist zu kurz.
    const DATES = ["2027-03-14", "2027-05-14", "2027-07-14"];
    const pneumococcal = DATES.map((date) => shot(date, "prevenar-20"));
    const ill = person(BIRTH, { chronicIllness: true });
    const questionsAt = (options: Parameters<typeof childInput>[1]) =>
      run(childInput("2027-08-01", options)).filter(isQuestions);

    it("unklare Fälle: Frage „Pneumokokken: Ist noch eine Dosis nötig?“, eigene Beschreibung", () => {
      expect(questionsAt({ vaccinations: pneumococcal })).toEqual([
        {
          ref: refOf("doctor-questions", "pneumococcal"),
          personId: "p1",
          day: null,
          title: "Anna: Beim nächsten Arztbesuch nach Impfungen fragen",
          description: UNCLEAR,
          checklist: ["Pneumokokken: Ist noch eine Dosis nötig?", ANSWER],
        },
      ]);
    });

    it("bei beiden Arten stehen beide Beschreibungen hintereinander", () => {
      expect(
        questionsAt({ vaccinations: pneumococcal, who: ill }),
      ).toMatchObject([
        {
          ref: refOf(
            "doctor-questions",
            "covid19,influenza,meningococcal_acwy,pneumococcal",
          ),
          description: `${CHRONIC} ${UNCLEAR}`,
          checklist: [
            "COVID-19 wegen einer Erkrankung?",
            "Grippe wegen einer Erkrankung?",
            "Meningokokken ACWY schon jetzt?",
            "Pneumokokken: Ist noch eine Dosis nötig?",
            ANSWER,
          ],
        },
      ]);
    });

    it("ohne unklaren Fall bleibt die Beschreibung, wie sie ist", () => {
      expect(questionsAt({ who: ill })).toMatchObject([
        { description: CHRONIC },
      ]);
    });

    it.each<[string, ISODate, Vaccination[], string]>([
      // Am 08.04. ist Anna 12 Wochen alt.
      ["noch keine Dosis", "2027-04-09", [], "Ist die Impfung noch möglich?"],
      [
        "Impfstoff fehlt",
        "2027-07-10",
        [freeShot("2027-03-01", ["rotavirus"])],
        "Ist noch eine Dosis nötig?",
      ],
      [
        "gemischt",
        "2027-05-10",
        [shot("2027-03-01", "rotarix"), shot("2027-04-01", "rotateq")],
        "Ist noch eine Dosis nötig?",
      ],
    ])("Rotaviren, %s", (_, today, vaccinations, question) => {
      expect(
        run(childInput(today, { vaccinations })).filter(isQuestions),
      ).toMatchObject([
        {
          ref: refOf("doctor-questions", "rotavirus"),
          description: UNCLEAR,
          checklist: [`Rotaviren: ${question}`, ANSWER],
        },
      ]);
    });

    it("unklare Sechsfach-Impfung ergibt eine Frage", () => {
      expect(questionsAt({ vaccinations: infanrix(...DATES) })).toMatchObject([
        {
          // Die Kennung nennt weiter alle fünf Empfehlungen.
          ref: refOf("doctor-questions", "hepatitis_b,hib,pertussis,polio,td"),
          description: UNCLEAR,
          checklist: ["Sechsfach-Impfung: Ist noch eine Dosis nötig?", ANSWER],
        },
      ]);
    });
  });
});

describe("Kalender, wenn ein Kind Impfungen bekommt", () => {
  const eventsAt = (today: ISODate, vaccinations: Vaccination[]) =>
    calendarEvents(
      remindersFor(childInput(today, { vaccinations }), T.calendar.reminders),
      today,
    );

  /** Alles steht seit `before` im Kalender. Was ist nach den Impfungen anders? */
  function changes(
    before: { today: ISODate; given: Vaccination[] },
    after: { today: ISODate; given: Vaccination[] },
  ) {
    const { put } = applyCalendarChanges(
      [],
      { add: eventsAt(before.today, before.given), drop: [] },
      "2027-01-20T10:00:00.000Z",
    );
    const { add, remove, expired } = pendingCalendarChanges(
      eventsAt(after.today, [...before.given, ...after.given]),
      put,
      after.today,
    );
    const uids = [...add, ...remove].map((e) => e.uid).concat(expired);
    expect(new Set(uids).size).toBe(uids.length);
    return {
      add: add.map((e) => [e.date, ...e.notes.split("\n\n")[0].split("\n")]),
      remove: remove.map((e) => [e.date, e.title]),
      expired: expired.length,
    };
  }
  const NOTHING = { today: "2027-01-20", given: [] };

  const SECOND = [
    "2027-04-16",
    "Fällig ab 14.05.2027 laut STIKO:",
    "- Sechsfach-Impfung, 2. Dosis",
    NOTE,
  ];
  /** Der RSV-Schutz fehlt noch, auch er ist nach einem Impftag ein neuer Eintrag. */
  const rsv = (date: ISODate) => [
    date,
    "Fällig ab 14.01.2027 laut STIKO:",
    "- RSV-Schutz (Antikörper) (spätestens 31.03.2027)",
    NOTE,
  ];
  const rest = (date: ISODate) => [
    date,
    "Fällig ab 14.03.2027 laut STIKO:",
    "- Meningokokken B, 1. Dosis",
    "- Pneumokokken, 1. Dosis",
    "- Rotaviren, 1. Dosis (spätestens 08.04.2027)",
    NOTE,
  ];
  const title = (day: string) =>
    `Anna: Impftermin beim Kinderarzt ausmachen (ab ${day})`;

  it("behält der Rest seinen Termin, ist er trotzdem neu, und der alte Eintrag fällt weg", () => {
    const { add, ...gone } = changes(NOTHING, {
      today: "2027-03-20",
      given: infanrix("2027-03-14"),
    });
    expect(add).toHaveLength(3);
    expect(add).toEqual(
      expect.arrayContaining([rsv("2027-03-21"), rest("2027-03-21"), SECOND]),
    );
    // Der 14.02. und der Tag des RSV-Schutzes sind vorbei, zu löschen ist nichts.
    expect(gone).toEqual({ remove: [], expired: 2 });
  });

  it("liegt der alte Eintrag noch nicht zurück, steht er unter „Nicht mehr nötig“", () => {
    // Am Tag vor dem Arzttermin gespeichert, beide Einträge liegen auf dem 14.03.
    const { add, remove, expired } = changes(
      { today: "2027-03-13", given: [] },
      { today: "2027-03-14", given: infanrix("2027-03-14") },
    );
    expect(add).toHaveLength(3);
    expect(add).toEqual(
      expect.arrayContaining([rsv("2027-03-15"), rest("2027-03-15"), SECOND]),
    );
    expect(remove.sort()).toEqual([
      ["2027-03-14", title("14.01.2027")],
      ["2027-03-14", title("14.03.2027")],
    ]);
    expect(expired).toBe(0);
  });

  it("ist auch der Rest gegeben, fällt sein Eintrag weg, neu sind nur weitere Dosen", () => {
    const { add, remove } = changes(
      { today: "2027-03-20", given: infanrix("2027-03-14") },
      {
        today: "2027-03-21",
        given: ["beyfortus", "prevenar-20", "bexsero", "rotarix"].map((id) =>
          shot("2027-03-21", id),
        ),
      },
    );
    expect(remove).toContainEqual(["2027-03-21", title("14.03.2027")]);
    expect(remove).toContainEqual(["2027-03-21", title("14.01.2027")]);
    expect(add.length).toBeGreaterThan(0);
    expect(add.flat().join("\n")).not.toMatch(/1\. Dosis|RSV/);
  });

  it("eine nachgetragene Impfung von vor dem Termin ändert nichts an den anderen", () => {
    expect(
      changes(
        { today: "2027-03-20", given: infanrix("2027-03-14") },
        { today: "2027-03-20", given: [shot("2027-01-20", "beyfortus")] },
      ),
    ).toEqual({
      add: [],
      // Weg fällt nur der Eintrag für den RSV-Schutz selbst.
      remove: [["2027-03-21", title("14.01.2027")]],
      expired: 0,
    });
  });

  it("hat der Rest einen früheren Termin, ist er neu, und der alte fällt weg", () => {
    // Von diesem Termin fehlen nur die Rotaviren noch, sie waren am 25.02. fällig.
    const given = ["infanrix-hexa", "prevenar-20", "bexsero"].map((id) =>
      shot("2027-03-14", id),
    );
    const { add, ...gone } = changes(NOTHING, { today: "2027-03-20", given });
    expect(add).toHaveLength(3);
    expect(add).toEqual(
      expect.arrayContaining([
        rsv("2027-03-21"),
        [
          "2027-03-21",
          "Fällig ab 25.02.2027 laut STIKO:",
          "- Rotaviren, 1. Dosis (spätestens 08.04.2027)",
          NOTE,
        ],
        [
          "2027-04-16",
          "Fällig ab 14.05.2027 laut STIKO:",
          "- Meningokokken B, 2. Dosis",
          "- Pneumokokken, 2. Dosis",
          "- Sechsfach-Impfung, 2. Dosis",
          NOTE,
        ],
      ]),
    );
    expect(gone).toEqual({ remove: [], expired: 2 });
  });

  it("kommen Dosen zu einem gespeicherten Termin dazu, ist er nicht neu; sein Text verweist auf ImpfPass", () => {
    const january = {
      today: "2027-01-21",
      given: [shot("2027-01-14", "beyfortus")],
    };
    const saved = eventsAt(january.today, january.given).find(
      (e) => e.date === "2027-11-16",
    );
    expect(saved?.notes.split("\n\n")[0].split("\n")).toEqual([
      "Fällig ab 14.12.2027 laut STIKO:",
      "- Masern, Mumps, Röteln, 1. Dosis",
      "- Windpocken, 1. Dosis",
      NOTE,
    ]);

    const may = {
      today: "2027-05-15",
      given: [...january.given, ...onTimeUntilMay()],
    };
    // Im Mai gehören auch die 3. Dosen zu diesem Termin.
    const now = eventsAt(may.today, may.given).find(
      (e) => e.date === "2027-11-16",
    );
    expect(now?.uid).toBe(saved?.uid);
    expect(now?.notes).toContain(
      "\n- Pneumokokken, 3. Dosis\n- Sechsfach-Impfung, 3. Dosis\n",
    );
    // Neu ist nur der Termin danach, weg der für die 1. Dosen im März.
    expect(changes(january, may)).toEqual({
      add: [
        [
          "2027-12-17",
          "Fällig ab 14.01.2028 laut STIKO:",
          "- Meningokokken B, 3. Dosis",
          NOTE,
        ],
      ],
      remove: [],
      expired: 1,
    });
  });

  it("wird eine Impfung nach dem Speichern wieder angezeigt, ist ihr Termin nicht neu; sein Text sagt, dass etwas dazukommen kann", () => {
    const today = "2027-06-01";
    const varicella: Decision = {
      personId: "p1",
      recommendationId: "varicella",
      kind: "declined",
      at: "2027-05-20T10:00:00.000Z",
    };
    const december = (decisions: Decision[]) => {
      const events = calendarEvents(
        remindersFor(childInput(today, { decisions }), T.calendar.reminders),
        today,
      );
      return events.find((e) => e.date === "2027-11-16")!;
    };
    const saved = december([varicella]);
    const now = december([]);
    expect(saved.notes).not.toContain("Windpocken");
    expect(saved.notes).toContain(NOTE);
    expect(now.notes).toContain("- Windpocken, 1. Dosis");
    expect(now.uid).toBe(saved.uid);
  });

  it("eine späte Dosis verschiebt einen künftigen Termin: ein neuer, der alte zum Löschen", () => {
    expect(
      changes(
        { today: "2027-06-01", given: infanrix("2027-03-14") },
        { today: "2027-07-01", given: infanrix("2027-07-01") },
      ),
    ).toEqual({
      add: [
        [
          "2027-12-04",
          "Fällig ab 01.01.2028 laut STIKO:",
          "- Masern, Mumps, Röteln, 1. Dosis",
          "- Sechsfach-Impfung, 3. Dosis",
          "- Windpocken, 1. Dosis",
          NOTE,
        ],
      ],
      remove: [
        [
          "2027-11-16",
          "Anna: Impftermin beim Kinderarzt ausmachen (ab 14.12.2027)",
        ],
      ],
      // Der Termin für die 2. Dosis
      expired: 1,
    });
  });
});

/** Kennung, Tag, Titel und Beschreibung, festgehalten vor den Erinnerungen für Kinder. */
const ADULT: [string, ISODate | null, string, string][] = [
  [
    "ip-32664d05dd97ce3b",
    null,
    "Anna: Beim nächsten Arztbesuch nach Impfungen fragen",
    "Die STIKO empfiehlt diese Impfungen bei manchen Erkrankungen früher oder zusätzlich. Ob das für Anna gilt, entscheidet die Ärztin oder der Arzt.",
  ],
  [
    "ip-c2aec4976a8547ce",
    "2020-05-04",
    "Anna: Impfung gegen Tetanus und Diphtherie, 2. Dosis, Termin beim Arzt ausmachen",
    "Frühestens ab 01.06.2020, spätestens bis 29.06.2020 laut STIKO (Epid Bull 4/2026).",
  ],
  [
    "ip-e0b3dc5eddba3931",
    "2020-05-07",
    "Anna: Impfung gegen Kinderlähmung (Polio), 2. Dosis, Termin beim Arzt ausmachen",
    "Frühestens ab 04.06.2020 laut STIKO (Epid Bull 4/2026).",
  ],
  [
    "ip-2bf42484ebf3c4fa",
    "2029-11-04",
    "Anna: Impfung gegen Gürtelrose, 1. Dosis, Termin beim Arzt ausmachen",
    "Fällig ab 04.05.2030 (60. Geburtstag) laut STIKO (Epid Bull 4/2026).",
  ],
  [
    "ip-b319b0ddcd78166a",
    "2029-11-04",
    "Anna: Impfung gegen Pneumokokken, Termin beim Arzt ausmachen",
    "Fällig ab 04.05.2030 (60. Geburtstag) laut STIKO (Epid Bull 4/2026).",
  ],
  [
    "ip-1fb98ef16aa6f3ca",
    "2030-09-01",
    "Anna: Impfung gegen Grippe, Saison 2030/31, Termin beim Arzt ausmachen",
    "Jährliche Impfung für die Saison 2030/31 laut STIKO (Epid Bull 4/2026).",
  ],
  [
    "ip-c36557b9bcba32ed",
    "2031-09-01",
    "Anna: Impfung gegen Grippe, Saison 2031/32, Termin beim Arzt ausmachen",
    "Jährliche Impfung für die Saison 2031/32 laut STIKO (Epid Bull 4/2026).",
  ],
  [
    "ip-55be1044183bbe93",
    "2032-09-01",
    "Anna: Impfung gegen Grippe, Saison 2032/33, Termin beim Arzt ausmachen",
    "Jährliche Impfung für die Saison 2032/33 laut STIKO (Epid Bull 4/2026).",
  ],
  [
    "ip-57939117e6f77182",
    "2044-11-04",
    "Anna: Impfung gegen RSV, Termin beim Arzt ausmachen",
    "Fällig ab 04.05.2045 (75. Geburtstag) laut STIKO (Epid Bull 4/2026).",
  ],
  [
    "ip-98ad4882a2319ca3",
    "2045-09-01",
    "Anna: Impfung gegen COVID-19, Saison 2045/46, Termin beim Arzt ausmachen",
    "Jährliche Impfung für die Saison 2045/46 laut STIKO (Epid Bull 28/2026).",
  ],
  [
    "ip-199715182ae17270",
    "2046-09-01",
    "Anna: Impfung gegen COVID-19, Saison 2046/47, Termin beim Arzt ausmachen",
    "Jährliche Impfung für die Saison 2046/47 laut STIKO (Epid Bull 28/2026).",
  ],
  [
    "ip-2caed2aacf5a52fb",
    "2047-09-01",
    "Anna: Impfung gegen COVID-19, Saison 2047/48, Termin beim Arzt ausmachen",
    "Jährliche Impfung für die Saison 2047/48 laut STIKO (Epid Bull 28/2026).",
  ],
];

it("ohne child ist die Ausgabe unverändert", () => {
  const adult = input(
    evaluate(
      person("1970-05-04", { chronicIllness: true }),
      [shot("2020-05-04", "boostrix-polio"), shot("2026-10-01", "influvac")],
      [],
      "2026-12-23",
      RULEBOOK,
      { leadMonths: 6, seasonDay: "09-01" },
    ),
  );
  const reminders = remindersFor(adult, T.calendar.reminders);
  expect(reminders.map((r) => [r.ref, r.day, r.title, r.description])).toEqual(
    ADULT,
  );
  expect(reminders[0].checklist).toEqual([
    "COVID-19 schon jetzt?",
    "Grippe schon jetzt?",
    "Gürtelrose schon jetzt?",
    "Hepatitis B wegen einer Erkrankung?",
    "Pneumokokken schon jetzt?",
    "Antworten in ImpfPass eintragen",
  ]);
  expect(
    remindersFor({ ...adult, child: undefined }, T.calendar.reminders),
  ).toEqual(reminders);
});

describe.each(TARGETS)("Polio-Auffrischung ab 18, Ziel %s", (_, run) => {
  const polio = (vaccinations: Vaccination[]) => {
    const [open] = evaluate(
      person("2000-01-14"),
      vaccinations,
      [],
      "2026-12-23",
      RULEBOOK,
      { leadMonths: 6, seasonDay: "09-01" },
    ).filter((r) => r.id === "polio");
    return {
      reason: open.reason.kind,
      reminders: run(input([open])).map((r) => [r.ref, r.day, r.title]),
    };
  };
  const onDays = (...dates: ISODate[]) =>
    dates.map((date) => freeShot(date, ["polio"]));
  const titled = (detail: string) =>
    `Anna: Impfung gegen Kinderlähmung (Polio)${detail}, Termin beim Arzt ausmachen`;

  it("nach vier Dosen als Baby heißt sie „Auffrischung“ (S. 68, Tab. 11E)", () => {
    expect(
      polio(onDays("2000-03-14", "2000-04-14", "2000-05-14", "2001-01-14")),
    ).toEqual({
      reason: "polio_booster",
      reminders: [
        [
          refOf("polio", null, "2011-01-14"),
          "2010-07-14",
          titled(", Auffrischung"),
        ],
      ],
    });
  });

  it("nach drei Dosen bleibt der Titel wie vor 1.4", () => {
    expect(polio(onDays("2000-03-14", "2000-04-14", "2001-01-14"))).toEqual({
      reason: "series",
      reminders: [
        [refOf("polio", null, "2011-01-14"), "2010-07-14", titled("")],
      ],
    });
  });

  // 1.3 zählte zwei Einträge mit derselben Jahreszahl als eine Dosis, hier also drei.
  it("mit derselben Jahreszahl eingetragen: Die Kennung bleibt wie in 1.3, nur der Titel ist neu", () => {
    const years = ["2000", "2001", "2001", "2002"].map((year) =>
      shot(`${year}-01-01`, "ipv-merieux", "year"),
    );
    expect(polio(years)).toEqual({
      reason: "polio_booster",
      reminders: [
        [
          refOf("polio", null, "2012-01-01"),
          "2011-07-01",
          titled(", Auffrischung"),
        ],
      ],
    });
  });
});

describe("Titel der gemeinsamen Erinnerung nennt den Termin", () => {
  const BORN = "2026-10-14";
  const TODAY = "2026-12-23";
  const emil = (vaccinations: Vaccination[]): RemindersInput => ({
    ...input(
      evaluate(person(BORN), vaccinations, [], TODAY, RULEBOOK, {
        leadMonths: 6,
        seasonDay: "09-01",
      }),
    ),
    personName: "Emil",
    child: { birthDate: BORN, today: TODAY, vaccinations },
  });
  const title = (day: string) =>
    `Emil: Impftermin beim Kinderarzt ausmachen (ab ${day})`;

  describe.each(TARGETS)("Ziel %s", (_, run) => {
    const events = (vaccinations: Vaccination[]) =>
      calendarEvents(run(emil(vaccinations)), TODAY);

    it("alle Termine eines Tages heißen verschieden", () => {
      const all = events([]);
      const tomorrow = all.filter((e) => e.date === "2026-12-24");
      expect(tomorrow.map((e) => e.title)).toEqual(
        expect.arrayContaining([title("14.10.2026"), title("14.12.2026")]),
      );
      expect(new Set(all.map((e) => `${e.date} ${e.title}`)).size).toBe(
        all.length,
      );
    });

    it.each([
      // Der Termin vom 14.12. bleibt, davon war noch nichts möglich.
      ["2026-11-24", ["14.10.2026"]],
      // Die Rotaviren waren ab dem 25.11. möglich und fehlen, der Rest ist deshalb neu.
      ["2026-11-25", ["14.10.2026", "14.12.2026"]],
      ["2026-12-22", ["14.10.2026", "14.12.2026"]],
    ])("RSV-Schutz am %s: zum Löschen nennt sie %j", (given, days) => {
      const { put } = applyCalendarChanges(
        [],
        { add: events([]), drop: [] },
        "2026-12-23T10:00:00.000Z",
      );
      const { remove } = pendingCalendarChanges(
        events([shot(given, "beyfortus")]),
        put,
        TODAY,
      );
      expect(remove.map((e) => e.title).sort()).toEqual(days.map(title));
    });
  });
});
