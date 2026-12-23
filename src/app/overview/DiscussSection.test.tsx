import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  DEFAULT_ANSWERS,
  DEFAULT_SETTINGS,
  type DiseaseId,
  type Person,
} from "@/core/model";
import { isUnclear, toCards } from "@/core/rules/combine";
import { openRepository } from "@/core/storage/repository";
import {
  renderWithData,
  seed,
  seedChild,
  testPerson,
  testVaccination,
} from "@/test/helpers";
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
      expect(
        within(card(PCV_NAME)).queryByText("Mit der Kinderarztpraxis klären"),
      ).toBeNull();
      expect(
        within(card(PCV_NAME)).queryByText(/lagen weniger als 6 Monate/),
      ).toBeNull();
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
    expect(document.activeElement).toBe(await screen.findByRole("status"));

    await tap(PCV_NAME, UNDO);
    await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
    expect(document.activeElement).toBe(card(PCV_NAME));
  });

  it("„Rückgängig“ nimmt die Antwort zurück, danach steht wieder die Frage da", async () => {
    await seedChild({ shots: HEXA_ONLY });
    const { data } = await show();
    const before = data().vaccinations.map((v) => v.practice);
    await tap(SIX, COMPLETE);
    await screen.findByRole("status");
    expect(section("Geschützt").getByRole("link", { name: /Sechsfach/ }));

    await tap(SIX, UNDO);

    await waitFor(() => expect(buttons(SIX)).toEqual([COMPLETE, ANOTHER]));
    expect(
      within(card(SIX)).getByText("Mit der Kinderarztpraxis klären"),
    ).toBeTruthy();
    expect(data().vaccinations.map((v) => v.practice)).toEqual(before);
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

  it("scheitert „Rückgängig“, bleibt die Bestätigung mit der Fehlermeldung", async () => {
    await seedChild({ shots: HEXA_ONLY });
    let fail = false;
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
    await tap(SIX, COMPLETE);
    await screen.findByRole("status");
    fail = true;
    await tap(SIX, UNDO);
    expect((await screen.findByRole("alert")).textContent).toBe(ALERT);
    expect(screen.getByRole("status").textContent).toBe(
      "Gemerkt: Keine weitere Dosis nötig.",
    );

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

describe("dieselbe Empfehlung fragt nach der Antwort weiter", () => {
  const custom = (id: string, date: string, disease: DiseaseId) =>
    testVaccination({
      id,
      date,
      productId: null,
      label: disease,
      diseases: [disease],
    });
  /** Danach je eine Dosis nur gegen Tetanus und nur gegen Diphtherie. */
  async function showSplitTd(person: Partial<Person>, today: string) {
    await seed({
      persons: [testPerson({ birthDate: "2027-01-14", ...person })],
      vaccinations: [
        ...DAYS.map((date, i) => ({ ...shot(date, HEXA), id: `v${i + 1}` })),
        custom("v4", "2027-10-01", "tetanus"),
        custom("v5", "2027-10-02", "diphtheria"),
      ],
    });
    return show(today);
  }
  const TD = "Tetanus und Diphtherie";

  it("die neue Frage gilt, nicht die Bestätigung", async () => {
    const { data } = await showSplitTd({}, "2032-02-01");
    const answered = () =>
      data()
        .vaccinations.filter((v) => v.practice?.td)
        .map((v) => v.id);
    await tap(TD, COMPLETE);
    await waitFor(() => expect(answered()).toHaveLength(1));
    expect(screen.queryByRole("status")).toBeNull();
    expect(buttons(TD)).toEqual([COMPLETE, ANOTHER]);

    // Die zweite Antwort klärt den Fall; zurücknehmen lässt sich nur sie.
    const [older] = answered();
    await tap(TD, COMPLETE);
    await screen.findByRole("status");
    expect(answered()).toHaveLength(2);
    await tap(TD, UNDO);
    await waitFor(() => expect(answered()).toEqual([older]));
    expect(buttons(TD)).toEqual([COMPLETE, ANOTHER]);
  });

  it("in einer zusammengefassten Karte: Die Bestätigung nennt nur die geklärten Bestandteile", async () => {
    await showSplitTd({}, "2027-10-20");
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

describe("die Karten bleiben auf dem Bildschirm an ihrer Stelle", () => {
  /** Höhe und Lage der Karten, jsdom rechnet kein Layout. */
  let top = 0;
  let height = 0;
  beforeEach(() => {
    vi.spyOn(
      HTMLLIElement.prototype,
      "getBoundingClientRect",
    ).mockImplementation(() => new DOMRect(0, top, 300, height));
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it("die beantwortete Karte ist mindestens so hoch wie die Frage", async () => {
    await seedChild({ shots: BOTH });
    await show();
    height = 380;
    await tap(PCV_NAME, ANOTHER);
    await screen.findByRole("status");
    expect(card(PCV_NAME).style.minHeight).toBe("380px");
    expect(card(SIX).style.minHeight).toBe("");
  });

  it("erscheint darüber etwas, rollt die Seite um so viel mit", async () => {
    await seedChild({ shots: BOTH });
    await show();
    top = 200;
    await tap(PCV_NAME, ANOTHER);
    await screen.findByRole("status");
    expect(window.scrollTo).not.toHaveBeenCalled();

    const button = within(card(PCV_NAME)).getByRole("button", { name: UNDO });
    act(() => {
      button.click();
      // Bis die Antwort gespeichert ist, steht über der Karte ein Hinweis mehr.
      top = 330;
    });
    await waitFor(() => expect(buttons(PCV_NAME)).toHaveLength(2));
    expect(window.scrollTo).toHaveBeenCalledExactlyOnceWith(0, 130);
  });
});
