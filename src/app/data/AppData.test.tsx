import type { ComponentProps } from "react";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { openDB } from "idb";
import { addYears } from "@/core/dates";
import {
  createBackup,
  parseBackup,
  serializeBackup,
} from "@/core/formats/backup";
import { gtdFeature } from "@/app/gtd/feature";
import { applyHandoverAll, pendingChangesAll } from "@/core/gtd/handover";
import { remindersFor as gtdRemindersFor } from "@/core/gtd/reminders";
import {
  DEFAULT_ANSWERS,
  DEFAULT_SETTINGS,
  type CalendarState,
  type GtdConnection,
  type GtdSent,
  type Person,
  type RuleState,
  type Settings,
  type Vaccination,
} from "@/core/model";
import { evaluate } from "@/core/rules/evaluate";
import { RULEBOOK } from "@/core/rules/rulebook";
import { nextRuleState } from "@/core/rules/ruleState";
import type {
  RecommendationId,
  Rule,
  RuleResult,
  Rulebook,
} from "@/core/rules/types";
import { DB_VERSION, dbName } from "@/core/storage/db";
import {
  openRepository,
  type DatabaseEvents,
  type Repository,
} from "@/core/storage/repository";
import {
  renderWithData,
  seed,
  testPerson,
  testVaccination,
} from "@/test/helpers";
import { AppDataProvider, useAppData, type AppData } from "./AppData";

function renderProvider(
  props: Omit<ComponentProps<typeof AppDataProvider>, "children">,
) {
  let latest: AppData | null = null;
  function Probe() {
    latest = useAppData();
    return null;
  }
  render(
    <AppDataProvider {...props}>
      <Probe />
    </AppDataProvider>,
  );
  return () => latest!;
}

it("lädt neu, wenn eine neuere Version die Datenbank öffnen will", async () => {
  const reload = vi.fn();
  const data = renderProvider({ reload });
  await waitFor(() => expect(data().status).toBe("ready"));

  const newer = await openDB(dbName(), DB_VERSION + 1);
  newer.close();

  expect(reload).toHaveBeenCalledTimes(1);
});

it("verbindet sich nach einem Abbruch der Datenbank neu", async () => {
  let events: DatabaseEvents | undefined;
  const open = vi.fn((e?: DatabaseEvents) => {
    events = e;
    return openRepository(e);
  });
  const data = renderProvider({ open });
  await waitFor(() => expect(data().status).toBe("ready"));

  act(() => events?.onTerminated?.());

  await waitFor(() => expect(open).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(data().status).toBe("ready"));
});

describe("Tagesdatum", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("liest das Datum bei Rückkehr in die App neu", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 10, 27, 23, 30));
    const data = renderProvider({});
    await waitFor(() => expect(data().status).toBe("ready"));
    expect(data().today).toBe("2026-11-27");

    vi.setSystemTime(new Date(2026, 10, 28, 7, 0));
    expect(document.visibilityState).toBe("visible");
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(data().today).toBe("2026-11-28");

    vi.setSystemTime(new Date(2026, 10, 29, 7, 0));
    act(() => {
      window.dispatchEvent(new Event("focus"));
    });
    expect(data().today).toBe("2026-11-29");
  });

  it("der Tag aus den Props hat Vorrang", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 10, 27, 12, 0));
    const data = renderProvider({ today: "2026-01-15" });
    await waitFor(() => expect(data().status).toBe("ready"));
    vi.setSystemTime(new Date(2026, 10, 28, 12, 0));
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(data().today).toBe("2026-01-15");
  });
});

/** Mit eingetragener Adresse gilt ohne weitere Wahl das Ziel „GTD“. */
const GTD_SETTINGS: Settings = {
  ...DEFAULT_SETTINGS,
  gtdUrl: "https://gtd.example/impfpass",
};

// Test-Regelwerk mit festen Regeln, damit die Tests nicht von den
// STIKO-Regeln abhängen.
const TODAY = "2026-11-27";
const OPTIONS = { leadMonths: 6, seasonDay: "09-01" };

const DUE: RuleResult = {
  status: "due",
  dueDate: null,
  latestDate: null,
  dose: null,
  timing: "normal",
  reason: { kind: "none" },
};

function testRule(id: RecommendationId, run: Rule["evaluate"]): Rule {
  return {
    id,
    diseases: [],
    source: {
      edition: "Test",
      date: "2026-01-01",
      section: "Test",
      page: null,
      url: "https://example.org/",
    },
    evaluate: run,
  };
}

/** Ohne Impfung fällig, sonst geschützt bis zehn Jahre nach der letzten. */
const tdRule = testRule("td", ({ vaccinations }) => {
  const last = vaccinations
    .map((v) => v.date)
    .sort()
    .at(-1);
  return last
    ? { ...DUE, status: "protected", dueDate: addYears(last, 10) }
    : DUE;
});
const zosterRule = testRule("zoster", () => DUE);

const V1: Rulebook = {
  version: "2026-01-01.1",
  edition: "Test",
  sources: [],
  changes: [],
  rules: [tdRule],
  childRules: [],
};
const V2: Rulebook = {
  version: "2026-06-01.1",
  edition: "Test",
  sources: [],
  changes: [
    {
      version: "2026-06-01.1",
      ids: ["zoster"],
      validSince: "2026-06-01",
      text: "Gürtelrose ist neu",
    },
  ],
  rules: [tdRule, zosterRule],
  childRules: [],
};

/** Regel-Stand, wie ihn die App mit Regelwerk v1 gespeichert hätte. */
const seenWithV1 = () =>
  nextRuleState(
    null,
    "p1",
    evaluate(testPerson(), [], [], TODAY, V1, OPTIONS),
    V1,
  );

const statusOf = (data: AppData, id: string) =>
  data.recommendations.find((r) => r.id === id)?.status;

/** Der Provider zeigt einen Regel-Stand, bevor er gespeichert ist. */
const expectStored = (state: RuleState | null) =>
  waitFor(async () =>
    expect(await (await openRepository()).getRuleState("p1")).toEqual(state),
  );

describe("Empfehlungen und Regel-Stand", () => {
  it("beim ersten Laden entsteht ein Regel-Stand ohne Hinweise", async () => {
    await seed({});
    const { data } = await renderWithData(null, "/", {
      rulebook: V2,
      today: TODAY,
    });

    await waitFor(() => expect(data().ruleState).not.toBeNull());
    expect(data().ruleState).toEqual({
      personId: "p1",
      seenVersion: V2.version,
      snapshot: [
        { id: "td", dueDate: null, dose: null, season: false },
        { id: "zoster", dueDate: null, dose: null, season: false },
      ],
      notices: [],
      child: false,
    });
    await expectStored(data().ruleState);
    expect(data().today).toBe(TODAY);
    expect(data().recommendations.map((r) => [r.id, r.status])).toEqual([
      ["td", "due"],
      ["zoster", "due"],
    ]);
  });

  it("ein neueres Regelwerk ergibt Hinweise, dismissNotices leert sie", async () => {
    await seed({ ruleStates: [seenWithV1()] });
    const first = await renderWithData(null, "/", {
      rulebook: V2,
      today: TODAY,
    });

    await waitFor(() =>
      expect(first.data().ruleState?.notices).toEqual([
        {
          kind: "new",
          recommendationId: "zoster",
          text: "Gürtelrose ist neu",
          validSince: "2026-06-01",
        },
      ]),
    );
    expect(first.data().ruleState?.seenVersion).toBe(V2.version);

    await act(() => first.data().actions.dismissNotices());
    expect(first.data().ruleState?.notices).toEqual([]);
    first.unmount();

    const again = await renderWithData(null, "/", {
      rulebook: V2,
      today: TODAY,
    });
    await waitFor(() => expect(again.data().ruleState).not.toBeNull());
    expect(again.data().ruleState?.notices).toEqual([]);
    await expectStored(again.data().ruleState);
  });

  describe("Kinderprofil", () => {
    const hibRule = testRule("hib", () => DUE);
    const rulebook: Rulebook = {
      ...V2,
      changes: [{ ...V2.changes[0], ids: ["zoster", "hib"] }],
      childRules: [tdRule, hibRule],
    };
    const BORN = "2020-03-15";
    const idsOf = (data: AppData) => data.recommendations.map((r) => r.id);

    it("bekommt nach dem Update Empfehlungen, aber keine Hinweise", async () => {
      // Bis 1.3 war der Schnappschuss unter 18 leer.
      await seed({
        persons: [testPerson({ birthDate: BORN })],
        ruleStates: [
          {
            personId: "p1",
            seenVersion: V1.version,
            snapshot: [],
            notices: [],
          },
        ],
      });
      const { data } = await renderWithData(null, "/", {
        rulebook,
        today: TODAY,
      });
      expect(idsOf(data())).toEqual(["td", "hib"]);
      await waitFor(() =>
        expect(data().ruleState?.seenVersion).toBe(V2.version),
      );
      expect(data().ruleState).toMatchObject({
        snapshot: [{ id: "hib" }, { id: "td" }],
        notices: [],
        child: true,
      });
      await expectStored(data().ruleState);
    });

    it("ein berichtigtes Geburtsdatum wechselt die Liste, ohne „Neu“ zu melden", async () => {
      // Als Erwachsener gespeichert, in Wirklichkeit ein Kind
      await seed({
        persons: [testPerson({ birthDate: BORN })],
        ruleStates: [seenWithV1()],
      });
      const { data } = await renderWithData(null, "/", {
        rulebook,
        today: TODAY,
      });
      await waitFor(() => expect(data().ruleState?.child).toBe(true));
      expect(data().ruleState).toMatchObject({
        seenVersion: V2.version,
        notices: [],
      });

      const setBirthDate = (birthDate: string) =>
        act(() =>
          data().actions.updatePerson("p1", (p) => ({ ...p, birthDate })),
        );
      await setBirthDate(testPerson().birthDate);
      expect(idsOf(data())).toEqual(["td", "zoster"]);
      await waitFor(() => expect(data().ruleState?.child).toBe(false));
      expect(data().ruleState?.notices).toEqual([]);

      await setBirthDate(BORN);
      expect(idsOf(data())).toEqual(["td", "hib"]);
      await waitFor(() => expect(data().ruleState?.child).toBe(true));
      expect(data().ruleState?.notices).toEqual([]);
      await expectStored(data().ruleState);
    });
  });

  it("eine Entscheidung ändert die Empfehlung sofort und bleibt gespeichert", async () => {
    await seed({});
    const first = await renderWithData(null, "/", {
      rulebook: V1,
      today: TODAY,
    });
    expect(statusOf(first.data(), "td")).toBe("due");

    await act(() =>
      first.data().actions.saveDecisions(["td"], {
        kind: "declined",
        reason: "Später",
      }),
    );
    expect(statusOf(first.data(), "td")).toBe("declined");
    expect(first.data().decisions).toEqual([
      {
        personId: "p1",
        recommendationId: "td",
        kind: "declined",
        reason: "Später",
        at: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
      },
    ]);
    first.unmount();

    const again = await renderWithData(null, "/", {
      rulebook: V1,
      today: TODAY,
    });
    expect(statusOf(again.data(), "td")).toBe("declined");
    expect(again.data().decisions).toHaveLength(1);
  });

  it("deleteDecisions hebt die Entscheidung auf", async () => {
    await seed({});
    const { data } = await renderWithData(null, "/", {
      rulebook: V1,
      today: TODAY,
    });

    await act(() =>
      data().actions.saveDecisions(["td"], { kind: "not_needed" }),
    );
    expect(statusOf(data(), "td")).toBe("not_needed");
    expect(data().decisions[0]).not.toHaveProperty("reason");

    await act(() => data().actions.deleteDecisions(["td"]));
    expect(statusOf(data(), "td")).toBe("due");
    expect(data().decisions).toEqual([]);
    expect(await (await openRepository()).getDecisions("p1")).toEqual([]);
  });

  it("nach einer neuen Impfung ist der Schnappschuss erneuert", async () => {
    await seed({});
    const { data } = await renderWithData(null, "/", {
      rulebook: V1,
      today: TODAY,
    });
    await waitFor(() =>
      expect(data().ruleState?.snapshot).toEqual([
        { id: "td", dueDate: null, dose: null, season: false },
      ]),
    );

    await act(() =>
      data().actions.saveVaccination(testVaccination({ date: "2020-05-04" })),
    );

    await waitFor(() =>
      expect(data().ruleState?.snapshot).toEqual([
        { id: "td", dueDate: "2030-05-04", dose: null, season: false },
      ]),
    );
    expect(data().ruleState?.notices).toEqual([]);
    await expectStored(data().ruleState);
  });

  it("nach dem Wiederherstellen entsteht der Regel-Stand ohne Hinweise neu", async () => {
    await seed({ ruleStates: [seenWithV1()] });
    const { data } = await renderWithData(null, "/", {
      rulebook: V2,
      today: TODAY,
    });
    await waitFor(() => expect(data().ruleState?.notices).toHaveLength(1));

    const backup = createBackup(
      {
        persons: [testPerson()],
        vaccinations: [testVaccination({ date: "2020-05-04" })],
        decisions: [],
        settings: DEFAULT_SETTINGS,
      },
      new Date("2026-11-27T10:00:00.000Z"),
    );
    await act(() => data().actions.restore(backup));

    await waitFor(() =>
      expect(data().ruleState?.snapshot).toEqual([
        { id: "td", dueDate: "2030-05-04", dose: null, season: false },
        { id: "zoster", dueDate: null, dose: null, season: false },
      ]),
    );
    expect(data().ruleState?.notices).toEqual([]);
    await expectStored(data().ruleState);
  });

  it("speichert den Regel-Stand nur, wenn er sich inhaltlich ändert", async () => {
    await seed({});
    const saves: RuleState[] = [];
    const open = async (events?: DatabaseEvents) => {
      const repo = await openRepository(events);
      return {
        ...repo,
        saveRuleState: (s: RuleState) => {
          saves.push(s);
          return repo.saveRuleState(s);
        },
      };
    };
    const data = renderProvider({ open, rulebook: V1, today: TODAY });
    await waitFor(() => expect(data().ruleState).not.toBeNull());
    expect(saves).toHaveLength(1);

    // Neue Auswertung, aber derselbe Stand: nichts zu speichern.
    await act(() =>
      data().actions.updateSettings((s) => ({ ...s, leadMonths: 3 })),
    );
    expect(saves).toHaveLength(1);

    await act(() =>
      data().actions.saveVaccination(testVaccination({ date: "2020-05-04" })),
    );
    expect(saves).toHaveLength(2);
    expect(data().ruleState).toEqual(saves[1]);
  });

  describe("ein unveränderter Stand wird nicht noch einmal gespeichert", () => {
    const ADULT = testPerson();
    const CHILD = testPerson({ id: "p2", birthDate: "2020-03-15" });

    /** Öffnet die App auf derselben Datenbank und zählt mit, was sie speichert. */
    async function start() {
      cleanup();
      const saves: RuleState[] = [];
      const open = async (events?: DatabaseEvents) => {
        const repo = await openRepository(events);
        return {
          ...repo,
          saveRuleState: (s: RuleState) => {
            saves.push(s);
            return repo.saveRuleState(s);
          },
        };
      };
      const data = renderProvider({ open, rulebook: RULEBOOK, today: TODAY });
      await waitFor(() => expect(data().ruleState).not.toBeNull());
      return { data, saves };
    }

    it.each([
      ["Erwachsener", ADULT],
      ["Kind", CHILD],
    ])("%s: beim zweiten Start", async (_name, person) => {
      await seed({ persons: [person] });
      expect((await start()).saves).toHaveLength(1);
      expect((await start()).saves).toEqual([]);
    });

    it("beim Wechsel des Profils", async () => {
      await seed({ persons: [ADULT, CHILD] });
      const { data, saves } = await start();
      const select = async (id: string) => {
        await act(() => data().actions.selectPerson(id));
        await waitFor(() => expect(data().ruleState?.personId).toBe(id));
      };
      await select("p2");
      expect(saves.map((s) => s.personId)).toEqual(["p1", "p2"]);
      await select("p1");
      await select("p2");
      expect(saves).toHaveLength(2);
    });

    it("ein Stand aus 1.3 wird einmal um „child“ ergänzt", async () => {
      await seed({ persons: [ADULT] });
      const from13 = { ...(await start()).saves[0] };
      delete from13.child;
      await seed({ persons: [ADULT], ruleStates: [from13] });
      expect((await start()).saves).toEqual([{ ...from13, child: false }]);
      expect((await start()).saves).toEqual([]);
    });
  });

  it("holt ein fehlgeschlagenes Speichern beim nächsten Abgleich nach", async () => {
    await seed({});
    let failNext = true;
    const saves: RuleState[] = [];
    const open = async (events?: DatabaseEvents) => {
      const repo = await openRepository(events);
      return {
        ...repo,
        saveRuleState: async (s: RuleState) => {
          if (failNext) {
            failNext = false;
            throw new Error("Speichern fehlgeschlagen");
          }
          saves.push(s);
          await repo.saveRuleState(s);
        },
      };
    };
    const data = renderProvider({ open, rulebook: V1, today: TODAY });
    await waitFor(() => expect(data().ruleState).not.toBeNull());
    expect(saves).toEqual([]);
    expect(await (await openRepository()).getRuleState("p1")).toBeNull();

    // Der Stand bleibt gleich, ist aber noch nicht gespeichert.
    await act(() =>
      data().actions.updateSettings((s) => ({ ...s, leadMonths: 3 })),
    );
    expect(saves).toEqual([data().ruleState]);
    await expectStored(data().ruleState);

    // Der Provider arbeitet danach normal weiter.
    await act(() =>
      data().actions.saveVaccination(testVaccination({ date: "2020-05-04" })),
    );
    expect(saves).toHaveLength(2);
    expect(data().ruleState?.snapshot[0].dueDate).toBe("2030-05-04");
    await expectStored(data().ruleState);
  });

  it("createPerson übernimmt die Angaben zur Person", async () => {
    await seed({ persons: [] });
    const { data } = await renderWithData(null, "/", {
      rulebook: V1,
      today: TODAY,
    });
    const answers = { ...DEFAULT_ANSWERS, chronicIllness: true };

    await act(() =>
      data().actions.createPerson({
        name: "Christa",
        birthDate: "1967-03-15",
        answers,
      }),
    );

    expect(data().person?.answers).toEqual(answers);
    await waitFor(() =>
      expect(data().ruleState?.personId).toBe(data().person?.id),
    );
  });
});

describe("Karten mit mehreren Bestandteilen", () => {
  const PARTS = ["td", "pertussis", "polio", "hib", "hepatitis_b"];
  const DAY = "2027-08-20";
  const HEXA: Vaccination["diseases"] = [
    "tetanus",
    "diphtheria",
    "pertussis",
    "polio",
    "hib",
    "hepatitis_b",
  ];
  const child = testPerson({ birthDate: "2027-01-14" });
  const hexa = (id: string, date: string, over: Partial<Vaccination> = {}) =>
    testVaccination({
      id,
      date,
      productId: "infanrix-hexa",
      label: "Infanrix hexa",
      diseases: HEXA,
      ...over,
    });
  // Vor der letzten Dosis fehlt der lange Abstand: Alle fünf sind unklar.
  const unclear = [
    hexa("v1", "2027-03-14"),
    hexa("v2", "2027-05-14"),
    hexa("v3", "2027-07-14"),
  ];
  const statuses = (data: AppData) => PARTS.map((id) => statusOf(data, id));
  const all = (status: string) => PARTS.map(() => status);
  const stored = async () => (await openRepository()).getDecisions("p1");
  const itemsFor = (vaccinationId: string) =>
    PARTS.map((recommendationId) => ({ recommendationId, vaccinationId }));

  it("saveDecisions gilt für alle genannten, deleteDecisions hebt sie wieder auf", async () => {
    await seed({ persons: [child] });
    const { data } = await renderWithData(null, "/", { today: DAY });
    await act(() =>
      data().actions.saveDecisions(["polio", "hpv"], { kind: "declined" }),
    );

    await act(() =>
      data().actions.saveDecisions(PARTS, {
        kind: "not_needed",
        reason: "Erkrankung durchgemacht",
      }),
    );
    expect(statuses(data())).toEqual(all("not_needed"));
    expect(statusOf(data(), "hpv")).toBe("declined");
    expect(data().decisions).toHaveLength(6);
    const at = new Set(
      data()
        .decisions.filter((d) => d.kind === "not_needed")
        .map((d) => d.at),
    );
    expect(at.size).toBe(1);
    expect(data().decisions).toContainEqual({
      personId: "p1",
      recommendationId: "polio",
      kind: "not_needed",
      reason: "Erkrankung durchgemacht",
      at: [...at][0],
    });
    expect(await stored()).toHaveLength(6);

    await act(() => data().actions.deleteDecisions(PARTS));
    expect(statuses(data())).toEqual(all("overdue"));
    expect(data().decisions.map((d) => d.recommendationId)).toEqual(["hpv"]);
    expect(await stored()).toEqual(data().decisions);
  });

  it("scheitert saveDecisions oder deleteDecisions, ändert sich nichts", async () => {
    await seed({
      persons: [child],
      decisions: [
        {
          personId: "p1",
          recommendationId: "td",
          kind: "declined",
          at: "2027-08-01T10:00:00.000Z",
        },
      ],
    });
    const fail = () => Promise.reject(new Error("kaputt"));
    const { data } = await renderWithData(null, "/", {
      today: DAY,
      open: async () => ({
        ...(await openRepository()),
        saveDecisions: fail,
        deleteDecisions: fail,
      }),
    });
    const before = data().decisions;
    expect(before).toHaveLength(1);
    await expect(
      act(() => data().actions.saveDecisions(PARTS, { kind: "declined" })),
    ).rejects.toThrow("kaputt");
    await expect(
      act(() => data().actions.deleteDecisions(["td"])),
    ).rejects.toThrow("kaputt");
    expect(data().decisions).toBe(before);
    expect(await stored()).toEqual(before);
  });

  it("answerPractice speichert an jedem Eintrag des Tages und rechnet neu, auch Termine und Regel-Stand", async () => {
    await seed({
      persons: [child],
      vaccinations: [
        ...unclear,
        testVaccination({
          id: "a-hib",
          date: "2027-07-14",
          productId: "act-hib",
          label: "Act-HIB",
          diseases: ["hib"],
        }),
      ],
      settings: { ...DEFAULT_SETTINGS, reminderTarget: "calendar" },
    });
    const { data } = await renderWithData(null, "/", { today: DAY });
    expect(statuses(data())).toEqual(all("discuss"));
    const titles = () =>
      data()
        .calendar.events.map((e) => e.title)
        .join("\n");
    expect(titles()).not.toMatch(/Tetanus/);

    await act(() => data().actions.answerPractice(itemsFor("v3"), "complete"));
    expect(statuses(data())).toEqual(all("protected"));
    // Bekannt ist jetzt die Auffrischung mit 5 Jahren.
    expect(titles()).toMatch(/Tetanus/);
    await waitFor(() =>
      expect(
        data().ruleState?.snapshot.find((entry) => entry.id === "td")?.dueDate,
      ).toBe("2032-01-14"),
    );

    const byId = (vs: Vaccination[]) => new Map(vs.map((v) => [v.id, v]));
    const now = byId(data().vaccinations);
    expect(now.get("v3")?.practice).toEqual(
      Object.fromEntries(PARTS.map((id) => [id, "complete"])),
    );
    expect(now.get("a-hib")?.practice).toEqual({ hib: "complete" });
    for (const id of ["v3", "a-hib"])
      expect(now.get(id)!.updatedAt > unclear[0].updatedAt).toBe(true);
    expect(now.get("v2")).toEqual(unclear[1]);
    const inDatabase = await (await openRepository()).getVaccinations("p1");
    expect(byId(inDatabase)).toEqual(now);
  });

  it("answerPractice mit null nimmt die Antwort zurück, der Fall ist wieder unklar", async () => {
    await seed({ persons: [child], vaccinations: unclear });
    const { data } = await renderWithData(null, "/", { today: DAY });
    await act(() => data().actions.answerPractice(itemsFor("v3"), "another"));
    expect(statuses(data())).toEqual(all("future"));
    await act(() => data().actions.answerPractice(itemsFor("v3"), null));
    expect(statuses(data())).toEqual(all("discuss"));
    expect(data().vaccinations.map((v) => v.practice)).toEqual([
      undefined,
      undefined,
      {},
    ]);
  });

  it("zwei schnelle Antworten bleiben beide, im Zustand und im Speicher", async () => {
    await seed({ persons: [child], vaccinations: unclear });
    const { data } = await renderWithData(null, "/", { today: DAY });
    const { answerPractice } = data().actions;
    const item = (recommendationId: string) => [
      { recommendationId, vaccinationId: "v3" },
    ];
    await act(() =>
      Promise.all([
        answerPractice(item("td"), "complete"),
        answerPractice(item("pertussis"), "another"),
      ]),
    );
    const practice = { td: "complete", pertussis: "another" };
    expect(data().vaccinations.find((v) => v.id === "v3")?.practice).toEqual(
      practice,
    );
    const inDatabase = await (await openRepository()).getVaccinations("p1");
    expect(inDatabase.find((v) => v.id === "v3")?.practice).toEqual(practice);
    // Auch das Zurücknehmen lässt die andere stehen.
    await act(() =>
      Promise.all([
        answerPractice(item("td"), null),
        answerPractice(item("polio"), "complete"),
      ]),
    );
    expect(data().vaccinations.find((v) => v.id === "v3")?.practice).toEqual({
      pertussis: "another",
      polio: "complete",
    });
  });

  it("scheitert answerPractice, bleibt der Fall unklar", async () => {
    await seed({ persons: [child], vaccinations: unclear });
    const { data } = await renderWithData(null, "/", {
      today: DAY,
      open: async () => ({
        ...(await openRepository()),
        updateVaccinations: () => Promise.reject(new Error("kaputt")),
      }),
    });
    const before = data().vaccinations;
    await expect(
      act(() => data().actions.answerPractice(itemsFor("v3"), "complete")),
    ).rejects.toThrow("kaputt");
    expect(data().vaccinations).toBe(before);
    expect(statuses(data())).toEqual(all("discuss"));
  });
});

describe("importVaccinations", () => {
  it("ergänzt die Impfungen und berechnet die Empfehlungen neu", async () => {
    await seed({});
    const { data } = await renderWithData(null, "/", {
      rulebook: V1,
      today: TODAY,
    });
    await waitFor(() => expect(statusOf(data(), "td")).toBe("due"));

    await act(() =>
      data().actions.importVaccinations([
        testVaccination({ id: "i1", date: "2020-05-04", source: "import" }),
        testVaccination({ id: "i2", date: "2021-01-02", source: "import" }),
      ]),
    );

    expect(data().vaccinations.map((v) => v.id)).toEqual(["i1", "i2"]);
    expect(statusOf(data(), "td")).not.toBe("due");
    expect(await (await openRepository()).getVaccinations("p1")).toHaveLength(
      2,
    );
  });

  it("ersetzt Impfungen mit gleicher ID, statt sie zu verdoppeln", async () => {
    await seed({
      vaccinations: [
        testVaccination({ id: "v1", date: "2016-12-05", doctor: "Dr. Mustr" }),
      ],
    });
    const { data } = await renderWithData(null, "/", {
      rulebook: V1,
      today: TODAY,
    });
    await waitFor(() => expect(data().vaccinations).toHaveLength(1));

    await act(() =>
      data().actions.importVaccinations([
        testVaccination({
          id: "v1",
          date: "2016-12-05",
          doctor: "Praxis Dr. Muster",
          source: "import",
        }),
        testVaccination({ id: "i2", date: "2021-01-02", source: "import" }),
      ]),
    );

    expect(data().vaccinations.map((v) => [v.id, v.doctor])).toEqual([
      ["v1", "Praxis Dr. Muster"],
      ["i2", undefined],
    ]);
    expect(await (await openRepository()).getVaccinations("p1")).toHaveLength(
      2,
    );
  });

  it("ohne Impfungen ändert sich nichts", async () => {
    await seed({ vaccinations: [testVaccination()] });
    const { data } = await renderWithData(null, "/", {
      rulebook: V1,
      today: TODAY,
    });
    await waitFor(() => expect(data().vaccinations).toHaveLength(1));
    const before = data();

    await act(() => data().actions.importVaccinations([]));

    expect(data().vaccinations).toBe(before.vaccinations);
    expect(data()).toBe(before);
  });

  it("lässt den Stand unverändert, wenn das Speichern scheitert", async () => {
    await seed({});
    const { data } = await renderWithData(null, "/", {
      rulebook: V1,
      today: TODAY,
    });
    await waitFor(() => expect(data().status).toBe("ready"));
    const broken = testVaccination({
      id: "i1",
      note: (() => "x") as unknown as string,
    });

    await expect(
      act(() => data().actions.importVaccinations([broken])),
    ).rejects.toThrow();
    expect(data().vaccinations).toEqual([]);
  });
});

describe("GTD-Übergabe", () => {
  const GTD_TODAY = "2026-11-28";
  const backup = () =>
    createBackup(
      {
        persons: [testPerson()],
        vaccinations: [],
        decisions: [],
        settings: GTD_SETTINGS,
      },
      new Date("2026-11-27T10:00:00.000Z"),
    );

  it("ohne Stand ist alles offen, nach der Übergabe nichts mehr, auch nach neuem Laden", async () => {
    await seed({ settings: GTD_SETTINGS });
    const { data, unmount } = await renderWithData(null, "/", {
      today: GTD_TODAY,
    });
    expect(data().gtd.reminders.length).toBeGreaterThan(0);
    expect(data().gtd.changes.upserts).toEqual(data().gtd.reminders);
    expect(data().gtd.changes.cancels).toEqual([]);

    await act(() => data().actions.markHandedOver(data().gtd.changes));
    expect(data().gtd.changes).toEqual({ upserts: [], cancels: [] });
    unmount();

    const again = renderProvider({ today: GTD_TODAY });
    await waitFor(() => expect(again().status).toBe("ready"));
    expect(again().gtd.changes).toEqual({ upserts: [], cancels: [] });
  });

  it("eine neue Impfung verschiebt Fälligkeiten: neue Erinnerungen und zurückgezogene", async () => {
    await seed({ settings: GTD_SETTINGS });
    const { data } = await renderWithData(null, "/", { today: GTD_TODAY });
    await act(() => data().actions.markHandedOver(data().gtd.changes));

    await act(() =>
      data().actions.saveVaccination(testVaccination({ date: "2020-05-04" })),
    );
    expect(data().gtd.changes.upserts.length).toBeGreaterThan(0);
    expect(data().gtd.changes.cancels.length).toBeGreaterThan(0);
  });

  it("nach dem Wiederherstellen derselben Daten ist nichts offen", async () => {
    // Der GTD-Stand bleibt beim Wiederherstellen (Spec Familienprofile).
    await seed({ settings: GTD_SETTINGS });
    const { data } = await renderWithData(null, "/", { today: GTD_TODAY });
    await act(() => data().actions.markHandedOver(data().gtd.changes));

    await act(() => data().actions.restore(backup()));
    expect(data().gtd.reminders.length).toBeGreaterThan(0);
    expect(data().gtd.changes).toEqual({ upserts: [], cancels: [] });
  });

  it("scheitert das Speichern, bleibt alles offen", async () => {
    await seed({ settings: GTD_SETTINGS });
    const open = async (events?: DatabaseEvents) => ({
      ...(await openRepository(events)),
      updateGtdStates: () =>
        Promise.reject(new Error("Speichern fehlgeschlagen")),
    });
    const data = renderProvider({ open, today: GTD_TODAY });
    await waitFor(() => expect(data().status).toBe("ready"));
    const before = data().gtd.changes;

    await expect(
      act(() => data().actions.markHandedOver(before)),
    ).rejects.toThrow();
    expect(data().gtd.changes).toEqual(before);
  });
});

describe("Verbindung und Kennungen", () => {
  const GTD_TODAY = "2026-11-28";
  const parts = {
    url: "https://gtd.example/api/impfpass",
    token: "Zugangswort-nur-im-Test",
    key: "Schluessel-nur-im-Test",
  };
  const connection: GtdConnection = {
    ...parts,
    connectedAt: "2026-11-27T10:00:00.000Z",
    revoked: false,
  };
  const OTHER = "ip-aaaaaaaaaaaaaaaa";
  const open = () => renderWithData(null, "/", { today: GTD_TODAY });
  const storedSent = async () => (await openRepository()).getGtdSent();
  const storedConnection = async () =>
    (await openRepository()).getGtdConnection();
  const stateOf = (sent: GtdSent[], ref: string) =>
    sent.find((s) => s.ref === ref)?.state;

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("markHandedOver schreibt Stand und Kennungen zusammen", async () => {
    await seed({ settings: GTD_SETTINGS });
    const { data } = await open();
    const before = data().gtd.changes;
    const put = IDBObjectStore.prototype.put;
    const spy = vi
      .spyOn(IDBObjectStore.prototype, "put")
      .mockImplementation(function (this: IDBObjectStore, value, key) {
        if (this.name === "gtdSent") {
          throw new DOMException("voll", "QuotaExceededError");
        }
        return put.call(this, value, key);
      });

    await expect(
      act(() => data().actions.markHandedOver(before)),
    ).rejects.toThrow("voll");
    expect(data().gtd.changes).toBe(before);
    expect(await (await openRepository()).getAllGtdStates()).toEqual([]);
    expect(await storedSent()).toEqual([]);

    spy.mockRestore();
    await act(() => data().actions.markHandedOver(before));
    expect(data().gtd.changes).toEqual({ upserts: [], cancels: [] });
    expect(await (await openRepository()).getAllGtdStates()).toHaveLength(1);
    expect(await storedSent()).toEqual(
      before.upserts
        .map((r) => ({ ref: r.ref, state: "sent" }))
        .sort((a, b) => a.ref.localeCompare(b.ref)),
    );
  });

  it("markHandedOver holt nichts in den Stand zurück, was ein anderer Tab herausgenommen hat", async () => {
    await seed({ settings: GTD_SETTINGS });
    const { data } = await open();
    await act(() => data().actions.markHandedOver(data().gtd.changes));
    const [gone, kept] = data().gtd.reminders;
    // Ein anderer Tab hat den Rückzug bestätigt, sein Bescheid ist noch nicht da.
    const repo = await openRepository();
    const [state] = await repo.getAllGtdStates();
    await repo.updateGtdStates(() => ({
      put: [
        {
          ...state,
          handedOver: state.handedOver.filter((h) => h.ref !== gone.ref),
        },
      ],
      remove: [],
      sent: [{ ref: gone.ref, state: "withdrawn" }],
    }));

    await act(() =>
      data().actions.markHandedOver({ upserts: [kept], cancels: [] }),
    );
    const [after] = await repo.getAllGtdStates();
    expect(after.handedOver.map((h) => h.ref)).not.toContain(gone.ref);
  });

  it("markUnconfirmed überlebt einen Neustart", async () => {
    await seed({ settings: GTD_SETTINGS });
    const { data, unmount } = await open();
    await act(() => data().actions.markHandedOver(data().gtd.changes));
    const refs = data().gtd.reminders.map((r) => r.ref);

    await act(() => data().actions.markUnconfirmed(refs));
    expect(data().gtd.changes.upserts).toEqual(data().gtd.reminders);
    unmount();

    const again = await open();
    expect(again.data().gtd.reminders.length).toBeGreaterThan(0);
    expect(again.data().gtd.changes.upserts).toEqual(
      again.data().gtd.reminders,
    );
  });

  it("zieht eine Erinnerung zurück, die nach einem bestätigten Rückzug in einem verlorenen Brief stand", async () => {
    await seed({ settings: GTD_SETTINGS });
    const { data } = await open();
    await act(() => data().actions.markHandedOver(data().gtd.changes));
    const shot = testVaccination({ date: "2020-05-04" });
    await act(() => data().actions.saveVaccination(shot));
    const gone = data().gtd.changes.cancels;
    expect(gone.length).toBeGreaterThan(0);
    await act(() => data().actions.markHandedOver(data().gtd.changes));
    expect(stateOf(await storedSent(), gone[0])).toBe("withdrawn");

    // Sie gilt wieder, der Brief damit bleibt ohne Antwort.
    await act(() => data().actions.deleteVaccination(shot.id));
    const letter = data().gtd.changes.upserts.map((r) => r.ref);
    expect(letter).toContain(gone[0]);
    await act(() => data().actions.markUnconfirmed(letter));
    expect(stateOf(await storedSent(), gone[0])).toBe("unconfirmed");

    await act(() => data().actions.saveVaccination(shot));
    expect(data().gtd.changes.cancels).toContain(gone[0]);
  });

  it("markUnconfirmed schreibt nichts, wenn sich nichts ändert", async () => {
    await seed({
      settings: GTD_SETTINGS,
      gtdSent: [{ ref: OTHER, state: "unconfirmed" }],
    });
    const { data } = await open();
    const before = data().gtd.changes;
    const put = vi.spyOn(IDBObjectStore.prototype, "put");

    await act(() => data().actions.markUnconfirmed([OTHER]));
    await act(() => data().actions.markUnconfirmed([]));
    expect(put).not.toHaveBeenCalled();
    expect(data().gtd.changes).toBe(before);
  });

  it("markUnconfirmed gilt auch nach einer Bestätigung, die noch wartet", async () => {
    await seed({
      settings: GTD_SETTINGS,
      gtdSent: [{ ref: OTHER, state: "unconfirmed" }],
    });
    const { data } = await open();
    const { actions } = data();

    // Beides in der Reihe: erst die Bestätigung, dann „noch einmal schicken“.
    await act(async () => {
      await Promise.all([
        actions.markHandedOver({ upserts: [], cancels: [OTHER] }),
        actions.markUnconfirmed([OTHER]),
      ]);
    });
    expect(stateOf(await storedSent(), OTHER)).toBe("unconfirmed");
    expect(data().gtd.changes.cancels).toEqual([OTHER]);
  });

  it("markUnconfirmed geht vom gespeicherten Stand aus, nicht vom gezeigten", async () => {
    await seed({
      settings: GTD_SETTINGS,
      gtdSent: [{ ref: OTHER, state: "unconfirmed" }],
    });
    const { data } = await open();
    // Ein anderer Tab hat bestätigt, sein Bescheid ist noch nicht da.
    await (await openRepository()).saveGtdSent([{ ref: OTHER, state: "sent" }]);

    await act(() => data().actions.markUnconfirmed([OTHER]));
    expect(stateOf(await storedSent(), OTHER)).toBe("unconfirmed");
  });

  it("markUnconfirmed wirft, wenn es nicht speichern kann", async () => {
    await seed({ settings: GTD_SETTINGS });
    const { data } = await open();
    vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(() => {
      throw new DOMException("voll", "QuotaExceededError");
    });

    await expect(
      act(() => data().actions.markUnconfirmed([OTHER])),
    ).rejects.toThrow("voll");
    expect(data().gtd.changes.cancels).toEqual([]);
  });

  it("connectGtd speichert die Verbindung und stellt das Ziel auf GTD, die Adresse für den Link bleibt", async () => {
    const gtdUrl = "https://gtd.example/impfpass";
    await seed({
      settings: { ...DEFAULT_SETTINGS, gtdUrl, reminderTarget: "calendar" },
    });
    const { data } = await open();
    expect(data().gtd.connection).toBeNull();

    await act(() => data().actions.connectGtd(parts));
    const stored = await storedConnection();
    expect(stored).toEqual({
      ...parts,
      connectedAt: expect.any(String),
      revoked: false,
    });
    expect(data().gtd.connection).toEqual(stored);
    expect(data().reminderTarget).toBe("gtd");
    expect(await (await openRepository()).getSettings()).toMatchObject({
      reminderTarget: "gtd",
      gtdUrl,
    });
  });

  it("die Verbindung bleibt bei jedem Ziel sichtbar, Erinnerungen und Kennungen nur bei GTD", async () => {
    await seed({
      settings: GTD_SETTINGS,
      gtdConnection: connection,
      gtdSent: [{ ref: OTHER, state: "sent" }],
    });
    const { data } = await open();
    expect(data().gtd.allRefs).toContain(OTHER);
    expect(data().gtd.allRefs.length).toBe(data().gtd.reminders.length + 1);

    await act(() =>
      data().actions.updateSettings((s) => ({
        ...s,
        reminderTarget: "calendar",
      })),
    );
    expect(data().gtd.connection).toEqual(connection);
    expect(data().gtd.reminders).toEqual([]);
    expect(data().gtd.changes).toEqual({ upserts: [], cancels: [] });
    expect(data().gtd.allRefs).toEqual([]);
    expect(await storedSent()).toHaveLength(1);
  });

  it("disconnectGtd entfernt die Verbindung und merkt sich das Geschickte weiter", async () => {
    await seed({
      settings: GTD_SETTINGS,
      gtdConnection: connection,
      gtdSent: [{ ref: OTHER, state: "sent" }],
    });
    const { data } = await open();
    const before = data().gtd.changes;

    await act(() => data().actions.disconnectGtd());
    expect(data().gtd.connection).toBeNull();
    expect(data().gtd.changes).toBe(before);
    expect(await storedConnection()).toBeNull();
    expect(await storedSent()).toHaveLength(1);
  });

  it("markGtdRevoked merkt sich, dass das Zugangswort nicht mehr gilt", async () => {
    await seed({ settings: GTD_SETTINGS, gtdConnection: connection });
    const { data } = await open();
    const before = data().gtd.changes;

    await act(() => data().actions.markGtdRevoked(connection.token));
    expect(data().gtd.connection).toEqual({ ...connection, revoked: true });
    expect(await storedConnection()).toEqual({ ...connection, revoked: true });
    expect(data().gtd.changes).toBe(before);
  });

  it("markGtdRevoked trifft keine neue Verbindung", async () => {
    await seed({ settings: GTD_SETTINGS, gtdConnection: connection });
    const { data } = await open();
    const { actions } = data();

    await act(async () => {
      await Promise.all([
        actions.connectGtd({ ...parts, token: "neues-Zugangswort" }),
        actions.markGtdRevoked(connection.token),
      ]);
    });
    expect(data().gtd.connection?.revoked).toBe(false);
    expect((await storedConnection())?.revoked).toBe(false);

    // Auch wenn der andere Tab verbunden hat und sein Bescheid noch aussteht.
    const newer = { ...connection, token: "noch-ein-Zugangswort" };
    await (await openRepository()).saveGtdConnection(newer);
    await act(() => data().actions.markGtdRevoked("neues-Zugangswort"));
    expect(await storedConnection()).toEqual(newer);
  });

  /**
   * Lässt einen anderen Tab schreiben, sobald die App zum ersten Mal aus
   * `store` liest: Er soll erst nach ihr an die Reihe kommen, nicht zwischen
   * ihr Lesen und ihr Schreiben.
   */
  async function otherTabWrites(
    store: string,
    method: "get" | "getAll",
    write: (other: Repository) => Promise<void>,
  ): Promise<() => Promise<void>> {
    const other = await openRepository();
    const read = IDBObjectStore.prototype[method] as (
      this: IDBObjectStore,
      ...args: unknown[]
    ) => IDBRequest;
    let written: Promise<void> | undefined;
    vi.spyOn(IDBObjectStore.prototype, method).mockImplementation(function (
      this: IDBObjectStore,
      ...args: unknown[]
    ) {
      const request = read.apply(this, args);
      if (this.name === store && !written) written = write(other);
      return request;
    } as never);
    return async () => {
      expect(written).toBeDefined();
      await written;
    };
  }

  it("markGtdRevoked überschreibt nicht, was ein anderer Tab gerade verbunden hat", async () => {
    await seed({ settings: GTD_SETTINGS, gtdConnection: connection });
    const { data } = await open();
    const newer = { ...connection, token: "neues-Zugangswort" };
    const done = await otherTabWrites("gtdConnection", "get", (other) =>
      other.saveGtdConnection(newer),
    );

    await act(() => data().actions.markGtdRevoked(connection.token));
    await done();
    expect(await storedConnection()).toEqual(newer);
  });

  it("markGtdRevoked holt nicht zurück, was ein anderer Tab gerade trennt", async () => {
    await seed({ settings: GTD_SETTINGS, gtdConnection: connection });
    const { data } = await open();
    const done = await otherTabWrites("gtdConnection", "get", (other) =>
      other.saveGtdConnection(null),
    );

    await act(() => data().actions.markGtdRevoked(connection.token));
    await done();
    expect(await storedConnection()).toBeNull();
  });

  it("markUnconfirmed überschreibt nicht, was ein anderer Tab gerade speichert", async () => {
    await seed({
      settings: GTD_SETTINGS,
      gtdSent: [{ ref: OTHER, state: "sent" }],
    });
    const { data } = await open();
    const done = await otherTabWrites("gtdSent", "getAll", (other) =>
      other.saveGtdSent([{ ref: OTHER, state: "withdrawn" }]),
    );

    await act(() => data().actions.markUnconfirmed([OTHER]));
    await done();
    expect(stateOf(await storedSent(), OTHER)).toBe("withdrawn");
  });

  it("markHandedOver überschreibt nicht, was ein anderer Tab gerade speichert", async () => {
    await seed({ settings: GTD_SETTINGS });
    const { data } = await open();
    await act(() => data().actions.markHandedOver(data().gtd.changes));
    const [gone, kept] = data().gtd.reminders;
    const [state] = await (await openRepository()).getAllGtdStates();
    const theirs = {
      ...state,
      handedOver: state.handedOver.filter((h) => h.ref !== gone.ref),
    };
    const done = await otherTabWrites("gtdStates", "getAll", (other) =>
      other.saveGtdState(theirs),
    );

    await act(() =>
      data().actions.markHandedOver({ upserts: [kept], cancels: [] }),
    );
    await done();
    expect(await (await openRepository()).getAllGtdStates()).toEqual([theirs]);
  });

  it("connectGtd stellt das Ziel nicht um, wenn die Verbindung nicht gespeichert wird", async () => {
    const settings: Settings = {
      ...DEFAULT_SETTINGS,
      reminderTarget: "calendar",
    };
    await seed({ settings });
    const { data } = await open();
    // Eine Funktion lässt sich nicht speichern.
    const broken = { ...parts, key: (() => "") as unknown as string };

    await expect(
      act(() => data().actions.connectGtd(broken)),
    ).rejects.toThrow();
    expect(await (await openRepository()).getSettings()).toMatchObject({
      reminderTarget: "calendar",
    });
    expect(await storedConnection()).toBeNull();
    expect(data().reminderTarget).toBe("calendar");
    expect(data().gtd.connection).toBeNull();
  });

  it.each([
    ["eine neue Verbindung", { ...connection, token: "neues-Zugangswort" }],
    ["keine Verbindung", null],
  ])(
    "markHandedOver mit Zugangswort schreibt nichts, wenn inzwischen %s gespeichert ist",
    async (_, now) => {
      await seed({ settings: GTD_SETTINGS, gtdConnection: connection });
      const { data } = await open();
      const before = data().gtd.changes;
      const refs = before.upserts.map((r) => r.ref);
      await act(() => data().actions.markUnconfirmed(refs));
      const waiting = data().gtd.changes;
      // Während der Brief unterwegs war, in einem anderen Tab.
      await (await openRepository()).saveGtdConnection(now);

      await act(() => data().actions.markHandedOver(before, connection.token));
      expect(await (await openRepository()).getAllGtdStates()).toEqual([]);
      expect((await storedSent()).map((s) => s.state)).toEqual(
        refs.map(() => "unconfirmed"),
      );
      expect(data().gtd.changes).toBe(waiting);
    },
  );

  it("markHandedOver mit dem Zugangswort der gespeicherten Verbindung schreibt", async () => {
    await seed({ settings: GTD_SETTINGS, gtdConnection: connection });
    const { data } = await open();

    await act(() =>
      data().actions.markHandedOver(data().gtd.changes, connection.token),
    );
    expect(data().gtd.changes).toEqual({ upserts: [], cancels: [] });
    expect(await (await openRepository()).getAllGtdStates()).toHaveLength(1);
  });

  it("markHandedOver bestätigt, was markUnconfirmed davor gemerkt hat, auch ohne Neuladen", async () => {
    await seed({ settings: GTD_SETTINGS });
    const { data } = await open();
    const letter = data().gtd.changes;

    await act(() =>
      data().actions.markUnconfirmed(letter.upserts.map((r) => r.ref)),
    );
    await act(() => data().actions.markHandedOver(letter));
    expect(data().gtd.changes).toEqual({ upserts: [], cancels: [] });
  });
});

describe("Regelwerk", () => {
  it("reicht das Regelwerk aus den Props weiter", async () => {
    const data = renderProvider({ rulebook: V1 });
    await waitFor(() => expect(data().status).toBe("ready"));
    expect(data().rulebook).toBe(V1);
  });

  it("ohne Angabe gilt das eingebaute Regelwerk", async () => {
    const data = renderProvider({});
    await waitFor(() => expect(data().status).toBe("ready"));
    expect(data().rulebook).toBe(RULEBOOK);
  });
});

describe("Tour-Einstellung beim Wiederherstellen", () => {
  /** Sicherung über den Weg der Datei, so wie sie beim Wiederherstellen ankommt. */
  function fileWith(settings: Settings) {
    return parseBackup(
      serializeBackup(
        createBackup(
          {
            persons: [testPerson()],
            vaccinations: [],
            decisions: [],
            settings,
          },
          new Date("2026-12-06T10:00:00Z"),
        ),
      ),
    );
  }

  it("übernimmt die Tour-Einstellung aus der Sicherung", async () => {
    await seed({ settings: { ...DEFAULT_SETTINGS, tourDismissed: false } });
    const { data } = await renderWithData(null);
    await act(() =>
      data().actions.restore(
        fileWith({ ...DEFAULT_SETTINGS, tourDismissed: true }),
      ),
    );
    expect(data().settings.tourDismissed).toBe(true);
    expect((await (await openRepository()).getSettings()).tourDismissed).toBe(
      true,
    );
  });

  it("auch „zeigen“ aus der Sicherung gilt", async () => {
    await seed({ settings: { ...DEFAULT_SETTINGS, tourDismissed: true } });
    const { data } = await renderWithData(null);
    await act(() =>
      data().actions.restore(
        fileWith({ ...DEFAULT_SETTINGS, tourDismissed: false }),
      ),
    );
    expect(data().settings.tourDismissed).toBe(false);
  });

  it("fehlt das Feld in der Sicherung, bleibt der Wert des Geräts", async () => {
    await seed({ settings: { ...DEFAULT_SETTINGS, tourDismissed: true } });
    const { data } = await renderWithData(null);
    await act(() => data().actions.restore(fileWith(DEFAULT_SETTINGS)));
    expect(data().settings.tourDismissed).toBe(true);
  });

  it("die Wahl für den Punkt neben dem Namen kommt aus der Sicherung", async () => {
    await seed({ settings: { ...DEFAULT_SETTINGS, dotScope: "shown" } });
    const { data } = await renderWithData(null);
    await act(() =>
      data().actions.restore(
        fileWith({ ...DEFAULT_SETTINGS, dotScope: "all" }),
      ),
    );
    expect(data().settings.dotScope).toBe("all");
  });

  it("fehlt sie in der Sicherung, bleibt die des Geräts", async () => {
    await seed({ settings: { ...DEFAULT_SETTINGS, dotScope: "shown" } });
    const { data } = await renderWithData(null);
    await act(() => data().actions.restore(fileWith(DEFAULT_SETTINGS)));
    expect(data().settings.dotScope).toBe("shown");
    expect((await (await openRepository()).getSettings()).dotScope).toBe(
      "shown",
    );
  });
});

describe("mehrere Profile", () => {
  const ben = testPerson({
    id: "p2",
    name: "Ben",
    birthDate: "1970-02-01",
    createdAt: "2026-11-28T10:00:00.000Z",
  });
  const GTD_TODAY = "2026-11-28";
  const v1 = { rulebook: V1, today: TODAY };
  const refsOf = (data: AppData, personId: string) =>
    data.gtd.reminders
      .filter((r) => r.personId === personId)
      .map((r) => r.ref)
      .sort();

  it("eine bestehende Installation zeigt nach dem Update dieselbe Person", async () => {
    // Review Focus 1: Settings ohne activePersonId, wie vor den Profilen.
    await seed({ vaccinations: [testVaccination()] });
    const { data } = await renderWithData(null, "/", v1);
    expect(data().persons.map((p) => p.id)).toEqual(["p1"]);
    expect(data().person?.id).toBe("p1");
    expect(data().vaccinations.map((v) => v.id)).toEqual(["v1"]);
    expect(statusOf(data(), "td")).toBe("protected");
  });

  it("zeigt die gespeicherte Person, auch wenn sie nicht die erste ist", async () => {
    await seed({
      persons: [testPerson(), ben],
      settings: { ...DEFAULT_SETTINGS, activePersonId: "p2" },
    });
    const { data } = await renderWithData(null, "/", v1);
    expect(data().person?.id).toBe("p2");
    expect(data().persons.map((p) => p.id)).toEqual(["p1", "p2"]);
  });

  it("selectPerson wechselt Impfungen, Entscheidungen und Empfehlungen und merkt sich die Wahl", async () => {
    const declined = {
      personId: "p2",
      recommendationId: "td",
      kind: "declined" as const,
      at: "2026-11-27T10:00:00.000Z",
    };
    await seed({
      persons: [testPerson(), ben],
      vaccinations: [testVaccination()],
      decisions: [declined],
    });
    const { data, unmount } = await renderWithData(null, "/", v1);
    expect(statusOf(data(), "td")).toBe("protected");

    await act(() => data().actions.selectPerson("p2"));
    expect(data().person?.id).toBe("p2");
    expect(data().vaccinations).toEqual([]);
    expect(data().decisions).toEqual([declined]);
    expect(statusOf(data(), "td")).toBe("declined");
    await waitFor(() => expect(data().ruleState?.personId).toBe("p2"));
    unmount();

    const again = renderProvider(v1);
    await waitFor(() => expect(again().status).toBe("ready"));
    expect(again().person?.id).toBe("p2");
  });

  it("selectPerson behält die Hinweise auf neue Empfehlungen der Person", async () => {
    const benSeen = nextRuleState(
      null,
      "p2",
      evaluate(ben, [], [], TODAY, V1, OPTIONS),
      V1,
    );
    const benWithNotices = nextRuleState(
      benSeen,
      "p2",
      evaluate(ben, [], [], TODAY, V2, OPTIONS),
      V2,
    );
    expect(benWithNotices.notices).toHaveLength(1);
    await seed({
      persons: [testPerson(), ben],
      ruleStates: [benWithNotices],
    });
    const { data } = await renderWithData(null, "/", {
      rulebook: V2,
      today: TODAY,
    });

    await act(() => data().actions.selectPerson("p2"));
    await waitFor(() => expect(data().ruleState?.personId).toBe("p2"));
    expect(data().ruleState?.notices).toEqual(benWithNotices.notices);
  });

  it("scheitert das Laden in selectPerson, bleibt die angezeigte Person", async () => {
    await seed({ persons: [testPerson(), ben] });
    const open = async (events?: DatabaseEvents) => {
      const repo = await openRepository(events);
      return {
        ...repo,
        getRuleState: (id: string) =>
          id === "p2"
            ? Promise.reject(new Error("Lesen fehlgeschlagen"))
            : repo.getRuleState(id),
      };
    };
    const data = renderProvider({ open, ...v1 });
    await waitFor(() => expect(data().status).toBe("ready"));

    await expect(
      act(() => data().actions.selectPerson("p2")),
    ).rejects.toThrow();
    expect(data().person?.id).toBe("p1");
    expect(data().settings.activePersonId).toBeUndefined();
  });

  it("createPerson legt ein weiteres Profil an und zeigt es", async () => {
    await seed({ vaccinations: [testVaccination()] });
    const { data, unmount } = await renderWithData(null, "/", v1);

    await act(() =>
      data().actions.createPerson({ name: " Ben ", birthDate: "1970-02-01" }),
    );
    expect(data().persons).toHaveLength(2);
    expect(data().person?.name).toBe("Ben");
    expect(data().person?.updatedAt).toBe(data().person?.createdAt);
    expect(data().vaccinations).toEqual([]);
    const id = data().person?.id;
    unmount();

    const again = renderProvider(v1);
    await waitFor(() => expect(again().status).toBe("ready"));
    expect(again().person?.id).toBe(id);
    expect(again().persons).toHaveLength(2);
  });

  it("updatePerson setzt updatedAt", async () => {
    await seed({});
    const { data } = await renderWithData(null, "/", v1);
    const before = data().person!;

    await act(() =>
      data().actions.updatePerson("p1", (p) => ({ ...p, name: "Christa B." })),
    );
    const after = data().person!;
    expect(after.name).toBe("Christa B.");
    expect(after.updatedAt).toBeDefined();
    expect(after.updatedAt! > before.createdAt).toBe(true);
    const [stored] = await (await openRepository()).getPersons();
    expect(stored.updatedAt).toBe(after.updatedAt);
    expect(data().persons).toEqual([after]);
  });

  it("deletePerson des angezeigten Profils zeigt das zuerst angelegte der übrigen", async () => {
    // Review Focus 4: p3 ist vor p2 angelegt.
    const carl = testPerson({
      id: "p3",
      name: "Carl",
      createdAt: "2026-11-27T10:00:00.000Z",
    });
    await seed({
      persons: [testPerson(), ben, carl],
      vaccinations: [testVaccination()],
    });
    const { data, unmount } = await renderWithData(null, "/", v1);

    await act(() => data().actions.deletePerson("p2"));
    expect(data().person?.id).toBe("p1");

    await act(() => data().actions.deletePerson("p1"));
    expect(data().person?.id).toBe("p3");
    expect(data().persons.map((p) => p.id)).toEqual(["p3"]);
    expect(data().vaccinations).toEqual([]);
    const repo = await openRepository();
    expect(await repo.getVaccinations("p1")).toEqual([]);
    unmount();

    const again = renderProvider(v1);
    await waitFor(() => expect(again().status).toBe("ready"));
    expect(again().person?.id).toBe("p3");
  });

  it("nach deletePerson stehen die übergebenen Erinnerungen als Rückzug an, nach der Übergabe ist der Stand weg", async () => {
    await seed({
      persons: [testPerson(), ben],
      settings: GTD_SETTINGS,
    });
    const { data } = await renderWithData(null, "/", { today: GTD_TODAY });
    await act(() => data().actions.markHandedOver(data().gtd.changes));
    const benRefs = refsOf(data(), "p2");
    expect(benRefs.length).toBeGreaterThan(0);

    await act(() => data().actions.deletePerson("p2"));
    expect(data().gtd.changes).toEqual({ upserts: [], cancels: benRefs });

    await act(() => data().actions.markHandedOver(data().gtd.changes));
    expect(data().gtd.changes).toEqual({ upserts: [], cancels: [] });
    const states = await (await openRepository()).getAllGtdStates();
    expect(states.map((s) => s.personId)).toEqual(["p1"]);
  });

  it("importProfiles schreibt die Profile und zeigt sie in persons", async () => {
    await seed({});
    const { data } = await renderWithData(null, "/", v1);
    const benVaccination = testVaccination({ id: "b1", personId: "p2" });

    await act(() =>
      data().actions.importProfiles(() => ({
        persons: [ben],
        vaccinations: [benVaccination],
        deleteVaccinationIds: [],
        decisions: [],
      })),
    );
    expect(data().persons.map((p) => p.id)).toEqual(["p1", "p2"]);
    expect(data().person?.id).toBe("p1");
    expect(data().restoreCount).toBe(1);

    await act(() => data().actions.selectPerson("p2"));
    expect(data().vaccinations).toEqual([benVaccination]);
  });

  it("importProfiles ohne vorhandene Person zeigt danach die zuerst angelegte", async () => {
    await seed({ persons: [] });
    const { data } = await renderWithData(null, "/", v1);
    expect(data().person).toBeNull();

    await act(() =>
      data().actions.importProfiles(() => ({
        persons: [ben, testPerson()],
        vaccinations: [],
        deleteVaccinationIds: [],
        decisions: [],
      })),
    );
    expect(data().person?.id).toBe("p1");
  });

  it("die GTD-Erinnerungen umfassen alle Profile", async () => {
    await seed({
      persons: [testPerson(), ben],
      settings: GTD_SETTINGS,
    });
    const { data } = await renderWithData(null, "/", { today: GTD_TODAY });
    const reminders = data().gtd.reminders;
    expect(refsOf(data(), "p1").length).toBeGreaterThan(0);
    expect(refsOf(data(), "p2").length).toBeGreaterThan(0);
    for (const r of reminders) {
      expect(
        r.title.startsWith(r.personId === "p1" ? "Christa: " : "Ben: "),
      ).toBe(true);
    }
    // Sofort zuerst, dann nach Tag, wie in remindersFor.
    const days = reminders.map((r) => r.day ?? "");
    expect(days).toEqual([...days].sort());
    expect(data().gtd.changes.upserts).toEqual(reminders);
  });

  it("nach dem Wiederherstellen ohne ein Profil stehen dessen Erinnerungen als Rückzug an", async () => {
    // Review Focus 5
    await seed({
      persons: [testPerson(), ben],
      settings: GTD_SETTINGS,
    });
    const { data } = await renderWithData(null, "/", { today: GTD_TODAY });
    await act(() => data().actions.markHandedOver(data().gtd.changes));
    const benRefs = refsOf(data(), "p2");
    expect(benRefs.length).toBeGreaterThan(0);

    const backup = createBackup(
      {
        persons: [testPerson()],
        vaccinations: [],
        decisions: [],
        settings: GTD_SETTINGS,
      },
      new Date("2026-11-27T10:00:00.000Z"),
    );
    await act(() => data().actions.restore(backup));
    expect(data().persons.map((p) => p.id)).toEqual(["p1"]);
    expect(data().gtd.changes).toEqual({ upserts: [], cancels: benRefs });
  });

  it("importVaccinations landet beim angezeigten Profil", async () => {
    await seed({ persons: [testPerson(), ben] });
    const { data } = await renderWithData(null, "/", v1);
    await act(() => data().actions.selectPerson("p2"));

    await act(() =>
      data().actions.importVaccinations([
        testVaccination({ id: "i1", personId: "p2" }),
      ]),
    );
    expect(data().vaccinations.map((v) => v.id)).toEqual(["i1"]);
    expect(statusOf(data(), "td")).toBe("protected");

    await act(() => data().actions.selectPerson("p1"));
    expect(data().vaccinations).toEqual([]);
  });
});

describe("Ziel der Erinnerungen und Kalender", () => {
  const DAY = "2026-12-13";
  const WITH_ADDRESS: Settings = {
    ...DEFAULT_SETTINGS,
    gtdUrl: "https://gtd.example/impfpass",
  };
  const CALENDAR: Settings = {
    ...DEFAULT_SETTINGS,
    reminderTarget: "calendar",
  };
  const ben = testPerson({
    id: "p2",
    name: "Ben",
    birthDate: "1970-02-01",
    createdAt: "2026-11-28T10:00:00.000Z",
  });
  const NOTHING = { add: [], remove: [], expired: [] };
  const NO_HANDOVER = { upserts: [], cancels: [] };

  /** Erinnerungen fürs GTD, unabhängig vom Provider berechnet wie vor 1.3. */
  const gtdRemindersBefore = (vaccinations = [] as Vaccination[]) =>
    gtdRemindersFor({
      personId: "p1",
      personName: "Christa",
      recommendations: evaluate(
        testPerson(),
        vaccinations,
        [],
        DAY,
        RULEBOOK,
        OPTIONS,
      ),
      ...OPTIONS,
      rulebook: RULEBOOK,
    });
  /** Der GTD-Stand, als wäre vor dem Update alles übergeben worden. */
  const handedOverBefore = () =>
    applyHandoverAll(
      [],
      { upserts: gtdRemindersBefore(), cancels: [] },
      "2026-12-01T10:00:00.000Z",
    ).put;

  it("ohne reminderTarget und mit Adresse gilt GTD, und es steht dasselbe an wie vor dem Update", async () => {
    // Review Focus 1
    await seed({ settings: WITH_ADDRESS, gtdStates: handedOverBefore() });
    const { data } = await renderWithData(null, "/", { today: DAY });
    expect(data().reminderTarget).toBe("gtd");
    expect(data().gtd.reminders.length).toBeGreaterThan(0);
    expect(data().gtd.reminders).toEqual(gtdRemindersBefore());
    expect(data().gtd.changes).toEqual(NO_HANDOVER);
    expect(data().calendar.events).toEqual([]);
    expect(data().calendar.changes).toEqual(NOTHING);
  });

  it("bei Ziel Kalender ruht das GTD: keine Erinnerungen, keine Rückzüge", async () => {
    // Review Focus 2
    await seed({
      settings: { ...WITH_ADDRESS, reminderTarget: "calendar" },
      gtdStates: handedOverBefore(),
    });
    const { data } = await renderWithData(null, "/", { today: DAY });
    expect(data().reminderTarget).toBe("calendar");
    expect(data().gtd.reminders).toEqual([]);
    expect(data().gtd.changes).toEqual(NO_HANDOVER);
    expect(data().calendar.changes.add.length).toBeGreaterThan(0);
    expect(data().calendar.changes.add).toEqual(data().calendar.events);
  });

  it("zurück auf GTD steht nur an, was sich geändert hat", async () => {
    // Review Focus 2
    const states = handedOverBefore();
    await seed({
      settings: { ...WITH_ADDRESS, reminderTarget: "calendar" },
      gtdStates: states,
    });
    const { data } = await renderWithData(null, "/", { today: DAY });
    const toGtd = () =>
      act(() =>
        data().actions.updateSettings((s) => ({
          ...s,
          reminderTarget: "gtd",
        })),
      );
    const toCalendar = () =>
      act(() =>
        data().actions.updateSettings((s) => ({
          ...s,
          reminderTarget: "calendar",
        })),
      );

    await toGtd();
    expect(data().gtd.changes).toEqual(NO_HANDOVER);

    await toCalendar();
    const vaccination = testVaccination({ date: "2020-05-04" });
    await act(() => data().actions.saveVaccination(vaccination));
    expect(data().gtd.changes).toEqual(NO_HANDOVER);

    await toGtd();
    const expected = pendingChangesAll(
      gtdRemindersBefore([vaccination]),
      states,
      [],
    );
    expect(data().gtd.changes).toEqual(expected);
    expect(expected.upserts.length).toBeGreaterThan(0);
    expect(expected.upserts.length).toBeLessThan(data().gtd.reminders.length);
    expect(expected.cancels.length).toBeGreaterThan(0);
  });

  it("bei Ziel Kalender sind Termine aller Profile neu, sortiert nach Tag", async () => {
    await seed({ persons: [testPerson(), ben], settings: CALENDAR });
    const { data } = await renderWithData(null, "/", { today: DAY });
    const { events, changes } = data().calendar;
    expect(events.some((e) => e.title.startsWith("Christa: "))).toBe(true);
    expect(events.some((e) => e.title.startsWith("Ben: "))).toBe(true);
    for (const e of events) {
      expect(
        e.title.startsWith(e.personId === "p1" ? "Christa: " : "Ben: "),
      ).toBe(true);
      expect(e.date > DAY).toBe(true);
      expect(e.notes).not.toMatch(/GTD|, Stand |Kalender-Aktion/);
    }
    const dates = events.map((e) => e.date);
    expect(dates).toEqual([...dates].sort());
    expect(changes).toEqual({ add: events, remove: [], expired: [] });
    expect(data().calendar.remaining).toHaveLength(0);
  });

  it("markCalendarExported merkt sich die Termine, danach ist nichts mehr neu", async () => {
    await seed({ settings: CALENDAR });
    const { data, unmount } = await renderWithData(null, "/", { today: DAY });
    const count = data().calendar.events.length;
    expect(count).toBeGreaterThan(0);

    await act(() =>
      data().actions.markCalendarExported(data().calendar.changes.add),
    );
    expect(data().calendar.changes).toEqual(NOTHING);
    expect(data().calendar.events).toHaveLength(count);
    expect(data().calendar.remaining).toHaveLength(count);
    unmount();

    const again = renderProvider({ today: DAY });
    await waitFor(() => expect(again().status).toBe("ready"));
    expect(again().calendar.changes).toEqual(NOTHING);
    expect(again().calendar.remaining).toHaveLength(count);
  });

  it("leere Änderungen bleiben dasselbe Objekt, solange sich nichts ändert", async () => {
    await seed({ settings: CALENDAR });
    const { data } = await renderWithData(null, "/", { today: DAY });
    await act(() =>
      data().actions.markCalendarExported(data().calendar.changes.add),
    );
    const before = data().calendar.changes;
    const gtdBefore = data().gtd.changes;
    await act(() => data().actions.dismissNotices());
    await act(() =>
      data().actions.updateSettings((s) => ({ ...s, listSort: "date-asc" })),
    );
    expect(data().calendar.changes).toBe(before);
    expect(data().gtd.changes).toBe(gtdBefore);
  });

  it("markCalendarExported wirft, wenn das Speichern scheitert, und alles bleibt neu", async () => {
    await seed({ settings: CALENDAR });
    const open = async (events?: DatabaseEvents) => ({
      ...(await openRepository(events)),
      updateCalendarStates: () =>
        Promise.reject(new Error("Speichern fehlgeschlagen")),
    });
    const data = renderProvider({ open, today: DAY });
    await waitFor(() => expect(data().status).toBe("ready"));
    const before = data().calendar.changes;
    expect(before.add.length).toBeGreaterThan(0);

    await expect(
      act(() => data().actions.markCalendarExported(before.add)),
    ).rejects.toThrow();
    expect(data().calendar.changes).toEqual(before);
  });

  it("nach einer eingetragenen Impfung steht der Termin unter remove; markCalendarRemoved nimmt ihn heraus", async () => {
    await seed({ settings: CALENDAR });
    const { data } = await renderWithData(null, "/", { today: DAY });
    await act(() =>
      data().actions.markCalendarExported(data().calendar.changes.add),
    );
    const tetanus = data().calendar.events.find((e) =>
      e.title.includes("Tetanus"),
    )!;
    expect(tetanus.date).toBe("2026-12-14");

    await act(() =>
      data().actions.saveVaccination(testVaccination({ date: "2020-05-04" })),
    );
    const { add, remove } = data().calendar.changes;
    expect(remove.map((e) => e.uid)).toContain(tetanus.uid);
    expect(remove.find((e) => e.uid === tetanus.uid)).toMatchObject({
      title: tetanus.title,
      date: "2026-12-14",
    });
    // Die Auffrischung 2030 ist ein neuer Termin.
    expect(add.some((e) => e.title.includes("Tetanus"))).toBe(true);

    await act(() =>
      data().actions.markCalendarRemoved(remove.map((e) => e.uid)),
    );
    expect(data().calendar.changes.remove).toEqual([]);
    expect(data().calendar.changes.add).toEqual(add);
  });

  it("verstrichene, weggefallene Einträge räumt das nächste Merken weg", async () => {
    const stale: CalendarState = {
      personId: "p1",
      exported: [
        {
          uid: "a".repeat(24),
          title: "Christa: alt und vorbei",
          date: "2026-11-01",
          at: "2026-10-01T10:00:00.000Z",
        },
        {
          uid: "b".repeat(24),
          title: "Christa: alt, aber noch im Kalender",
          date: "2027-01-10",
          at: "2026-10-01T10:00:00.000Z",
        },
      ],
    };
    await seed({ settings: CALENDAR, calendarStates: [stale] });
    const { data } = await renderWithData(null, "/", { today: DAY });
    expect(data().calendar.changes.expired).toEqual(["a".repeat(24)]);
    expect(data().calendar.changes.remove.map((e) => e.uid)).toEqual([
      "b".repeat(24),
    ]);
    expect(data().calendar.remaining).toHaveLength(1);

    await act(() => data().actions.markCalendarRemoved(["b".repeat(24)]));
    expect(data().calendar.changes.expired).toEqual([]);
    expect(data().calendar.changes.remove).toEqual([]);
    expect(await (await openRepository()).getAllCalendarStates()).toEqual([]);
  });

  it("ohne Wahl gibt es Termine, aber keine Änderungen", async () => {
    await seed({});
    const { data } = await renderWithData(null, "/", { today: DAY });
    expect(data().reminderTarget).toBeNull();
    expect(data().calendar.events.length).toBeGreaterThan(0);
    expect(data().calendar.changes).toEqual(NOTHING);
    expect(data().gtd.reminders).toEqual([]);
    expect(data().gtd.changes).toEqual(NO_HANDOVER);
  });

  it("bei Aus gibt es weder Termine noch Änderungen", async () => {
    await seed({
      settings: { ...WITH_ADDRESS, reminderTarget: "off" },
      gtdStates: handedOverBefore(),
    });
    const { data } = await renderWithData(null, "/", { today: DAY });
    expect(data().reminderTarget).toBe("off");
    expect(data().calendar.events).toEqual([]);
    expect(data().calendar.changes).toEqual(NOTHING);
    expect(data().gtd.reminders).toEqual([]);
    expect(data().gtd.changes).toEqual(NO_HANDOVER);
    // Die Empfehlungen der Übersicht gibt es weiter.
    expect(data().recommendations.length).toBeGreaterThan(0);
  });

  it("remaining zählt die Termine im Kalender auch bei anderem Ziel", async () => {
    const at = "2026-12-01T10:00:00.000Z";
    await seed({
      settings: { ...DEFAULT_SETTINGS, reminderTarget: "off" },
      calendarStates: [
        {
          personId: "p1",
          exported: [
            { uid: "a".repeat(24), title: "A", date: "2026-12-12", at },
            { uid: "b".repeat(24), title: "B", date: "2026-12-13", at },
          ],
        },
        {
          personId: "p9",
          exported: [
            { uid: "c".repeat(24), title: "C", date: "2027-09-01", at },
          ],
        },
      ],
    });
    const { data } = await renderWithData(null, "/", { today: DAY });
    expect(data().calendar.remaining).toHaveLength(2);
    expect(data().calendar.changes).toEqual(NOTHING);
  });

  describe("Wiederherstellen", () => {
    const fileWith = (settings: Settings) =>
      parseBackup(
        serializeBackup(
          createBackup(
            {
              persons: [testPerson()],
              vaccinations: [],
              decisions: [],
              settings,
            },
            new Date("2026-12-12T10:00:00Z"),
          ),
        ),
      );

    it("behält die Kalender-Stände", async () => {
      await seed({ settings: CALENDAR });
      const { data } = await renderWithData(null, "/", { today: DAY });
      await act(() =>
        data().actions.markCalendarExported(data().calendar.changes.add),
      );
      const count = data().calendar.remaining.length;

      await act(() => data().actions.restore(fileWith(CALENDAR)));
      expect(data().calendar.changes).toEqual(NOTHING);
      expect(data().calendar.remaining).toHaveLength(count);
    });

    it("behält das Ziel des Geräts, wenn die Sicherung keins kennt", async () => {
      await seed({ settings: CALENDAR });
      const { data } = await renderWithData(null, "/", { today: DAY });
      await act(() => data().actions.restore(fileWith(DEFAULT_SETTINGS)));
      expect(data().settings.reminderTarget).toBe("calendar");
      expect(data().reminderTarget).toBe("calendar");
      expect(
        (await (await openRepository()).getSettings()).reminderTarget,
      ).toBe("calendar");
    });

    it("ohne Ziel auf dem Gerät und in der Sicherung bleibt es nicht gewählt", async () => {
      await seed({});
      const { data } = await renderWithData(null, "/", { today: DAY });
      await act(() => data().actions.restore(fileWith(DEFAULT_SETTINGS)));
      expect("reminderTarget" in data().settings).toBe(false);
      expect(data().reminderTarget).toBeNull();
    });

    it("übernimmt das Ziel aus der Sicherung", async () => {
      await seed({ settings: CALENDAR });
      const { data } = await renderWithData(null, "/", { today: DAY });
      await act(() =>
        data().actions.restore(
          fileWith({ ...DEFAULT_SETTINGS, reminderTarget: "off" }),
        ),
      );
      expect(data().reminderTarget).toBe("off");
    });
  });
});

describe("Änderungen an Personen und Einstellungen ohne Warten dazwischen", () => {
  const v1 = { rulebook: V1, today: TODAY };
  const ben = testPerson({
    id: "p2",
    name: "Ben",
    createdAt: "2026-11-28T10:00:00.000Z",
  });
  const rename = (name: string) => (p: Person) => ({ ...p, name });
  const chronic = (p: Person) => ({
    ...p,
    answers: { ...p.answers, chronicIllness: true },
  });
  const lead = (leadMonths: number) => (s: Settings) => ({ ...s, leadMonths });
  const stored = async () => {
    const repo = await openRepository();
    const [persons, settings] = await Promise.all([
      repo.getPersons(),
      repo.getSettings(),
    ]);
    return { persons, settings };
  };
  /** Startet alles auf einmal und sagt, was davon gelang. */
  const together = (...calls: (() => Promise<unknown>)[]) =>
    act(async () => {
      const results = await Promise.allSettled(calls.map((call) => call()));
      return results.map((r) => r.status === "fulfilled");
    });
  const failOnce = <A extends unknown[]>(save: (...args: A) => Promise<void>) =>
    vi
      .fn(save)
      .mockImplementationOnce(() => Promise.reject(new Error("kaputt")));
  const backup = (persons = [testPerson()]) =>
    parseBackup(
      serializeBackup(
        createBackup(
          {
            persons,
            vaccinations: [],
            decisions: [],
            settings: { ...DEFAULT_SETTINGS, leadMonths: 9 },
          },
          new Date("2026-11-20T10:00:00.000Z"),
        ),
      ),
    );

  it("zwei Änderungen an einer Person bleiben beide", async () => {
    await seed({});
    const { data } = await renderWithData(null, "/", v1);
    const { updatePerson } = data().actions;
    expect(
      await together(
        () => updatePerson("p1", rename("Christa B.")),
        () => updatePerson("p1", chronic),
      ),
    ).toEqual([true, true]);
    expect(data().person).toMatchObject({
      name: "Christa B.",
      answers: { chronicIllness: true },
      updatedAt: expect.any(String),
    });
    expect((await stored()).persons).toEqual([data().person]);
  });

  it("scheitert die erste, meldet nur sie es, und die zweite enthält sie nicht", async () => {
    await seed({});
    const { data } = await renderWithData(null, "/", {
      ...v1,
      open: async () => {
        const repo = await openRepository();
        return {
          ...repo,
          savePerson: failOnce(repo.savePerson),
          saveSettings: failOnce(repo.saveSettings),
        };
      },
    });
    const { updatePerson, updateSettings } = data().actions;
    expect(
      await together(
        () => updatePerson("p1", rename("Christa B.")),
        () => updateSettings(lead(3)),
        () => updatePerson("p1", chronic),
        () => updateSettings((s) => ({ ...s, seasonDay: "10-01" })),
      ),
    ).toEqual([false, false, true, true]);
    expect(data().person).toMatchObject({
      name: "Christa",
      answers: { chronicIllness: true },
    });
    expect(data().settings).toMatchObject({
      leadMonths: 6,
      seasonDay: "10-01",
    });
    expect(await stored()).toEqual({
      persons: [data().person],
      settings: data().settings,
    });
  });

  it("Anlegen, Wechseln und Löschen eines Profils verlieren keine Einstellung", async () => {
    await seed({ persons: [testPerson(), ben] });
    const { data } = await renderWithData(null, "/", v1);
    const { createPerson, selectPerson, deletePerson, updateSettings } =
      data().actions;
    const season = (seasonDay: string) => (s: Settings) => ({
      ...s,
      seasonDay,
    });

    await together(
      () => createPerson({ name: "Carl", birthDate: "1980-01-01" }),
      () => updateSettings(lead(3)),
    );
    expect(data().person?.name).toBe("Carl");
    expect(data().settings.leadMonths).toBe(3);

    await together(
      () => updateSettings(lead(4)),
      () => selectPerson("p2"),
      () => updateSettings(season("10-01")),
    );
    expect(data().person?.id).toBe("p2");
    expect(data().settings).toMatchObject({
      leadMonths: 4,
      seasonDay: "10-01",
    });

    await together(
      () => updateSettings(lead(9)),
      () => deletePerson("p2"),
      () => updateSettings(season("08-01")),
    );
    expect(data().person?.id).toBe("p1");
    expect(data().settings).toMatchObject({
      leadMonths: 9,
      seasonDay: "08-01",
      activePersonId: "p1",
    });
    expect((await stored()).settings).toEqual(data().settings);
  });

  it("ließ sich die Wahl des neuen Profils nicht speichern, wechselt eine spätere Einstellung nicht zurück", async () => {
    await seed({});
    const { data } = await renderWithData(null, "/", {
      ...v1,
      open: async () => {
        const repo = await openRepository();
        return { ...repo, saveSettings: failOnce(repo.saveSettings) };
      },
    });
    await act(() =>
      data().actions.createPerson({ name: "Carl", birthDate: "1980-01-01" }),
    );
    await act(() => data().actions.updateSettings(lead(3)));
    expect(data().person?.name).toBe("Carl");
    expect((await stored()).settings).toEqual(data().settings);
  });

  it("eine wartende Änderung holt ein gelöschtes Profil nicht zurück", async () => {
    await seed({ persons: [testPerson(), ben] });
    const { data } = await renderWithData(null, "/", v1);
    const { deletePerson, updatePerson, selectPerson } = data().actions;
    expect(
      await together(
        () => deletePerson("p2"),
        () => updatePerson("p2", rename("Benno")),
        () => selectPerson("p2"),
      ),
    ).toEqual([true, false, false]);
    expect(data().persons.map((p) => p.id)).toEqual(["p1"]);
    expect(data().person?.id).toBe("p1");
    expect((await stored()).persons.map((p) => p.id)).toEqual(["p1"]);
  });

  describe("Lesen für eine Sicherung, eine Profil-Datei oder die Übernahme", () => {
    it("enthält beide Änderungen, die beim Aufruf noch warten", async () => {
      await seed({});
      const { data } = await renderWithData(null, "/", v1);
      const { updatePerson, updateSettings, exportData } = data().actions;
      const read = await act(async () => {
        void updatePerson("p1", rename("Christa B."));
        void updatePerson("p1", chronic);
        void updateSettings(lead(3));
        return exportData();
      });
      expect(read.persons).toEqual([data().person]);
      expect(read.persons[0]).toMatchObject({
        name: "Christa B.",
        answers: { chronicIllness: true },
      });
      expect(read.settings.leadMonths).toBe(3);
    });

    it("gelingt auch, wenn eine Änderung davor scheitert, und enthält die nächste", async () => {
      await seed({});
      const { data } = await renderWithData(null, "/", {
        ...v1,
        open: async () => {
          const repo = await openRepository();
          return { ...repo, savePerson: failOnce(repo.savePerson) };
        },
      });
      const { updatePerson, exportData } = data().actions;
      const [first, second, read] = await act(() =>
        Promise.allSettled([
          updatePerson("p1", rename("Christa B.")),
          updatePerson("p1", chronic),
          exportData(),
        ]),
      );
      expect([first.status, second.status]).toEqual(["rejected", "fulfilled"]);
      expect(read).toMatchObject({
        status: "fulfilled",
        value: {
          persons: [{ name: "Christa", answers: { chronicIllness: true } }],
        },
      });
    });

    it("nach einer wartenden Wiederherstellung kommen deren Daten", async () => {
      await seed({ persons: [testPerson(), ben] });
      const { data } = await renderWithData(null, "/", v1);
      const { restore, exportData } = data().actions;
      const read = await act(async () => {
        void restore(backup());
        return exportData();
      });
      expect(read.persons).toEqual([testPerson()]);
      expect(read.settings.leadMonths).toBe(9);
    });

    it("wartet nicht auf Änderungen, die erst nach dem Aufruf kommen", async () => {
      await seed({});
      const { data } = await renderWithData(null, "/", {
        ...v1,
        open: async () => ({
          ...(await openRepository()),
          savePerson: () => new Promise<void>(() => {}),
        }),
      });
      const { updatePerson, exportData } = data().actions;
      const read = await act(async () => {
        const reading = exportData();
        void updatePerson("p1", rename("nie gespeichert"));
        return reading;
      });
      expect(read.persons).toEqual([testPerson()]);
    });
  });

  describe("während der Übernahme von Profilen", () => {
    const newer = testPerson({
      name: "Christa B.",
      updatedAt: "2026-11-27T10:00:00.000Z",
    });
    const writes = {
      persons: [newer],
      vaccinations: [],
      deleteVaccinationIds: [],
      decisions: [],
    };

    it("wartet eine Angabe zur Person und gilt danach dem übernommenen Stand", async () => {
      await seed({ persons: [testPerson(), ben] });
      const { data } = await renderWithData(null, "/", v1);
      const { importProfiles, updatePerson, updateSettings } = data().actions;
      expect(
        await together(
          () => importProfiles(() => writes),
          () => updatePerson("p1", chronic),
          () => updateSettings(lead(3)),
        ),
      ).toEqual([true, true, true]);
      expect(data().person).toMatchObject({
        name: "Christa B.",
        answers: { chronicIllness: true },
      });
      expect(data().settings.leadMonths).toBe(3);
      expect(await stored()).toEqual({
        persons: data().persons,
        settings: data().settings,
      });
    });

    it("scheitert die Angabe, wenn es das Profil danach nicht mehr gibt oder das Neuladen scheitert", async () => {
      await seed({ persons: [testPerson(), ben] });
      const { data } = await renderWithData(null, "/", {
        ...v1,
        open: async () => {
          const repo = await openRepository();
          return {
            ...repo,
            exportAll: vi
              .fn(repo.exportAll)
              .mockImplementationOnce(repo.exportAll)
              .mockImplementationOnce(repo.exportAll)
              .mockImplementationOnce(() =>
                Promise.reject(new Error("kaputt")),
              ),
          };
        },
      });
      const { importProfiles, deletePerson, updatePerson } = data().actions;
      expect(
        await together(
          () => importProfiles(() => writes),
          () => deletePerson("p2"),
          () => updatePerson("p2", rename("Benno")),
        ),
      ).toEqual([true, true, false]);
      expect(
        await together(
          () => importProfiles(() => writes),
          () => updatePerson("p1", chronic),
        ),
      ).toEqual([false, false]);
      expect(data().status).toBe("stale");
      expect((await stored()).persons).toEqual([newer]);
    });

    describe("steht danach da, was man bis dahin geändert hat, wie es im Speicher ist:", () => {
      const v2 = testVaccination({ id: "v2", date: "2024-03-01" });
      const item = { recommendationId: "td", vaccinationId: "v1" };
      type Actions = AppData["actions"];
      const cases: [string, (a: Actions) => Promise<void>][] = [
        ["eine Impfung", (a) => a.saveVaccination(v2)],
        ["eine gelöschte Impfung", (a) => a.deleteVaccination("v1")],
        ["Impfungen vom PC", (a) => a.importVaccinations([v2])],
        [
          "eine Entscheidung",
          (a) => a.saveDecisions(["polio"], { kind: "declined" }),
        ],
        ["eine aufgehobene Entscheidung", (a) => a.deleteDecisions(["td"])],
        [
          "eine Antwort der Praxis",
          (a) => a.answerPractice([item], "complete"),
        ],
      ];
      it.each(cases)("%s", async (_name, change) => {
        const repo = await seed({
          vaccinations: [testVaccination()],
          decisions: [
            {
              personId: "p1",
              recommendationId: "td",
              kind: "declined",
              at: "2026-11-01T10:00:00.000Z",
            },
          ],
        });
        // Das Neuladen hat schon gelesen, der Stand kommt aber noch nicht an.
        let reads = 0;
        let finishReload = () => {};
        const reloading = new Promise<void>((resolve) => {
          finishReload = resolve;
        });
        const { data } = await renderWithData(null, "/", {
          ...v1,
          open: async () => ({
            ...repo,
            exportAll: async () => {
              const read = await repo.exportAll();
              reads += 1;
              if (reads === 2) await reloading;
              return read;
            },
          }),
        });
        const before = await repo.exportAll();
        const { importProfiles } = data().actions;
        await act(async () => {
          const importing = importProfiles(() => writes);
          await waitFor(() => expect(reads).toBe(2));
          const changing = change(data().actions);
          // Zeit genug, um am Neuladen vorbei zu schreiben.
          await new Promise((resolve) => setTimeout(resolve, 20));
          finishReload();
          await Promise.all([importing, changing]);
        });
        const after = await repo.exportAll();
        expect([after.vaccinations, after.decisions]).not.toEqual([
          before.vaccinations,
          before.decisions,
        ]);
        expect(data().vaccinations).toEqual(after.vaccinations);
        // Die Reihenfolge ist egal, im Speicher steht sie nach dem Schlüssel.
        expect(data().decisions).toHaveLength(after.decisions.length);
        expect(data().decisions).toEqual(
          expect.arrayContaining(after.decisions),
        );
      });
    });

    it("eine Impfung für ein inzwischen gelöschtes Profil wird nicht gespeichert", async () => {
      await seed({ persons: [testPerson(), ben] });
      const { data } = await renderWithData(null, "/", v1);
      const { deletePerson, saveVaccination, importVaccinations } =
        data().actions;
      const late = testVaccination({ personId: "p2" });
      expect(
        await together(
          () => deletePerson("p2"),
          () => saveVaccination(late),
          () => importVaccinations([late]),
        ),
      ).toEqual([true, false, false]);
      const repo = await openRepository();
      expect((await repo.exportAll()).vaccinations).toEqual([]);
    });
  });

  describe("während einer Wiederherstellung", () => {
    it("gilt danach genau die Sicherung, und die Stände der Erinnerungen bleiben", async () => {
      const gtdStates = [
        {
          personId: "p2",
          handedOver: [
            {
              ref: "ip-0123456789abcdef",
              contentHash: "h",
              at: "2026-11-01T10:00:00.000Z",
            },
          ],
        },
      ];
      const calendarStates: CalendarState[] = [
        {
          personId: "p2",
          exported: [
            {
              uid: "a".repeat(24),
              title: "Ben: Termin",
              date: "2027-01-10",
              at: "2026-11-01T10:00:00.000Z",
            },
          ],
        },
      ];
      await seed({ persons: [testPerson(), ben], gtdStates, calendarStates });
      const { data } = await renderWithData(null, "/", v1);
      const { restore, updatePerson, updateSettings, deletePerson } =
        data().actions;
      expect(
        await together(
          () => updatePerson("p1", rename("vorher")),
          () => restore(backup()),
          () => updatePerson("p1", rename("nachher")),
          () => updatePerson("p2", rename("Benno")),
          () => updateSettings(lead(3)),
          () => deletePerson("p1"),
        ),
      ).toEqual([true, true, false, false, false, false]);

      expect(data().persons).toEqual([testPerson()]);
      expect(data().settings.leadMonths).toBe(9);
      expect(await stored()).toEqual({
        persons: [testPerson()],
        settings: data().settings,
      });
      const repo = await openRepository();
      expect(await repo.getAllGtdStates()).toEqual(gtdStates);
      expect(await repo.getAllCalendarStates()).toEqual(calendarStates);

      // Was danach kommt, gilt der Sicherung.
      await act(() => data().actions.updatePerson("p1", chronic));
      expect(data().person).toMatchObject({
        name: "Christa",
        answers: { chronicIllness: true },
      });
    });

    it("schreibt auch dann nichts Altes, wenn nur das Neuladen scheitert", async () => {
      await seed({ persons: [testPerson(), ben] });
      const { data } = await renderWithData(null, "/", {
        ...v1,
        open: async () => {
          const repo = await openRepository();
          return {
            ...repo,
            exportAll: vi
              .fn(repo.exportAll)
              .mockImplementationOnce(repo.exportAll)
              .mockImplementationOnce(() =>
                Promise.reject(new Error("kaputt")),
              ),
          };
        },
      });
      const { restore, updatePerson, updateSettings } = data().actions;
      expect(
        await together(
          () => restore(backup()),
          () => updatePerson("p2", rename("Benno")),
          () => updateSettings(lead(3)),
        ),
      ).toEqual([false, false, false]);
      expect(data().status).toBe("stale");
      const { persons, settings } = await stored();
      expect(persons).toEqual([testPerson()]);
      expect(settings.leadMonths).toBe(9);
    });

    it("scheitert sie, gilt die wartende Änderung den alten Daten", async () => {
      await seed({ persons: [testPerson(), ben] });
      const { data } = await renderWithData(null, "/", {
        ...v1,
        open: async () => ({
          ...(await openRepository()),
          replaceAll: () => Promise.reject(new Error("kaputt")),
        }),
      });
      const { restore, updatePerson } = data().actions;
      expect(
        await together(
          () => restore(backup()),
          () => updatePerson("p2", rename("Benno")),
        ),
      ).toEqual([false, true]);
      expect((await stored()).persons.map((p) => p.name)).toEqual([
        "Christa",
        "Benno",
      ]);
    });

    it("auch Impfungen und Entscheidungen von vorher kommen nicht zu den Daten der Sicherung", async () => {
      await seed({ vaccinations: [testVaccination()] });
      const { data } = await renderWithData(null, "/", v1);
      const { restore, ...a } = data().actions;
      const item = { recommendationId: "td", vaccinationId: "v1" };
      expect(
        await together(
          () => a.saveDecisions(["td"], { kind: "declined" }),
          () => restore(backup()),
          () => a.saveVaccination(testVaccination({ id: "v2" })),
          () => a.deleteVaccination("v1"),
          () => a.importVaccinations([testVaccination({ id: "v3" })]),
          () => a.saveDecisions(["td"], { kind: "declined" }),
          () => a.deleteDecisions(["td"]),
          () => a.answerPractice([item], "complete"),
        ),
      ).toEqual([true, true, false, false, false, false, false, false]);
      const { vaccinations, decisions } = await (
        await openRepository()
      ).exportAll();
      expect({ vaccinations, decisions }).toEqual({
        vaccinations: [],
        decisions: [],
      });
      expect(data()).toMatchObject({ vaccinations: [], decisions: [] });
    });
  });
});

describe("Dringlichkeit aller Profile", () => {
  const CHILD_BORN = "2020-03-15";
  const anna = testPerson({
    id: "p2",
    name: "Anna",
    birthDate: CHILD_BORN,
    createdAt: "2026-11-28T10:00:00.000Z",
  });
  const overdueRule = testRule("hib", () => ({ ...DUE, status: "overdue" }));
  const rulebook: Rulebook = { ...V1, childRules: [overdueRule] };
  const options = { rulebook, today: TODAY };
  const OFF: Settings = { ...GTD_SETTINGS, reminderTarget: "off" };
  const ORANGE = { light: "orange", count: 1 };
  const RED = { light: "red", count: 1 };
  const NONE = { light: null, count: 0 };

  it("wertet auch bei Erinnerungen „Aus“ alle Profile aus, ohne Erinnerungen zu erzeugen", async () => {
    await seed({ persons: [testPerson(), anna], settings: OFF });
    const { data } = await renderWithData(null, "/", options);
    expect(data().urgencies).toEqual({ p1: ORANGE, p2: RED });
    expect(data().calendar.events).toEqual([]);
    expect(data().calendar.changes).toEqual({
      add: [],
      remove: [],
      expired: [],
    });
    expect(data().gtd.reminders).toEqual([]);
    expect(data().gtd.changes).toEqual({ upserts: [], cancels: [] });
  });

  it("Erwachsene und Kinder nebeneinander: jedes Profil nach seiner Liste, ohne Impfungen oder mit", async () => {
    await seed({
      persons: [testPerson(), anna],
      vaccinations: [testVaccination()],
    });
    const { data } = await renderWithData(null, "/", options);
    expect(data().urgencies).toEqual({ p1: NONE, p2: RED });

    await act(() => data().actions.selectPerson("p2"));
    expect(data().urgencies).toEqual({ p1: NONE, p2: RED });
  });

  it("mit 18 gilt die Liste für Erwachsene", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date(2038, 2, 14, 12, 0));
      await seed({ persons: [testPerson(), anna] });
      const { data } = await renderWithData(null, "/", { rulebook });
      expect(data().urgencies.p2).toEqual(RED);

      vi.setSystemTime(new Date(2038, 2, 15, 12, 0));
      act(() => {
        window.dispatchEvent(new Event("focus"));
      });
      expect(data().urgencies.p2).toEqual(ORANGE);
    } finally {
      vi.useRealTimers();
    }
  });

  it("neue Einträge eines anderen Profils ändern dessen Dringlichkeit", async () => {
    const ben = testPerson({ ...anna, name: "Ben", birthDate: "1970-02-01" });
    await seed({ persons: [testPerson(), ben], settings: OFF });
    const { data } = await renderWithData(null, "/", options);
    expect(data().urgencies.p2).toEqual(ORANGE);

    await act(() =>
      data().actions.importProfiles(() => ({
        persons: [ben],
        vaccinations: [testVaccination({ id: "b1", personId: "p2" })],
        deleteVaccinationIds: [],
        decisions: [],
      })),
    );
    expect(data().person?.id).toBe("p1");
    expect(data().urgencies).toEqual({ p1: ORANGE, p2: NONE });
  });

  it("gibt den Erinnerungen nur bei Profilen unter 18 Geburtsdatum, Tag und die eigenen Impfungen mit", async () => {
    const spy = vi.spyOn(gtdFeature, "remindersFor");
    try {
      const own = testVaccination({ id: "a1", personId: "p2" });
      await seed({
        persons: [testPerson(), anna],
        settings: GTD_SETTINGS,
        vaccinations: [testVaccination(), own],
      });
      const { data } = await renderWithData(null, "/", options);
      const inputs = () =>
        new Map(spy.mock.calls.map(([input]) => [input.personId, input]));
      const child = {
        birthDate: CHILD_BORN,
        today: TODAY,
        vaccinations: [own],
      };
      expect(inputs().get("p1")).not.toHaveProperty("child");
      expect(inputs().get("p2")?.child).toEqual(child);

      spy.mockClear();
      await act(() => data().actions.selectPerson("p2"));
      expect(inputs().get("p1")).not.toHaveProperty("child");
      expect(inputs().get("p2")?.child).toEqual(child);
    } finally {
      spy.mockRestore();
    }
  });
});
