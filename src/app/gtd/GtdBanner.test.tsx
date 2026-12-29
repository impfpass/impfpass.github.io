import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import {
  DEFAULT_SETTINGS,
  type GtdConnection,
  type Settings,
} from "@/core/model";
import { renderWithData, seed } from "@/test/helpers";
import vector from "@/test/letter-vector.json";
import { GtdBanner } from "./GtdBanner";
import { GtdLinkProvider } from "./GtdLink";

const connection: GtdConnection = {
  url: "https://gtd.example/api/impfpass",
  token: "Zugang-nur-im-Test",
  key: vector.recipient.publicKey,
  connectedAt: "2026-11-27T10:00:00.000Z",
  revoked: false,
};
const GTD: Settings = { ...DEFAULT_SETTINGS, reminderTarget: "gtd" };
const REVOKED =
  "Der Verbindungscode gilt nicht mehr. Hol in der GTD-App einen neuen und verbinde neu.";

function server(...answers: (number | "offline" | Promise<number>)[]) {
  let calls = 0;
  const stub = vi.fn<typeof fetch>(async () => {
    const answer = answers[Math.min(calls++, answers.length - 1)];
    if (answer === "offline") throw new TypeError("kein Netz");
    return new Response(null, { status: await answer });
  });
  vi.stubGlobal("fetch", stub);
  return stub;
}

function deferred() {
  let resolve!: (status: number) => void;
  const promise = new Promise<number>((r) => (resolve = r));
  return { promise, resolve };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

async function open() {
  const user = userEvent.setup();
  const result = await renderWithData(
    <GtdLinkProvider>
      <h1>Übersicht</h1>
      <GtdBanner />
    </GtdLinkProvider>,
    "/",
    { today: "2026-11-28" },
  );
  const n = result.data().gtd.changes.upserts.length;
  return { ...result, user, pending: `${n} Erinnerungen noch nicht im GTD` };
}

const settle = async () => {
  for (let i = 0; i < 10; i++) {
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 10)));
  }
};

it("der Hinweis erscheint bei einer Verbindung erst nach einem gescheiterten Versuch", async () => {
  await seed({ settings: GTD, gtdConnection: connection });
  const first = deferred();
  const again = deferred();
  const fetch = server(first.promise, again.promise, 201);
  const { user, pending, container } = await open();
  await settle();
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(container.querySelector("section")).toBeNull();

  await act(async () => first.resolve(500));

  expect((await screen.findByRole("alert")).textContent).toBe(
    "In deiner GTD-App ist etwas schiefgegangen.",
  );
  expect(screen.getByText(pending)).toBeTruthy();
  expect(screen.queryByRole("link")).toBeNull();

  const retry = screen.getByRole("button", { name: "Noch einmal versuchen" });
  await user.click(retry);
  expect(screen.getByRole("status").textContent).toBe("Schicke Erinnerungen…");
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getByRole("button", { name: "Noch einmal versuchen" })).toBe(
    retry,
  );
  expect(retry.getAttribute("aria-disabled")).toBe("true");
  expect(document.activeElement).toBe(retry);
  await user.click(retry);

  // Scheitert auch dieser Versuch, hat der zweite Klick keinen dritten bestellt.
  await act(async () => again.resolve(500));
  await screen.findByRole("alert");
  await settle();
  expect(fetch).toHaveBeenCalledTimes(2);

  await user.click(retry);

  await waitFor(() => expect(container.querySelector("section")).toBeNull());
  await settle();
  expect(fetch).toHaveBeenCalledTimes(3);
  // Der Hinweis ist weg, der Fokus geht an die Überschrift der Seite.
  expect(document.activeElement).toBe(
    screen.getByRole("heading", { level: 1 }),
  );
});

it("zählt nach einem gescheiterten „Alles noch einmal schicken“ die Rückzüge für sich", async () => {
  await seed({
    settings: GTD,
    gtdConnection: connection,
    gtdSent: [1, 2, 3].map((n) => ({
      ref: `ip-${String(n).padStart(16, "0")}`,
      state: "withdrawn",
    })),
  });
  server(201, 500);
  const { data } = await open();
  await waitFor(() => expect(data().gtd.changes.upserts).toEqual([]));
  const n = data().gtd.reminders.length;

  await act(() => data().actions.markUnconfirmed(data().gtd.allRefs));

  await screen.findByRole("alert");
  expect(screen.getByText(`${n} Erinnerungen noch nicht im GTD`)).toBeTruthy();
  expect(
    screen.getByText(
      "3 Erinnerungen entfallen und werden im GTD zurückgezogen.",
    ),
  ).toBeTruthy();
});

it("nach 401 sagt der Hinweis, dass neu verbunden werden muss, und führt in die Einstellungen", async () => {
  await seed({ settings: GTD, gtdConnection: connection });
  server("offline", 401);
  const { user, pending } = await open();
  await screen.findByText("Dein GTD war nicht erreichbar.");

  await user.click(
    screen.getByRole("button", { name: "Noch einmal versuchen" }),
  );

  await waitFor(() =>
    expect(screen.getByRole("alert").textContent).toBe(REVOKED),
  );
  expect(screen.getByText(pending)).toBeTruthy();
  expect(screen.queryByRole("button")).toBeNull();
  expect(
    screen
      .getByRole("link", { name: "Zu den Einstellungen" })
      .getAttribute("href"),
  ).toBe("#/einstellungen");
  expect(document.activeElement).toBe(
    screen.getByRole("heading", { level: 1 }),
  );
});

it.each([
  ["ohne Adresse nichts", GTD, false],
  [
    "mit Adresse Zahl und Weg zur Übergabe",
    { ...GTD, gtdUrl: "https://gtd.example/impfpass" },
    true,
  ],
])("ohne Verbindung bleibt der Hinweis, wie er war: %s", async (_n, s, on) => {
  await seed({ settings: s });
  const fetch = server(201);
  const { pending } = await open();
  await settle();
  expect(screen.queryByText(pending) !== null).toBe(on);
  expect(
    screen.queryByRole("link", { name: "Ins GTD übernehmen" }) !== null,
  ).toBe(on);
  expect(screen.queryByRole("button")).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
});

// Ein angetippter Knopf bekommt in Safari auf dem iPhone den Fokus nicht.
it.each([
  ["ohne Fokus", false],
  ["mit dem Fokus auf dem Element darüber", true],
])(
  "Safari, der Knopf geht %s: Der Fokus geht an die Überschrift",
  async (_n, above) => {
    await seed({ settings: GTD, gtdConnection: connection });
    server(500, 201);
    const { container } = await open();
    await screen.findByRole("alert");
    if (above) {
      container.tabIndex = -1;
      act(() => container.focus());
    }

    act(() =>
      screen.getByRole("button", { name: "Noch einmal versuchen" }).click(),
    );

    await waitFor(() => expect(container.querySelector("section")).toBeNull());
    expect(document.activeElement).toBe(
      screen.getByRole("heading", { level: 1 }),
    );
  },
);

it("geht der ganze Hinweis, etwa weil ein anderer Tab trennt, geht der Fokus an die Überschrift", async () => {
  await seed({ settings: GTD, gtdConnection: connection });
  server(500);
  const { data, container } = await open();
  await screen.findByRole("alert");
  act(() =>
    screen.getByRole("button", { name: "Noch einmal versuchen" }).focus(),
  );
  await settle();

  await act(() => data().actions.disconnectGtd());

  expect(container.querySelector("section")).toBeNull();
  const heading = screen.getByRole("heading", { level: 1 });
  expect(document.activeElement).toBe(heading);
  // Ohne Rahmen, wie jede Überschrift, die den Fokus vom Code bekommt.
  expect(heading.tabIndex).toBe(-1);
  expect(heading.className).toContain("outline-none");
});
