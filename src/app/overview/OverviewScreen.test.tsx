import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DEFAULT_ANSWERS, type Vaccination } from "@/core/model";
import { RULEBOOK } from "@/core/rules/rulebook";
import {
  renderWithData,
  seed,
  testPerson,
  testVaccination,
} from "@/test/helpers";
import { T } from "@/texts";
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
