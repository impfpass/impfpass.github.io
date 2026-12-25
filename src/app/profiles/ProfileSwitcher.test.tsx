import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DEFAULT_SETTINGS, type DotScope } from "@/core/model";
import type {
  RecommendationId,
  Rule,
  Rulebook,
  RuleResult,
} from "@/core/rules/types";
import { openRepository } from "@/core/storage/repository";
import { renderWithData, seed, testPerson } from "@/test/helpers";
import { App } from "../App";
import { ProfileSwitcher } from "./ProfileSwitcher";

const ben = testPerson({
  id: "p2",
  name: "Ben",
  birthDate: "1970-02-01",
  createdAt: "2026-11-28T10:00:00.000Z",
});

async function show(hash: string, heading: string, props = {}) {
  window.location.hash = hash;
  render(<App tourOnStart={false} {...props} />);
  await screen.findByRole("heading", { level: 1, name: heading });
}

const switcher = (name: string) =>
  screen.getByRole("button", {
    name: new RegExp(`^Profil wechseln, angezeigt: ${name}([,.]|$)`),
  });

it("der Kopf nennt das angezeigte Profil, auch wenn es nur eins gibt", async () => {
  await seed({});
  await show("#/", "Übersicht");
  expect(switcher("Christa").textContent).toContain("Christa");
});

it("Antippen eines anderen Profils wechselt und zeigt die Übersicht", async () => {
  await seed({ persons: [testPerson(), ben] });
  const user = userEvent.setup();
  await show("#/impfungen", "Impfungen");

  await user.click(switcher("Christa"));
  const dialog = await screen.findByRole("dialog");
  await user.click(within(dialog).getByRole("button", { name: /^Ben,/ }));

  await screen.findByRole("heading", { level: 1, name: "Übersicht" });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(switcher("Ben")).toBeTruthy();
});

it("der Dialog markiert das angezeigte Profil", async () => {
  await seed({ persons: [testPerson(), ben] });
  const user = userEvent.setup();
  await show("#/", "Übersicht");

  await user.click(switcher("Christa"));
  const dialog = await screen.findByRole("dialog");
  const buttons = within(dialog)
    .getAllByRole("listitem")
    .map((li) => within(li).getByRole("button"));
  expect(buttons.map((b) => b.getAttribute("aria-current"))).toEqual([
    "true",
    null,
  ]);
  expect(buttons[0].getAttribute("aria-label")).toMatch(/, angezeigt$/);
  expect(buttons[1].getAttribute("aria-label")).not.toContain("angezeigt");
});

it("der Dialog heißt „Wessen Impfpass?“, und nach dem Schließen steht der Fokus wieder auf dem Knopf", async () => {
  await seed({});
  const user = userEvent.setup();
  await show("#/", "Übersicht");

  await user.click(switcher("Christa"));
  expect(
    await screen.findByRole("dialog", { name: "Wessen Impfpass?" }),
  ).toBeTruthy();
  await user.keyboard("{Escape}");

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(document.activeElement).toBe(switcher("Christa"));
});

it("„Profil hinzufügen“ öffnet das Anlegen, „Profile verwalten“ die Einstellungen", async () => {
  await seed({});
  const user = userEvent.setup();
  await show("#/", "Übersicht");

  await user.click(switcher("Christa"));
  await user.click(
    within(await screen.findByRole("dialog")).getByRole("link", {
      name: "Profil hinzufügen",
    }),
  );
  await screen.findByRole("heading", { level: 1, name: "Profil hinzufügen" });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

  await user.click(switcher("Christa"));
  await user.click(
    within(await screen.findByRole("dialog")).getByRole("link", {
      name: "Profile verwalten",
    }),
  );
  await screen.findByRole("heading", { level: 1, name: "Einstellungen" });
});

it("scheitert das Wechseln, bleibt das Profil und der Dialog zeigt die Meldung", async () => {
  await seed({ persons: [testPerson(), ben] });
  const user = userEvent.setup();
  const open = async () => {
    const repo = await openRepository();
    return {
      ...repo,
      getRuleState: (id: string) =>
        id === "p2"
          ? Promise.reject(new Error("Lesen fehlgeschlagen"))
          : repo.getRuleState(id),
    };
  };
  await show("#/", "Übersicht", { open });

  await user.click(switcher("Christa"));
  const dialog = await screen.findByRole("dialog");
  await user.click(within(dialog).getByRole("button", { name: /^Ben,/ }));

  expect((await within(dialog).findByRole("alert")).textContent).toBe(
    "Das Wechseln hat nicht geklappt. Bitte versuche es noch einmal.",
  );
  expect(screen.getByRole("dialog")).toBe(dialog);
  // Hinter dem offenen Dialog ist der Kopf für Screenreader verborgen.
  expect(
    screen.getByRole("button", {
      name: /^Profil wechseln, angezeigt: Christa/,
      hidden: true,
    }),
  ).toBeTruthy();
});

describe("was fällig ist", () => {
  const TODAY = "2027-04-01";
  const anna = testPerson({
    id: "p2",
    name: "Anna",
    birthDate: "1970-02-01",
    createdAt: "2026-11-28T10:00:00.000Z",
  });
  const carl = testPerson({
    id: "p3",
    name: "Carl",
    birthDate: "1970-02-01",
    createdAt: "2026-11-29T10:00:00.000Z",
  });

  type Statuses = Record<
    string,
    Partial<Record<RecommendationId, RuleResult["status"]>>
  >;

  /** Regelwerk, das je Profil genau den genannten Stand liefert. */
  function rulebook(statuses: Statuses): Rulebook {
    const ids = new Set(
      Object.values(statuses).flatMap(
        (s) => Object.keys(s) as RecommendationId[],
      ),
    );
    const rules: Rule[] = [...ids].map((id) => ({
      id,
      diseases: [],
      source: {
        edition: "Test",
        date: "2026-01-01",
        section: "Test",
        page: null,
        url: "https://example.org/",
      },
      evaluate: ({ person }) => ({
        status: statuses[person.id]?.[id] ?? "protected",
        dueDate: null,
        latestDate: null,
        dose: null,
        timing: "normal",
        reason: { kind: "none" },
      }),
    }));
    return {
      version: "2026-01-01.1",
      edition: "Test",
      sources: [],
      changes: [],
      rules,
      childRules: rules,
    };
  }

  async function setup(
    persons: ReturnType<typeof testPerson>[],
    statuses: Statuses,
    dotScope?: DotScope,
  ) {
    await seed({
      persons,
      settings: { ...DEFAULT_SETTINGS, ...(dotScope && { dotScope }) },
    });
    const user = userEvent.setup();
    const view = await renderWithData(<ProfileSwitcher />, "/", {
      rulebook: rulebook(statuses),
      today: TODAY,
    });
    return { user, ...view };
  }

  const header = () => screen.getByRole("button", { name: /^Profil wechseln/ });
  const dot = () => header().querySelector("span.rounded-full");

  async function rows(user: ReturnType<typeof userEvent.setup>) {
    await user.click(header());
    const dialog = await screen.findByRole("dialog");
    return within(dialog)
      .getAllByRole("listitem")
      .map((li) => within(li).getByRole("button"));
  }

  it("nennt je Profil „nichts fällig“, „1 jetzt fällig“ oder „2 überfällig“ mit Symbol", async () => {
    const { user } = await setup([testPerson(), anna, carl], {
      p2: { td: "overdue", mmr: "overdue", tbe: "due" },
      p3: { tbe: "due" },
    });
    const [christa, annaRow, carlRow] = await rows(user);
    expect(
      [christa, annaRow, carlRow].map((b) => b.getAttribute("aria-label")),
    ).toEqual([
      "Christa, nichts fällig, angezeigt",
      "Anna, 2 überfällig",
      "Carl, 1 jetzt fällig",
    ]);
    expect(christa.textContent).toBe("Christanichts fällig");
    expect(annaRow.textContent).toBe("Anna2 überfällig");
    expect(carlRow.textContent).toBe("Carl1 jetzt fällig");
    // Nur das Häkchen des angezeigten Profils, kein Symbol bei „nichts fällig“.
    expect(christa.querySelectorAll("svg[aria-hidden=true]")).toHaveLength(1);
    expect(annaRow.querySelector("svg")?.getAttribute("class")).toContain(
      "text-red-600",
    );
    expect(carlRow.querySelector("svg")?.getAttribute("class")).toContain(
      "text-orange-600",
    );
    expect(annaRow.querySelector("svg")?.getAttribute("aria-hidden")).toBe(
      "true",
    );
  });

  it("bald Fälliges steht gelb in der Liste, wenn sonst nichts fällig ist", async () => {
    const { user } = await setup([testPerson(), anna], {
      p2: { td: "soon", mmr: "soon" },
    });
    const [, annaRow] = await rows(user);
    expect(annaRow.getAttribute("aria-label")).toBe("Anna, 2 bald fällig");
    expect(annaRow.textContent).toBe("Anna2 bald fällig");
    expect(annaRow.querySelector("svg")?.getAttribute("class")).toContain(
      "text-yellow-650",
    );
  });

  it("auch das angezeigte Profil hat seinen Stand", async () => {
    const { user } = await setup([testPerson(), anna], {
      p1: { td: "due" },
    });
    const [christa] = await rows(user);
    expect(christa.getAttribute("aria-label")).toBe(
      "Christa, 1 jetzt fällig, angezeigt",
    );
  });

  it("die Sechsfach-Impfung eines Säuglings zählt einmal", async () => {
    const baby = testPerson({
      id: "p2",
      name: "Anna",
      birthDate: "2027-01-14",
      createdAt: "2026-11-28T10:00:00.000Z",
    });
    const { user } = await setup([testPerson(), baby], {
      p2: {
        td: "due",
        pertussis: "due",
        polio: "due",
        hib: "due",
        hepatitis_b: "due",
      },
    });
    const [, row] = await rows(user);
    expect(row.getAttribute("aria-label")).toBe("Anna, 1 jetzt fällig");
  });

  const COLORS = ["bg-red-600", "bg-orange-600", "bg-yellow-650"];
  const colorOfDot = () => COLORS.filter((c) => dot()?.className.includes(c));

  describe("der Punkt im Kopf, ohne Wahl in den Einstellungen für alle Profile", () => {
    it.each<[string, Statuses, string, string]>([
      [
        "rot, wenn nur beim anderen etwas überfällig ist",
        { p1: { tbe: "due" }, p2: { td: "overdue" } },
        "1 überfällig",
        "bg-red-600",
      ],
      [
        "rot, wenn nur beim angezeigten etwas überfällig ist",
        { p1: { td: "overdue" }, p2: { tbe: "due" } },
        "1 überfällig",
        "bg-red-600",
      ],
      [
        "orange, gezählt über alle",
        { p1: { tbe: "due" }, p2: { tbe: "due", mmr: "due", td: "soon" } },
        "3 jetzt fällig",
        "bg-orange-600",
      ],
      ["gelb", { p2: { tbe: "soon" } }, "1 bald fällig", "bg-yellow-650"],
    ])("%s", async (_, statuses, status, color) => {
      await setup([testPerson(), anna], statuses);
      expect(header().getAttribute("aria-label")).toBe(
        `Profil wechseln, angezeigt: Christa. Alle Profile: ${status}`,
      );
      expect(dot()?.getAttribute("aria-hidden")).toBe("true");
      expect(colorOfDot()).toEqual([color]);
    });

    it("bleibt beim Wechsel des Profils gleich", async () => {
      const { data } = await setup([testPerson(), anna], {
        p1: { tbe: "due" },
        p2: { tbe: "overdue" },
      });
      expect(colorOfDot()).toEqual(["bg-red-600"]);
      await act(() => data().actions.selectPerson("p2"));
      expect(header().getAttribute("aria-label")).toBe(
        "Profil wechseln, angezeigt: Anna. Alle Profile: 1 überfällig",
      );
      expect(colorOfDot()).toEqual(["bg-red-600"]);
    });

    it("fehlt, wenn bei keinem etwas ansteht", async () => {
      await setup([testPerson(), anna], {});
      expect(header().getAttribute("aria-label")).toBe(
        "Profil wechseln, angezeigt: Christa",
      );
      expect(dot()).toBeNull();
    });

    it("bei einem einzigen Profil steht dessen Stand ohne „Alle Profile“ da", async () => {
      await setup([testPerson()], { p1: { tbe: "overdue" } });
      expect(header().getAttribute("aria-label")).toBe(
        "Profil wechseln, angezeigt: Christa, 1 überfällig",
      );
      expect(colorOfDot()).toEqual(["bg-red-600"]);
    });
  });

  describe("der Punkt im Kopf bei „Nur dieses Profil“", () => {
    it.each<[string, Statuses[string], string, string]>([
      [
        "rot, auch wenn daneben etwas fällig ist",
        { td: "overdue", tbe: "due" },
        "1 überfällig",
        "bg-red-600",
      ],
      [
        "orange, auch wenn daneben etwas bald fällig ist",
        { td: "soon", tbe: "due", mmr: "due" },
        "2 jetzt fällig",
        "bg-orange-600",
      ],
      ["gelb", { tbe: "soon" }, "1 bald fällig", "bg-yellow-650"],
    ])("%s", async (_, statuses, status, color) => {
      await setup([testPerson(), anna], { p1: statuses }, "shown");
      expect(header().getAttribute("aria-label")).toBe(
        `Profil wechseln, angezeigt: Christa, ${status}`,
      );
      expect(dot()?.getAttribute("aria-hidden")).toBe("true");
      expect(colorOfDot()).toEqual([color]);
    });

    it("der Stand der anderen Profile ändert daran nichts", async () => {
      await setup([testPerson(), anna], { p2: { tbe: "overdue" } }, "shown");
      expect(header().getAttribute("aria-label")).toBe(
        "Profil wechseln, angezeigt: Christa",
      );
      expect(dot()).toBeNull();
    });

    it("folgt dem Wechsel des angezeigten Profils", async () => {
      const { data } = await setup(
        [testPerson(), anna],
        { p1: { tbe: "due" }, p2: { tbe: "overdue" } },
        "shown",
      );
      expect(colorOfDot()).toEqual(["bg-orange-600"]);
      await act(() => data().actions.selectPerson("p2"));
      expect(header().getAttribute("aria-label")).toBe(
        "Profil wechseln, angezeigt: Anna, 1 überfällig",
      );
      expect(colorOfDot()).toEqual(["bg-red-600"]);
    });
  });
});
