import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DEFAULT_ANSWERS, DEFAULT_SETTINGS } from "@/core/model";
import { isUnclear, toCards } from "@/core/rules/combine";
import { openRepository } from "@/core/storage/repository";
import {
  renderWithData,
  seed,
  seedChild,
  testPerson,
  testVaccination,
} from "@/test/helpers";
import { ASKING_PER_DOSE } from "@/test/askingPerDose";
import { shot } from "@/test/rules";
import { App } from "../App";
import { OverviewScreen } from "./OverviewScreen";

const TODAY = "2027-08-20";
const DAYS = ["2027-03-14", "2027-05-14", "2027-07-14"];
const HEXA = "infanrix-hexa";
const PCV = "prevenar-20";
const HEADING = "In der Kinderarztpraxis besprechen";
const COMPLETE = "Keine weitere Dosis nötig";
const ANOTHER = "Noch eine Dosis nötig";
const UNDO = "Rückgängig";
const SIX = "Sechsfach-Impfung";
const PCV_NAME = "Pneumokokken";
const ALERT = "Speichern hat nicht geklappt. Bitte versuche es noch einmal.";

/** Sechsfach und Pneumokokken mit 2, 4 und 6 Monaten: beide unklar. */
const BOTH = DAYS.flatMap((day): [string, string][] => [
  [day, HEXA],
  [day, PCV],
]);
const HEXA_ONLY = DAYS.map((day): [string, string] => [day, HEXA]);

const show = (today = TODAY) =>
  renderWithData(<OverviewScreen />, "/", { today });
const section = (name: string) =>
  within(screen.getByRole("heading", { name }).closest("section")!);
/** Die Karte im Bereich zum Besprechen, erkannt an der Gruppe ihrer Knöpfe. */
const card = (name: string) =>
  section(HEADING).getByRole("group", { name }).closest("li")!;
const tap = (name: string, button: string) =>
  userEvent.click(within(card(name)).getByRole("button", { name: button }));
const buttons = (name: string) =>
  within(card(name))
    .getAllByRole("button")
    .map((b) => b.textContent);
const visibility = (element: Element) => getComputedStyle(element).visibility;
const order = () =>
  section(HEADING)
    .getAllByRole("group")
    .map((g) => document.getElementById(g.getAttribute("aria-labelledby")!))
    .map((name) => name?.textContent);

describe("beantwortete Karte", () => {
  it.each([
    [ANOTHER, "Gemerkt: Noch eine Dosis nötig.", "Später", /4\. Dosis/],
    [
      COMPLETE,
      "Gemerkt: Keine weitere Dosis nötig.",
      "Geschützt",
      /Pneumokokken/,
    ],
  ])(
    "„%s“: Die Karte bleibt an ihrer Stelle und zeigt „%s“ statt der Frage",
    async (button, saved, group, row) => {
      await seedChild({ shots: BOTH });
      await show();
      expect(order()).toEqual([PCV_NAME, SIX]);

      await tap(PCV_NAME, button);

      const status = await screen.findByRole("status");
      expect(status.textContent).toBe(saved);
      expect(order()).toEqual([PCV_NAME, SIX]);
      expect(card(PCV_NAME).contains(status)).toBe(true);
      expect(buttons(PCV_NAME)).toEqual([UNDO]);
      for (const text of [
        "Mit der Kinderarztpraxis klären",
        /lagen weniger als 6 Monate/,
      ])
        expect(visibility(within(card(PCV_NAME)).getByText(text))).toBe(
          "hidden",
        );
      // Die andere Karte fragt weiter.
      expect(buttons(SIX)).toEqual([COMPLETE, ANOTHER]);
      // Zugleich steht die Empfehlung in ihrer neuen Gruppe.
      expect(
        section(group)
          .getAllByRole("link", { name: row })
          .map((a) => a.getAttribute("href")),
      ).toEqual(["#/empfehlungen/pneumococcal"]);
    },
  );

  it("der Fokus geht auf die Bestätigung, nach „Rückgängig“ auf die Karte", async () => {
    await seedChild({ shots: BOTH });
    await show();
    await tap(PCV_NAME, ANOTHER);
    const confirmation = await screen.findByRole("status");
    expect(document.activeElement).toBe(confirmation);

    await tap(PCV_NAME, UNDO);
    await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
    expect(document.activeElement).toBe(card(PCV_NAME));
    // Nach der Tastatur ist der Fokus zu sehen, wie bei den Knöpfen.
    expect(card(PCV_NAME).className).toContain("focus-visible:ring-[3px]");
  });

  it("die alten Knöpfe halten unsichtbar ihren Platz, „Rückgängig“ steht darüber", async () => {
    await seedChild({ shots: BOTH });
    await show();
    const all = () => [...card(PCV_NAME).querySelectorAll("button")];
    const before = all();
    await tap(PCV_NAME, ANOTHER);
    await screen.findByRole("status");
    expect(all().map((b) => [b.textContent, visibility(b)])).toEqual([
      [UNDO, "visible"],
      [COMPLETE, "hidden"],
      [ANOTHER, "hidden"],
    ]);
    expect(all().slice(1)).toEqual(before);
    // transition-all hielte sie nach der Antwort noch 150 ms sichtbar und
    // antippbar.
    for (const button of before)
      expect(button.className).not.toContain("transition-all");

    await tap(PCV_NAME, UNDO);
    await waitFor(() => expect(all()).toEqual(before));
    expect(before.map(visibility)).toEqual(["visible", "visible"]);
  });

  it("„Rückgängig“ nimmt die Antwort zurück, danach steht wieder die Frage da", async () => {
    await seedChild({ shots: HEXA_ONLY });
    const { data } = await show();
    await tap(SIX, COMPLETE);
    await screen.findByRole("status");
    expect(section("Geschützt").getByRole("link", { name: /Sechsfach/ }));

    await tap(SIX, UNDO);

    await waitFor(() => expect(buttons(SIX)).toEqual([COMPLETE, ANOTHER]));
    expect(
      within(card(SIX)).getByText("Mit der Kinderarztpraxis klären"),
    ).toBeTruthy();
    expect(
      data().vaccinations.flatMap((v) => Object.keys(v.practice ?? {})),
    ).toEqual([]);
    expect(screen.getAllByRole("link", { name: /Sechsfach/ })).toHaveLength(1);
    // Und noch einmal, mit der anderen Antwort.
    await tap(SIX, ANOTHER);
    expect((await screen.findByRole("status")).textContent).toBe(
      "Gemerkt: Noch eine Dosis nötig.",
    );
  });

  it("„Rückgängig“ lässt frühere Antworten zu derselben Dosis stehen", async () => {
    await seedChild({
      shots: HEXA_ONLY,
      details: { v3: { practice: { hib: "complete" } } },
    });
    const { data } = await show();
    const v3 = () => data().vaccinations.find((v) => v.id === "v3")?.practice;
    await tap("Kombinationsimpfung", ANOTHER);
    await screen.findByRole("status");
    expect(v3()).toEqual({
      td: "another",
      pertussis: "another",
      polio: "another",
      hepatitis_b: "another",
      hib: "complete",
    });

    await tap("Kombinationsimpfung", UNDO);

    await waitFor(() => expect(v3()).toEqual({ hib: "complete" }));
  });

  it("zwei schnelle Antworten auf verschiedene Karten bleiben beide, jede mit eigenem „Rückgängig“", async () => {
    await seedChild({ shots: BOTH });
    const { data } = await show();
    const first = within(card(PCV_NAME)).getByRole("button", { name: ANOTHER });
    const second = within(card(SIX)).getByRole("button", { name: COMPLETE });
    act(() => {
      first.click();
      second.click();
    });

    await waitFor(() => expect(screen.getAllByRole("status")).toHaveLength(2));
    expect(within(card(PCV_NAME)).getByRole("status").textContent).toBe(
      "Gemerkt: Noch eine Dosis nötig.",
    );
    expect(within(card(SIX)).getByRole("status").textContent).toBe(
      "Gemerkt: Keine weitere Dosis nötig.",
    );

    await tap(PCV_NAME, UNDO);
    await waitFor(() => expect(buttons(PCV_NAME)).toEqual([COMPLETE, ANOTHER]));
    expect(buttons(SIX)).toEqual([UNDO]);
    expect(
      data().vaccinations.flatMap((v) => (v.practice ? [v.practice] : [])),
    ).toEqual([
      {
        td: "complete",
        pertussis: "complete",
        polio: "complete",
        hib: "complete",
        hepatitis_b: "complete",
      },
      // Zurückgenommen.
      {},
    ]);
  });

  it("die Überschrift bleibt, auch wenn nur noch beantwortete Karten darunter stehen; offen ist dann nichts mehr", async () => {
    await seedChild({ shots: HEXA_ONLY });
    const { data } = await show();
    await tap(SIX, COMPLETE);
    await screen.findByRole("status");
    expect(screen.getByRole("heading", { name: HEADING })).toBeTruthy();
    expect(
      toCards(data().recommendations, "2027-01-14", TODAY).filter(isUnclear),
    ).toEqual([]);
  });

  it("scheitert „Rückgängig“, bleibt die Bestätigung mit der Fehlermeldung direkt unter dem Knopf", async () => {
    await seedChild({ shots: HEXA_ONLY });
    let fail = true;
    await renderWithData(<OverviewScreen />, "/", {
      today: TODAY,
      open: async () => {
        const repo = await openRepository();
        return {
          ...repo,
          updateVaccinations: (...args) =>
            fail
              ? Promise.reject(new Error("kaputt"))
              : repo.updateVaccinations(...args),
        };
      },
    });
    // Scheitert die Antwort, steht die Meldung unter den Knöpfen dazu.
    await tap(SIX, COMPLETE);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(ALERT);
    expect(card(SIX).lastElementChild).toBe(alert);
    expect(buttons(SIX)).toEqual([COMPLETE, ANOTHER]);

    fail = false;
    await tap(SIX, COMPLETE);
    await screen.findByRole("status");
    expect(screen.queryByRole("alert")).toBeNull();
    const parts = [...card(SIX).children];

    fail = true;
    await tap(SIX, UNDO);
    const below = (await screen.findByRole("alert")).parentElement!;
    expect(below.textContent).toBe(ALERT);
    expect(screen.getByRole("status").textContent).toBe(
      "Gemerkt: Keine weitere Dosis nötig.",
    );
    // Sie liegt auf der leeren Fläche und nimmt keinen Platz ein: Nichts rückt.
    expect(below.previousElementSibling).toBe(
      within(card(SIX)).getByRole("button", { name: UNDO }),
    );
    expect(below.className).toContain("absolute");
    expect(below.parentElement!.className).toContain("relative");
    expect([...card(SIX).children]).toEqual(parts);

    fail = false;
    await tap(SIX, UNDO);
    await waitFor(() => expect(buttons(SIX)).toEqual([COMPLETE, ANOTHER]));
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("die Übersicht vergisst die beantworteten Karten", () => {
  it("beim Wechsel des Profils; beim zweiten Kind steht die Frage, nichts vom ersten", async () => {
    const kids = ["p1", "p2"].map((id) =>
      testPerson({ id, name: id, birthDate: "2027-01-14" }),
    );
    await seed({
      persons: kids,
      vaccinations: kids.flatMap(({ id: personId }) =>
        HEXA_ONLY.map(([date, product]) => ({
          ...shot(date, product),
          id: `${personId}-${date}`,
          personId,
        })),
      ),
      settings: { ...DEFAULT_SETTINGS, activePersonId: "p1" },
    });
    const { data } = await show();
    await tap(SIX, COMPLETE);
    await screen.findByRole("status");

    await act(() => data().actions.selectPerson("p2"));
    expect(screen.queryByRole("status")).toBeNull();
    expect(buttons(SIX)).toEqual([COMPLETE, ANOTHER]);

    await act(() => data().actions.selectPerson("p1"));
    expect(screen.queryByRole("heading", { name: HEADING })).toBeNull();
    expect(section("Geschützt").getByRole("link", { name: /Sechsfach/ }));
  });

  it("beim Verlassen der Seite", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2027, 7, 20, 12, 0));
    try {
      await seedChild({ shots: HEXA_ONLY });
      render(<App tourOnStart={false} />);
      await screen.findByRole("heading", { name: HEADING });
      await tap(SIX, COMPLETE);
      await screen.findByRole("status");
      await userEvent.click(within(card(SIX)).getByRole("link"));
      await screen.findByRole("heading", { level: 1, name: SIX });
      await userEvent.click(
        within(screen.getByRole("main")).getByRole("link", {
          name: "Übersicht",
        }),
      );
      await screen.findByRole("heading", { level: 1, name: "Übersicht" });
      expect(screen.queryByRole("heading", { name: HEADING })).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("zu welcher Dosis die Frage gehört", () => {
  const lines = (name: string) =>
    within(card(name))
      .queryAllByText(/^Es geht um/)
      .map((p) => p.textContent);

  it("steht unter der Frage, auch bei der ersten; die Bestätigung bleibt, wie sie ist", async () => {
    await seedChild({ shots: BOTH });
    await show();
    expect(lines(SIX)).toEqual(["Es geht um: Infanrix hexa, 14.07.2027"]);
    expect(lines(PCV_NAME)).toEqual(["Es geht um: Prevenar 20, 14.07.2027"]);
    const line = within(card(SIX)).getByText(/^Es geht um/);
    expect(line.previousElementSibling?.textContent).toMatch(
      /lagen weniger als 6 Monate/,
    );

    await tap(SIX, COMPLETE);
    expect((await screen.findByRole("status")).textContent).toBe(
      "Gemerkt: Keine weitere Dosis nötig.",
    );
    expect(visibility(within(card(SIX)).getByText(/^Es geht um/))).toBe(
      "hidden",
    );
  });

  it("mit verschiedenen Dosen nennt sie die Bestandteile, jede Dosis einmal", async () => {
    await seedChild({
      shots: [
        [DAYS[0], HEXA],
        [DAYS[1], HEXA],
        [DAYS[2], "pentavac"],
        ["2027-07-15", "engerix-b"],
      ],
    });
    await show();
    expect(lines(SIX)).toEqual([
      "Es geht um Tetanus, Diphtherie, Keuchhusten, Polio, Hib: Pentavac, 14.07.2027",
      "Es geht um Hepatitis B: Engerix-B, 15.07.2027",
    ]);
  });

  it("ein ungenaues Datum steht so da, wie es eingetragen ist", async () => {
    await seedChild({
      shots: [
        [DAYS[0], HEXA],
        [DAYS[1], HEXA],
        ["2027-07-01", HEXA, "month"],
      ],
    });
    await show();
    expect(lines(SIX)).toEqual(["Es geht um: Infanrix hexa, 07/2027"]);
  });

  it("ohne Knöpfe gibt es keine Dosis, zu der eine Antwort gehört", async () => {
    // Welcher Impfstoff es war, steht nicht da; das trägt man an der Impfung nach.
    await seed({
      persons: [testPerson({ birthDate: "2027-01-14" })],
      vaccinations: ["2027-03-01", "2027-04-01"].map((date, i) =>
        testVaccination({
          id: `v${i + 1}`,
          date,
          productId: null,
          label: "Rotaviren",
          diseases: ["rotavirus"],
        }),
      ),
    });
    await show("2027-04-20");
    const text = section(HEADING).getByText(/^Bei Rotarix reichen 2 Dosen/);
    expect(text.closest("li")?.textContent).not.toContain("Es geht um");
  });
});

describe("dieselbe Empfehlung fragt nach der Antwort weiter", () => {
  const TD = "Tetanus und Diphtherie";
  // Die Uhr steht, bis der Test sie weiterstellt.
  let clock = 0;
  beforeEach(() => {
    clock = 5000;
    const now = vi.spyOn(performance, "now").mockImplementation(() => clock);
    return () => now.mockRestore();
  });

  async function showAsking(today: string) {
    await seedChild({ shots: HEXA_ONLY });
    const { data } = await renderWithData(<OverviewScreen />, "/", {
      today,
      rulebook: ASKING_PER_DOSE,
    });
    const answered = () =>
      data()
        .vaccinations.filter((v) => v.practice?.td)
        .map((v) => v.id)
        .sort();
    return { data, answered };
  }
  /** Lässt einem Speichern, das es nicht geben soll, Zeit. */
  const settle = () =>
    act(() => new Promise<void>((resolve) => setTimeout(resolve, 50)));
  const dose = () => within(card(TD)).getByText(/^Es geht um/).textContent;

  it("die neue Frage gilt, nicht die Bestätigung, und nennt die andere Dosis", async () => {
    const { answered } = await showAsking("2032-02-01");
    expect(dose()).toBe("Es geht um: Infanrix hexa, 14.07.2027");
    await tap(TD, COMPLETE);
    await waitFor(() => expect(answered()).toEqual(["v3"]));
    expect(screen.queryByRole("status")).toBeNull();
    expect(buttons(TD)).toEqual([COMPLETE, ANOTHER]);
    expect(dose()).toBe("Es geht um: Infanrix hexa, 14.05.2027");

    // Die zweite Antwort klärt den Fall; zurücknehmen lässt sich nur sie.
    clock += 600;
    await tap(TD, COMPLETE);
    await screen.findByRole("status");
    expect(answered()).toEqual(["v2", "v3"]);
    await tap(TD, UNDO);
    await waitFor(() => expect(answered()).toEqual(["v3"]));
    expect(buttons(TD)).toEqual([COMPLETE, ANOTHER]);
  });

  it.each<[string, (button: HTMLElement) => Promise<unknown>]>([
    ["Tippen", (button) => userEvent.click(button)],
    ["Eingabetaste", () => userEvent.keyboard("{Enter}")],
    ["Leertaste", () => userEvent.keyboard(" ")],
  ])(
    "ein Doppeltipp beantwortet die neue Frage nicht mit: %s",
    async (_, press) => {
      const { answered } = await showAsking("2032-02-01");
      const button = within(card(TD)).getByRole<HTMLButtonElement>("button", {
        name: COMPLETE,
      });
      button.focus();
      await press(button);
      await waitFor(() => expect(answered()).toEqual(["v3"]));

      clock += 599;
      await press(button);
      await settle();
      expect(answered()).toEqual(["v3"]);
      // Zu sehen ist davon nichts, und der Fokus bleibt.
      expect(button.disabled).toBe(false);
      expect(button.hasAttribute("aria-disabled")).toBe(false);
      expect(document.activeElement).toBe(button);
      expect(screen.queryByRole("alert")).toBeNull();

      clock += 1;
      await press(button);
      await waitFor(() => expect(answered()).toEqual(["v2", "v3"]));
    },
  );

  it("auch der andere Knopf nimmt das zweite Tippen nicht an", async () => {
    const { answered } = await showAsking("2032-02-01");
    await tap(TD, COMPLETE);
    await waitFor(() => expect(answered()).toEqual(["v3"]));
    await tap(TD, ANOTHER);
    await settle();
    expect(answered()).toEqual(["v3"]);
  });

  it("eine gehaltene Eingabetaste antwortet nur einmal", async () => {
    await showAsking("2032-02-01");
    const button = within(card(TD)).getByRole("button", { name: COMPLETE });
    // Der Browser löst den Knopf mit jeder Wiederholung neu aus, jsdom nicht.
    const allowed = (init: KeyboardEventInit) =>
      fireEvent.keyDown(button, init);
    expect(allowed({ key: "Enter" })).toBe(true);
    expect(allowed({ key: "Enter", repeat: true })).toBe(false);
    expect(allowed({ key: "Tab", repeat: true })).toBe(true);
  });

  it("erscheint dabei etwas über der Karte, rollt die Seite mit; der Fokus bleibt auf dem Knopf", async () => {
    let above = 350;
    let y = 0;
    const spies = [
      vi
        .spyOn(HTMLElement.prototype, "getBoundingClientRect")
        .mockImplementation(() => new DOMRect(0, above - y, 300, 50)),
      vi.spyOn(window, "scrollY", "get").mockImplementation(() => y),
      vi.spyOn(window, "scrollTo").mockImplementation(((
        _x: number,
        to: number,
      ) => {
        y = to;
      }) as typeof window.scrollTo),
    ];
    const { answered } = await showAsking("2032-02-01");
    const button = within(card(TD)).getByRole("button", { name: COMPLETE });
    act(() => {
      button.focus();
      button.click();
      above += 150;
    });
    await waitFor(() => expect(answered()).toHaveLength(1));
    expect(buttons(TD)).toEqual([COMPLETE, ANOTHER]);
    await waitFor(() => expect(y).toBe(150));
    expect(document.activeElement).toBe(button);
    for (const spy of spies) spy.mockRestore();
  });

  it("in einer zusammengefassten Karte: Die Bestätigung nennt nur die geklärten Bestandteile", async () => {
    await showAsking("2027-10-20");
    await tap(SIX, COMPLETE);
    await screen.findByRole("status");
    expect(order()).toEqual([SIX, TD]);
    expect(
      within(card(SIX)).getByText("Keuchhusten, Polio, Hib, Hepatitis B"),
    ).toBeTruthy();
    expect(buttons(SIX)).toEqual([UNDO]);
    expect(buttons(TD)).toEqual([COMPLETE, ANOTHER]);

    await tap(SIX, UNDO);
    await waitFor(() => expect(order()).toEqual([SIX]));
    expect(
      within(card(SIX)).getByText(
        "Tetanus, Diphtherie, Keuchhusten, Polio, Hib, Hepatitis B",
      ),
    ).toBeTruthy();
    expect(buttons(SIX)).toEqual([COMPLETE, ANOTHER]);
  });
});

it("Hepatitis B mit chronischer Erkrankung: Bestätigung und neue Karte zum Besprechen stehen untereinander", async () => {
  const problem = vi.spyOn(console, "error");
  await seedChild({
    shots: HEXA_ONLY,
    person: { answers: { ...DEFAULT_ANSWERS, chronicIllness: true } },
  });
  await show("2032-02-01");
  await tap("Hepatitis B", COMPLETE);
  await screen.findByRole("status");
  const groups = section(HEADING).getAllByRole("group", {
    name: "Hepatitis B",
  });
  expect(
    groups.map((g) => within(g).getAllByRole("button")[0].textContent),
  ).toEqual([UNDO, "Praxis empfiehlt sie"]);
  expect(problem).not.toHaveBeenCalled();
  problem.mockRestore();
});

it("nach einem gescheiterten Tippen holt eine Antwort aus einem anderen Tab die Karte nicht unter den Finger", async () => {
  let y = 0;
  const spies = [
    vi
      .spyOn(HTMLElement.prototype, "getBoundingClientRect")
      .mockImplementation(() => new DOMRect(0, 350 - y, 300, 50)),
    vi.spyOn(window, "scrollY", "get").mockImplementation(() => y),
    vi.spyOn(window, "scrollTo").mockImplementation(((
      _x: number,
      to: number,
    ) => {
      y = to;
    }) as typeof window.scrollTo),
  ];
  onTestFinished(() => spies.forEach((spy) => spy.mockRestore()));
  await seedChild({ shots: BOTH });
  const other = await renderWithData(null, "/", { today: TODAY });
  const repo = await openRepository();
  await renderWithData(<OverviewScreen />, "/", {
    today: TODAY,
    open: async () => ({
      ...repo,
      updateVaccinations: () => Promise.reject(new Error("kaputt")),
    }),
  });
  await tap(PCV_NAME, ANOTHER);
  await screen.findByRole("alert");

  // Danach liest man woanders weiter.
  y = 300;
  act(() => (document.activeElement as HTMLElement).blur());
  const id = "pneumococcal";
  await act(() =>
    other
      .data()
      .actions.answerPractice(
        [{ recommendationId: id, vaccinationId: "v6" }],
        "another",
      ),
  );
  expect((await screen.findByRole("status")).textContent).toBe(
    "Gemerkt: Noch eine Dosis nötig.",
  );
  expect(y).toBe(300);
  expect(document.activeElement).toBe(document.body);
});

describe("ein zweites Tippen an derselben Stelle trifft keine andere Karte", () => {
  const VIEW = 800;
  /** Höhe über der Karte und darunter; jsdom rechnet kein Layout. */
  let above = 0;
  let below = 0;
  let y = 0;
  const space = (side: "marginTop" | "marginBottom") =>
    parseFloat(card(PCV_NAME).style[side]) || 0;
  const maxY = () =>
    Math.max(
      0,
      above + space("marginTop") + space("marginBottom") + below - VIEW,
    );
  /** Wo die Knöpfe der Karte auf dem Bildschirm stehen. */
  const place = () => above + space("marginTop") - y;

  beforeEach(async () => {
    [above, below, y] = [350, 5000, 0];
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
      function (this: HTMLElement) {
        // Vom li aus: Die Knöpfe stehen immer gleich weit unter seinem Anfang.
        return this.closest("li")
          ? new DOMRect(0, place(), 300, 50)
          : new DOMRect();
      },
    );
    vi.spyOn(window, "scrollY", "get").mockImplementation(() => y);
    vi.spyOn(window, "scrollTo").mockImplementation(((
      _x: number,
      to: number,
    ) => {
      y = Math.min(Math.max(0, to), maxY());
    }) as typeof window.scrollTo);
    await seedChild({ shots: BOTH });
    await show();
  });
  afterEach(() => vi.restoreAllMocks());

  /** Tippt; bis das Ergebnis da ist, ändert sich die Höhe über oder unter der Karte. */
  async function tapWhile(button: string, change: () => void) {
    const element = within(card(PCV_NAME)).getByRole("button", {
      name: button,
    });
    act(() => {
      element.click();
      change();
      // Der Browser rollt nie weiter als bis zum Ende der Seite.
      y = Math.min(y, maxY());
    });
    await waitFor(() =>
      expect(buttons(PCV_NAME)).toHaveLength(button === UNDO ? 2 : 1),
    );
  }

  it("ändert sich darüber nichts, rollt die Seite nicht", async () => {
    await tapWhile(ANOTHER, () => {});
    expect(window.scrollTo).not.toHaveBeenCalled();
    expect(card(PCV_NAME).style.marginTop).toBe("");
  });

  it("erscheint oder verschwindet darüber etwas, rollt die Seite um so viel mit", async () => {
    await tapWhile(ANOTHER, () => (above += 150));
    expect([y, place()]).toEqual([150, 350]);
    await tapWhile(UNDO, () => (above -= 150));
    expect([y, place()]).toEqual([0, 350]);
    expect(space("marginTop")).toBe(0);
  });

  it.each([ANOTHER, UNDO])(
    "„%s“ ganz oben auf der Seite: Verschwindet darüber etwas, füllt Abstand die Lücke",
    async (button) => {
      if (button === UNDO) await tapWhile(ANOTHER, () => {});
      const before = place();
      await tapWhile(button, () => (above -= 150));
      expect(y).toBe(0);
      expect(place()).toBe(before);
      expect(space("marginTop")).toBe(150);
    },
  );

  it("reicht das Rollen nur für einen Teil, füllt der Abstand den Rest", async () => {
    y = 60;
    const before = place();
    await tapWhile(ANOTHER, () => (above -= 150));
    expect([y, space("marginTop")]).toEqual([0, 90]);
    expect(place()).toBe(before);
  });

  it("der Abstand gilt bis zum nächsten Tippen auf die Karte", async () => {
    await tapWhile(ANOTHER, () => (above -= 150));
    expect(space("marginTop")).toBe(150);
    const before = place();
    await tapWhile(UNDO, () => (above += 150));
    expect(space("marginTop")).toBe(0);
    expect([y, place()]).toEqual([0, before]);
  });

  it("ganz unten auf der Seite: Wird sie darunter kürzer, kommt der Abstand unter die Karte", async () => {
    [above, below] = [1000, 500];
    y = maxY();
    const before = place();
    await tapWhile(ANOTHER, () => (below -= 120));
    expect(place()).toBe(before);
    expect([space("marginTop"), space("marginBottom")]).toEqual([0, 120]);
  });

  describe("der Abstand geht wieder weg", () => {
    /** Wie mit dem Finger: Der Browser meldet jede neue Stelle. */
    const scrollPage = (to: number) => {
      y = Math.min(Math.max(0, to), maxY());
      fireEvent.scroll(window);
    };

    it("über der Karte, während man nach unten scrollt", async () => {
      await tapWhile(ANOTHER, () => (above -= 150));
      // Das Rollen von ImpfPass selbst meldet der Browser auch.
      scrollPage(0);
      expect(space("marginTop")).toBe(150);
      scrollPage(40);
      expect(space("marginTop")).toBe(110);
      // Zurück wächst er nicht wieder.
      scrollPage(10);
      expect(space("marginTop")).toBe(110);
      scrollPage(200);
      expect(card(PCV_NAME).style.marginTop).toBe("");
      scrollPage(0);
      expect(space("marginTop")).toBe(0);
    });

    it("unter der Karte, während man nach oben scrollt", async () => {
      [above, below] = [1000, 500];
      y = maxY();
      await tapWhile(ANOTHER, () => (below -= 120));
      const bottom = y;
      scrollPage(bottom - 50);
      expect(space("marginBottom")).toBe(70);
      scrollPage(bottom - 130);
      expect(card(PCV_NAME).style.marginBottom).toBe("");
    });

    it.each(["pointerDown", "keyDown"] as const)(
      "bei %s außerhalb, wenn sich das Gedrückte dadurch nicht bewegt",
      async (press) => {
        await tapWhile(ANOTHER, () => (above -= 150));
        const before = place();
        fireEvent[press](within(card(PCV_NAME)).getByText(UNDO));
        // Die Karte darunter rückte unter dem Finger weg.
        fireEvent[press](within(card(SIX)).getByText(COMPLETE));
        // Hier läge danach vielleicht die Karte unter dem Finger.
        fireEvent[press](card(PCV_NAME).parentElement!);
        expect([space("marginTop"), y, place()]).toEqual([150, 0, before]);

        fireEvent[press](screen.getByRole("heading", { level: 1 }));
        expect(card(PCV_NAME).style.marginTop).toBe("");
      },
    );
  });
});
