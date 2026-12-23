import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  DEFAULT_ANSWERS,
  type Decision,
  type Person,
  type Vaccination,
} from "@/core/model";
import { RULEBOOK } from "@/core/rules/rulebook";
import {
  renderWithData,
  seed,
  testPerson,
  testVaccination,
} from "@/test/helpers";
import { shot } from "@/test/rules";
import { personTexts, T } from "@/texts";
import { OverviewScreen } from "./OverviewScreen";

const TODAY = "2026-11-27";
const td = (id: string, date: string) =>
  testVaccination({
    id,
    date,
    productId: null,
    label: "Td",
    diseases: ["tetanus", "diphtheria"],
  });

it("ordnet nach Dringlichkeit und färbt die Zeilen", async () => {
  await seed({
    persons: [testPerson({ birthDate: "1960-05-10" })],
    vaccinations: [
      td("a", "1980-01-01"),
      td("b", "1981-01-01"),
      td("c", "2014-03-01"),
      testVaccination({
        id: "gf",
        date: "2015-01-01",
        productId: null,
        label: "Gelbfieber",
        diseases: ["yellow_fever"],
      }),
    ],
  });
  await renderWithData(<OverviewScreen />, "/", { today: TODAY });

  const headings = screen
    .getAllByRole("heading", { level: 2 })
    .map((h) => h.textContent ?? "");
  const lights = [
    "Überfällig",
    "Jetzt fällig",
    "Bald fällig",
    "Geschützt",
    "Später",
  ];
  const shown = headings.filter((h) => lights.includes(h));
  expect(shown).toEqual(lights.filter((h) => shown.includes(h)));
  expect(shown.slice(0, 2)).toEqual(["Überfällig", "Jetzt fällig"]);

  const row = screen.getByRole("link", { name: /Tetanus und Diphtherie/ });
  expect(row.getAttribute("data-light")).toBe("red");
  expect(row.textContent).toContain("überfällig seit 03/2024");
  expect(row.getAttribute("href")).toBe("#/empfehlungen/td");
  expect(row.querySelector("svg.lucide-triangle-alert")).toBeTruthy();
  expect(row.className).toContain("border-l-red-600");

  // Nie eingetragen ist fällig, aber nicht überfällig.
  const never = screen.getByRole("link", { name: /Kinderlähmung|Polio/ });
  expect(never.getAttribute("data-light")).toBe("orange");
  expect(never.querySelector("svg.lucide-circle-alert")).toBeTruthy();
  expect(never.className).toContain("border-l-orange-600");
  expect(never.className).toContain("dark:border-l-orange-400");

  const others = screen
    .getByRole("heading", { name: "Weitere Impfungen" })
    .closest("section")!;
  expect(within(others).getByText(/Gelbfieber/)).toBeTruthy();
  expect(
    screen.getByText(new RegExp(`STIKO-Stand: ${RULEBOOK.edition}`)),
  ).toBeTruthy();
  expect(
    screen.getByText("ImpfPass ersetzt keine ärztliche Beratung."),
  ).toBeTruthy();
});

it("unter der Altersgrenze nennen Grippe und COVID-19 das Alter, nicht die Saison", async () => {
  await seed({ persons: [testPerson({ birthDate: "1996-03-10" })] });
  await renderWithData(<OverviewScreen />, "/", { today: TODAY });

  const flu = screen.getByRole("link", { name: /Grippe/ });
  expect(flu.getAttribute("data-light")).toBe("grey");
  expect(flu.textContent).toContain("ab 60 Jahren, also ab 03/2056");
  expect(flu.textContent).not.toContain("Saison");
  const covid = screen.getByRole("link", { name: /COVID-19/ });
  expect(covid.textContent).toContain("ab 75 Jahren, also ab 03/2071");
});

it("Karte „Mit dem Arzt besprechen“: „Arzt empfiehlt sie mir“ macht daraus eine orange Zeile", async () => {
  await seed({
    persons: [
      testPerson({
        birthDate: "1976-05-10",
        answers: { ...DEFAULT_ANSWERS, chronicIllness: true },
      }),
    ],
    vaccinations: [td("a", "2024-01-01")],
  });
  const user = userEvent.setup();
  const { data } = await renderWithData(<OverviewScreen />, "/", {
    today: TODAY,
  });

  expect(
    screen.getByRole("heading", { name: "Mit dem Arzt besprechen" }),
  ).toBeTruthy();
  const card = screen.getByText("Hepatitis B").closest("li")!;
  await user.click(
    within(card).getByRole("button", { name: "Arzt empfiehlt sie mir" }),
  );
  await waitFor(() => expect(data().decisions).toHaveLength(1));
  const target = data().decisions[0];
  expect(target.kind).toBe("doctor_recommends");

  await waitFor(() =>
    expect(
      document
        .querySelector(`a[href="#/empfehlungen/${target.recommendationId}"]`)
        ?.getAttribute("data-light"),
    ).toBe("orange"),
  );
});

it("die Knöpfe jeder Karte zum Besprechen gehören hörbar zu ihr", async () => {
  await seed({
    persons: [
      testPerson({
        birthDate: "1976-05-10",
        answers: { ...DEFAULT_ANSWERS, chronicIllness: true },
      }),
    ],
  });
  await renderWithData(<OverviewScreen />, "/", { today: TODAY });
  const names = screen
    .getAllByRole("group")
    .map((group) => group.closest("li")?.querySelector("p")?.textContent ?? "");
  expect(names.length).toBeGreaterThan(1);
  for (const name of names)
    expect(
      within(screen.getByRole("group", { name })).getByRole("button", {
        name: "Arzt empfiehlt sie mir",
      }),
    ).toBeTruthy();
});

it("Hinweise erscheinen und verschwinden mit „Verstanden“", async () => {
  await seed({
    persons: [testPerson({ birthDate: "1960-05-10" })],
    vaccinations: [td("c", "2014-03-01")],
    ruleStates: [
      {
        personId: "p1",
        seenVersion: RULEBOOK.version,
        snapshot: [],
        notices: [
          {
            kind: "new",
            recommendationId: "rsv",
            text: "Neue RSV-Empfehlung.",
            validSince: "2026-10-01",
          },
          {
            kind: "changed",
            recommendationId: "zoster",
            text: null,
            validSince: null,
          },
          {
            kind: "new",
            recommendationId: "pneumococcal",
            text: null,
            validSince: null,
          },
          {
            kind: "dropped",
            recommendationId: "varicella",
            text: "Windpocken fallen weg.",
            validSince: null,
          },
        ],
      },
    ],
  });
  const user = userEvent.setup();
  const { data } = await renderWithData(<OverviewScreen />, "/", {
    today: TODAY,
  });

  expect(
    screen.getByText("Neu: Neue RSV-Empfehlung. Betrifft dich."),
  ).toBeTruthy();
  expect(screen.getByText("Geändert: Gürtelrose")).toBeTruthy();
  expect(screen.getByText("Neu: Pneumokokken. Betrifft dich.")).toBeTruthy();
  expect(screen.getByText("Entfällt: Windpocken fallen weg.")).toBeTruthy();
  const links = screen.getAllByRole("link", { name: "Ansehen" });
  expect(links).toHaveLength(3);
  expect(links[0].getAttribute("href")).toBe("#/empfehlungen/rsv");

  await user.click(screen.getByRole("button", { name: "Verstanden" }));
  await waitFor(() => expect(data().ruleState?.notices).toEqual([]));
  expect(screen.queryByText(/Neu: Neue RSV/)).toBeNull();
});

const FSME_QUESTION =
  "Du hast FSME-Impfungen eingetragen. Soll ImpfPass an die Auffrischungen erinnern?";
const fsmeShot = testVaccination({
  id: "f",
  date: "2020-01-01",
  productId: null,
  label: "FSME",
  diseases: ["tbe"],
});

it("FSME-Nachfrage: „Nein“ blendet FSME aus", async () => {
  await seed({
    persons: [testPerson({ birthDate: "1960-05-10" })],
    vaccinations: [fsmeShot],
  });
  const user = userEvent.setup();
  const { data } = await renderWithData(<OverviewScreen />, "/", {
    today: TODAY,
  });
  expect(screen.getByText(FSME_QUESTION)).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Nein" }));
  await waitFor(() =>
    expect(
      data().decisions.find((d) => d.recommendationId === "tbe")?.kind,
    ).toBe("declined"),
  );
  expect(screen.queryByText(FSME_QUESTION)).toBeNull();
  // Ohne Ja-Antwort gibt es keine FSME-Empfehlung; die Impfung bleibt unter „Weitere Impfungen“.
  expect(document.querySelector('a[href="#/empfehlungen/tbe"]')).toBeNull();
  const others = screen
    .getByRole("heading", { name: "Weitere Impfungen" })
    .closest("section")!;
  expect(within(others).getByText(/FSME/)).toBeTruthy();
});

it("FSME-Nachfrage: „Ja, erinnern“ setzt die Antwort", async () => {
  await seed({
    persons: [testPerson({ birthDate: "1960-05-10" })],
    vaccinations: [fsmeShot],
  });
  const user = userEvent.setup();
  const { data } = await renderWithData(<OverviewScreen />, "/", {
    today: TODAY,
  });
  await user.click(screen.getByRole("button", { name: "Ja, erinnern" }));
  await waitFor(() => expect(data().person?.answers.fsme).toBe("yes"));
  expect(screen.queryByText(FSME_QUESTION)).toBeNull();
});

it("ohne Einträge erklärt ein Hinweis die vielen fälligen Zeilen", async () => {
  await seed({ persons: [testPerson({ birthDate: "1960-05-10" })] });
  await renderWithData(<OverviewScreen />, "/", { today: TODAY });
  expect(
    screen.getByText(
      "Du hast noch keine Impfungen eingetragen. Bis dahin steht hier fast alles unter „Jetzt fällig“.",
    ),
  ).toBeTruthy();
  expect(screen.getByRole("link", { name: "Impfung eintragen" })).toBeTruthy();
});

describe("Profil unter 18", () => {
  it("zeigt Empfehlungen nach den Kinderregeln statt des Satzes „ab 18 Jahren“", async () => {
    await seed({
      persons: [testPerson({ birthDate: "2010-01-01" })],
      vaccinations: [td("a", "2020-01-01")],
    });
    await renderWithData(<OverviewScreen />, "/", { today: TODAY });
    expect(screen.queryByText(/ab 18 Jahren/)).toBeNull();
    expect(screen.getByRole("heading", { name: "Überfällig" })).toBeTruthy();
    // Bei Erwachsenen gibt es HPV ohne begonnene Serie nicht.
    expect(screen.getByRole("link", { name: /HPV/ }).getAttribute("href")).toBe(
      "#/empfehlungen/hpv",
    );
  });

  it("bietet ohne Einträge an, die erste Impfung einzutragen", async () => {
    await seed({ persons: [testPerson({ birthDate: "2010-01-01" })] });
    await renderWithData(<OverviewScreen />, "/", { today: TODAY });
    expect(
      screen.getByRole("link", { name: "Impfung eintragen" }),
    ).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Überfällig" })).toBeTruthy();
  });

  it("Karten zum Besprechen nennen die Zielgruppe der Kinderregel", async () => {
    await seed({
      persons: [
        testPerson({
          birthDate: "2018-01-01",
          answers: { ...DEFAULT_ANSWERS, chronicIllness: true },
        }),
      ],
    });
    await renderWithData(<OverviewScreen />, "/", { today: TODAY });
    const card = screen.getByText("Meningokokken B").closest("li")!;
    expect(
      within(card).getByText(
        "Die STIKO empfiehlt sie früher oder zusätzlich für: Gesundheitlich gefährdete Personen mit angeborener oder erworbener Immundefizienz",
      ),
    ).toBeTruthy();
  });
});

describe("Übersicht eines Kindes, geboren am 14.01.2027", () => {
  const ALL_PARTS = "Tetanus, Diphtherie, Keuchhusten, Polio, Hib, Hepatitis B";
  const HEXA = "infanrix-hexa";

  /** `shots`: Tag und Impfstoff; die Kennung der Impfung ist `v1`, `v2` … */
  async function show(
    today: string,
    input: {
      shots?: [string, string][];
      decisions?: Omit<Decision, "personId" | "at">[];
      person?: Partial<Person>;
    } = {},
  ) {
    await seed({
      persons: [testPerson({ birthDate: "2027-01-14", ...input.person })],
      vaccinations: (input.shots ?? []).map(([date, product], i) => ({
        ...shot(date, product),
        id: `v${i + 1}`,
      })),
      decisions: (input.decisions ?? []).map((d) => ({
        ...d,
        personId: "p1",
        at: "2027-03-15T10:00:00.000Z",
      })),
    });
    return renderWithData(<OverviewScreen />, "/", { today });
  }
  const section = (name: string) =>
    within(screen.getByRole("heading", { name }).closest("section")!);
  const linkTo = (id: string) =>
    document.querySelector(`a[href="#/empfehlungen/${id}"]`);

  it("zeigt eine Karte „Sechsfach-Impfung“ mit der Zeile der Bestandteile und Link auf /empfehlungen/sechsfach", async () => {
    await show("2027-03-20");
    const row = section("Jetzt fällig").getByRole("link", {
      name: /Sechsfach-Impfung/,
    });
    expect(row.getAttribute("href")).toBe("#/empfehlungen/sechsfach");
    expect(row.getAttribute("data-light")).toBe("orange");
    expect(within(row).getByText(ALL_PARTS)).toBeTruthy();
    expect(within(row).getByText("1. Dosis fällig")).toBeTruthy();
    for (const id of ["td", "pertussis", "polio", "hib", "hepatitis_b"])
      expect(linkTo(id)).toBeNull();
  });

  it("sortiert jede Gruppe nach dem angezeigten Namen", async () => {
    await show("2027-03-20");
    expect(
      section("Jetzt fällig")
        .getAllByRole("link")
        .map((a) => a.getAttribute("href")),
    ).toEqual(
      ["meningococcal_b", "pneumococcal", "rotavirus", "sechsfach"].map(
        (id) => `#/empfehlungen/${id}`,
      ),
    );
  });

  it("„Kombinationsimpfung“ nennt nur ihre vier Bestandteile", async () => {
    await show("2028-03-20", { shots: [["2028-03-14", HEXA]] });
    const row = screen.getByRole("link", { name: /Kombinationsimpfung/ });
    expect(
      within(row).getByText(
        "Tetanus, Diphtherie, Keuchhusten, Polio, Hepatitis B",
      ),
    ).toBeTruthy();
    expect(row.getAttribute("href")).toBe("#/empfehlungen/sechsfach");
    expect(
      section("Geschützt").getByRole("link", { name: /^Hib/ }),
    ).toBeTruthy();
    expect(screen.queryByText("Sechsfach-Impfung")).toBeNull();
  });

  it("eine geschützte Karte nennt das früheste Ende der Bestandteile", async () => {
    await show("2028-01-20", {
      shots: [
        ["2027-03-14", HEXA],
        ["2027-05-14", HEXA],
        ["2027-12-14", HEXA],
      ],
    });
    const row = section("Geschützt").getByRole("link", {
      name: /Sechsfach-Impfung/,
    });
    // Tetanus, Diphtherie und Keuchhusten mit 5 Jahren, Polio erst mit 9.
    expect(within(row).getByText("geschützt bis 01/2032")).toBeTruthy();
  });

  const UNCLEAR_SHOTS: [string, string][] = [
    ["2027-03-14", HEXA],
    ["2027-05-14", HEXA],
    ["2027-07-14", HEXA],
  ];

  it("unklarer Fall: Grund und zwei Knöpfe; ein Tippen speichert bei allen Bestandteilen und die Frage verschwindet", async () => {
    const { data } = await show("2027-08-20", { shots: UNCLEAR_SHOTS });
    const discuss = section("In der Kinderarztpraxis besprechen");
    const card = within(
      discuss.getByText("Mit der Kinderarztpraxis klären").closest("li")!,
    );
    const link = card.getByRole("link", { name: /Sechsfach-Impfung/ });
    expect(link.getAttribute("href")).toBe("#/empfehlungen/sechsfach");
    expect(within(link).getByText(ALL_PARTS)).toBeTruthy();
    expect(
      card.getByText(
        /^Zwischen den letzten beiden Dosen lagen weniger als 6 Monate\./,
      ),
    ).toBeTruthy();
    expect(
      card.getByRole("button", { name: "Noch eine Dosis nötig" }),
    ).toBeTruthy();

    await userEvent.click(
      card.getByRole("button", { name: "Keine weitere Dosis nötig" }),
    );
    await waitFor(() =>
      expect(screen.queryByText("Mit der Kinderarztpraxis klären")).toBeNull(),
    );
    expect(data().vaccinations.find((v) => v.id === "v3")?.practice).toEqual({
      td: "complete",
      pertussis: "complete",
      polio: "complete",
      hib: "complete",
      hepatitis_b: "complete",
    });
    expect(
      section("Geschützt").getByRole("link", { name: /Sechsfach-Impfung/ }),
    ).toBeTruthy();
  });

  it("„Noch eine Dosis nötig“: Die nächste steht 6 Monate nach der letzten an", async () => {
    await show("2027-08-20", { shots: UNCLEAR_SHOTS });
    await userEvent.click(
      screen.getByRole("button", { name: "Noch eine Dosis nötig" }),
    );
    const row = await screen.findByRole("link", { name: /4\. Dosis/ });
    expect(row.textContent).toContain("Sechsfach-Impfung");
    expect(row.textContent).toContain("4. Dosis ab 01/2028");
  });

  it("die Antwort gilt je Bestandteil für seine eigene letzte Dosis", async () => {
    // Die letzte Dosis gegen Hib und Hepatitis B ist eine andere als bei den übrigen.
    const { data } = await show("2027-08-20", {
      shots: [
        ["2027-03-14", HEXA],
        ["2027-05-14", HEXA],
        ["2027-07-14", "infanrix"],
        ["2027-07-14", "imovax-polio"],
        ["2027-07-15", "act-hib"],
        ["2027-07-15", "engerix-b"],
      ],
    });
    await userEvent.click(
      screen.getByRole("button", { name: "Keine weitere Dosis nötig" }),
    );
    await waitFor(() =>
      expect(screen.queryByText("Mit der Kinderarztpraxis klären")).toBeNull(),
    );
    expect(
      Object.fromEntries(
        data().vaccinations.map((v) => [
          v.id,
          Object.keys(v.practice ?? {}).sort(),
        ]),
      ),
    ).toEqual({
      v1: [],
      v2: [],
      v3: ["pertussis", "td"],
      v4: ["polio"],
      v5: ["hib"],
      v6: ["hepatitis_b"],
    });
  });

  it("die Knöpfe mehrerer unklarer Karten gehören hörbar zu ihrer Karte", async () => {
    const { data } = await show("2032-02-01", { shots: UNCLEAR_SHOTS });
    expect(
      screen.getAllByRole("button", { name: "Keine weitere Dosis nötig" }),
    ).toHaveLength(4);
    const group = (name: string) => within(screen.getByRole("group", { name }));
    for (const name of [
      "Tetanus und Diphtherie",
      "Keuchhusten",
      "Kinderlähmung (Polio)",
      "Hepatitis B",
    ])
      expect(
        group(name)
          .getAllByRole("button")
          .map((b) => b.textContent),
      ).toEqual(["Keine weitere Dosis nötig", "Noch eine Dosis nötig"]);
    await userEvent.click(
      group("Keuchhusten").getByRole("button", {
        name: "Noch eine Dosis nötig",
      }),
    );
    await waitFor(() =>
      expect(
        group("Keuchhusten")
          .getAllByRole("button")
          .map((b) => b.textContent),
      ).toEqual(["Rückgängig"]),
    );
    expect(data().vaccinations.find((v) => v.id === "v3")?.practice).toEqual({
      pertussis: "another",
    });
  });

  it("zusammengefasst heißt die Gruppe der Knöpfe wie die Karte, ohne die Bestandteile", async () => {
    await show("2027-08-20", { shots: UNCLEAR_SHOTS });
    expect(
      screen.getByRole("group", { name: "Sechsfach-Impfung" }),
    ).toBeTruthy();
  });

  it("unklarer Fall ohne answerFor hat keine Knöpfe", async () => {
    // Die einzige Karte in dem Bereich; seine Überschrift stimmt trotzdem.
    await show("2027-01-20", { shots: [["2027-01-14", "hbvaxpro"]] });
    const discuss = section("In der Kinderarztpraxis besprechen");
    const link = discuss.getByRole("link", { name: "Hepatitis B" });
    expect(link.getAttribute("href")).toBe("#/empfehlungen/hepatitis_b");
    expect(
      discuss.getByText(
        "Eine Dosis kurz nach der Geburt gehört meist zu einem eigenen Impfplan. Den kennt die Kinderarztpraxis.",
      ),
    ).toBeTruthy();
    expect(discuss.queryByRole("button")).toBeNull();
    expect(screen.getByRole("link", { name: /Kombinationsimpfung/ }));
  });

  it("Hepatitis B, vollständig und mit Erkrankung: Die Karte nennt die vollständige Serie", async () => {
    await show("2028-02-01", {
      shots: [
        ["2027-03-14", HEXA],
        ["2027-05-14", HEXA],
        ["2027-12-14", HEXA],
      ],
      person: { answers: { ...DEFAULT_ANSWERS, chronicIllness: true } },
    });
    const card = within(
      screen.getByRole("group", { name: "Hepatitis B" }).closest("li")!,
    );
    expect(
      card.getByText(
        "Die Impfungen sind vollständig, eine Auffrischung ist nicht vorgesehen.",
      ),
    ).toBeTruthy();
    expect(card.getByText(/^Die STIKO empfiehlt sie früher/)).toBeTruthy();
    expect(card.queryByText(/Ohne besonderen Grund/)).toBeNull();
  });

  it("ab 15 heißt die Praxis in Überschriften und Knöpfen „Arztpraxis“", async () => {
    await show("2042-01-14", {
      person: { answers: { ...DEFAULT_ANSWERS, chronicIllness: true } },
    });
    const discuss = section("In der Arztpraxis besprechen");
    expect(
      discuss.getAllByRole("button", { name: "Praxis empfiehlt sie" }).length,
    ).toBeGreaterThan(0);
    expect(
      screen.getByText(
        "Über den Impfplan deines Kindes entscheidet die Arztpraxis.",
      ),
    ).toBeTruthy();
    expect(document.body.textContent).not.toContain("Kinderarztpraxis");
  });

  it("„Nicht mehr vorgesehen (1)“ ist zugeklappt, zeigt Grund und Link, und fehlt ab 18", async () => {
    // Die 2. Dosis kam zu früh und zählt nicht, eingetragen ist sie trotzdem.
    const shots: [string, string][] = [
      ["2027-01-16", "beyfortus"],
      ["2027-03-14", "rotarix"],
      ["2027-03-28", "rotarix"],
    ];
    const first = await show("2027-10-01", { shots });
    const details = screen
      .getByText("Nicht mehr vorgesehen (1)")
      .closest("details")!;
    expect(details.open).toBe(false);
    const link = details.querySelector("a")!;
    expect(link.getAttribute("href")).toBe("#/empfehlungen/rotavirus");
    expect(within(link).getByText("Rotaviren")).toBeTruthy();
    expect(
      within(link).getByText(
        "Eingetragen sind 2 Dosen. Die Impfung muss bis zum Alter von 24 Wochen abgeschlossen sein.",
      ),
    ).toBeTruthy();
    // Ganz unten, über der Fußzeile.
    expect(details.closest("section")?.nextElementSibling?.tagName).toBe(
      "FOOTER",
    );
    expect(
      within(
        screen.getByRole("heading", { name: "Weitere Impfungen" })
          .parentElement!,
      ).queryByText(/Rota/),
    ).toBeNull();
    first.unmount();

    const at17 = await show("2045-01-13", { shots });
    expect(screen.getByText(/^Nicht mehr vorgesehen/)).toBeTruthy();
    at17.unmount();
    await show("2045-01-14", { shots });
    expect(screen.queryByText(/Nicht mehr vorgesehen/)).toBeNull();
    expect(document.querySelector("details")).toBeNull();
  });

  it("bei chronischer Erkrankung nennt Hib unter „Nicht mehr vorgesehen“ auch die Milz", async () => {
    await show("2033-01-14", {
      person: { answers: { ...DEFAULT_ANSWERS, chronicIllness: true } },
    });
    expect(
      within(linkTo("hib") as HTMLElement).getByText(
        "Die Impfung wird nur bis zum 5. Geburtstag nachgeholt. Fehlt die Milz oder arbeitet sie nicht richtig, empfiehlt die STIKO eine Dosis auch später. Frag dann in der Kinderarztpraxis nach.",
      ),
    ).toBeTruthy();
  });

  describe("„Ausgeblendet“", () => {
    const PARTS = ["td", "pertussis", "polio", "hib", "hepatitis_b"];
    const hidden = () => section("Ausgeblendet");

    it("zeigt die abgelehnte Sechsfach-Impfung als eine Zeile", async () => {
      await show("2027-03-20", {
        decisions: PARTS.map((recommendationId) => ({
          recommendationId,
          kind: "declined",
        })),
      });
      const link = hidden().getByRole("link");
      expect(link.getAttribute("href")).toBe("#/empfehlungen/sechsfach");
      expect(within(link).getByText("Sechsfach-Impfung")).toBeTruthy();
      expect(within(link).getByText(ALL_PARTS)).toBeTruthy();
      expect(
        within(link).getByText("Möchte ich für mein Kind nicht"),
      ).toBeTruthy();
    });

    it.each([
      ["denselben Grund", "Erkrankung durchgemacht"],
      ["verschiedene Gründe", "Immunität per Bluttest belegt"],
      ["einmal keinen Grund", undefined],
    ])("„Nicht nötig“ mit einem Teil: %s", async (_, last) => {
      const illness = "Erkrankung durchgemacht";
      await show("2027-03-20", {
        decisions: PARTS.map((recommendationId, i) => ({
          recommendationId,
          kind: "not_needed",
          reason: i < 4 ? illness : last,
        })),
      });
      expect(hidden().getAllByRole("link")).toHaveLength(1);
      expect(
        hidden().getByText(
          last === illness
            ? "Nicht nötig: Erkrankung durchgemacht"
            : "Nicht nötig",
        ),
      ).toBeTruthy();
    });

    it("RSV-Schutz nennt den eigenen Grund der Kinderprofile", async () => {
      await show("2027-01-20", {
        decisions: [
          {
            recommendationId: "rsv_antibody",
            kind: "not_needed",
            reason:
              personTexts("pediatric").rec.detail.notNeededReasons
                .motherVaccinated,
          },
        ],
      });
      expect(
        hidden().getByText(
          "Nicht nötig: Mutter in der Schwangerschaft geimpft",
        ),
      ).toBeTruthy();
    });
  });

  describe("FSME", () => {
    const RISK =
      "Hält sich dein Kind in FSME-Risikogebieten im Freien auf? Dann empfiehlt die STIKO eine Impfung.";

    it("FSME-Karte ab dem 1. Geburtstag; „Nein“ speichert fsme no und die Karte verschwindet", async () => {
      const before = await show("2028-01-13");
      expect(screen.queryByText(RISK)).toBeNull();
      before.unmount();
      const { data } = await show("2028-01-14");
      expect(screen.getByText(RISK)).toBeTruthy();
      await userEvent.click(screen.getByRole("button", { name: "Nein" }));
      await waitFor(() => expect(data().person?.answers.fsme).toBe("no"));
      expect(screen.queryByText(RISK)).toBeNull();
      expect(data().decisions).toEqual([]);
    });

    it("„Ja“ speichert fsme yes, FSME ist dann fällig", async () => {
      const { data } = await show("2028-01-14");
      await userEvent.click(screen.getByRole("button", { name: "Ja" }));
      await waitFor(() => expect(data().person?.answers.fsme).toBe("yes"));
      expect(screen.queryByText(RISK)).toBeNull();
      expect(
        section("Jetzt fällig").getByRole("link", { name: /FSME/ }),
      ).toBeTruthy();
    });

    it("mit eingetragener FSME-Impfung geht es um die Auffrischungen; „Nein“ blendet sie aus", async () => {
      const { data } = await show("2029-01-14", {
        shots: [["2028-05-01", "encepur"]],
      });
      const question =
        "Für dein Kind sind FSME-Impfungen eingetragen. Soll ImpfPass an die Auffrischungen erinnern?";
      expect(screen.getByText(question)).toBeTruthy();
      expect(screen.queryByText(RISK)).toBeNull();
      expect(screen.getByRole("button", { name: "Ja, erinnern" })).toBeTruthy();
      await userEvent.click(screen.getByRole("button", { name: "Nein" }));
      await waitFor(() =>
        expect(
          data().decisions.map((d) => [d.recommendationId, d.kind]),
        ).toEqual([["tbe", "declined"]]),
      );
      expect(data().person?.answers.fsme).toBe("open");
      expect(screen.queryByText(question)).toBeNull();
    });
  });

  it("Fußzeile nennt die Kinderarztpraxis, bei Erwachsenen nicht", async () => {
    const child = await show("2027-03-20");
    const footer = () => document.querySelector("footer")!.textContent;
    expect(footer()).toContain(
      "Über den Impfplan deines Kindes entscheidet die Kinderarztpraxis.",
    );
    child.unmount();
    await show("2045-01-14");
    expect(footer()).toContain("ImpfPass ersetzt keine ärztliche Beratung.");
    expect(footer()).not.toContain("Impfplan");
  });

  it("ohne Einträge und bei einer neuen Regel sprechen die Texte die Eltern an", async () => {
    await seed({
      persons: [testPerson({ birthDate: "2027-01-14" })],
      ruleStates: [
        {
          personId: "p1",
          seenVersion: RULEBOOK.version,
          child: true,
          snapshot: [],
          notices: [
            {
              kind: "new",
              recommendationId: "rotavirus",
              text: null,
              validSince: null,
            },
          ],
        },
      ],
    });
    await renderWithData(<OverviewScreen />, "/", { today: "2027-03-20" });
    expect(
      screen.getByText("Neu: Rotaviren. Betrifft dein Kind."),
    ).toBeTruthy();
    expect(
      screen.getByText(
        "Für dein Kind sind noch keine Impfungen eingetragen. Bis dahin steht hier vieles unter „Überfällig“ oder „Jetzt fällig“.",
      ),
    ).toBeTruthy();
  });
});

const shotOf = (
  id: string,
  date: string,
  productId: string,
  label: string,
  diseases: Vaccination["diseases"],
) => testVaccination({ id, date, productId, label, diseases });

it("vollständige Hepatitis A steht unter „Geschützt“, Tollwut, BCG und Pocken mit Satz unter „Weitere Impfungen“", async () => {
  await seed({
    persons: [testPerson({ birthDate: "1985-05-05" })],
    vaccinations: [
      shotOf("ha1", "2020-01-01", "havrix", "Havrix", ["hepatitis_a"]),
      shotOf("ha2", "2020-08-01", "havrix", "Havrix", ["hepatitis_a"]),
      shotOf("r1", "2019-01-01", "rabipur", "Rabipur", ["rabies"]),
      shotOf("r2", "2019-01-08", "rabipur", "Rabipur", ["rabies"]),
      shotOf("r3", "2019-01-29", "rabipur", "Rabipur", ["rabies"]),
      shotOf("bcg", "1970-01-01", "bcg", "BCG", ["tuberculosis"]),
      shotOf("pk", "1970-06-01", "pocken", "Pocken-Impfstoff", ["smallpox"]),
    ],
  });
  await renderWithData(<OverviewScreen />, "/", { today: TODAY });

  const green = screen
    .getByRole("heading", { name: "Geschützt" })
    .closest("section")!;
  const hepA = within(green).getByRole("link", { name: /Hepatitis A/ });
  expect(hepA.textContent).toContain(
    "geschützt, Auffrischung derzeit nicht vorgesehen",
  );
  const others = screen
    .getByRole("heading", { name: "Weitere Impfungen" })
    .closest("section")!;
  expect(within(others).queryByText("Hepatitis A")).toBeNull();
  const H = T.overview.otherHints;
  expect(within(others).getByText(H.rabiesComplete)).toBeTruthy();
  expect(within(others).getByText(H.tuberculosis)).toBeTruthy();
  expect(within(others).getByText(H.smallpox)).toBeTruthy();
});

it("„Möchte ich nicht“ bei Hepatitis A: ausgeblendet und nicht unter „Weitere Impfungen“", async () => {
  await seed({
    persons: [testPerson({ birthDate: "1985-05-05" })],
    vaccinations: [
      shotOf("ha1", "2026-03-27", "havrix", "Havrix", ["hepatitis_a"]),
      shotOf("bcg", "1970-01-01", "bcg", "BCG", ["tuberculosis"]),
    ],
    decisions: [
      {
        personId: "p1",
        recommendationId: "hepatitis_a",
        kind: "declined",
        at: "2026-11-27T10:00:00.000Z",
      },
    ],
  });
  await renderWithData(<OverviewScreen />, "/", { today: TODAY });

  const hidden = screen
    .getByRole("heading", { name: "Ausgeblendet" })
    .closest("section")!;
  expect(within(hidden).getByText("Hepatitis A")).toBeTruthy();
  const others = screen
    .getByRole("heading", { name: "Weitere Impfungen" })
    .closest("section")!;
  expect(within(others).queryByText("Hepatitis A")).toBeNull();
});

describe("Hinweis auf die GTD-Übergabe", () => {
  const withAddress = {
    leadMonths: 6,
    seasonDay: "09-01",
    listSort: "date-desc" as const,
    gtdUrl: "https://gtd.example/de/impfpass",
  };

  it("zeigt mit Adresse die Zahl der offenen Erinnerungen und führt zur Übergabe", async () => {
    await seed({ settings: withAddress });
    const { data } = await renderWithData(<OverviewScreen />, "/", {
      today: TODAY,
    });
    const { upserts, cancels } = data().gtd.changes;
    const n = upserts.length + cancels.length;
    expect(n).toBeGreaterThan(1);
    expect(
      screen.getByText(`${n} Erinnerungen noch nicht im GTD`),
    ).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "Ins GTD übernehmen" })
        .getAttribute("href"),
    ).toBe("#/gtd");

    await act(() => data().actions.markHandedOver(data().gtd.changes));
    expect(screen.queryByText(/noch nicht im GTD/)).toBeNull();
  });

  it("fehlt ohne Adresse", async () => {
    await seed({});
    await renderWithData(<OverviewScreen />, "/", { today: TODAY });
    expect(screen.queryByText(/noch nicht im GTD/)).toBeNull();
    expect(
      screen.queryByRole("link", { name: "Ins GTD übernehmen" }),
    ).toBeNull();
  });
});

it("ohne gültige GTD-Adresse kein Hinweis auf die Übergabe", async () => {
  await seed({
    settings: {
      leadMonths: 6,
      seasonDay: "09-01",
      listSort: "date-desc",
      gtdUrl: "kaputt",
    },
  });
  await renderWithData(<OverviewScreen />, "/", { today: TODAY });
  expect(screen.queryByText(/noch nicht im GTD/)).toBeNull();
});

it("die Fußzeile nennt das Regelwerk aus dem Kontext", async () => {
  await seed({ persons: [testPerson({ birthDate: "1960-05-10" })] });
  await renderWithData(<OverviewScreen />, "/", {
    today: TODAY,
    rulebook: {
      ...RULEBOOK,
      edition: "Testausgabe 2030",
      version: "2030-01-02.1",
    },
  });
  expect(
    screen.getByText("STIKO-Stand: Testausgabe 2030, Regeln vom 02.01.2030"),
  ).toBeTruthy();
});

describe("Hinweis auf Erinnerungen je Ziel", () => {
  const settings = {
    leadMonths: 6,
    seasonDay: "09-01",
    listSort: "date-desc" as const,
  };

  it("zeigt bei Ziel Kalender den Kalender-Hinweis", async () => {
    await seed({ settings: { ...settings, reminderTarget: "calendar" } });
    const { data } = await renderWithData(<OverviewScreen />, "/", {
      today: TODAY,
    });
    const n = data().calendar.changes.add.length;
    expect(n).toBeGreaterThan(1);
    expect(
      screen.getByText(`${n} Änderungen für deinen Kalender`),
    ).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "In den Kalender übernehmen" })
        .getAttribute("href"),
    ).toBe("#/kalender");
    expect(screen.queryByText("An Impfungen erinnern lassen?")).toBeNull();
  });

  it("bietet ohne Wahl an, sich erinnern zu lassen", async () => {
    await seed({ settings });
    await renderWithData(<OverviewScreen />, "/", { today: TODAY });
    expect(
      screen
        .getByRole("link", { name: "An Impfungen erinnern lassen?" })
        .getAttribute("href"),
    ).toBe("#/einstellungen");
  });

  it("bei Aus steht nichts zu Erinnerungen da", async () => {
    await seed({ settings: { ...settings, reminderTarget: "off" } });
    await renderWithData(<OverviewScreen />, "/", { today: TODAY });
    expect(screen.queryByText("An Impfungen erinnern lassen?")).toBeNull();
    expect(screen.queryByText(/für deinen Kalender/)).toBeNull();
  });
});
