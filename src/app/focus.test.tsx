import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { DEFAULT_ANSWERS } from "@/core/model";
import { openRepository, type Repository } from "@/core/storage/repository";
import {
  renderWithData,
  seed,
  seedChild,
  testPerson,
  testVaccination,
} from "@/test/helpers";
import { EntryForm } from "./entry/EntryForm";
import { OverviewScreen } from "./overview/OverviewScreen";
import { CombinedDetail } from "./recommendation/CombinedDetail";
import { RecommendationDetail } from "./recommendation/RecommendationDetail";

// Verschwindet ein angetippter Knopf, fiele der Fokus auf body: Screenreader
// und Tastatur begännen wieder oben auf der Seite.

const HEXA = "infanrix-hexa";
const ILL = { ...DEFAULT_ANSWERS, chronicIllness: true };
const ALERT = "Speichern hat nicht geklappt. Bitte versuche es noch einmal.";

/** Mit `failing` scheitert jedes Speichern. */
function show(page: ReactNode, today: string, failing = false) {
  const fail = () => Promise.reject(new Error("kaputt"));
  const broken: Partial<Repository> = {
    savePerson: fail,
    saveVaccination: fail,
    updateVaccinations: fail,
    saveDecisions: fail,
    deleteDecisions: fail,
  };
  return renderWithData(page, "/", {
    today,
    open: async () => ({ ...(await openRepository()), ...(failing && broken) }),
  });
}
const button = (name: string) => screen.getByRole("button", { name });
const press = (name: string) => userEvent.click(button(name));
const focused = () => document.activeElement;
const heading = (name: string) => screen.getByRole("heading", { name });
const failed = async () =>
  expect((await screen.findByRole("alert")).textContent).toBe(ALERT);

/** Sechsfach-Impfung, bei der Hepatitis B eine andere Antwort der Praxis hat. */
const seedTwoAnswers = () =>
  seedChild({
    shots: [
      ["2027-03-14", HEXA],
      ["2027-05-14", HEXA],
      ["2027-07-14", HEXA],
      ["2028-02-14", HEXA],
    ],
    details: {
      v3: {
        practice: {
          td: "complete",
          pertussis: "complete",
          polio: "complete",
          hib: "complete",
          hepatitis_b: "another",
        },
      },
    },
  });

/** Überschriften bekommen den Fokus nur vom Code und ohne Rahmen. */
function expectHeadingFocused(name: string) {
  expect(focused()).toBe(heading(name));
  expect(heading(name).tabIndex).toBe(-1);
  expect(heading(name).className).toContain("outline-none");
}

it.each(["Ja", "Nein"])(
  "FSME-Karte: Nach „%s“ geht der Fokus ohne Scrollen auf „Übersicht“",
  async (answer) => {
    await seedChild();
    await show(<OverviewScreen />, "2028-01-14");
    const focus = vi.spyOn(HTMLElement.prototype, "focus");
    await press(answer);
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: answer })).toBeNull(),
    );
    expectHeadingFocused("Übersicht");
    expect(focus).toHaveBeenLastCalledWith({ preventScroll: true });
    focus.mockRestore();
  },
);

it("FSME-Karte mit eingetragener Impfung: Nach „Nein“ ebenso", async () => {
  await seed({
    persons: [testPerson()],
    vaccinations: [
      testVaccination({ productId: null, label: "FSME", diseases: ["tbe"] }),
    ],
  });
  await show(<OverviewScreen />, "2026-11-27");
  await press("Nein");
  await waitFor(() =>
    expect(screen.queryByRole("button", { name: "Nein" })).toBeNull(),
  );
  expectHeadingFocused("Übersicht");
});

it("FSME-Karte: Scheitert das Speichern, bleibt der Fokus auf dem Knopf", async () => {
  await seedChild();
  await show(<OverviewScreen />, "2028-01-14", true);
  await press("Ja");
  await failed();
  expect(focused()).toBe(button("Ja"));
});

describe.each([
  ["eine Empfehlung", <RecommendationDetail id="mmr" />],
  ["die Sechsfach-Impfung", <CombinedDetail />],
])("Deine Entscheidung, %s", (_, page) => {
  const TODAY = "2028-05-20";
  const SECTION = "Deine Entscheidung";

  it("„Möchte ich nicht“ und „Wieder anzeigen“: Fokus auf die Überschrift des Abschnitts", async () => {
    await seedChild();
    await show(page, TODAY);
    await press("Möchte ich nicht");
    await screen.findByRole("button", { name: "Wieder anzeigen" });
    expectHeadingFocused(SECTION);

    await press("Wieder anzeigen");
    await screen.findByRole("button", { name: "Möchte ich nicht" });
    expectHeadingFocused(SECTION);
  });

  it("„Nicht nötig“: Fokus auf die erste Auswahl, nach Abbrechen zurück, nach Speichern auf die Überschrift", async () => {
    await seedChild();
    await show(page, TODAY);
    await press("Nicht nötig");
    expect(focused()).toBe(screen.getAllByRole("radio")[0]);

    await press("Abbrechen");
    expect(focused()).toBe(button("Nicht nötig"));

    await press("Nicht nötig");
    await userEvent.click(
      screen.getByLabelText("In einem anderen Impfpass belegt"),
    );
    await press("Speichern");
    await screen.findByText("Nicht nötig: In einem anderen Impfpass belegt");
    expectHeadingFocused(SECTION);

    // „Wieder anzeigen“ führt zu den Knöpfen, nicht ins alte Formular.
    await press("Wieder anzeigen");
    await screen.findByRole("button", { name: "Nicht nötig" });
    expect(screen.queryByRole("radio")).toBeNull();
  });

  it("scheitert das Speichern, bleibt der Fokus auf dem Knopf und das Formular offen", async () => {
    await seedChild();
    await show(page, TODAY, true);
    await press("Möchte ich nicht");
    await failed();
    expect(focused()).toBe(button("Möchte ich nicht"));

    await press("Nicht nötig");
    const reason = () =>
      screen.getByLabelText<HTMLInputElement>(
        "In einem anderen Impfpass belegt",
      );
    await userEvent.click(reason());
    await press("Speichern");
    await failed();
    expect(focused()).toBe(button("Speichern"));
    expect(reason().checked).toBe(true);

    await press("Abbrechen");
    expect(focused()).toBe(button("Nicht nötig"));
  });

  it("scheitert „Wieder anzeigen“, bleibt der Fokus darauf", async () => {
    await seedChild({
      decisions: ["mmr", "td", "pertussis", "polio", "hib", "hepatitis_b"].map(
        (recommendationId) => ({ recommendationId, kind: "declined" }),
      ),
    });
    await show(page, TODAY, true);
    await press("Wieder anzeigen");
    await failed();
    expect(focused()).toBe(button("Wieder anzeigen"));
  });
});

describe("Deine Entscheidung: Solange etwas gespeichert wird, ändert Tippen dort nichts", () => {
  /** Speichern, das der Test gelingen oder scheitern lässt. */
  async function held() {
    await seedChild();
    const waiting: { run(): void; fail(): void }[] = [];
    const { data } = await renderWithData(
      <RecommendationDetail id="mmr" />,
      "/",
      {
        today: "2028-05-20",
        open: async () => {
          const repo = await openRepository();
          return {
            ...repo,
            saveDecisions: (ds) =>
              new Promise((resolve, reject) => {
                waiting.push({
                  run: () => void repo.saveDecisions(ds).then(resolve, reject),
                  fail: () => reject(new Error("kaputt")),
                });
              }),
          };
        },
      },
    );
    return { data, waiting };
  }
  /** Gesperrt nur für Screenreader: Einen gesperrten Knopf verlässt der Fokus. */
  const expectBusy = (busy: boolean, ...names: string[]) => {
    for (const name of names) {
      expect((button(name) as HTMLButtonElement).disabled).toBe(false);
      expect(button(name).getAttribute("aria-disabled")).toBe(String(busy));
    }
  };

  it("„Nicht nötig“ öffnet kein Formular, das gleich wieder zuginge", async () => {
    const { data, waiting } = await held();
    await press("Möchte ich nicht");
    await waitFor(() => expect(waiting).toHaveLength(1));
    expectBusy(true, "Möchte ich nicht", "Nicht nötig");
    expect(focused()).toBe(button("Möchte ich nicht"));
    await press("Nicht nötig");
    expect(screen.queryByRole("radio")).toBeNull();
    await press("Möchte ich nicht");

    await act(async () => waiting[0].run());
    await screen.findByRole("button", { name: "Wieder anzeigen" });
    expectHeadingFocused("Deine Entscheidung");
    expect(waiting).toHaveLength(1);
    expect(data().decisions.map((d) => d.kind)).toEqual(["declined"]);
    expectBusy(false, "Wieder anzeigen");
  });

  it("das Formular bleibt, wie es ist; scheitert das Speichern, geht es weiter", async () => {
    const { waiting } = await held();
    await press("Nicht nötig");
    const reason = (name: string) =>
      screen.getByLabelText<HTMLInputElement>(name);
    await userEvent.click(reason("Anderer Grund"));
    await userEvent.type(screen.getByLabelText("Grund"), "Titer");
    await press("Speichern");
    await waitFor(() => expect(waiting).toHaveLength(1));
    expectBusy(true, "Speichern", "Abbrechen");
    await userEvent.click(reason("In einem anderen Impfpass belegt"));
    expect(reason("Anderer Grund").checked).toBe(true);
    await userEvent.type(screen.getByLabelText("Grund"), "x");
    await press("Abbrechen");
    await press("Speichern");
    expect(reason("Grund").value).toBe("Titer");

    await act(async () => waiting[0].fail());
    await failed();
    expect(waiting).toHaveLength(1);
    expectBusy(false, "Speichern", "Abbrechen");
    await press("Abbrechen");
    expect(focused()).toBe(button("Nicht nötig"));
  });
});

it("fällt der Abschnitt nach „Wieder anzeigen“ weg, geht der Fokus auf die Überschrift der Seite", async () => {
  // Geschützt: Ausblenden lässt sich da nichts mehr.
  await seedChild({
    shots: [
      ["2028-01-14", "priorix"],
      ["2028-04-14", "priorix"],
    ],
    decisions: [{ recommendationId: "mmr", kind: "declined" }],
  });
  await show(<RecommendationDetail id="mmr" />, "2028-05-20");
  await press("Wieder anzeigen");
  await waitFor(() =>
    expect(
      screen.queryByRole("heading", { name: "Deine Entscheidung" }),
    ).toBeNull(),
  );
  expectHeadingFocused("Masern, Mumps, Röteln");
});

it("zerfällt die Sechsfach-Karte nach „Wieder anzeigen“, geht der Fokus auf die Überschrift der Seite", async () => {
  // Polio fehlt eine Dosis, Hib und Hepatitis B je zwei.
  await seedChild({
    shots: [
      ["2027-03-14", "infanrix"],
      ["2027-03-14", "imovax-polio"],
      ["2027-05-14", "infanrix"],
      ["2027-12-14", "infanrix"],
    ],
    decisions: ["td", "pertussis", "polio", "hib", "hepatitis_b"].map(
      (recommendationId) => ({ recommendationId, kind: "declined" }),
    ),
  });
  await show(<CombinedDetail />, "2028-05-20");
  await press("Wieder anzeigen");
  await waitFor(() =>
    expect(
      screen.queryByRole("button", { name: "Wieder anzeigen" }),
    ).toBeNull(),
  );
  expect(
    screen.queryByRole("heading", { name: "Deine Entscheidung" }),
  ).toBeNull();
  expect(focused()).toBe(screen.getByRole("heading", { level: 1 }));
});

it("die Antwort der Praxis zur Empfehlung nimmt dem Abschnitt darunter keinen Fokus ab", async () => {
  await seed({
    persons: [testPerson({ birthDate: "1990-05-10", answers: ILL })],
  });
  await show(<RecommendationDetail id="zoster" />, "2026-11-27");
  // Danach lässt sich nichts mehr ausblenden, „Deine Entscheidung“ fällt weg.
  await press("Trifft nicht zu");
  await waitFor(() =>
    expect(
      screen.queryByRole("heading", { name: "Deine Entscheidung" }),
    ).toBeNull(),
  );
  expect(focused()).toBe(button("Trifft nicht zu"));
});

describe("Impfung speichern", () => {
  const save = async () => {
    await userEvent.type(screen.getByLabelText("Impfstoff"), "Boostrix");
    await press("Speichern");
  };

  it("die Seite danach beginnt oben, mit dem Fokus auf der Bestätigung", async () => {
    await seed({ persons: [testPerson()] });
    await show(<EntryForm />, "2026-11-27");
    const scrollTo = vi.spyOn(window, "scrollTo");
    await save();
    const confirmation = await screen.findByText(
      "Die Impfung ist gespeichert.",
    );
    expect(focused()).toBe(confirmation);
    expect(confirmation.getAttribute("role")).toBe("status");
    expect(confirmation.tabIndex).toBe(-1);
    expect(confirmation.className).toContain("outline-none");
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
    scrollTo.mockRestore();
  });

  it("nach dem Bearbeiten ebenso", async () => {
    const existing = testVaccination();
    await seed({ persons: [testPerson()], vaccinations: [existing] });
    await show(<EntryForm existing={existing} />, "2026-11-27");
    await press("Speichern");
    const confirmation = await screen.findByText(
      "Die Impfung ist gespeichert.",
    );
    expect(focused()).toBe(confirmation);
  });

  it("scheitert es, bleibt der Fokus auf „Speichern“", async () => {
    await seed({ persons: [testPerson()] });
    await show(<EntryForm />, "2026-11-27", true);
    await save();
    await failed();
    expect(focused()).toBe(button("Speichern"));
  });

  it("während des Speicherns ist der Knopf nicht gesperrt, ein zweites Tippen speichert aber nicht noch einmal", async () => {
    await seed({ persons: [testPerson()] });
    // Einen gesperrten Knopf verlässt der Fokus im Browser, jsdom zeigt das nicht.
    let finish = () => {};
    const saveVaccination = vi.fn(
      () => new Promise<void>((_, reject) => (finish = () => reject(Error()))),
    );
    await renderWithData(<EntryForm />, "/", {
      today: "2026-11-27",
      open: async () => ({ ...(await openRepository()), saveVaccination }),
    });
    await save();
    const saving = button("Speichern") as HTMLButtonElement;
    expect(saving.disabled).toBe(false);
    expect(saving.getAttribute("aria-disabled")).toBe("true");
    // Aussehen soll er wie ein gesperrter.
    expect([...saving.classList]).toEqual(
      expect.arrayContaining([
        "disabled:opacity-50",
        "aria-disabled:opacity-50",
      ]),
    );
    await userEvent.click(saving);
    expect(saveVaccination).toHaveBeenCalledTimes(1);
    finish();
    await failed();
    expect(saving.getAttribute("aria-disabled")).not.toBe("true");
  });
});

describe("Antwort der Praxis, verschiedene Antworten auf der Sechsfach-Seite", () => {
  const COMPLETE = "Keine weitere Dosis nötig";
  const ANOTHER = "Noch eine Dosis nötig";
  const groups = () => screen.getAllByRole("group", { name: /^Antwort de/ });
  const pressed = (group: HTMLElement) =>
    within(group)
      .getAllByRole("button")
      .filter((b) => b.getAttribute("aria-pressed") === "true")
      .map((b) => b.textContent);
  const open = (failing = false) =>
    seedTwoAnswers().then(() =>
      show(<CombinedDetail />, "2028-02-20", failing),
    );

  it("werden sie gleich, geht der Fokus auf den jetzt gedrückten Knopf", async () => {
    await open();
    expect(groups().map(pressed)).toEqual([[COMPLETE], [ANOTHER]]);
    await userEvent.click(
      within(groups()[1]).getByRole("button", { name: COMPLETE }),
    );
    await waitFor(() => expect(groups()).toHaveLength(1));
    expect(pressed(groups()[0])).toEqual([COMPLETE]);
    expect(focused()).toBe(
      within(groups()[0]).getByRole("button", { name: COMPLETE }),
    );
  });

  it("auch wenn man die erste ändert", async () => {
    await open();
    await userEvent.click(
      within(groups()[0]).getByRole("button", { name: ANOTHER }),
    );
    await waitFor(() => expect(groups()).toHaveLength(1));
    expect(focused()).toBe(
      within(groups()[0]).getByRole("button", { name: ANOTHER }),
    );
  });

  it("scheitert das Speichern, bleibt der Fokus auf dem angetippten Knopf", async () => {
    await open(true);
    const tapped = within(groups()[1]).getByRole("button", { name: COMPLETE });
    await userEvent.click(tapped);
    await failed();
    expect(groups()).toHaveLength(2);
    expect(focused()).toBe(tapped);
  });
});

// Safari auf dem iPhone gibt einem angetippten Knopf den Fokus nicht, sondern
// dem nächsten fokussierbaren Element darüber. Hier ist das die Karte selbst.
describe("Karte in Safari angetippt", () => {
  const NOT = "Trifft nicht zu";
  const adult = () =>
    seed({
      persons: [testPerson({ birthDate: "1990-05-10", answers: ILL })],
    }).then(() => show(<OverviewScreen />, "2026-11-27"));
  const child = () =>
    seedChild({
      shots: [
        ["2027-03-14", HEXA],
        ["2027-05-14", HEXA],
        ["2027-07-14", HEXA],
      ],
    }).then(() => show(<OverviewScreen />, "2027-08-20"));
  const inCard = (name: string, label: string) =>
    within(screen.getByRole("group", { name })).getByRole("button", {
      name: label,
    });
  /** Gibt die Karte zurück. */
  function safariTap(target: HTMLElement) {
    const card = target.closest("li")!;
    act(() => card.focus());
    expect(focused()).toBe(card);
    act(() => target.click());
    return card;
  }

  it.each([
    ["zum Besprechen", adult, "Gürtelrose", NOT],
    [
      "zu einem unklaren Fall",
      child,
      "Sechsfach-Impfung",
      "Noch eine Dosis nötig",
    ],
  ])(
    "%s: Nach der Antwort geht der Fokus auf die Bestätigung",
    async (_, open, name, answer) => {
      await open();
      safariTap(inCard(name, answer));
      const confirmation = await screen.findByText(`Gemerkt: ${answer}.`);
      expect(focused()).toBe(confirmation);
    },
  );

  it("nach „Rückgängig“ liegt er auf der Karte", async () => {
    await adult();
    await userEvent.click(inCard("Gürtelrose", NOT));
    const card = safariTap(
      await screen.findByRole("button", { name: "Rückgängig" }),
    );
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Rückgängig" })).toBeNull(),
    );
    expect(focused()).toBe(card);
  });
});

describe("während des Speicherns woanders hingegangen", () => {
  const ELSEWHERE = "Woanders";

  /**
   * Das Speichern wartet, bis `finish` läuft. „Woanders“ steht für die Leiste
   * unten: Es bleibt stehen, wenn sich die Seite ändert.
   */
  async function showHeld(page: ReactNode, today: string) {
    let finish = () => {};
    const held = new Promise<void>((resolve) => (finish = resolve));
    const later =
      <A extends unknown[], R>(save: (...args: A) => Promise<R>) =>
      (...args: A) =>
        held.then(() => save(...args));
    await renderWithData(
      <>
        {page}
        <button>{ELSEWHERE}</button>
      </>,
      "/",
      {
        today,
        open: async () => {
          const repo = await openRepository();
          return {
            ...repo,
            savePerson: later(repo.savePerson),
            saveVaccination: later(repo.saveVaccination),
            updateVaccinations: later(repo.updateVaccinations),
            saveDecisions: later(repo.saveDecisions),
            deleteDecisions: later(repo.deleteDecisions),
          };
        },
      },
    );
    return { finish: () => act(async () => finish()) };
  }
  const go = (element: HTMLElement) => act(() => element.focus());
  const gone = (name: string) =>
    waitFor(() => expect(screen.queryByRole("button", { name })).toBeNull());
  const zoster = () =>
    within(screen.getByRole("group", { name: "Gürtelrose" }));

  it("FSME-Karte: Der Fokus bleibt dort", async () => {
    await seedChild();
    const { finish } = await showHeld(<OverviewScreen />, "2028-01-14");
    await press("Ja");
    go(button(ELSEWHERE));
    await finish();
    await gone("Ja");
    expect(focused()).toBe(button(ELSEWHERE));
  });

  it("FSME-Karte: Auf dem anderen Knopf der Karte verschwindet er mit ihr und geht auf „Übersicht“", async () => {
    await seedChild();
    const { finish } = await showHeld(<OverviewScreen />, "2028-01-14");
    await press("Ja");
    go(button("Nein"));
    await finish();
    await gone("Ja");
    expectHeadingFocused("Übersicht");
  });

  it("Deine Entscheidung: Der Fokus bleibt dort", async () => {
    await seedChild();
    const { finish } = await showHeld(
      <RecommendationDetail id="mmr" />,
      "2028-05-20",
    );
    await press("Möchte ich nicht");
    go(button(ELSEWHERE));
    await finish();
    await screen.findByRole("button", { name: "Wieder anzeigen" });
    expect(focused()).toBe(button(ELSEWHERE));
  });

  it("Karte zum Besprechen: Der Fokus bleibt dort, auch nach „Rückgängig“", async () => {
    await seed({
      persons: [testPerson({ birthDate: "1990-05-10", answers: ILL })],
    });
    const { finish } = await showHeld(<OverviewScreen />, "2026-11-27");
    await userEvent.click(
      zoster().getByRole("button", { name: "Trifft nicht zu" }),
    );
    go(button(ELSEWHERE));
    await finish();
    await screen.findByText("Gemerkt: Trifft nicht zu.");
    expect(focused()).toBe(button(ELSEWHERE));

    const undo = button("Rückgängig");
    act(() => {
      undo.click();
      button(ELSEWHERE).focus();
    });
    await gone("Rückgängig");
    expect(focused()).toBe(button(ELSEWHERE));
  });

  it("Antwort der Praxis: Der Fokus bleibt dort", async () => {
    await seedTwoAnswers();
    const { finish } = await showHeld(<CombinedDetail />, "2028-02-20");
    const groups = () => screen.getAllByRole("group", { name: /^Antwort de/ });
    await userEvent.click(
      within(groups()[1]).getByRole("button", {
        name: "Keine weitere Dosis nötig",
      }),
    );
    go(button(ELSEWHERE));
    await finish();
    await waitFor(() => expect(groups()).toHaveLength(1));
    expect(focused()).toBe(button(ELSEWHERE));
  });

  it("Impfung speichern: Die Bestätigung beginnt oben, der Fokus bleibt dort", async () => {
    await seed({ persons: [testPerson()] });
    const { finish } = await showHeld(<EntryForm />, "2026-11-27");
    const scrollTo = vi.spyOn(window, "scrollTo");
    await userEvent.type(screen.getByLabelText("Impfstoff"), "Boostrix");
    await press("Speichern");
    go(button(ELSEWHERE));
    await finish();
    await screen.findByText("Die Impfung ist gespeichert.");
    expect(focused()).toBe(button(ELSEWHERE));
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
    scrollTo.mockRestore();
  });
});
