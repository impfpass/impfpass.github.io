import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  DEFAULT_SETTINGS,
  type GtdConnection,
  type Settings,
} from "@/core/model";
import { seed } from "@/test/helpers";
import vector from "@/test/letter-vector.json";
import { App } from "./App";

// Was die eigene Fassung darüber sagt, wo die Angaben bleiben. Mit einer
// Verbindung gehen Name und Grund mit den Erinnerungen ans GTD.

const SENT =
  "An dein GTD gehen nur die Erinnerungen, verschlüsselt, mit Name und Grund.";
const connection: GtdConnection = {
  url: "https://gtd.example/api/impfpass",
  token: "Zugang-nur-im-Test",
  key: vector.recipient.publicKey,
  connectedAt: "2026-11-27T10:00:00.000Z",
  // Widerrufen, damit der Test nichts verschickt.
  revoked: true,
};
const GTD: Settings = { ...DEFAULT_SETTINGS, reminderTarget: "gtd" };

async function show(hash: string, heading: string) {
  window.location.hash = hash;
  render(<App tourOnStart={false} />);
  await screen.findByRole("heading", { level: 1, name: heading });
}

async function intros() {
  const user = userEvent.setup();
  await show("#/profile/neu", "Profil hinzufügen");
  const add = screen.getByText(/^Trag Name und Geburtsdatum/).textContent;
  await user.type(screen.getByLabelText("Name"), "Ben");
  await user.type(screen.getByLabelText("Geburtsdatum"), "1970-02-01");
  await user.click(screen.getByRole("button", { name: "Weiter" }));
  const answers = screen.getByText(/^Manche Impfungen/).textContent;
  cleanup();
  await show("#/einstellungen", "Einstellungen");
  const settings = screen.getByText(/^Manche Impfungen/).textContent;
  cleanup();
  return { add, answers, settings };
}

it("mit einer Verbindung sagen die Einleitungen, was ans GTD geht", async () => {
  await seed({ settings: GTD, gtdConnection: connection });

  expect(await intros()).toEqual({
    add: `Trag Name und Geburtsdatum der Person ein. Die Angaben liegen auf diesem Gerät. ${SENT}`,
    answers: `Manche Impfungen empfiehlt die STIKO nur bestimmten Menschen. Diese Angaben liegen auf diesem Gerät, du kannst sie später in den Einstellungen ändern. ${SENT}`,
    settings: `Manche Impfungen empfiehlt die STIKO nur bestimmten Menschen. Diese Angaben liegen auf diesem Gerät. ${SENT}`,
  });
});

it("auch die Einrichtung sagt es, solange die Verbindung besteht", async () => {
  await seed({ persons: [], settings: GTD, gtdConnection: connection });
  await show("#/", "Willkommen");
  expect(
    screen.getByText(
      `Trag deinen Namen und dein Geburtsdatum ein. Die Angaben liegen auf diesem Gerät. ${SENT} Richtest du ImpfPass für dein Kind ein, trag Name und Geburtsdatum des Kindes ein.`,
    ),
  ).toBeTruthy();
});

it.each([
  ["ohne Verbindung", { settings: GTD }],
  [
    "mit einer Verbindung, die ruht, weil Erinnerungen in den Kalender gehen",
    {
      settings: { ...GTD, reminderTarget: "calendar" as const },
      gtdConnection: connection,
    },
  ],
])("%s bleiben die Angaben auf dem Gerät", async (_name, stored) => {
  await seed(stored);

  expect(await intros()).toEqual({
    add: "Trag Name und Geburtsdatum der Person ein. Die Angaben bleiben auf diesem Gerät.",
    answers:
      "Manche Impfungen empfiehlt die STIKO nur bestimmten Menschen. Diese Angaben bleiben auf diesem Gerät, du kannst sie später in den Einstellungen ändern.",
    settings:
      "Manche Impfungen empfiehlt die STIKO nur bestimmten Menschen. Diese Angaben bleiben auf diesem Gerät.",
  });
});

it("die Tour nennt in der eigenen Fassung die Verbindung mit dem GTD", async () => {
  render(<App />);
  const card = await screen.findByRole("dialog", {
    name: "Dein Impfpass auf dem Handy",
  });
  expect(card.textContent).toContain(
    "Deine Daten liegen auf diesem Gerät. Verbindest du dein GTD, gehen Erinnerungen verschlüsselt dorthin.",
  );
  expect(card.textContent).not.toContain("keinen Server");
});
