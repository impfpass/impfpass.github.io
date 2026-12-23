import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Router } from "wouter";
import { useHashLocation } from "wouter/use-hash-location";
import { AppDataProvider } from "@/app/data/AppData";
import { DEFAULT_ANSWERS, DEFAULT_SETTINGS, type Person } from "@/core/model";
import { RULEBOOK } from "@/core/rules/rulebook";
import { openRepository } from "@/core/storage/repository";
import {
  renderWithData,
  seed,
  testPerson,
  testVaccination,
} from "@/test/helpers";
import { shot } from "@/test/rules";
import { OverviewScreen } from "./OverviewScreen";

const ALERT = "Speichern hat nicht geklappt. Bitte versuche es noch einmal.";

/** Rendert die Übersicht mit einem Speicher, dessen Schreibzugriffe scheitern. */
async function renderFailing(today = "2026-11-27") {
  window.location.hash = "/";
  const fail = () => Promise.reject(new Error("kaputt"));
  render(
    <AppDataProvider
      today={today}
      open={async (events) => ({
        ...(await openRepository(events)),
        saveDecisions: fail,
        updateVaccinations: fail,
        savePerson: fail,
        saveRuleState: fail,
      })}
    >
      <Router hook={useHashLocation}>
        <OverviewScreen />
      </Router>
    </AppDataProvider>,
  );
  await screen.findByRole("heading", { name: "Übersicht" });
}

it("Karte „Mit dem Arzt besprechen“ zeigt einen Fehler, wenn Speichern scheitert", async () => {
  await seed({
    persons: [
      testPerson({
        birthDate: "1976-05-10",
        answers: { ...DEFAULT_ANSWERS, chronicIllness: true },
      }),
    ],
  });
  await renderFailing();
  await userEvent.click(
    (
      await screen.findAllByRole("button", { name: "Arzt empfiehlt sie mir" })
    )[0],
  );
  expect((await screen.findByRole("alert")).textContent).toBe(ALERT);
});

it("FSME-Nachfrage zeigt einen Fehler, wenn Speichern scheitert", async () => {
  await seed({
    persons: [testPerson({ birthDate: "1960-05-10" })],
    vaccinations: [
      testVaccination({
        id: "f",
        date: "2020-01-01",
        productId: null,
        label: "FSME",
        diseases: ["tbe"],
      }),
    ],
  });
  await renderFailing();
  await userEvent.click(await screen.findByRole("button", { name: "Nein" }));
  expect((await screen.findByRole("alert")).textContent).toBe(ALERT);
  await userEvent.click(screen.getByRole("button", { name: "Ja, erinnern" }));
  await waitFor(() =>
    expect(screen.getByRole("alert").textContent).toBe(ALERT),
  );
});

it("Hinweise zeigen einen Fehler, wenn „Verstanden“ nicht gespeichert wird", async () => {
  await seed({
    persons: [testPerson({ birthDate: "1960-05-10" })],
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
        ],
      },
    ],
  });
  await renderFailing();
  await userEvent.click(
    await screen.findByRole("button", { name: "Verstanden" }),
  );
  expect((await screen.findByRole("alert")).textContent).toBe(ALERT);
});

it("Karte zu einem unklaren Fall zeigt einen Fehler, wenn Speichern scheitert, und bleibt stehen", async () => {
  await seed({
    persons: [testPerson({ birthDate: "2027-01-14" })],
    vaccinations: ["2027-03-14", "2027-05-14", "2027-07-14"].map((date) => ({
      ...shot(date, "infanrix-hexa"),
      id: date,
    })),
  });
  await renderFailing("2027-08-20");
  await userEvent.click(
    await screen.findByRole("button", { name: "Keine weitere Dosis nötig" }),
  );
  expect((await screen.findByRole("alert")).textContent).toBe(ALERT);
  expect(screen.getByRole("link", { name: /Sechsfach-Impfung/ })).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "Keine weitere Dosis nötig" }),
  ).toBeTruthy();
  expect(screen.queryByRole("status")).toBeNull();
  // Unter den Knöpfen: Sonst schöbe sie den anderen unter den Finger.
  expect(
    screen
      .getByRole("group", { name: "Sechsfach-Impfung" })
      .compareDocumentPosition(screen.getByRole("alert")),
  ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
});

it("FSME-Karte ab dem 1. Geburtstag zeigt einen Fehler, wenn „Nein“ nicht gespeichert wird", async () => {
  await seed({ persons: [testPerson({ birthDate: "2025-01-14" })] });
  await renderFailing();
  await userEvent.click(await screen.findByRole("button", { name: "Nein" }));
  expect((await screen.findByRole("alert")).textContent).toBe(ALERT);
  expect(screen.getByRole("button", { name: "Nein" })).toBeTruthy();
});

describe("Wechsel des Profils", () => {
  const kids = (over: Partial<Person>) =>
    ["p1", "p2"].map((id) =>
      testPerson({ id, name: id, birthDate: "2027-01-14", ...over }),
    );
  /** Übersicht des ersten von zwei gleichen Kindern, Speichern scheitert. */
  async function showFirst(
    today: string,
    shots: [string, string][],
    over: Partial<Person> = {},
  ) {
    const persons = kids(over);
    await seed({
      persons,
      vaccinations: persons.flatMap(({ id: personId }) =>
        shots.map(([date, product]) => ({
          ...shot(date, product),
          id: `${personId}-${date}`,
          personId,
        })),
      ),
      settings: { ...DEFAULT_SETTINGS, activePersonId: "p1" },
    });
    const fail = () => Promise.reject(new Error("kaputt"));
    const { data } = await renderWithData(<OverviewScreen />, "/", {
      today,
      open: async () => ({
        ...(await openRepository()),
        saveDecisions: fail,
        updateVaccinations: fail,
        savePerson: fail,
      }),
    });
    return async () => {
      await act(() => data().actions.selectPerson("p2"));
      expect(data().person?.id).toBe("p2");
    };
  }

  it.each<[string, string, [string, string][], string, Partial<Person>]>([
    [
      "unklarer Fall",
      "2027-08-20",
      [
        ["2027-03-14", "infanrix-hexa"],
        ["2027-05-14", "infanrix-hexa"],
        ["2027-07-14", "infanrix-hexa"],
      ],
      "Keine weitere Dosis nötig",
      {},
    ],
    [
      "Karte zum Besprechen",
      "2030-01-14",
      [],
      "Praxis empfiehlt sie",
      { answers: { ...DEFAULT_ANSWERS, chronicIllness: true, fsme: "no" } },
    ],
    ["FSME-Karte", "2028-01-14", [], "Nein", {}],
  ])(
    "die Fehlermeldung bleibt beim ersten Kind: %s",
    async (_, today, shots, button, over) => {
      const switchChild = await showFirst(today, shots, over);
      await userEvent.click(screen.getAllByRole("button", { name: button })[0]);
      expect((await screen.findByRole("alert")).textContent).toBe(ALERT);
      await switchChild();
      expect(screen.getAllByRole("button", { name: button })[0]).toBeTruthy();
      expect(screen.queryByRole("alert")).toBeNull();
    },
  );

  it("„Nicht mehr vorgesehen“ ist beim zweiten Kind wieder zugeklappt", async () => {
    const switchChild = await showFirst("2027-10-01", []);
    const summary = () => screen.getByText(/^Nicht mehr vorgesehen/);
    await userEvent.click(summary());
    expect(summary().closest("details")?.open).toBe(true);
    await switchChild();
    expect(summary().closest("details")?.open).toBe(false);
  });
});
