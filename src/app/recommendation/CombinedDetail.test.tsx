import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { todayISO } from "@/core/dates";
import { DEFAULT_ANSWERS } from "@/core/model";
import { openRepository } from "@/core/storage/repository";
import { renderWithData, seedChild } from "@/test/helpers";
import { App } from "../App";
import { CombinedDetail } from "./CombinedDetail";

const HEXA = "infanrix-hexa";
const ALL = ["td", "pertussis", "polio", "hib", "hepatitis_b"];
const ILL = { answers: { ...DEFAULT_ANSWERS, chronicIllness: true } };
type Child = NonNullable<Parameters<typeof seedChild>[0]>;
type Shots = Child["shots"];
const UNCLEAR: Shots = [
  ["2027-03-14", HEXA],
  ["2027-05-14", HEXA],
  ["2027-07-14", HEXA],
];
const FULL: Shots = [
  ["2027-03-14", HEXA],
  ["2027-05-14", HEXA],
  ["2027-12-14", HEXA],
];

async function show(
  today: string,
  child: Child = {},
  options: Parameters<typeof renderWithData>[2] = {},
) {
  await seedChild(child);
  return renderWithData(<CombinedDetail />, "/empfehlungen/sechsfach", {
    today,
    ...options,
  });
}
const title = () => screen.getByRole("heading", { level: 1 }).textContent;
const section = (name: string) =>
  screen.getByRole("heading", { name }).closest("section")!;
const texts = (name: string, selector: string) =>
  [...section(name).querySelectorAll(selector)].map((el) => el.textContent);
const hrefs = (root: HTMLElement) =>
  within(root)
    .getAllByRole("link")
    .map((a) => a.getAttribute("href"));
const press = (name: string) =>
  userEvent.click(screen.getByRole("button", { name }));

it("nennt Grund, Fundstelle, Impfungen und fünf Links auf die Bestandteile", async () => {
  await show("2027-05-20", { shots: [["2027-03-14", HEXA]] });
  expect(title()).toBe("Sechsfach-Impfung");
  expect(screen.getByText("2. Dosis fällig")).toBeTruthy();
  expect(texts("Warum", "p")).toEqual([
    "Die STIKO empfiehlt die Impfung im Alter von 2, 4 und 11 Monaten. Eingetragen ist 1 Dosis.",
  ]);
  const [source, ...others] = within(section("Fundstelle")).getAllByRole(
    "link",
  );
  expect(others).toEqual([]);
  expect(source.textContent).toMatch(/^Epid.*Tab\. 1A.*, S\. 8$/);
  expect(source.getAttribute("target")).toBe("_blank");
  expect(texts("Eingetragene Impfungen", "a")).toEqual([
    "Infanrix hexa, 14.03.2027",
  ]);
  const parts = within(section("Bestandteile")).getAllByRole("link");
  expect(parts.map((a) => a.getAttribute("href"))).toEqual(
    ALL.map((id) => `#/empfehlungen/${id}`),
  );
  expect(parts.map((a) => a.textContent)).toEqual([
    "Tetanus und Diphtherie",
    "Keuchhusten",
    "Kinderlähmung (Polio)",
    "Hib",
    "Hepatitis B",
  ]);
  for (const link of parts) expect(link.className).toContain("min-h-11");
  expect(screen.getByRole("link", { name: "Übersicht" })).toBeTruthy();
});

it("was für alle gilt, steht einmal, was abweicht, mit den Namen davor", async () => {
  // Hib braucht ab dem 1. Geburtstag nur noch eine Dosis.
  await show("2028-02-01", {
    shots: [
      ["2027-03-14", HEXA],
      ["2027-05-01", HEXA, "month"],
    ],
  });
  expect(title()).toBe("Sechsfach-Impfung");
  expect(texts("Warum", "p")).toEqual([
    "Tetanus, Diphtherie, Keuchhusten, Polio, Hepatitis B: Die STIKO empfiehlt die Impfung im Alter von 2, 4 und 11 Monaten. Eingetragen sind 2 Dosen.",
    "Hib: Eingetragen sind 2 von 3 Impfungen der Grundimmunisierung. Fehlende werden nachgeholt, ohne neu anzufangen. Stehen frühere Impfungen in einem anderen Impfpass, trag sie hier ein, auch wenn nur das Jahr bekannt ist.",
    "Ein Datum ist nur ungefähr eingetragen. Deshalb ist auch der nächste Termin ungefähr.",
  ]);
  expect(texts("Fundstelle", "a")).toEqual([
    expect.stringMatching(
      /^Tetanus, Diphtherie, Keuchhusten, Polio, Hepatitis B: .*Tab\. 1A/,
    ),
    expect.stringMatching(/^Hib: .*Tab\. 11B/),
  ]);
});

it("geschützt: die Statuszeile nennt das früheste Ende, jede Gruppe ihren Grund", async () => {
  await show("2028-01-20", { shots: FULL });
  expect(screen.getByText("geschützt bis 14.01.2032")).toBeTruthy();
  expect(texts("Warum", "p")).toEqual([
    "Tetanus, Diphtherie, Keuchhusten: Die STIKO empfiehlt diese Auffrischung im Alter von 5 bis 6 Jahren.",
    "Polio: Die STIKO empfiehlt diese Auffrischung im Alter von 9 bis 16 Jahren.",
    "Hib, Hepatitis B: Die Impfungen sind vollständig, eine Auffrischung ist nicht vorgesehen.",
  ]);
  expect(screen.queryByRole("button")).toBeNull();
});

it("„Möchte ich nicht“ gilt für alle Bestandteile, „Wieder anzeigen“ holt alle zurück", async () => {
  const { data } = await show("2027-05-20", { shots: [["2027-03-14", HEXA]] });
  await press("Möchte ich nicht");
  expect(
    await screen.findByText(
      "Du möchtest diese Impfung für dein Kind nicht. Sie ist ausgeblendet.",
    ),
  ).toBeTruthy();
  expect(data().decisions.map((d) => [d.recommendationId, d.kind])).toEqual(
    ALL.map((id) => [id, "declined"]),
  );
  expect(title()).toBe("Sechsfach-Impfung");

  await press("Wieder anzeigen");
  await waitFor(() => expect(data().decisions).toEqual([]));
  expect(screen.getByRole("button", { name: "Möchte ich nicht" })).toBeTruthy();
});

it("„Nicht nötig“ speichert den Grund bei allen Bestandteilen", async () => {
  const { data } = await show("2027-05-20");
  await press("Nicht nötig");
  await userEvent.click(
    screen.getByLabelText("In einem anderen Impfpass belegt"),
  );
  await press("Speichern");
  expect(
    await screen.findByText("Nicht nötig: In einem anderen Impfpass belegt"),
  ).toBeTruthy();
  expect(
    data().decisions.map((d) => [d.recommendationId, d.kind, d.reason]),
  ).toEqual(
    ALL.map((id) => [id, "not_needed", "In einem anderen Impfpass belegt"]),
  );
});

it("nennt verschiedene Gründe für „Nicht nötig“ je Bestandteil", async () => {
  await show("2027-05-20", {
    decisions: ALL.map((recommendationId) => ({
      recommendationId,
      kind: "not_needed",
      reason: recommendationId === "hib" ? "Titer" : "Impfpass",
    })),
  });
  expect(texts("Deine Entscheidung", "p")).toEqual([
    "Tetanus, Diphtherie, Keuchhusten, Polio, Hepatitis B: Nicht nötig: Impfpass",
    "Hib: Nicht nötig: Titer",
  ]);
});

it("„Möchte ich nicht“: Scheitert das Speichern, ist keiner ausgeblendet", async () => {
  const { data } = await show(
    "2027-05-20",
    {},
    {
      open: async () => ({
        ...(await openRepository()),
        saveDecisions: () => Promise.reject(new Error("kaputt")),
      }),
    },
  );
  await press("Möchte ich nicht");
  expect((await screen.findByRole("alert")).textContent).toBe(
    "Speichern hat nicht geklappt. Bitte versuche es noch einmal.",
  );
  expect(data().decisions).toEqual([]);
  expect((await (await openRepository()).exportAll()).decisions).toEqual([]);
  expect(screen.getByRole("button", { name: "Möchte ich nicht" })).toBeTruthy();
});

it("„Kombinationsimpfung“: Seite und Entscheidung gelten nur für ihre vier Bestandteile", async () => {
  const { data } = await show("2028-05-01", { shots: [["2028-03-14", HEXA]] });
  expect(title()).toBe("Kombinationsimpfung");
  const four = ALL.filter((id) => id !== "hib");
  expect(hrefs(section("Bestandteile"))).toEqual(
    four.map((id) => `#/empfehlungen/${id}`),
  );
  await press("Möchte ich nicht");
  await waitFor(() => expect(data().decisions).toHaveLength(4));
  expect(data().decisions.map((d) => d.recommendationId)).toEqual(four);
  expect(title()).toBe("Kombinationsimpfung");
});

it("ein ausgeblendeter Bestandteil gehört nicht zur Seite der übrigen vier", async () => {
  const { data } = await show("2027-05-20", {
    shots: [["2027-03-14", HEXA]],
    decisions: [{ recommendationId: "hepatitis_b", kind: "declined" }],
  });
  expect(title()).toBe("Kombinationsimpfung");
  expect(hrefs(section("Bestandteile"))).toEqual(
    ["td", "pertussis", "polio", "hib"].map((id) => `#/empfehlungen/${id}`),
  );
  expect(screen.queryByRole("button", { name: "Wieder anzeigen" })).toBeNull();
  expect(data().decisions).toHaveLength(1);
});

describe("Antwort der Praxis", () => {
  const pressed = () =>
    screen
      .getAllByRole("button")
      .filter((b) => b.getAttribute("aria-pressed") === "true")
      .map((b) => b.textContent);
  const practice = (value: "complete" | "another") =>
    Object.fromEntries(ALL.map((id) => [id, value]));

  it("gilt für alle Bestandteile, und „Noch offen“ nimmt sie bei allen zurück", async () => {
    const { data } = await show("2027-08-20", { shots: UNCLEAR });
    const stored = () =>
      data().vaccinations.find((v) => v.id === "v3")!.practice;
    expect(texts("Warum", "p")).toEqual([
      "Zwischen den letzten beiden Dosen lagen weniger als 6 Monate. Damit der Schutz lange hält, sollen es mindestens 6 sein. Ob noch eine Dosis nötig ist, entscheidet die Kinderarztpraxis.",
    ]);
    expect(texts("Antwort der Kinderarztpraxis", "p")).toEqual([
      "Infanrix hexa, 14.07.2027",
    ]);
    expect(pressed()).toEqual(["Noch offen"]);
    expect(
      screen.queryByRole("button", { name: "Praxis empfiehlt sie" }),
    ).toBeNull();

    await press("Noch eine Dosis nötig");
    await waitFor(() => expect(pressed()).toEqual(["Noch eine Dosis nötig"]));
    expect(stored()).toEqual(practice("another"));
    expect(screen.getByText("4. Dosis ab 14.01.2028")).toBeTruthy();

    await press("Noch offen");
    await waitFor(() => expect(pressed()).toEqual(["Noch offen"]));
    expect(stored()).toBeUndefined();
  });

  it("nennt je Bestandteil seine eigene Dosis", async () => {
    await show("2027-08-20", {
      shots: [
        ["2027-03-14", HEXA],
        ["2027-05-14", HEXA],
        ["2027-07-14", "pentavac"],
        ["2027-07-15", "engerix-b"],
      ],
    });
    expect(texts("Antwort der Kinderarztpraxis", "p")).toEqual([
      "Tetanus, Diphtherie, Keuchhusten, Polio, Hib: Pentavac, 14.07.2027",
      "Hepatitis B: Engerix-B, 15.07.2027",
    ]);
  });

  it("verschiedene Antworten stehen getrennt, jede mit eigenen Knöpfen", async () => {
    const { data } = await show("2028-02-20", {
      shots: [...UNCLEAR, ["2028-02-14", HEXA]],
      details: {
        v3: { practice: { ...practice("another"), hepatitis_b: "complete" } },
      },
    });
    expect(texts("Antwort der Kinderarztpraxis", "p")).toEqual([
      "Tetanus, Diphtherie, Keuchhusten, Polio, Hib: Infanrix hexa, 14.07.2027",
      "Hepatitis B: Infanrix hexa, 14.07.2027",
    ]);
    expect(pressed()).toEqual([
      "Noch eine Dosis nötig",
      "Keine weitere Dosis nötig",
    ]);
    const group = screen.getByRole("group", { name: /Hepatitis B: / });
    await userEvent.click(
      within(group).getByRole("button", { name: "Noch offen" }),
    );
    await waitFor(() =>
      expect(data().vaccinations.find((v) => v.id === "v3")!.practice).toEqual({
        td: "another",
        pertussis: "another",
        polio: "another",
        hib: "another",
      }),
    );
  });
});

it("ausgeblendet mit Erkrankung: Hepatitis B nennt die vollständige Serie und die Zielgruppe", async () => {
  await show("2028-01-20", {
    person: ILL,
    shots: FULL,
    decisions: ALL.map((recommendationId) => ({
      recommendationId,
      kind: "declined",
    })),
  });
  expect(texts("Warum", "p").slice(2)).toEqual([
    "Hib, Hepatitis B: Die Impfungen sind vollständig, eine Auffrischung ist nicht vorgesehen.",
    expect.stringMatching(
      /^Hepatitis B: Die STIKO empfiehlt sie früher oder zusätzlich für: Personen/,
    ),
  ]);
});

describe("ohne zusammengefasste Karte", () => {
  const SEPARATE = "Diese Impfungen stehen in der Übersicht jetzt einzeln.";
  const links = () =>
    hrefs(screen.getByText(SEPARATE).parentElement!).filter(
      (href) => href !== "#/",
    );

  it("nach dem 5. Geburtstag: Satz, dass die Impfungen einzeln stehen, mit Links", async () => {
    const before = await show("2032-01-13", { shots: [["2027-03-14", HEXA]] });
    expect(screen.queryByText(SEPARATE)).toBeNull();
    before.unmount();
    await show("2032-01-14", { shots: [["2027-03-14", HEXA]] });
    expect(title()).toBe("Sechsfach-Impfung");
    expect(links()).toEqual(ALL.map((id) => `#/empfehlungen/${id}`));
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("sind die Bestandteile verschieden weit, ebenso", async () => {
    await show("2027-05-20", {
      shots: [
        ["2027-03-14", "infanrix"],
        ["2027-03-14", "act-hib"],
      ],
    });
    expect(links()).toEqual(ALL.map((id) => `#/empfehlungen/${id}`));
  });

  it("bei Erwachsenen nur, was in ihrer Übersicht steht", async () => {
    await show("2045-02-01");
    expect(links()).toEqual(
      ["td", "pertussis", "polio"].map((id) => `#/empfehlungen/${id}`),
    );
  });
});

it("die App öffnet die Seite unter #/empfehlungen/sechsfach", async () => {
  // `App` rechnet mit dem heutigen Tag, deshalb ein Kind von heute.
  await seedChild({ person: { birthDate: todayISO() } });
  window.location.hash = "/empfehlungen/sechsfach";
  render(<App tourOnStart={false} />);
  expect(
    await screen.findByRole("heading", { level: 1, name: "Sechsfach-Impfung" }),
  ).toBeTruthy();
  expect(section("Bestandteile")).toBeTruthy();
});
