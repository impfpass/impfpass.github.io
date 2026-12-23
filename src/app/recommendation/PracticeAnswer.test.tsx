import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Router } from "wouter";
import { useHashLocation } from "wouter/use-hash-location";
import { AppDataProvider } from "@/app/data/AppData";
import { DEFAULT_ANSWERS, type Vaccination } from "@/core/model";
import { openRepository } from "@/core/storage/repository";
import { ASKING_PER_DOSE } from "@/test/askingPerDose";
import { renderWithData, seedChild } from "@/test/helpers";
import type { shot } from "@/test/rules";
import { RecommendationDetail } from "./RecommendationDetail";

const COMPLETE = "Keine weitere Dosis nötig";
const ANOTHER = "Noch eine Dosis nötig";
const OPEN = "Noch offen";
const HEXA = "infanrix-hexa";
/** Die 3. Dosis kam zu bald nach der 2. */
const UNCLEAR: Parameters<typeof shot>[] = [
  ["2027-03-14", HEXA],
  ["2027-05-14", HEXA],
  ["2027-07-14", HEXA],
];

async function show(
  id: string,
  today: string,
  shots = UNCLEAR,
  details: Record<string, Partial<Vaccination>> = {},
) {
  await seedChild({ shots, details });
  return renderWithData(<RecommendationDetail id={id} />, "/", { today });
}
const heading = (practice = "Kinderarztpraxis") =>
  screen.queryByRole("heading", {
    name: `Antwort der ${practice} zu dieser Dosis`,
  });
const pressed = (name = /^Antwort de/) =>
  within(screen.getByRole("group", { name }))
    .getAllByRole("button")
    .filter((b) => b.getAttribute("aria-pressed") === "true")
    .map((b) => b.textContent);
const press = (name: string) =>
  userEvent.click(screen.getByRole("button", { name }));

it("Antwort der Praxis: zeigt die gewählte Antwort, „Noch offen“ nimmt sie zurück", async () => {
  const { data } = await show("polio", "2027-08-20");
  const status = () =>
    data().recommendations.find((r) => r.id === "polio")!.status;
  const stored = () => data().vaccinations.find((v) => v.id === "v3")!.practice;
  expect(heading()).toBeTruthy();
  expect(pressed()).toEqual([OPEN]);
  // Zu welcher Dosis die Frage gehört.
  expect(
    screen.getByRole("group", {
      name: "Antwort der Kinderarztpraxis zu dieser Dosis Infanrix hexa, 14.07.2027",
    }),
  ).toBeTruthy();

  await press(COMPLETE);
  await waitFor(() => expect(pressed()).toEqual([COMPLETE]));
  expect(stored()).toEqual({ polio: "complete" });
  expect(status()).toBe("protected");

  await press(ANOTHER);
  await waitFor(() => expect(pressed()).toEqual([ANOTHER]));
  expect(stored()).toEqual({ polio: "another" });
  expect(status()).toBe("future");

  await press(OPEN);
  await waitFor(() => expect(pressed()).toEqual([OPEN]));
  expect(stored()).toEqual({});
  expect(status()).toBe("discuss");
});

it("fragt die Seite gleich nach einer anderen Dosis, beantwortet ein Doppeltipp sie nicht mit", async () => {
  let clock = 5000;
  const now = vi.spyOn(performance, "now").mockImplementation(() => clock);
  await seedChild({ shots: UNCLEAR });
  const { data } = await renderWithData(<RecommendationDetail id="td" />, "/", {
    today: "2032-02-01",
    rulebook: ASKING_PER_DOSE,
  });
  const answered = () =>
    data().vaccinations.flatMap((v) => (v.practice?.td ? [v.id] : []));
  const dose = () =>
    screen.getByRole("group", { name: /^Antwort de/ }).previousElementSibling
      ?.textContent;
  expect(dose()).toBe("Infanrix hexa, 14.07.2027");
  await press(COMPLETE);
  await waitFor(() => expect(dose()).toBe("Infanrix hexa, 14.05.2027"));
  expect(answered()).toEqual(["v3"]);

  clock += 599;
  await press(COMPLETE);
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 50)));
  expect(answered()).toEqual(["v3"]);
  expect(document.activeElement?.textContent).toBe(COMPLETE);

  clock += 1;
  await press(COMPLETE);
  await waitFor(() => expect(answered()).toEqual(["v2", "v3"]));
  now.mockRestore();
});

it("eine gehaltene Eingabetaste antwortet nur einmal", async () => {
  await show("polio", "2027-08-20");
  const button = screen.getByRole("button", { name: COMPLETE });
  // Der Browser löst den Knopf mit jeder Wiederholung neu aus, jsdom nicht.
  const allowed = (init: KeyboardEventInit) => fireEvent.keyDown(button, init);
  expect(allowed({ key: "Enter" })).toBe(true);
  expect(allowed({ key: "Enter", repeat: true })).toBe(false);
  expect(allowed({ key: "Tab", repeat: true })).toBe(true);
});

it("der Fokus bleibt auf dem Knopf, den man antippt", async () => {
  await show("polio", "2027-08-20");
  await press(ANOTHER);
  await waitFor(() => expect(pressed()).toEqual([ANOTHER]));
  expect(document.activeElement?.textContent).toBe(ANOTHER);
});

it("gehört zur jüngsten Dosis mit einer Antwort, auch wenn danach noch eine kam", async () => {
  const { data } = await show(
    "polio",
    "2028-03-01",
    [...UNCLEAR, ["2028-02-14", HEXA]],
    {
      v2: { practice: { polio: "another" } },
      v3: { practice: { polio: "another", td: "complete" } },
    },
  );
  expect(pressed(/Infanrix hexa, 14\.07\.2027$/)).toEqual([ANOTHER]);
  await press(OPEN);
  await waitFor(() =>
    expect(data().vaccinations.find((v) => v.id === "v3")!.practice).toEqual({
      td: "complete",
    }),
  );
  expect(data().vaccinations.find((v) => v.id === "v2")!.practice).toEqual({
    polio: "another",
  });
});

it("ohne Antwort und ohne unklaren Fall fehlt der Abschnitt, auch wenn eine andere Empfehlung eine Antwort hat", async () => {
  await show("polio", "2027-06-20", UNCLEAR.slice(0, 2), {
    v2: { practice: { td: "complete" } },
  });
  expect(heading()).toBeNull();
});

it("ausgeblendet fragt die Seite nicht, zeigt aber eine gespeicherte Antwort", async () => {
  const decisions = [
    { recommendationId: "polio", kind: "declined" as const },
    { recommendationId: "td", kind: "declined" as const },
  ];
  await seedChild({
    shots: UNCLEAR,
    details: { v3: { practice: { td: "another" } } },
    decisions,
  });
  const first = await renderWithData(<RecommendationDetail id="polio" />, "/", {
    today: "2027-08-20",
  });
  expect(heading()).toBeNull();
  first.unmount();
  await renderWithData(<RecommendationDetail id="td" />, "/", {
    today: "2027-08-20",
  });
  expect(pressed()).toEqual([ANOTHER]);
});

it("mit 18 lässt sich eine gespeicherte Antwort ändern, und bis man die Seite verlässt, auch wieder eintragen", async () => {
  const { data } = await show("polio", "2045-02-01", UNCLEAR, {
    v3: { practice: { polio: "another" } },
  });
  expect(heading("Kinderarztpraxis")).toBeNull();
  expect(
    screen.getByRole("heading", {
      name: "Antwort deiner Ärztin oder deines Arztes zu dieser Dosis",
    }),
  ).toBeTruthy();
  expect(pressed()).toEqual([ANOTHER]);
  await press(OPEN);
  await waitFor(() => expect(pressed()).toEqual([OPEN]));
  expect(data().vaccinations.find((v) => v.id === "v3")!.practice).toEqual({});
  await press(ANOTHER);
  await waitFor(() => expect(pressed()).toEqual([ANOTHER]));
});

describe("daneben die Antwort zur Empfehlung, bei einer chronischen Erkrankung", () => {
  const ILL = { ...DEFAULT_ANSWERS, chronicIllness: true };
  const answers = () =>
    screen
      .getAllByRole("heading", { name: /^Antwort/ })
      .map((h) => h.textContent);

  it("kommt nach der Antwort zur Dosis dazu, darunter; der Fokus bleibt auf dem angetippten Knopf", async () => {
    await seedChild({ person: { answers: ILL }, shots: UNCLEAR });
    await renderWithData(<RecommendationDetail id="hepatitis_b" />, "/", {
      today: "2027-08-20",
    });
    expect(answers()).toEqual(["Antwort der Kinderarztpraxis zu dieser Dosis"]);
    await press(COMPLETE);
    await waitFor(() =>
      expect(answers()).toEqual([
        "Antwort der Kinderarztpraxis zu dieser Dosis",
        "Antwort der Kinderarztpraxis",
      ]),
    );
    expect(pressed(/zu dieser Dosis/)).toEqual([COMPLETE]);
    expect(pressed(/^Antwort der Kinderarztpraxis$/)).toEqual([OPEN]);
    expect(document.activeElement?.textContent).toBe(COMPLETE);
  });

  it("mit 18 ebenso", async () => {
    await seedChild({
      person: { answers: ILL },
      shots: UNCLEAR,
      details: { v3: { practice: { hepatitis_b: "complete" } } },
    });
    await renderWithData(<RecommendationDetail id="hepatitis_b" />, "/", {
      today: "2045-02-01",
    });
    expect(answers()).toEqual([
      "Antwort deiner Ärztin oder deines Arztes zu dieser Dosis",
      "Antwort deiner Ärztin oder deines Arztes",
    ]);
  });
});

it("Erwachsene ohne Antwort sehen den Abschnitt nicht", async () => {
  await show("polio", "2045-02-01");
  expect(screen.queryByRole("heading", { name: /^Antwort/ })).toBeNull();
});

it("scheitert das Speichern, steht ein Fehler da und die Antwort bleibt offen", async () => {
  await seedChild({ shots: UNCLEAR });
  render(
    <AppDataProvider
      today="2027-08-20"
      open={async (events) => ({
        ...(await openRepository(events)),
        updateVaccinations: () => Promise.reject(new Error("kaputt")),
      })}
    >
      <Router hook={useHashLocation}>
        <RecommendationDetail id="polio" />
      </Router>
    </AppDataProvider>,
  );
  await userEvent.click(await screen.findByRole("button", { name: COMPLETE }));
  expect((await screen.findByRole("alert")).textContent).toBe(
    "Speichern hat nicht geklappt. Bitte versuche es noch einmal.",
  );
  expect(pressed()).toEqual([OPEN]);
});
