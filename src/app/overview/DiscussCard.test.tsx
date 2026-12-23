import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  DEFAULT_ANSWERS,
  DEFAULT_SETTINGS,
  type Decision,
  type Person,
  type ReminderTarget,
} from "@/core/model";
import { openRepository, type Repository } from "@/core/storage/repository";
import { renderWithData, seed, seedChild, testPerson } from "@/test/helpers";
import { OverviewScreen } from "./OverviewScreen";

const UNDO = "Rückgängig";
const NOT = "Trifft nicht zu";
const ALERT = "Speichern hat nicht geklappt. Bitte versuche es noch einmal.";
const CHRONIC = {
  ...DEFAULT_ANSWERS,
  chronicIllness: true,
  fsme: "no",
} as const;

/** Mit chronischer Erkrankung stehen mehrere Karten untereinander. */
const ADULT = {
  person: { birthDate: "1976-05-10", answers: CHRONIC },
  today: "2026-11-27",
  heading: "Mit dem Arzt besprechen",
  yes: "Arzt empfiehlt sie mir",
  cards: ["COVID-19", "Grippe", "Gürtelrose", "Hepatitis B", "Pneumokokken"],
};
const CHILD = {
  person: { birthDate: "2027-01-14", answers: CHRONIC },
  today: "2030-01-14",
  heading: "In der Kinderarztpraxis besprechen",
  yes: "Praxis empfiehlt sie",
  cards: ["COVID-19", "Grippe", "Meningokokken ACWY", "Pneumokokken"],
};
type Case = typeof ADULT;

const people = ({ person }: Case): Person[] =>
  ["p1", "p2"].map((id, i) =>
    testPerson({
      ...person,
      id,
      name: id,
      createdAt: `2026-11-2${i}T10:00:00.000Z`,
    }),
  );
async function show(
  c: Case,
  over: (repo: Repository) => Partial<Repository> = () => ({}),
  reminderTarget?: ReminderTarget,
) {
  await seed({
    persons: people(c),
    settings: {
      ...DEFAULT_SETTINGS,
      activePersonId: "p1",
      gtdUrl: "https://gtd.example/impfpass",
      ...(reminderTarget && { reminderTarget }),
    },
  });
  return renderWithData(<OverviewScreen />, "/", {
    today: c.today,
    open: async () => {
      const repo = await openRepository();
      return { ...repo, ...over(repo) };
    },
  });
}

const section = (name: string) =>
  within(screen.getByRole("heading", { name }).closest("section")!);
const discuss = () =>
  section(
    screen.getByRole("heading", { name: /besprechen$/ }).textContent ?? "",
  );
const card = (name: string) =>
  discuss().getAllByRole("group", { name })[0].closest("li")!;
const buttons = (name: string) =>
  within(card(name))
    .getAllByRole("button")
    .map((b) => b.textContent);
const order = () =>
  discuss()
    .getAllByRole("group")
    .map((g) => document.getElementById(g.getAttribute("aria-labelledby")!))
    .map((name) => name?.textContent);
const tap = (name: string, button: string) =>
  userEvent.click(within(card(name)).getByRole("button", { name: button }));
const visibility = (element: Element) => getComputedStyle(element).visibility;
const kinds = (decisions: Decision[]) =>
  decisions.map((d) => [d.recommendationId, d.kind]);

describe("beantwortete Karte zum Besprechen", () => {
  it.each([
    [
      "Erwachsene",
      ADULT,
      ADULT.yes,
      "Gemerkt: Arzt empfiehlt sie mir.",
      "Jetzt fällig",
    ],
    ["Erwachsene", ADULT, NOT, "Gemerkt: Trifft nicht zu.", "Später"],
    [
      "Kind",
      CHILD,
      CHILD.yes,
      "Gemerkt: Praxis empfiehlt sie.",
      "Jetzt fällig",
    ],
    ["Kind", CHILD, NOT, "Gemerkt: Trifft nicht zu.", "Später"],
  ])(
    "%s: bleibt nach „%s“ an ihrer Stelle und zeigt die Bestätigung statt der Frage",
    async (_, c, button, saved, group) => {
      const name = c.cards[2];
      await show(c);
      expect(order()).toEqual(c.cards);

      await tap(name, button);

      const status = await screen.findByRole("status");
      expect(status.textContent).toBe(saved);
      expect(card(name).contains(status)).toBe(true);
      expect(order()).toEqual(c.cards);
      expect(buttons(name)).toEqual([UNDO]);
      expect(
        visibility(within(card(name)).getByText(/^Die STIKO empfiehlt sie/)),
      ).toBe("hidden");
      // Die anderen Karten fragen weiter.
      for (const other of c.cards.filter((x) => x !== name))
        expect(buttons(other)).toEqual([c.yes, NOT]);
      // Zugleich steht die Empfehlung in ihrer neuen Gruppe.
      expect(
        section(group).getByRole("link", { name: new RegExp(`^${name}`) }),
      ).toBeTruthy();
    },
  );

  it.each([
    ["Erwachsene", ADULT],
    ["Kind", CHILD],
  ])("%s: ein doppeltes Tippen beantwortet nur diese Karte", async (_, c) => {
    const { data } = await show(c);
    const [first, second] = c.cards;
    const all = () => [...card(first).querySelectorAll("button")];
    const before = all();
    await userEvent.dblClick(before[1]);

    await screen.findByRole("status");
    expect(kinds(data().decisions)).toEqual([
      ["covid19", "doctor_not_applicable"],
    ]);
    expect(buttons(second)).toEqual([c.yes, NOT]);
    // Unter dem Finger liegen noch dieselben Knöpfe, unsichtbar: Ein weiteres
    // Tippen trifft nichts.
    expect(all().map((b) => [b.textContent, visibility(b)])).toEqual([
      [UNDO, "visible"],
      [c.yes, "hidden"],
      [NOT, "hidden"],
    ]);
    expect(all().slice(1)).toEqual(before);
    // transition-all hielte sie nach der Antwort noch kurz sichtbar.
    for (const button of before)
      expect(button.className).not.toContain("transition-all");
  });

  it.each<ReminderTarget>(["calendar", "gtd"])(
    "„Rückgängig“ hinterlässt alles, als hätte es die Antwort nie gegeben, bei Ziel %s",
    async (target) => {
      const { data } = await show(ADULT, () => ({}), target);
      const state = () => {
        const { recommendations, decisions, urgencies, calendar, gtd } = data();
        const { ruleState } = data();
        return {
          recommendations,
          decisions,
          urgencies,
          calendar,
          gtd,
          ruleState,
        };
      };
      const stored = async () => {
        const repo = await openRepository();
        return [await repo.exportAll(), await repo.getRuleState("p1")];
      };
      await waitFor(async () => expect((await stored())[1]).not.toBeNull());
      const [before, storedBefore] = [state(), await stored()];
      const reminders = () => [data().calendar.changes, data().gtd.changes];
      const remindersBefore = reminders();

      await tap("Grippe", ADULT.yes);
      await screen.findByRole("status");
      expect(reminders()).not.toEqual(remindersBefore);

      await tap("Grippe", UNDO);
      await waitFor(() => expect(buttons("Grippe")).toEqual([ADULT.yes, NOT]));
      expect(screen.queryByRole("status")).toBeNull();
      expect(order()).toEqual(ADULT.cards);
      expect(state()).toEqual(before);
      await waitFor(async () => expect(await stored()).toEqual(storedBefore));

      // Und noch einmal, mit der anderen Antwort.
      await tap("Grippe", NOT);
      expect((await screen.findByRole("status")).textContent).toBe(
        "Gemerkt: Trifft nicht zu.",
      );
      expect(kinds(data().decisions)).toEqual([
        ["influenza", "doctor_not_applicable"],
      ]);
    },
  );

  it("zwei Karten nacheinander: jede hat ihr eigenes „Rückgängig“", async () => {
    const { data } = await show(ADULT);
    await tap("COVID-19", NOT);
    await screen.findByRole("status");
    await tap("Grippe", ADULT.yes);
    await waitFor(() => expect(screen.getAllByRole("status")).toHaveLength(2));
    expect(order()).toEqual(ADULT.cards);

    await tap("COVID-19", UNDO);
    await waitFor(() => expect(buttons("COVID-19")).toEqual([ADULT.yes, NOT]));
    expect(buttons("Grippe")).toEqual([UNDO]);
    expect(kinds(data().decisions)).toEqual([
      ["influenza", "doctor_recommends"],
    ]);
  });

  it("der Fokus geht auf die Bestätigung, nach „Rückgängig“ auf die Karte", async () => {
    await show(ADULT);
    await tap("Grippe", ADULT.yes);
    const confirmation = await screen.findByRole("status");
    expect(document.activeElement).toBe(confirmation);
    await tap("Grippe", UNDO);
    await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
    expect(document.activeElement).toBe(card("Grippe"));
  });

  it("Fehler beim Speichern: Die Karte fragt weiter, die Meldung steht unter den Knöpfen; bei „Rückgängig“ bleibt die Bestätigung", async () => {
    let fail = true;
    const failing =
      <A extends unknown[]>(save: (...args: A) => Promise<void>) =>
      (...args: A) =>
        fail ? Promise.reject(new Error("kaputt")) : save(...args);
    const { data } = await show(ADULT, (repo) => ({
      saveDecisions: failing(repo.saveDecisions),
      deleteDecisions: failing(repo.deleteDecisions),
    }));
    await tap("Grippe", ADULT.yes);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(ALERT);
    expect(card("Grippe").lastElementChild).toBe(alert);
    expect(buttons("Grippe")).toEqual([ADULT.yes, NOT]);
    expect(document.activeElement?.textContent).toBe(ADULT.yes);

    fail = false;
    await tap("Grippe", ADULT.yes);
    await screen.findByRole("status");
    expect(screen.queryByRole("alert")).toBeNull();

    fail = true;
    await tap("Grippe", UNDO);
    expect((await screen.findByRole("alert")).textContent).toBe(ALERT);
    expect(screen.getByRole("status").textContent).toBe(
      "Gemerkt: Arzt empfiehlt sie mir.",
    );
    expect(kinds(data().decisions)).toEqual([
      ["influenza", "doctor_recommends"],
    ]);
  });

  it("der Wechsel des Profils räumt sie weg", async () => {
    const { data } = await show(ADULT);
    await tap("Grippe", ADULT.yes);
    await screen.findByRole("status");

    await act(() => data().actions.selectPerson("p2"));
    expect(screen.queryByRole("status")).toBeNull();
    expect(order()).toEqual(ADULT.cards);

    await act(() => data().actions.selectPerson("p1"));
    expect(screen.queryByRole("status")).toBeNull();
    expect(order()).toEqual(ADULT.cards.filter((name) => name !== "Grippe"));
  });

  it("steht dieselbe Empfehlung erst als unklarer Fall da und dann zum Besprechen, nimmt jedes „Rückgängig“ nur seine Antwort zurück", async () => {
    await seedChild({
      shots: ["2027-03-14", "2027-05-14", "2027-07-14"].map((day) => [
        day,
        "infanrix-hexa",
      ]),
      person: { answers: CHRONIC },
    });
    const { data } = await renderWithData(<OverviewScreen />, "/", {
      today: "2032-02-01",
    });
    const HEPB = "Hepatitis B";
    await tap(HEPB, "Keine weitere Dosis nötig");
    await screen.findByRole("status");
    const second = () => discuss().getAllByRole("group", { name: HEPB })[1];
    await userEvent.click(within(second()).getByText(NOT));
    await waitFor(() =>
      expect(
        discuss()
          .getAllByRole("status")
          .map((s) => s.textContent),
      ).toEqual([
        "Gemerkt: Keine weitere Dosis nötig.",
        "Gemerkt: Trifft nicht zu.",
      ]),
    );

    await userEvent.click(within(second()).getByText(UNDO));
    await waitFor(() => expect(data().decisions).toEqual([]));
    expect(screen.getByRole("status").textContent).toBe(
      "Gemerkt: Keine weitere Dosis nötig.",
    );
    expect(within(second()).getByText(CHILD.yes)).toBeTruthy();
  });
});
