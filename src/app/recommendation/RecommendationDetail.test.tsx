import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Router } from "wouter";
import { useHashLocation } from "wouter/use-hash-location";
import { AppDataProvider, type AppData } from "@/app/data/AppData";
import {
  DEFAULT_ANSWERS,
  type DatePrecision,
  type PersonAnswers,
} from "@/core/model";
import { RULEBOOK } from "@/core/rules/rulebook";
import type { RuleContext } from "@/core/rules/types";
import { openRepository } from "@/core/storage/repository";
import {
  renderWithData,
  seed,
  seedChild,
  testPerson,
  testVaccination,
} from "@/test/helpers";
import { shot } from "@/test/rules";
import { RecommendationDetail } from "./RecommendationDetail";

const TODAY = "2026-11-27";
const td = (id: string, date: string) =>
  testVaccination({
    id,
    date,
    productId: null,
    label: "Td",
    diseases: ["tetanus", "diphtheria"],
  });

async function seedTd() {
  await seed({
    persons: [testPerson({ birthDate: "1960-05-10" })],
    vaccinations: [
      td("a", "1980-01-01"),
      td("b", "1981-01-01"),
      td("c", "2014-03-01"),
    ],
  });
}

const open = (id: string) =>
  renderWithData(<RecommendationDetail id={id} />, `/empfehlungen/${id}`, {
    today: TODAY,
  });

it("zeigt Begründung, Fundstelle und Impfungen", async () => {
  await seedTd();
  await open("td");

  expect(
    screen.getByRole("heading", { name: "Tetanus und Diphtherie" }),
  ).toBeTruthy();
  expect(screen.getByText(/überfällig seit 01\.03\.2024/)).toBeTruthy();
  expect(
    screen.getByText(
      "Letzte Impfung am 01.03.2014. Die nächste Auffrischung ist 10 Jahre danach vorgesehen.",
    ),
  ).toBeTruthy();
  const source = RULEBOOK.rules.find((r) => r.id === "td")!.source;
  const link = screen.getByRole("link", { name: new RegExp(source.edition) });
  expect(link.getAttribute("href")).toBe(source.url);
  expect(link.getAttribute("target")).toBe("_blank");
  expect(screen.queryByText(/Gilt seit/)).toBeNull();
  expect(screen.getByRole("link", { name: /Übersicht/ })).toBeTruthy();
  const items = screen.getAllByRole("link", { name: /^Td/ });
  expect(items[0].textContent).toContain("01.03.2014");
});

it("zeigt „Gilt seit“ aus der Änderungsliste", async () => {
  await seedTd();
  await renderWithData(<RecommendationDetail id="td" />, "/empfehlungen/td", {
    today: TODAY,
    rulebook: {
      ...RULEBOOK,
      changes: [
        { version: "x.1", ids: ["td"], validSince: "2026-01-15", text: "Neu." },
      ],
    },
  });
  expect(screen.getByText("Gilt seit 15.01.2026")).toBeTruthy();
});

it("„Gilt seit“ kommt nur aus Einträgen für die Liste des Profils", async () => {
  const child = testPerson({ birthDate: "2018-01-01" });
  const adult = testPerson({ birthDate: "1990-05-10" });
  const forChildren = {
    ...RULEBOOK,
    changes: [
      {
        version: "x.1",
        ids: ["polio"],
        validSince: "2026-02-03",
        text: "Neu.",
        audience: "child" as const,
      },
    ],
  };
  const since = async (person: typeof child, rulebook = RULEBOOK) => {
    await seed({ persons: [person] });
    const { unmount } = await renderWithData(
      <RecommendationDetail id="polio" />,
      "/empfehlungen/polio",
      { today: TODAY, rulebook },
    );
    const text = screen.queryByText(/Gilt seit/)?.textContent ?? null;
    unmount();
    return text;
  };
  expect(await since(adult)).toBe("Gilt seit 22.01.2026");
  expect(await since(child)).toBeNull();
  expect(await since(adult, forChildren)).toBeNull();
  expect(await since(child, forChildren)).toBe("Gilt seit 03.02.2026");
});

describe("Profil unter 18: Angaben aus den Kinderregeln", () => {
  const seedChild = (chronicIllness: boolean) =>
    seed({
      persons: [
        testPerson({
          birthDate: "2018-01-01",
          answers: { ...DEFAULT_ANSWERS, chronicIllness },
        }),
      ],
    });

  it("nennt die Zielgruppe einer Impfung, die es bei Erwachsenen nicht gibt", async () => {
    await seedChild(true);
    await open("meningococcal_b");
    expect(
      screen.getByRole("heading", { name: "Meningokokken B" }),
    ).toBeTruthy();
    expect(
      screen.getByText(/zusätzlich für: Gesundheitlich gefährdete Personen/),
    ).toBeTruthy();
  });

  it("„bei Erkrankungen früher“ steht nicht bei Kindern, deren Regel es nicht sagt", async () => {
    // Die Regel für Erwachsene trägt den Satz bei Pneumokokken.
    await seedChild(false);
    await open("pneumococcal");
    expect(screen.getByRole("heading", { name: "Pneumokokken" })).toBeTruthy();
    expect(
      screen.queryByText(
        "Bei bestimmten Erkrankungen empfiehlt die STIKO diese Impfung früher.",
      ),
    ).toBeNull();
  });
});

describe("Meningokokken ACWY: früher bei manchen Erkrankungen (Epid Bull 4/2026, S. 16, S. 29)", () => {
  const TEXT =
    "Bei manchen Erkrankungen, etwa einem geschwächten Immunsystem oder fehlender Milz, empfiehlt die STIKO die Impfung schon früher.";
  // Heute ist der 27.11.2026.
  it.each([
    ["mit 8, gesund", "2018-01-01", false, true],
    ["am Tag vor dem 12. Geburtstag, gesund", "2014-11-28", false, true],
    ["am 12. Geburtstag, gesund", "2014-11-27", false, false],
    ["mit 20, gesund", "2006-05-10", false, false],
    ["mit 8 und chronischer Erkrankung", "2018-01-01", true, false],
  ])("%s", async (_name, birthDate, chronicIllness, shown) => {
    await seed({
      persons: [
        testPerson({
          birthDate,
          answers: { ...DEFAULT_ANSWERS, chronicIllness },
        }),
      ],
    });
    await open("meningococcal_acwy");
    const why = screen.getByRole("heading", { name: "Warum" });
    expect(within(why.closest("section")!).queryByText(TEXT) !== null).toBe(
      shown,
    );
    // Der allgemeine Satz steht hier nie, auch nicht zusätzlich.
    expect(screen.queryByText(/^Bei bestimmten Erkrankungen/)).toBeNull();
  });
});

describe("Angaben zur Regel aus dem Regelwerk im Kontext", () => {
  const withZoster = (change: Partial<(typeof RULEBOOK.rules)[number]>) => ({
    ...RULEBOOK,
    rules: RULEBOOK.rules.map((r) =>
      r.id === "zoster" ? { ...r, ...change } : r,
    ),
  });
  const openZoster = (rulebook: typeof RULEBOOK) =>
    renderWithData(
      <RecommendationDetail id="zoster" />,
      "/empfehlungen/zoster",
      { today: TODAY, rulebook },
    );

  it("nennt die Zielgruppe der Regel", async () => {
    await seed({
      persons: [
        testPerson({
          birthDate: "1990-05-10",
          answers: { ...DEFAULT_ANSWERS, chronicIllness: true },
        }),
      ],
    });
    await openZoster(withZoster({ discussTargetGroup: "Testgruppe" }));
    expect(
      screen.getByText(
        "Die STIKO empfiehlt sie früher oder zusätzlich für: Testgruppe",
      ),
    ).toBeTruthy();
  });

  it("lässt den Hinweis auf die frühere Empfehlung weg, wenn die Regel ihn nicht vorsieht", async () => {
    await seed({ persons: [testPerson({ birthDate: "1990-05-10" })] });
    await openZoster(withZoster({ discussEarlier: false }));
    expect(screen.getByRole("heading", { name: "Gürtelrose" })).toBeTruthy();
    expect(
      screen.queryByText(
        "Bei bestimmten Erkrankungen empfiehlt die STIKO diese Impfung früher.",
      ),
    ).toBeNull();
  });
});

it("„Möchte ich nicht“ blendet aus, „Wieder anzeigen“ holt zurück", async () => {
  await seedTd();
  const user = userEvent.setup();
  const { data } = await open("td");

  await user.click(screen.getByRole("button", { name: "Möchte ich nicht" }));
  await waitFor(() =>
    expect(data().recommendations.find((r) => r.id === "td")!.status).toBe(
      "declined",
    ),
  );
  expect(data().decisions[0].kind).toBe("declined");

  await user.click(
    await screen.findByRole("button", { name: "Wieder anzeigen" }),
  );
  await waitFor(() =>
    expect(data().recommendations.find((r) => r.id === "td")!.status).toBe(
      "overdue",
    ),
  );
  expect(data().decisions).toHaveLength(0);
});

it("„Nicht nötig“ speichert den gewählten Grund", async () => {
  await seedTd();
  const user = userEvent.setup();
  const { data } = await open("td");

  await user.click(screen.getByRole("button", { name: "Nicht nötig" }));
  await user.click(screen.getByLabelText("Immunität per Bluttest belegt"));
  await user.click(screen.getByRole("button", { name: "Speichern" }));

  await waitFor(() => expect(data().decisions).toHaveLength(1));
  expect(data().decisions[0]).toMatchObject({
    recommendationId: "td",
    kind: "not_needed",
    reason: "Immunität per Bluttest belegt",
  });
  expect(
    await screen.findByText("Nicht nötig: Immunität per Bluttest belegt"),
  ).toBeTruthy();
});

it("„Anderer Grund“ verlangt einen Text", async () => {
  await seedTd();
  const user = userEvent.setup();
  const { data } = await open("td");

  await user.click(screen.getByRole("button", { name: "Nicht nötig" }));
  await user.click(screen.getByLabelText("Anderer Grund"));
  await user.click(screen.getByRole("button", { name: "Speichern" }));
  expect(screen.getByText("Bitte gib einen Grund ein.")).toBeTruthy();
  expect(data().decisions).toHaveLength(0);

  await user.type(screen.getByLabelText("Grund"), "  Titer ok  ");
  await user.click(screen.getByRole("button", { name: "Speichern" }));
  await waitFor(() => expect(data().decisions).toHaveLength(1));
  expect(data().decisions[0].reason).toBe("Titer ok");
});

it("Arzt-Antwort lässt sich auf „Noch offen“ zurücksetzen", async () => {
  await seed({
    persons: [
      testPerson({
        birthDate: "1990-05-10",
        answers: { ...DEFAULT_ANSWERS, chronicIllness: true },
      }),
    ],
    decisions: [
      {
        personId: "p1",
        recommendationId: "zoster",
        kind: "doctor_recommends",
        at: "2026-11-20T10:00:00.000Z",
      },
    ],
  });
  const user = userEvent.setup();
  const { data } = await open("zoster");

  expect(screen.getByText("Geantwortet am 20.11.2026")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Noch offen" }));
  await waitFor(() => expect(data().decisions).toHaveLength(0));
  expect(data().recommendations.find((r) => r.id === "zoster")!.status).toBe(
    "discuss",
  );
  expect(screen.queryByText(/Geantwortet am/)).toBeNull();
});

it("ohne Schalter nennt die Gürtelrose-Seite die frühere Empfehlung bei Erkrankungen", async () => {
  await seed({ persons: [testPerson({ birthDate: "1990-05-10" })] });
  await open("zoster");
  expect(
    screen.getByText(
      "Bei bestimmten Erkrankungen empfiehlt die STIKO diese Impfung früher.",
    ),
  ).toBeTruthy();
});

it("Pneumokokken nach früherer PPSV23-Dosis: Datum und Begründung nennen den Abstand", async () => {
  await seed({
    persons: [testPerson({ birthDate: "1960-01-01" })],
    vaccinations: [
      testVaccination({
        id: "pn",
        date: "2022-03-10",
        productId: "pneumovax-23",
        label: "Pneumovax 23",
        diseases: ["pneumococcal"],
      }),
    ],
  });
  await open("pneumococcal");
  expect(screen.getByText("ab 10.03.2028")).toBeTruthy();
  expect(
    screen.getByText(
      "Eingetragen ist eine Impfung vom 10.03.2022. Die STIKO empfiehlt die nächste frühestens 6 Jahre danach.",
    ),
  ).toBeTruthy();
});

describe("Pneumokokken ohne eingetragenen Impfstoff: Die Seite bittet, ihn nachzutragen", () => {
  const TEXT =
    "Bei einer Pneumokokken-Impfung ist kein Impfstoff eingetragen. ImpfPass nimmt den längsten Abstand an. Trag den Impfstoff nach, wenn er im Impfpass steht.";

  it.each([
    ["pneumovax-23", false],
    [null, true],
  ])("Erwachsene, Impfstoff %s", async (productId, asks) => {
    await seed({
      persons: [testPerson({ birthDate: "1960-01-01" })],
      vaccinations: [
        testVaccination({
          id: "pn",
          date: "2021-03-10",
          productId,
          label: "Pneumokokken",
          diseases: ["pneumococcal"],
        }),
      ],
    });
    const { data } = await open("pneumococcal");
    expect(screen.queryByText(TEXT) !== null).toBe(asks);

    // Ausgeblendet steht kein Termin mehr da.
    await userEvent.click(
      screen.getByRole("button", { name: "Möchte ich nicht" }),
    );
    await waitFor(() => expect(data().decisions).toHaveLength(1));
    expect(screen.queryByText(TEXT)).toBeNull();
  });

  it("bei Kindern meint der Satz den Impfpass des Kindes", async () => {
    await seed({ persons: [testPerson({ birthDate: "2018-01-01" })] });
    await renderWithData(
      <RecommendationDetail id="pneumococcal" />,
      "/empfehlungen/pneumococcal",
      {
        today: TODAY,
        rulebook: {
          ...RULEBOOK,
          childRules: RULEBOOK.childRules.map((r) => ({
            ...r,
            evaluate: (ctx: RuleContext) => ({
              ...r.evaluate(ctx),
              notes: [{ kind: "pneumococcal_product" as const }],
            }),
          })),
        },
      },
    );
    expect(
      screen.getByText(
        TEXT.replace("im Impfpass", "im Impfpass deines Kindes"),
      ),
    ).toBeTruthy();
  });
});

describe("Erwachsene: letzte Impfung nur mit Jahr oder Monat", () => {
  const IMPRECISE =
    "Ein Datum ist nur ungefähr eingetragen. Deshalb ist auch der nächste Termin ungefähr.";
  const td10 = (last: string) =>
    `Letzte Impfung ${last}. Die nächste Auffrischung ist 10 Jahre danach vorgesehen.`;
  const tbe3 = (last: string) =>
    `Letzte Impfung ${last}. Die nächste Auffrischung ist 3 Jahre danach vorgesehen.`;
  const pneumo6 = (dose: string) =>
    `Eingetragen ist eine Impfung ${dose}. Die STIKO empfiehlt die nächste frühestens 6 Jahre danach.`;

  it.each<[string, string, DatePrecision, string]>([
    ["td", "td-immun", "year", td10("2024")],
    ["td", "td-immun", "month", td10("03/2024")],
    ["td", "td-immun", "day", td10("am 10.03.2024")],
    ["tbe", "fsme-immun", "year", tbe3("2024")],
    ["tbe", "fsme-immun", "month", tbe3("03/2024")],
    ["tbe", "fsme-immun", "day", tbe3("am 10.03.2024")],
    ["pneumococcal", "pneumovax-23", "year", pneumo6("von 2024")],
    ["pneumococcal", "pneumovax-23", "month", pneumo6("von 03/2024")],
    ["pneumococcal", "pneumovax-23", "day", pneumo6("vom 10.03.2024")],
  ])("%s, %s, %s", async (id, product, precision, reason) => {
    await seed({
      persons: [
        testPerson({
          birthDate: "1960-05-10",
          // Ohne „Bei bestimmten Erkrankungen … früher“ bei Pneumokokken
          answers: { ...DEFAULT_ANSWERS, fsme: "yes", chronicIllness: true },
        }),
      ],
      vaccinations: [
        shot("2020-02-10", product),
        shot("2020-03-10", product),
        shot("2024-03-10", product, precision),
      ],
    });
    await open(id);
    const why = screen.getByRole("heading", { name: "Warum" }).parentElement!;
    const texts = [...why.querySelectorAll("p")].map((p) => p.textContent);
    expect(texts).toEqual([
      reason,
      ...(precision === "day" ? [] : [IMPRECISE]),
    ]);
    expect(why.textContent).not.toContain("01.01.");
  });
});

it("Nachholhinweis rät, frühere Impfungen einzutragen", async () => {
  await seed({
    persons: [testPerson({ birthDate: "1960-05-10" })],
    vaccinations: [td("a", "2020-01-01")],
  });
  await open("td");
  expect(
    screen.getByText(
      "Eingetragen ist 1 von 3 Impfungen der Grundimmunisierung. Stehen frühere Impfungen in einem anderen Impfpass, trag sie hier ein, auch wenn nur das Jahr bekannt ist. Dann rechnet ImpfPass mit den Auffrischungen weiter.",
    ),
  ).toBeTruthy();
  expect(screen.queryByText(/wähle „Nicht nötig“/)).toBeNull();
});

it("„Nicht nötig“ sagt, dass auch spätere Auffrischungen entfallen", async () => {
  await seedTd();
  const user = userEvent.setup();
  await open("td");
  const hint =
    "Die Impfung erscheint dann nicht mehr unter den Empfehlungen, auch nicht für spätere Auffrischungen. Mit „Wieder anzeigen“ holst du sie zurück.";
  expect(screen.queryByText(hint)).toBeNull();
  await user.click(screen.getByRole("button", { name: "Nicht nötig" }));
  const group = screen.getByRole("group", {
    name: "Warum ist die Impfung nicht nötig?",
  });
  expect(within(group).getByText(hint)).toBeTruthy();
});

it("MMR nennt die eine fehlende Impfung in der Einzahl", async () => {
  await seed({ persons: [testPerson({ birthDate: "1980-03-01" })] });
  await open("mmr");
  expect(screen.getByText("Eingetragen sind 0 von 1 Impfung.")).toBeTruthy();
});

it("Hepatitis B nennt keine frühere Empfehlung bei Erkrankungen", async () => {
  await seed({ persons: [testPerson({ birthDate: "1990-05-10" })] });
  await open("hepatitis_b");
  expect(
    screen.queryByText(
      "Bei bestimmten Erkrankungen empfiehlt die STIKO diese Impfung früher.",
    ),
  ).toBeNull();
});

it("eine angefangene Hepatitis-B-Serie ohne Beruf erklärt das Nachholen", async () => {
  await seed({
    persons: [testPerson({ birthDate: "1990-05-10" })],
    vaccinations: [
      testVaccination({
        id: "hb",
        date: "2026-10-27",
        productId: "engerix-b",
        label: "Engerix-B",
        diseases: ["hepatitis_b"],
      }),
    ],
  });
  await open("hepatitis_b");
  expect(
    screen.getByText(
      /^Eingetragen ist 1 von 3 Impfungen\..*ohne neu anzufangen\.$/,
    ),
  ).toBeTruthy();
});

it("eine vollständige Hepatitis A nennt den langen Schutz", async () => {
  const havrix = (id: string, date: string) =>
    testVaccination({
      id,
      date,
      productId: "havrix",
      label: "Havrix",
      diseases: ["hepatitis_a"],
    });
  await seed({
    persons: [testPerson({ birthDate: "1990-05-10" })],
    vaccinations: [havrix("ha1", "2020-01-01"), havrix("ha2", "2020-08-01")],
  });
  await open("hepatitis_a");
  expect(
    screen.getByText(
      "Die Impfungen sind vollständig. Die STIKO rechnet mit einem Schutz für mindestens 10 bis 20 Jahre. Ob später eine Auffrischung nötig wird, ist derzeit offen.",
    ),
  ).toBeTruthy();
});

it("die 4. Dosis nach einem Schnellschema erklärt das Schnellschema", async () => {
  const engerix = (id: string, date: string) =>
    testVaccination({
      id,
      date,
      productId: "engerix-b",
      label: "Engerix-B",
      diseases: ["hepatitis_b"],
    });
  await seed({
    persons: [testPerson({ birthDate: "1990-05-10" })],
    vaccinations: [
      engerix("hb1", "2026-01-01"),
      engerix("hb2", "2026-02-01"),
      engerix("hb3", "2026-03-01"),
    ],
  });
  await open("hepatitis_b");
  expect(screen.getByText(/Schnellschema/)).toBeTruthy();
});

it("ohne Statuszeile steht unter der Überschrift kein leerer Absatz", async () => {
  await seed({
    persons: [
      testPerson({
        birthDate: "1990-05-10",
        answers: { ...DEFAULT_ANSWERS, chronicIllness: true },
      }),
    ],
  });
  const { data } = await open("zoster");
  expect(data().recommendations.find((r) => r.id === "zoster")!.status).toBe(
    "discuss",
  );
  const header = screen.getByRole("heading", { level: 1 }).parentElement!;
  for (const p of header.querySelectorAll("p")) {
    expect(p.textContent).not.toBe("");
  }
});

/** Prüft, ob die Knöpfe zum Ausblenden in der Detailansicht stehen. */
function hideButtonsShown() {
  const wantNot = screen.queryByRole("button", { name: "Möchte ich nicht" });
  const notNeeded = screen.queryByRole("button", { name: "Nicht nötig" });
  return wantNot !== null && notNeeded !== null;
}

it("grüner Eintrag (geschützt) zeigt keine Knöpfe zum Ausblenden", async () => {
  await seed({
    persons: [testPerson({ birthDate: "1960-05-10" })],
    vaccinations: [
      td("a", "1980-01-01"),
      td("b", "1981-01-01"),
      td("c", "2020-03-01"),
    ],
  });
  const { data } = await open("td");
  expect(data().recommendations.find((r) => r.id === "td")!.status).toBe(
    "protected",
  );
  expect(screen.queryByRole("button", { name: "Möchte ich nicht" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Nicht nötig" })).toBeNull();
  expect(
    screen.queryByRole("heading", { name: "Deine Entscheidung" }),
  ).toBeNull();
});

it("grauer Eintrag (später) zeigt keine Knöpfe zum Ausblenden", async () => {
  await seed({ persons: [testPerson()] });
  const { data } = await open("rsv");
  expect(data().recommendations.find((r) => r.id === "rsv")!.status).toBe(
    "future",
  );
  expect(screen.queryByRole("button", { name: "Möchte ich nicht" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Nicht nötig" })).toBeNull();
});

it("gelber Eintrag (bald fällig) zeigt die Knöpfe zum Ausblenden", async () => {
  await seed({
    persons: [testPerson({ birthDate: "1960-05-10" })],
    vaccinations: [
      td("a", "1980-01-01"),
      td("b", "1981-01-01"),
      td("c", "2017-03-01"),
    ],
  });
  const { data } = await open("td");
  expect(data().recommendations.find((r) => r.id === "td")!.status).toBe(
    "soon",
  );
  expect(hideButtonsShown()).toBe(true);
});

it("Karte „Mit dem Arzt besprechen“ zeigt die Knöpfe zum Ausblenden", async () => {
  await seed({
    persons: [
      testPerson({
        birthDate: "1990-05-10",
        answers: { ...DEFAULT_ANSWERS, chronicIllness: true },
      }),
    ],
  });
  await open("zoster");
  expect(hideButtonsShown()).toBe(true);
});

it("ausgeblendeter Eintrag mit Impfschutz zeigt weiter „Wieder anzeigen“", async () => {
  await seed({
    persons: [testPerson({ birthDate: "1960-05-10" })],
    vaccinations: [
      td("a", "1980-01-01"),
      td("b", "1981-01-01"),
      td("c", "2020-03-01"),
    ],
    decisions: [
      {
        personId: "p1",
        recommendationId: "td",
        kind: "declined",
        at: "2026-11-20T10:00:00.000Z",
      },
    ],
  });
  await open("td");
  expect(screen.getByRole("button", { name: "Wieder anzeigen" })).toBeTruthy();
});

it("Arzt-Antwort zeigt einen Fehler, auch wenn keine Knöpfe zum Ausblenden da sind", async () => {
  await seed({
    persons: [
      testPerson({
        birthDate: "1990-05-10",
        answers: { ...DEFAULT_ANSWERS, chronicIllness: true },
      }),
    ],
    decisions: [
      {
        personId: "p1",
        recommendationId: "zoster",
        kind: "doctor_not_applicable",
        at: "2026-11-20T10:00:00.000Z",
      },
    ],
  });
  window.location.hash = "/empfehlungen/zoster";
  render(
    <AppDataProvider
      today={TODAY}
      open={async (events) => ({
        ...(await openRepository(events)),
        deleteDecisions: () => Promise.reject(new Error("kaputt")),
      })}
    >
      <Router hook={useHashLocation}>
        <RecommendationDetail id="zoster" />
      </Router>
    </AppDataProvider>,
  );
  const user = userEvent.setup();
  await user.click(await screen.findByRole("button", { name: "Noch offen" }));
  expect((await screen.findByRole("alert")).textContent).toBe(
    "Speichern hat nicht geklappt. Bitte versuche es noch einmal.",
  );
});

it("unbekannte Empfehlung", async () => {
  await seed({});
  await open("xyz");
  expect(screen.getByText("Diese Empfehlung gibt es nicht.")).toBeTruthy();
  expect(screen.getByRole("link", { name: /Übersicht/ })).toBeTruthy();
});

describe("Kind, geboren am 14.01.2027", () => {
  const HEXA = "infanrix-hexa";
  type Child = NonNullable<Parameters<typeof seedChild>[0]>;
  const answers = (over: Partial<PersonAnswers>) => ({
    person: { answers: { ...DEFAULT_ANSWERS, ...over } },
  });
  const job = (over: Partial<PersonAnswers["job"]>) =>
    answers({ job: { ...DEFAULT_ANSWERS.job, ...over } });
  const ill = answers({ chronicIllness: true });

  async function openChild(id: string, today: string, child: Child = {}) {
    await seedChild(child);
    return renderWithData(
      <RecommendationDetail id={id} />,
      `/empfehlungen/${id}`,
      { today },
    );
  }
  const section = (name: string) =>
    screen.getByRole("heading", { name }).closest("section")!;
  /** Die Absätze unter „Warum“, in ihrer Reihenfolge. */
  const why = () =>
    [...section("Warum").querySelectorAll("p")].map((p) => p.textContent);
  const button = (name: string) => screen.queryByRole("button", { name });

  const CATCH_UP =
    "der Grundimmunisierung. Fehlende werden nachgeholt, ohne neu anzufangen. Stehen frühere Impfungen in einem anderen Impfpass, trag sie hier ein, auch wenn nur das Jahr bekannt ist.";
  const ONE_IS_ENOUGH =
    "Noch keine Dosis eingetragen. In diesem Alter reicht eine Dosis.";
  const COMPLETE =
    "Die Impfungen sind vollständig, eine Auffrischung ist nicht vorgesehen.";
  const FULL_SERIES: Child["shots"] = [
    ["2027-03-14", HEXA],
    ["2027-05-14", HEXA],
    ["2027-12-14", HEXA],
  ];

  it.each<[string, string, string, Child, string]>([
    [
      "nach Kalender, ohne Dosis",
      "td",
      "2027-03-20",
      {},
      "Die STIKO empfiehlt die Impfung im Alter von 2, 4 und 11 Monaten.",
    ],
    [
      "nach Kalender",
      "td",
      "2027-05-20",
      { shots: [["2027-03-14", HEXA]] },
      "Die STIKO empfiehlt die Impfung im Alter von 2, 4 und 11 Monaten. Eingetragen ist 1 Dosis.",
    ],
    [
      "nach Kalender, nennt auch eine Dosis, die nicht zählt",
      "td",
      "2027-05-20",
      {
        shots: [
          ["2027-03-14", HEXA],
          ["2027-04-01", HEXA],
        ],
      },
      "Die STIKO empfiehlt die Impfung im Alter von 2, 4 und 11 Monaten. Eingetragen sind 2 Dosen.",
    ],
    [
      "nach einer Frühgeburt",
      "td",
      "2027-05-20",
      {
        ...answers({ preterm: true }),
        shots: [
          ["2027-03-14", HEXA],
          ["2027-04-14", HEXA],
        ],
      },
      "Die STIKO empfiehlt die Impfung nach einer Frühgeburt im Alter von 2, 3, 4 und 11 Monaten. Eingetragen sind 2 Dosen.",
    ],
    [
      "Nachholen",
      "td",
      "2028-06-01",
      { shots: [["2028-03-14", HEXA]] },
      `Eingetragen ist 1 von 3 Impfungen ${CATCH_UP}`,
    ],
    ["Hib ab dem 1. Geburtstag", "hib", "2028-02-01", {}, ONE_IS_ENOUGH],
    ["Keuchhusten ab 11", "pertussis", "2038-02-01", {}, ONE_IS_ENOUGH],
    [
      "1. Auffrischung",
      "td",
      "2032-02-01",
      { shots: FULL_SERIES },
      "Die STIKO empfiehlt diese Auffrischung im Alter von 5 bis 6 Jahren.",
    ],
    [
      "2. Auffrischung",
      "td",
      "2037-03-01",
      { shots: [...FULL_SERIES, ["2032-02-01", "boostrix"]] },
      "Die STIKO empfiehlt diese Auffrischung im Alter von 9 bis 16 Jahren.",
    ],
    [
      "Auffrischung nach spätem Abschluss",
      "td",
      "2037-11-01",
      {
        shots: [
          ["2032-02-01", "boostrix"],
          ["2032-03-10", "boostrix"],
          ["2032-10-01", "boostrix"],
        ],
      },
      "Letzte Impfung am 01.10.2032. Die STIKO empfiehlt die nächste Auffrischung 5 bis 10 Jahre danach.",
    ],
    // Gerechnet wird ab einem möglichen Tag, den hat aber niemand eingetragen.
    [
      "Auffrischung, der Abschluss nur mit Monat",
      "td",
      "2037-11-01",
      {
        shots: [
          ["2032-02-01", "boostrix"],
          ["2032-03-10", "boostrix"],
          ["2032-10-01", "boostrix", "month"],
        ],
      },
      "Letzte Impfung 10/2032. Die STIKO empfiehlt die nächste Auffrischung 5 bis 10 Jahre danach.",
    ],
    [
      "Auffrischung, der Abschluss nur mit Jahr",
      "pertussis",
      "2042-09-01",
      { shots: [["2038-01-01", "boostrix", "year"]] },
      "Letzte Impfung 2038. Die STIKO empfiehlt die nächste Auffrischung 5 bis 10 Jahre danach.",
    ],
    [
      "nach der 2. Auffrischung, genau",
      "td",
      "2041-01-20",
      { shots: [...FULL_SERIES, ["2036-02-01", "boostrix"]] },
      "Letzte Impfung am 01.02.2036. Die nächste Auffrischung ist 10 Jahre danach vorgesehen.",
    ],
    [
      "nach der 2. Auffrischung, nur mit Jahr",
      "td",
      "2041-01-20",
      { shots: [...FULL_SERIES, ["2036-01-01", "boostrix", "year"]] },
      "Letzte Impfung 2036. Die nächste Auffrischung ist 10 Jahre danach vorgesehen.",
    ],
    [
      "FSME-Auffrischung, nur mit Monat",
      "tbe",
      "2033-01-10",
      {
        ...answers({ fsme: "yes" }),
        shots: [
          ["2031-03-01", "fsme-immun"],
          ["2031-04-01", "fsme-immun"],
          ["2031-09-01", "fsme-immun", "month"],
        ],
      },
      "Letzte Impfung 09/2031. Die nächste Auffrischung ist 3 Jahre danach vorgesehen.",
    ],
    [
      "Meningokokken ACWY",
      "meningococcal_acwy",
      "2039-02-01",
      {},
      "Die STIKO empfiehlt die Impfung allen im Alter von 12 bis 14 Jahren. Wer sie verpasst hat, holt sie bis zum 25. Geburtstag nach.",
    ],
    [
      "HPV",
      "hpv",
      "2036-02-01",
      {},
      "Die STIKO empfiehlt die Impfung allen im Alter von 9 bis 14 Jahren. Beginnt sie vor dem 15. Geburtstag, reichen 2 Dosen im Abstand von mindestens 5 Monaten, danach sind es 3. Versäumte Impfungen werden bis zum 18. Geburtstag nachgeholt.",
    ],
    [
      "Rotaviren",
      "rotavirus",
      "2027-03-01",
      {},
      "Die 1. Dosis ist ab 6 Wochen möglich und soll bis zum Alter von 12 Wochen gegeben werden.",
    ],
    [
      "RSV-Schutz",
      "rsv_antibody",
      "2027-01-20",
      {},
      "Das Baby bekommt einmal fertige Antikörper gespritzt. Sie schützen es in seiner ersten RSV-Saison, meist von Oktober bis März.",
    ],
    [
      "FSME",
      "tbe",
      "2029-02-01",
      answers({ fsme: "yes" }),
      "Empfohlen, weil sich dein Kind in FSME-Risikogebieten aufhält.",
    ],
    [
      "die Praxis empfiehlt sie",
      "meningococcal_b",
      "2032-02-01",
      {
        ...ill,
        decisions: [
          { recommendationId: "meningococcal_b", kind: "doctor_recommends" },
        ],
      },
      "Die Kinderarztpraxis empfiehlt sie für dein Kind.",
    ],
    [
      "die Praxis empfiehlt sie, ab 15",
      "meningococcal_b",
      "2043-02-01",
      {
        ...ill,
        decisions: [
          { recommendationId: "meningococcal_b", kind: "doctor_recommends" },
        ],
      },
      "Die Arztpraxis empfiehlt sie für dein Kind.",
    ],
    [
      "trifft nicht zu",
      "influenza",
      "2029-10-01",
      {},
      "Die STIKO empfiehlt diese Impfung für dein Kind derzeit nicht.",
    ],
  ])("Begründung %s", async (_, id, today, child, text) => {
    await openChild(id, today, child);
    expect(why()[0]).toBe(text);
  });

  it("jährliche Impfung: nennt nach der Saison jede Ursache", async () => {
    const child = {
      ...answers({
        chronicIllness: true,
        job: { ...DEFAULT_ANSWERS.job, patients: true, animalContact: true },
      }),
      decisions: [
        { recommendationId: "influenza", kind: "doctor_recommends" },
      ] satisfies Child["decisions"],
    };
    const { unmount } = await openChild("influenza", "2029-10-01", child);
    // Unter 15 zählt der Beruf nicht.
    expect(why()).toEqual([
      "Jährliche Impfung, Saison 2029/30.",
      "Empfohlen wegen des Kontakts zu Tieren.",
      "Die Kinderarztpraxis empfiehlt sie für dein Kind.",
    ]);
    unmount();
    await openChild("influenza", "2042-10-01", child);
    expect(why()).toEqual([
      "Jährliche Impfung, Saison 2042/43.",
      "Empfohlen wegen der Tätigkeit deines Kindes.",
      "Empfohlen wegen des Kontakts zu Tieren.",
      "Die Arztpraxis empfiehlt sie für dein Kind.",
    ]);
  });

  describe("nicht mehr vorgesehen", () => {
    it.each<[string, string, string, Child, string[]]>([
      [
        "Rotaviren",
        "rotavirus",
        "2027-09-01",
        {},
        [
          "Die Impfung muss bis zum Alter von 32 Wochen abgeschlossen sein. Das ist jetzt nicht mehr möglich.",
        ],
      ],
      [
        "Rotarix",
        "rotavirus",
        "2027-07-14",
        { shots: [["2027-03-14", "rotarix"]] },
        [
          "Eingetragen ist 1 Dosis. Die Impfung muss bis zum Alter von 24 Wochen abgeschlossen sein. Das ist jetzt nicht mehr möglich.",
        ],
      ],
      [
        "Rotaviren nach 28 Wochen, eine Dosis ohne Impfstoff",
        "rotavirus",
        "2027-07-30",
        {
          shots: [["2027-03-14", "rotarix"]],
          details: { v1: { productId: null, label: "Rota" } },
        },
        [
          "Eingetragen ist 1 Dosis. Die Impfung muss bis zum Alter von 32 Wochen abgeschlossen sein. Das ist jetzt nicht mehr möglich.",
        ],
      ],
      [
        "RSV-Schutz, ohne die Hinweise zur Mutter und zur Infektion",
        "rsv_antibody",
        "2027-04-01",
        {},
        [
          "Der Schutz ist nur für die erste RSV-Saison eines Babys vorgesehen. Ist dein Kind kurz vor deren Ende geboren, frag in der Kinderarztpraxis nach.",
        ],
      ],
      [
        "Pneumokokken, zählt auch eine Dosis mit, die nicht zählt",
        "pneumococcal",
        "2029-02-01",
        {
          shots: [
            ["2027-03-14", "prevenar-20"],
            ["2027-04-01", "prevenar-20"],
          ],
        },
        [
          "Eingetragen sind 2 Dosen. Allen Kindern empfiehlt die STIKO die Impfung nur bis zum 2. Geburtstag.",
        ],
      ],
      [
        "Hib",
        "hib",
        "2032-02-01",
        {},
        ["Die Impfung wird nur bis zum 5. Geburtstag nachgeholt."],
      ],
      [
        "Hib bei einer Erkrankung",
        "hib",
        "2032-02-01",
        ill,
        [
          "Die Impfung wird nur bis zum 5. Geburtstag nachgeholt.",
          "Fehlt die Milz oder arbeitet sie nicht richtig, empfiehlt die STIKO eine Dosis auch später. Frag dann in der Kinderarztpraxis nach.",
        ],
      ],
      [
        "Hib bei einer Erkrankung, ab 15",
        "hib",
        "2043-02-01",
        ill,
        [
          "Die Impfung wird nur bis zum 5. Geburtstag nachgeholt.",
          "Fehlt die Milz oder arbeitet sie nicht richtig, empfiehlt die STIKO eine Dosis auch später. Frag dann in der Arztpraxis nach.",
        ],
      ],
      [
        "Meningokokken B",
        "meningococcal_b",
        "2032-02-01",
        { shots: [["2027-03-14", "bexsero"]] },
        [
          "Eingetragen ist 1 Dosis. Die Impfung wird nur bis zum 5. Geburtstag nachgeholt.",
        ],
      ],
    ])("%s", async (_, id, today, child, texts) => {
      await openChild(id, today, child);
      expect(why()).toEqual(texts);
      expect(button("Möchte ich nicht")).toBeNull();
      expect(button("Nicht nötig")).toBeNull();
      expect(
        screen.queryByRole("heading", { name: "Deine Entscheidung" }),
      ).toBeNull();
      expect(within(section("Fundstelle")).getByRole("link")).toBeTruthy();
      expect(
        within(section("Eingetragene Impfungen")).queryAllByRole("link"),
      ).toHaveLength(child.shots?.length ?? 0);
    });
  });

  describe("unklarer Fall", () => {
    const gap = (months: number, practice = "Kinderarztpraxis") =>
      `Zwischen den letzten beiden Dosen lagen weniger als ${months} Monate. Damit der Schutz lange hält, sollen es mindestens ${months} sein. Ob noch eine Dosis nötig ist, entscheidet die ${practice}.`;
    const birthDose = (practice: string) =>
      `Eine Dosis kurz nach der Geburt gehört meist zu einem eigenen Impfplan. Den kennt die ${practice}.`;

    it.each<[string, string, string, Child, string, boolean]>([
      [
        "6 Monate",
        "td",
        "2027-08-20",
        {
          shots: [
            ["2027-03-14", HEXA],
            ["2027-05-14", HEXA],
            ["2027-07-14", HEXA],
          ],
        },
        gap(6),
        true,
      ],
      [
        "5 Monate bei Beginn ab 5 Jahren, ab 15",
        "td",
        "2042-10-01",
        {
          shots: [
            ["2042-02-01", "boostrix"],
            ["2042-03-10", "boostrix"],
            ["2042-05-10", "boostrix"],
          ],
        },
        gap(5, "Arztpraxis"),
        true,
      ],
      [
        "12 Monate bei Meningokokken B",
        "meningococcal_b",
        "2029-01-01",
        {
          shots: [
            ["2028-02-01", "bexsero"],
            ["2028-04-01", "bexsero"],
            ["2028-08-01", "bexsero"],
          ],
        },
        gap(12),
        true,
      ],
      [
        "3 Monate bei HPV",
        "hpv",
        "2042-10-01",
        {
          shots: [
            ["2042-02-01", "gardasil-9"],
            ["2042-04-01", "gardasil-9"],
            ["2042-05-10", "gardasil-9"],
          ],
        },
        gap(3, "Arztpraxis"),
        true,
      ],
      [
        "Hepatitis B nach der Geburt, zwei Dosen",
        "hepatitis_b",
        "2027-03-20",
        {
          shots: [
            ["2027-01-14", "engerix-b"],
            ["2027-02-14", "engerix-b"],
          ],
        },
        birthDose("Kinderarztpraxis"),
        false,
      ],
      [
        "Hepatitis B nach der Geburt, drei Dosen, ab 15",
        "hepatitis_b",
        "2043-03-20",
        {
          shots: [
            ["2027-01-14", "engerix-b"],
            ["2027-02-14", "engerix-b"],
            ["2027-03-14", "engerix-b"],
          ],
        },
        birthDose("Arztpraxis"),
        true,
      ],
      [
        "Rotaviren, noch keine Dosis",
        "rotavirus",
        "2027-04-20",
        {},
        "Die 1. Dosis soll bis zum Alter von 12 Wochen gegeben werden. Frag bald in der Kinderarztpraxis nach, ob sie noch möglich ist.",
        false,
      ],
      [
        "Rotaviren, Impfstoff fehlt",
        "rotavirus",
        "2027-07-14",
        {
          shots: [["2027-03-14", "rotarix"]],
          details: { v1: { productId: null, label: "Rota" } },
        },
        "Bei Rotarix reichen 2 Dosen, bei RotaTeq sind es 3. Trag bei den Impfungen den Impfstoff ein, dann rechnet ImpfPass weiter.",
        false,
      ],
      [
        "Rotaviren gemischt",
        "rotavirus",
        "2027-05-14",
        {
          shots: [
            ["2027-03-14", "rotarix"],
            ["2027-04-14", "rotateq"],
          ],
        },
        "Eingetragen sind verschiedene Impfstoffe. Ob noch eine Dosis nötig ist, entscheidet die Kinderarztpraxis.",
        false,
      ],
    ])("%s", async (_, id, today, child, text, asks) => {
      await openChild(id, today, child);
      expect(why()).toEqual([text]);
      // Eine Entscheidung wäre hier keine Antwort auf die Frage.
      expect(button("Praxis empfiehlt sie")).toBeNull();
      expect(button("Trifft nicht zu")).toBeNull();
      expect(button("Keine weitere Dosis nötig") !== null).toBe(asks);
      expect(button("Möchte ich nicht")).toBeTruthy();
    });

    it("eine frühere Entscheidung der Praxis bringt ihre Knöpfe nicht zurück", async () => {
      await openChild("hepatitis_b", "2027-08-20", {
        ...ill,
        shots: [
          ["2027-03-14", HEXA],
          ["2027-05-14", HEXA],
          ["2027-07-14", HEXA],
        ],
        decisions: [
          { recommendationId: "hepatitis_b", kind: "doctor_recommends" },
        ],
      });
      expect(button("Praxis empfiehlt sie")).toBeNull();
      expect(button("Noch eine Dosis nötig")).toBeTruthy();
    });
  });

  it("zum Besprechen: Knöpfe und Überschrift nennen die Praxis", async () => {
    await openChild("meningococcal_b", "2032-02-01", ill);
    expect(why()).toEqual([
      "Ohne besonderen Grund nicht empfohlen.",
      "Die STIKO empfiehlt sie früher oder zusätzlich für: Gesundheitlich gefährdete Personen mit angeborener oder erworbener Immundefizienz",
    ]);
    const answer = within(section("Antwort der Kinderarztpraxis"));
    for (const name of ["Praxis empfiehlt sie", "Trifft nicht zu"])
      expect(answer.getByRole("button", { name })).toBeTruthy();
  });

  it("Hepatitis B nach vollständiger Serie mit Erkrankung nennt die vollständige Serie statt „Ohne besonderen Grund nicht empfohlen“", async () => {
    await openChild("hepatitis_b", "2028-02-01", {
      ...ill,
      shots: FULL_SERIES,
    });
    expect(why()).toEqual([
      COMPLETE,
      expect.stringMatching(
        /^Die STIKO empfiehlt sie früher oder zusätzlich für: Personen, bei denen/,
      ),
    ]);
    expect(button("Praxis empfiehlt sie")).toBeTruthy();
  });

  describe("Notes erscheinen unter „Warum“ mit ihrem Text", () => {
    const TOO_SOON = "weil der Abstand zur vorigen zu kurz war.";
    const IMPRECISE =
      "Ein Datum ist nur ungefähr eingetragen. Deshalb ist auch der nächste Termin ungefähr.";
    const GAP =
      "Impfungen gegen Masern, Mumps, Röteln und gegen Windpocken werden am selben Tag gegeben oder mit mindestens 4 Wochen Abstand.";
    const tooClose = (other: string, practice = "Kinderarztpraxis") =>
      `Zwischen dieser Impfung und der gegen ${other} lagen weniger als 4 Wochen. Frag in der ${practice} nach, ob eine davon wiederholt werden soll.`;
    const doctor = (id: string): Child["decisions"] => [
      { recommendationId: id, kind: "doctor_recommends" },
    ];

    it.each<[string, string, string, Child, string]>([
      [
        "eine Dosis zählt nicht",
        "td",
        "2027-05-20",
        {
          shots: [
            ["2027-03-14", HEXA],
            ["2027-04-01", HEXA],
          ],
        },
        `Eine eingetragene Dosis zählt nicht mit, ${TOO_SOON}`,
      ],
      [
        "zwei Dosen zählen nicht",
        "td",
        "2027-05-20",
        {
          shots: [
            ["2027-03-14", HEXA],
            ["2027-04-01", HEXA],
            ["2027-04-10", HEXA],
          ],
        },
        `2 eingetragene Dosen zählen nicht mit, ${TOO_SOON}`,
      ],
      [
        "das Kind war zu jung",
        "mmr",
        "2027-12-20",
        { shots: [["2027-08-14", "priorix"]] },
        "Eine eingetragene Dosis zählt nicht mit, weil dein Kind dafür noch zu jung war.",
      ],
      [
        "zweimal zu jung",
        "mmr",
        "2027-12-20",
        {
          shots: [
            ["2027-07-14", "priorix"],
            ["2027-08-14", "priorix"],
          ],
        },
        "2 eingetragene Dosen zählen nicht mit, weil dein Kind dafür noch zu jung war.",
      ],
      [
        "vielleicht eine Frühgeburt",
        "td",
        "2027-05-20",
        {
          shots: [
            ["2027-03-14", HEXA],
            ["2027-04-14", HEXA],
          ],
        },
        "Kam dein Kind vor der vollendeten 37. Schwangerschaftswoche zur Welt? Dann trag das bei den Angaben ein, ImpfPass rechnet dann anders.",
      ],
      [
        "ungenaues Datum",
        "td",
        "2027-06-20",
        { shots: [["2027-03-01", HEXA, "month"]] },
        IMPRECISE,
      ],
      [
        "eine zu frühe Auffrischung",
        "td",
        "2030-08-01",
        { shots: [...FULL_SERIES, ["2030-07-14", "repevax"]] },
        "Die letzte Impfung zählt nicht als Auffrischung, weil sie zu früh war. Die nächste braucht trotzdem Abstand zu ihr und ist deshalb später dran.",
      ],
      [
        "Pneumokokken werden bis 2 nachgeholt",
        "pneumococcal",
        "2028-06-01",
        {},
        "Fehlende Dosen werden nur bis zum 2. Geburtstag nachgeholt.",
      ],
      [
        "Hib wird bis 5 nachgeholt",
        "hib",
        "2028-06-01",
        {},
        "Fehlende Dosen werden nur bis zum 5. Geburtstag nachgeholt.",
      ],
      [
        "Meningokokken B ab 2 Jahren weitergeführt",
        "meningococcal_b",
        "2029-02-01",
        { shots: [["2027-03-14", "bexsero"]] },
        "Die Impfung wurde im 1. Lebensjahr begonnen. Ab 2 Jahren können weniger Dosen reichen, das entscheidet die Kinderarztpraxis.",
      ],
      [
        "frühere Dosis gegen Meningokokken",
        "meningococcal_acwy",
        "2039-02-01",
        { shots: [["2030-01-14", "nimenrix"]] },
        "Eine Meningokokken-Impfung vor dem 12. Geburtstag ersetzt diese nicht.",
      ],
      [
        "Hepatitis B und Beruf ab 15",
        "hepatitis_b",
        "2042-02-01",
        { ...job({ patients: true }), shots: FULL_SERIES },
        "Wegen der Tätigkeit deines Kindes kann eine weitere Dosis mit Blutkontrolle nötig sein. Frag beim Betriebsarzt oder in der Arztpraxis nach.",
      ],
      [
        "Zahl der Dosen offen",
        "meningococcal_b",
        "2032-03-01",
        {
          ...ill,
          shots: [["2032-02-14", "bexsero"]],
          details: { v1: { createdAt: "2032-02-14T10:00:00.000Z" } },
          decisions: doctor("meningococcal_b"),
        },
        "Ob weitere Dosen nötig sind, entscheidet die Kinderarztpraxis.",
      ],
      [
        "Meningokokken-Dosis der Praxis: offen ist nur, was vor der mit 12 kommt",
        "meningococcal_acwy",
        "2032-03-01",
        {
          ...ill,
          shots: [["2032-02-14", "nimenrix"]],
          details: { v1: { createdAt: "2032-02-14T10:00:00.000Z" } },
          decisions: doctor("meningococcal_acwy"),
        },
        "Ob bis dahin weitere Dosen nötig sind, entscheidet die Kinderarztpraxis.",
      ],
      [
        "Zahl der Dosen offen, ab 15",
        "meningococcal_b",
        "2043-03-01",
        {
          ...ill,
          shots: [["2043-02-14", "bexsero"]],
          details: { v1: { createdAt: "2043-02-14T10:00:00.000Z" } },
          decisions: doctor("meningococcal_b"),
        },
        "Ob weitere Dosen nötig sind, entscheidet die Arztpraxis.",
      ],
      ["Abstand zu Windpocken", "mmr", "2027-12-20", {}, GAP],
      ["Abstand zu Masern", "varicella", "2027-12-20", {}, GAP],
      [
        "MMR zu dicht auf Windpocken",
        "mmr",
        "2028-02-01",
        {
          shots: [
            ["2027-12-14", "varivax"],
            ["2027-12-24", "priorix"],
          ],
        },
        tooClose("Windpocken"),
      ],
      [
        "Windpocken zu dicht auf Masern, ab 15",
        "varicella",
        "2042-03-01",
        {
          shots: [
            ["2042-02-01", "priorix"],
            ["2042-02-11", "varivax"],
          ],
        },
        tooClose("Masern", "Arztpraxis"),
      ],
      [
        "Kita vor dem 11. Monat",
        "mmr",
        "2027-12-13",
        {},
        "Kommt dein Kind schon früher in eine Kita, kann die 1. Impfung ab 9 Monaten sinnvoll sein. Besprich das mit der Kinderarztpraxis.",
      ],
      [
        "RSV: Mutter geimpft",
        "rsv_antibody",
        "2027-01-20",
        {},
        "Wurde die Mutter in dieser Schwangerschaft gegen RSV geimpft, und zwar mindestens 2 Wochen vor der Geburt, brauchen gesunde Babys den Schutz meist nicht. Wähle dann „Nicht nötig“. Frag bei Vorerkrankungen oder nach einer Frühgeburt in der Kinderarztpraxis nach.",
      ],
      [
        "RSV: nach einer Infektion",
        "rsv_antibody",
        "2027-01-20",
        {},
        "Hatte dein Kind schon eine nachgewiesene RSV-Infektion, entscheidet die Kinderarztpraxis, ob es den Schutz noch braucht.",
      ],
    ])("%s", async (_, id, today, child, text) => {
      await openChild(id, today, child);
      expect(why().slice(1)).toContain(text);
    });

    it("ist die Serie vollständig, steht nichts über den nächsten Termin und nicht zählende Dosen", async () => {
      await openChild("hepatitis_b", "2028-02-01", {
        shots: [
          ["2027-03-14", HEXA],
          ["2027-04-01", HEXA],
          ["2027-05-01", HEXA, "month"],
          ["2027-12-14", HEXA],
        ],
      });
      expect(why()).toEqual([COMPLETE]);
    });

    it("dasselbe, wenn wegen einer Erkrankung noch etwas zu besprechen ist", async () => {
      await openChild("hepatitis_b", "2026-02-01", {
        person: { ...ill.person, birthDate: "2020-01-10" },
        shots: [
          ["2020-03-12", HEXA],
          ["2020-04-12", HEXA],
          ["2020-05-12", HEXA],
          ["2020-12-14", HEXA],
        ],
      });
      expect(why()).toEqual([
        COMPLETE,
        expect.stringMatching(/^Die STIKO empfiehlt sie früher/),
      ]);
    });

    describe("vielleicht eine Frühgeburt", () => {
      const PRETERM = /Kam dein Kind vor der vollendeten 37/;
      const early = (...dates: string[]): Child["shots"] =>
        dates.map((date) => [date, "prevenar-20"]);

      it("fehlt bei einer vollständigen Serie", async () => {
        const { data } = await openChild("pneumococcal", "2027-12-20", {
          shots: early("2027-03-14", "2027-04-14", "2027-05-14", "2027-12-14"),
        });
        const rec = data().recommendations.find((r) => r.id === "pneumococcal");
        expect(rec).toMatchObject({
          status: "protected",
          notes: [{ kind: "not_counted" }, { kind: "maybe_preterm" }],
        });
        expect(why()).toEqual([COMPLETE]);
      });

      it("fehlt auch, wenn danach wegen einer Erkrankung etwas zu besprechen ist", async () => {
        const { data } = await openChild("hepatitis_b", "2027-12-20", {
          ...ill,
          shots: [
            ["2027-03-14", HEXA],
            ["2027-04-14", HEXA],
            ["2027-05-14", HEXA],
            ["2027-12-14", HEXA],
          ],
        });
        const rec = data().recommendations.find((r) => r.id === "hepatitis_b");
        expect(rec).toMatchObject({
          status: "discuss",
          notes: [{ kind: "not_counted" }, { kind: "maybe_preterm" }],
        });
        expect(why()).toEqual([
          COMPLETE,
          expect.stringMatching(/^Die STIKO empfiehlt sie früher/),
        ]);
      });

      it("bleibt, wenn die Serie sonst nicht mehr abgeschlossen wird", async () => {
        await openChild("pneumococcal", "2029-02-01", {
          shots: early("2027-03-14", "2027-04-14", "2027-12-14"),
        });
        expect(why()).toEqual([
          "Eingetragen sind 3 Dosen. Allen Kindern empfiehlt die STIKO die Impfung nur bis zum 2. Geburtstag.",
          expect.stringMatching(PRETERM),
        ]);
      });
    });

    it.each(["declined", "not_needed"] as const)(
      "ausgeblendet (%s) und vollständig: nichts zur Frühgeburt",
      async (kind) => {
        const { data } = await openChild("pneumococcal", "2027-12-20", {
          shots: [
            ["2027-03-14", "prevenar-20"],
            ["2027-04-14", "prevenar-20"],
            ["2027-05-14", "prevenar-20"],
            ["2027-12-14", "prevenar-20"],
          ],
          decisions: [{ recommendationId: "pneumococcal", kind }],
        });
        const rec = data().recommendations.find((r) => r.id === "pneumococcal");
        expect(rec).toMatchObject({
          status: kind,
          reason: { kind: "complete" },
        });
        expect(why()).toEqual([COMPLETE]);
      },
    );

    it.each([
      ["twinrix", 3],
      ["havrix", 2],
    ] as const)(
      "Hepatitis A mit einer Dosis %s: „Eingetragen ist 1 von %i“",
      async (product, total) => {
        await openChild("hepatitis_a", "2030-02-01", {
          shots: [["2030-01-10", product]],
        });
        expect(why()[0]).toBe(
          `Eingetragen ist 1 von ${total} Impfungen. Eine angefangene Serie wird zu Ende geführt, fehlende Impfungen werden nachgeholt, ohne neu anzufangen.`,
        );
      },
    );

    it.each(["declined", "not_needed"] as const)(
      "ausgeblendet (%s) steht nichts über den nächsten Termin",
      async (kind) => {
        const child: Child = { shots: [["2027-03-01", HEXA, "month"]] };
        const first = await openChild("td", "2027-06-20", child);
        expect(why()).toContain(IMPRECISE);
        first.unmount();
        await openChild("td", "2027-06-20", {
          ...child,
          decisions: [{ recommendationId: "td", kind }],
        });
        expect(why()).toHaveLength(1);
      },
    );

    it.each(["declined", "not_needed"] as const)(
      "ausgeblendet (%s) steht nichts über eine zu frühe Auffrischung",
      async (kind) => {
        const child: Child = {
          shots: [...FULL_SERIES, ["2030-07-14", "repevax"]],
        };
        const first = await openChild("td", "2032-08-01", child);
        expect(why()).toHaveLength(2);
        first.unmount();
        await openChild("td", "2032-08-01", {
          ...child,
          decisions: [{ recommendationId: "td", kind }],
        });
        expect(why()).toEqual([
          "Die STIKO empfiehlt diese Auffrischung im Alter von 5 bis 6 Jahren.",
        ]);
      },
    );

    it.each(["declined", "not_needed"] as const)(
      "ausgeblendet (%s) steht nicht da, bis wann nachgeholt wird",
      async (kind) => {
        await openChild("hib", "2028-06-01", {
          decisions: [{ recommendationId: "hib", kind }],
        });
        expect(why()).toEqual([ONE_IS_ENOUGH]);
      },
    );

    it("vor dem 12. Geburtstag zum Besprechen: nichts über die frühere Dosis gegen Meningokokken", async () => {
      const child: Child = { ...ill, shots: [["2030-01-14", "nimenrix"]] };
      const EARLIER = /vor dem 12\. Geburtstag ersetzt diese nicht/;
      const first = await openChild("meningococcal_acwy", "2039-01-13", child);
      expect(screen.queryByText(EARLIER)).toBeNull();
      expect(button("Praxis empfiehlt sie")).toBeTruthy();
      first.unmount();
      const hidden = await openChild("meningococcal_acwy", "2039-01-13", {
        ...child,
        decisions: [
          { recommendationId: "meningococcal_acwy", kind: "declined" },
        ],
      });
      expect(screen.queryByText(EARLIER)).toBeNull();
      hidden.unmount();
      await openChild("meningococcal_acwy", "2039-01-14", child);
      expect(screen.getByText(EARLIER)).toBeTruthy();
    });

    it("mit einer kommenden Auffrischung bleibt der Hinweis auf das ungenaue Datum", async () => {
      await openChild("td", "2028-02-01", {
        shots: [
          ["2027-03-14", HEXA],
          ["2027-04-01", HEXA],
          ["2027-05-01", HEXA, "month"],
          ["2027-12-14", HEXA],
        ],
      });
      expect(why()).toEqual([
        "Die STIKO empfiehlt diese Auffrischung im Alter von 5 bis 6 Jahren.",
        IMPRECISE,
      ]);
    });

    it("ausgeblendet: keine Dosis ist offen, also nichts über Dosen, die nicht zählen", async () => {
      await openChild("td", "2027-05-20", {
        shots: [
          ["2027-03-14", HEXA],
          ["2027-04-01", HEXA],
        ],
        decisions: [{ recommendationId: "td", kind: "declined" }],
      });
      expect(why()).toHaveLength(1);
      expect(
        screen.getByText(
          "Du möchtest diese Impfung für dein Kind nicht. Sie ist ausgeblendet.",
        ),
      ).toBeTruthy();
    });

    it("Kita: ab 11 Monaten oder mit einer Dosis entfällt der Satz", async () => {
      const first = await openChild("mmr", "2027-12-14");
      expect(why().join(" ")).not.toContain("schon früher in eine Kita");
      first.unmount();
      await openChild("mmr", "2027-12-13", {
        shots: [["2027-11-14", "priorix"]],
      });
      expect(why().join(" ")).not.toContain("schon früher in eine Kita");
    });
  });

  it("Masern: Hinweis zur Nachweispflicht mit Link auf https://www.masernschutz.de", async () => {
    await openChild("mmr", "2028-02-01");
    expect(why()).toContain(
      "Für Kita, Tagespflege und Schule verlangt das Masernschutzgesetz einen Nachweis: ab dem 1. Geburtstag über eine Masernimpfung, ab dem 2. Geburtstag über zwei. Ein ärztliches Zeugnis über die Immunität gilt auch.",
    );
    const link = within(section("Warum")).getByRole("link", {
      name: "Mehr auf masernschutz.de",
    });
    expect(link.getAttribute("href")).toBe("https://www.masernschutz.de");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(link.className).toContain("min-h-11");
  });

  it("RSV-Schutz bietet „Mutter in der Schwangerschaft geimpft“ statt „Erkrankung durchgemacht“", async () => {
    const { data } = await openChild("rsv_antibody", "2027-01-20");
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Nicht nötig" }));
    expect(
      screen
        .getAllByRole("radio")
        .map((radio) => (radio as HTMLInputElement).value),
    ).toEqual([
      "Mutter in der Schwangerschaft geimpft",
      "In einem anderen Impfpass belegt",
      "Anderer Grund",
    ]);
    expect(
      screen.getByText(
        "Der RSV-Schutz erscheint dann nicht mehr unter den Empfehlungen. Mit „Wieder anzeigen“ holst du ihn zurück.",
      ),
    ).toBeTruthy();
    await user.click(
      screen.getByLabelText("Mutter in der Schwangerschaft geimpft"),
    );
    await user.click(screen.getByRole("button", { name: "Speichern" }));
    expect(
      await screen.findByText(
        "Nicht nötig: Mutter in der Schwangerschaft geimpft",
      ),
    ).toBeTruthy();
    expect(data().decisions[0]).toMatchObject({
      recommendationId: "rsv_antibody",
      kind: "not_needed",
    });
  });

  it("Grippe: Solange die 2. Dosis offen ist, steht der Grund für zwei Dosen dabei", async () => {
    const TWO =
      "Kinder bis 9 Jahre, die zum ersten Mal gegen Grippe geimpft werden, bekommen 2 Dosen im Abstand von 4 Wochen.";
    const flu = {
      ...job({ animalContact: true }),
      shots: [["2027-10-05", "influvac"]] as Child["shots"],
    };
    const first = await openChild("influenza", "2027-10-10", flu);
    expect(why()).toEqual([
      "Jährliche Impfung, Saison 2027/28.",
      expect.anything(),
      TWO,
    ]);
    first.unmount();
    await openChild("influenza", "2028-10-10", flu);
    expect(why()).not.toContain(TWO);
  });

  it("RSV-Schutz gegeben: er wird nur einmal gegeben", async () => {
    await openChild("rsv_antibody", "2027-01-20", {
      shots: [["2027-01-15", "beyfortus"]],
    });
    expect(why()).toEqual([
      "Dein Kind hat den RSV-Schutz bekommen. Er wird nur einmal gegeben.",
    ]);
  });

  it("RSV-Schutz: ein gespeicherter Grund „Bluttest“ bleibt lesbar", async () => {
    await openChild("rsv_antibody", "2027-01-20", {
      decisions: [
        {
          recommendationId: "rsv_antibody",
          kind: "not_needed",
          reason: "Immunität per Bluttest belegt",
        },
      ],
    });
    expect(
      screen.getByText("Nicht nötig: Immunität per Bluttest belegt"),
    ).toBeTruthy();
  });

  describe("RSV-Schutz eines Babys, geboren am 10.05.2027", () => {
    const MOTHER = /^Wurde die Mutter in dieser Schwangerschaft/;
    const INFECTION = /^Hatte dein Kind schon eine nachgewiesene RSV-Infektion/;
    const may = { person: { birthDate: "2027-05-10" } };
    const shown = () => ({
      buttons: ["Möchte ich nicht", "Nicht nötig"].map((n) => !!button(n)),
      notes: [MOTHER, INFECTION].map((text) => !!screen.queryByText(text)),
    });
    const ALL = { buttons: [true, true], notes: [true, true] };
    const NONE = { buttons: [false, false], notes: [false, false] };
    const status = (data: () => AppData) =>
      data().recommendations.find((r) => r.id === "rsv_antibody")!.status;
    const reopen = (today: string) =>
      renderWithData(<RecommendationDetail id="rsv_antibody" />, "/", {
        today,
      });

    it.each([
      ["2027-06-10", "future", ALL],
      ["2027-08-03", "future", ALL],
      ["2027-08-04", "soon", ALL],
      ["2027-09-01", "due", ALL],
      ["2027-10-05", "overdue", ALL],
      ["2028-03-31", "overdue", ALL],
      ["2028-04-01", "expired", NONE],
    ])(
      "am %s (%s) nennt der Hinweis nur Knöpfe, die da sind",
      async (today, expected, what) => {
        const { data } = await openChild("rsv_antibody", today, may);
        expect(status(data)).toBe(expected);
        expect(shown()).toEqual(what);
      },
    );

    it("„Nicht nötig“ im Juni gilt auch in der Saison, „Wieder anzeigen“ holt ihn zurück", async () => {
      const june = await openChild("rsv_antibody", "2027-06-10", may);
      await userEvent.click(button("Nicht nötig")!);
      await userEvent.click(
        screen.getByLabelText("Mutter in der Schwangerschaft geimpft"),
      );
      await userEvent.click(button("Speichern")!);
      const TEXT = "Nicht nötig: Mutter in der Schwangerschaft geimpft";
      expect(await screen.findByText(TEXT)).toBeTruthy();
      expect(status(june.data)).toBe("not_needed");
      expect(shown()).toEqual(NONE);
      june.unmount();

      const october = await reopen("2027-10-05");
      expect(status(october.data)).toBe("not_needed");
      expect(screen.getByText(TEXT)).toBeTruthy();
      expect(shown()).toEqual(NONE);
      await userEvent.click(button("Wieder anzeigen")!);
      await waitFor(() => expect(status(october.data)).toBe("overdue"));
      expect(shown()).toEqual(ALL);
    });

    it("„Möchte ich nicht“ im Juni gilt auch in der Saison", async () => {
      const june = await openChild("rsv_antibody", "2027-06-10", may);
      await userEvent.click(button("Möchte ich nicht")!);
      await waitFor(() => expect(status(june.data)).toBe("declined"));
      expect(shown()).toEqual(NONE);
      await userEvent.click(button("Wieder anzeigen")!);
      await waitFor(() => expect(status(june.data)).toBe("future"));
      expect(shown()).toEqual(ALL);
      await userEvent.click(button("Möchte ich nicht")!);
      await waitFor(() => expect(status(june.data)).toBe("declined"));
      june.unmount();
      const october = await reopen("2027-10-05");
      expect(status(october.data)).toBe("declined");
      expect(shown()).toEqual(NONE);
    });

    it("andere Impfungen lassen sich vor ihrer Zeit weiter nicht ausblenden", async () => {
      const { data } = await openChild("mmr", "2027-06-10", may);
      expect(data().recommendations.find((r) => r.id === "mmr")!.status).toBe(
        "future",
      );
      expect(shown().buttons).toEqual([false, false]);
    });
  });

  it("die anderen Empfehlungen behalten „Erkrankung durchgemacht“", async () => {
    await openChild("varicella", "2028-02-01");
    await userEvent.click(screen.getByRole("button", { name: "Nicht nötig" }));
    expect(screen.getByLabelText("Erkrankung durchgemacht")).toBeTruthy();
    expect(
      screen.queryByLabelText("Mutter in der Schwangerschaft geimpft"),
    ).toBeNull();
  });
});

describe("Erwachsene: neue Sätze", () => {
  const adult = (birthDate: string, shots: Parameters<typeof shot>[]) =>
    seedChild({ person: { birthDate }, shots });

  it("HPV-Serie, vor dem 18. Geburtstag begonnen", async () => {
    await adult("2006-05-10", [["2020-06-01", "gardasil-9"]]);
    await open("hpv");
    expect(
      screen.getByText(
        "Eine begonnene HPV-Serie soll auch nach dem 18. Geburtstag vervollständigt werden. Klär vorher mit deiner Krankenkasse, ob sie die Kosten übernimmt.",
      ),
    ).toBeTruthy();
    // Der Satz für Kinder gilt hier nicht mehr.
    expect(screen.queryByText(/bis zum 18\. Geburtstag/)).toBeNull();
  });

  it("Polio mit vier frühen Dosen, ohne Auffrischung", async () => {
    await adult("1990-05-10", [
      ["1990-08-01", "ipv-merieux"],
      ["1990-09-01", "ipv-merieux"],
      ["1990-10-01", "ipv-merieux"],
      ["1991-05-01", "ipv-merieux"],
    ]);
    await open("polio");
    expect(
      screen.getByText(
        "Die Grundimmunisierung ist eingetragen, die einmalige Auffrischung fehlt. Sie zählt ab dem 4. Geburtstag und frühestens 2 Jahre nach der Grundimmunisierung.",
      ),
    ).toBeTruthy();
  });

  it("Polio: Die späte vierte Dosis schloss erst die Grundimmunisierung ab", async () => {
    await adult("2000-01-14", [
      ["2000-03-14", "infanrix-hexa"],
      ["2000-04-14", "infanrix-hexa"],
      ["2000-05-14", "infanrix-hexa"],
      ["2005-06-01", "repevax"],
    ]);
    await open("polio");
    expect(
      screen.getByText(
        "Zwischen der zweiten und der dritten Impfung lagen weniger als 6 Monate, deshalb hat erst eine spätere die Grundimmunisierung abgeschlossen. Die einmalige Auffrischung fehlt noch. Sie zählt ab dem 4. Geburtstag und frühestens 2 Jahre nach der Grundimmunisierung.",
      ),
    ).toBeTruthy();
  });

  it("Meningokokken ACWY bis zum 25. Geburtstag, mit dem Hinweis auf die frühere Dosis", async () => {
    await adult("2006-05-10", [["2010-06-01", "nimenrix"]]);
    await open("meningococcal_acwy");
    expect(
      screen.getByText(
        "Die STIKO empfiehlt die Impfung allen im Alter von 12 bis 14 Jahren. Wer sie verpasst hat, holt sie bis zum 25. Geburtstag nach.",
      ),
    ).toBeTruthy();
    expect(
      screen.getByText(
        "Eine Meningokokken-Impfung vor dem 12. Geburtstag ersetzt diese nicht.",
      ),
    ).toBeTruthy();
  });
});
