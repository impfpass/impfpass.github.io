import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Router } from "wouter";
import { useHashLocation } from "wouter/use-hash-location";
import { AppDataProvider } from "@/app/data/AppData";
import { DEFAULT_ANSWERS } from "@/core/model";
import { RULEBOOK } from "@/core/rules/rulebook";
import { openRepository } from "@/core/storage/repository";
import { seed, testPerson, testVaccination } from "@/test/helpers";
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
        saveDecision: fail,
        addVaccinations: fail,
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
});

it("FSME-Karte ab dem 1. Geburtstag zeigt einen Fehler, wenn „Nein“ nicht gespeichert wird", async () => {
  await seed({ persons: [testPerson({ birthDate: "2025-01-14" })] });
  await renderFailing();
  await userEvent.click(await screen.findByRole("button", { name: "Nein" }));
  expect((await screen.findByRole("alert")).textContent).toBe(ALERT);
  expect(screen.getByRole("button", { name: "Nein" })).toBeTruthy();
});
