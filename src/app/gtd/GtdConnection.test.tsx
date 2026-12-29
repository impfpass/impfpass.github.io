import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route } from "wouter";
import { afterEach, describe, expect, it, vi } from "vitest";
import { toBase64Url } from "@/core/formats/base64url";
import { formatLocalDay } from "@/core/dates";
import type { BackupFile } from "@/core/formats/backup";
import {
  DEFAULT_SETTINGS,
  type GtdConnection,
  type GtdSent,
  type Settings,
} from "@/core/model";
import { openRepository } from "@/core/storage/repository";
import { openLetter } from "@/test/gtd";
import { renderWithData, seed } from "@/test/helpers";
import vector from "@/test/letter-vector.json";
import { useAppData } from "../data/AppData";
import { InfoScreen } from "../settings/InfoScreen";
import { GtdLinkProvider } from "./GtdLink";
import { GtdSettingsSection } from "./GtdSettingsSection";

const TODAY = "2026-11-28";
const URL_ = "https://gtd.example/api/impfpass";
const GTD: Settings = { ...DEFAULT_SETTINGS, reminderTarget: "gtd" };
const TOKEN = "a".repeat(43);
const NEW_TOKEN = "b".repeat(43);
const connection: GtdConnection = {
  url: URL_,
  token: TOKEN,
  key: vector.recipient.publicKey,
  connectedAt: "2026-11-27T10:00:00.000Z",
  revoked: false,
};
const SINCE = formatLocalDay(connection.connectedAt);
const CHECKING = "Prüfe die Verbindung mit gtd.example…";

const code = (parts: object = {}, version = 1) =>
  `IMPFPASS-VERBINDUNG:${version}:` +
  toBase64Url(
    new TextEncoder().encode(
      JSON.stringify({
        url: URL_,
        token: NEW_TOKEN,
        key: vector.recipient.publicKey,
        ...parts,
      }),
    ),
  );

type Answer = number | "offline" | Promise<number>;

/** Geschickte Kennungen ohne Erinnerung, deren Rückzug nicht bestätigt ist. */
const gone = (n: number) =>
  Array.from({ length: n }, (_, i): GtdSent => ({
    ref: `ip-${String(i).padStart(16, "0")}`,
    state: "unconfirmed",
  }));

/** Antworten je Methode der Reihe nach; die letzte gilt für alle weiteren. */
function server({
  get = [204],
  post = [201],
}: { get?: Answer[]; post?: Answer[] } = {}) {
  const calls: { method: string; token: string; body?: string }[] = [];
  const used = { GET: 0, POST: 0 };
  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>(async (_url, init) => {
      const method = init!.method as "GET" | "POST";
      const answers = method === "GET" ? get : post;
      const answer = answers[Math.min(used[method]++, answers.length - 1)];
      const headers = init!.headers as Record<string, string>;
      calls.push({
        method,
        token: headers.Authorization.replace("Bearer ", ""),
        body: init!.body as string | undefined,
      });
      if (answer === "offline") throw new TypeError("kein Netz");
      return new Response(null, { status: await answer });
    }),
  );
  const posts = () => calls.filter((c) => c.method === "POST");
  return {
    calls,
    posts,
    items: async (n: number) => {
      const { letter } = JSON.parse(posts()[n].body!) as { letter: string };
      return (await openLetter(letter, vector.recipient.privateJwk)).items;
    },
  };
}

function deferred() {
  let resolve!: (status: number) => void;
  const promise = new Promise<number>((r) => (resolve = r));
  return { promise, resolve };
}

afterEach(() => {
  Reflect.deleteProperty(navigator, "locks");
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Wie in den Einstellungen: `resetKey` zählt die Wiederherstellungen. */
function Section() {
  const { restoreCount } = useAppData();
  return <GtdSettingsSection ready resetKey={restoreCount} />;
}

async function open() {
  const user = userEvent.setup();
  const result = await renderWithData(
    <GtdLinkProvider>
      <Route path="/einstellungen">
        <Section />
      </Route>
    </GtdLinkProvider>,
    "/einstellungen",
    { today: TODAY },
  );
  return { ...result, user };
}

/** Lässt alles auslaufen, was noch unterwegs ist: auch Unerwünschtes. */
async function settle() {
  for (let i = 0; i < 10; i++) {
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 10)));
  }
}

const field = () =>
  screen.getByRole("textbox", {
    name: "Verbindungscode",
  }) as HTMLTextAreaElement;
const button = (name: string) => screen.getByRole("button", { name });
const noButton = (name: string) => screen.queryByRole("button", { name });
const heading = () =>
  screen.getByRole("heading", { name: "Mit dem GTD verbinden" });
const stored = async () => (await openRepository()).getGtdConnection();
/** Die Verbindung steht, und nichts ist offen. */
const nothingToSend = () =>
  screen.findByText(/^Gerade ist nichts zu schicken\./);

async function enter(
  user: ReturnType<typeof userEvent.setup>,
  text: string,
): Promise<void> {
  await user.clear(field());
  if (text) {
    await user.click(field());
    await user.paste(text);
  }
  await user.click(button("Verbinden"));
}

describe("Verbinden", () => {
  it("prüft den Code und verbindet", async () => {
    await seed({ settings: GTD });
    const check = deferred();
    const gtd = server({ get: [check.promise] });
    const { user, data } = await open();
    expect(
      screen.getByText(
        "Den Code bekommst du in deiner GTD-App auf der Seite „ImpfPass-Übergabe“ unter „Automatisch verbinden“. Danach schickt ImpfPass Erinnerungen von selbst, solange es offen ist.",
      ),
    ).toBeTruthy();
    for (const [attribute, value] of [
      ["autocapitalize", "none"],
      ["autocorrect", "off"],
      ["spellcheck", "false"],
    ]) {
      expect(field().getAttribute(attribute)).toBe(value);
    }

    await enter(user, ` ${code()}\n`);

    expect(screen.getByRole("status").textContent).toBe(CHECKING);
    expect(field().readOnly).toBe(true);
    // Ein zweiter Klick tut nichts.
    await user.click(button("Verbinden"));
    expect(gtd.calls.map((c) => [c.method, c.token])).toEqual([
      ["GET", NEW_TOKEN],
    ]);
    expect(data().gtd.connection).toBeNull();

    await act(async () => check.resolve(204));

    await screen.findByText(
      `Verbunden mit gtd.example seit ${formatLocalDay(new Date().toISOString())}.`,
    );
    expect(field().value).toBe("");
    expect(screen.queryByText(CHECKING)).toBeNull();
    // Erst der Brief: Seine Bestätigung käme sonst beim Lesen dazwischen.
    await nothingToSend();
    expect((await stored())?.token).toBe(NEW_TOKEN);
    expect(gtd.calls.map((c) => c.method)).toEqual(["GET", "POST"]);
  });

  it("nennt den Server aus dem Code, bevor er geantwortet hat, auch neben einer anderen Verbindung", async () => {
    await seed({ settings: GTD, gtdConnection: connection });
    const check = deferred();
    server({ get: [check.promise] });
    const { user } = await open();
    await nothingToSend();

    await enter(user, code({ url: "https://neu.example:8443/api/impfpass" }));

    const line = screen.getByText(/^Prüfe die Verbindung/);
    expect(line.textContent).toBe("Prüfe die Verbindung mit neu.example:8443…");
    expect(line.getAttribute("role")).toBe("status");
    expect(
      screen.getByText(`Verbunden mit gtd.example seit ${SINCE}.`),
    ).toBeTruthy();
    await act(async () => check.resolve(500));
    await screen.findByRole("alert");
    expect(screen.queryByText(/^Prüfe die Verbindung/)).toBeNull();
  });

  it("schickt beim Verbinden nur, was noch offen ist", async () => {
    await seed({ settings: GTD });
    const gtd = server();
    const { user, data } = await open();
    await act(() => data().actions.markHandedOver(data().gtd.changes));

    await enter(user, code());
    await nothingToSend();
    await settle();
    expect(gtd.posts()).toHaveLength(0);

    await user.click(button("Trennen"));
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Trennen",
      }),
    );
    await waitFor(() => expect(data().gtd.connection).toBeNull());
    const { ref } = data().gtd.reminders[0];
    await act(() => data().actions.markUnconfirmed([ref]));

    await enter(user, code());

    await waitFor(() => expect(gtd.posts()).toHaveLength(1));
    expect((await gtd.items(0)).map((i) => i.ref)).toEqual([ref]);
  });

  it.each<[string, string, Answer, string, number]>([
    ["leer", "", 204, "invalid", 0],
    ["Adresse statt Code", "https://gtd.example/impfpass", 204, "invalid", 0],
    ["Übergabe statt Code", "IMPFPASS-GTD:1:abc", 204, "invalid", 0],
    ["neuere Version", code({}, 2), 204, "newer", 0],
    ["401", code(), 401, "revoked", 1],
    ["kein Netz", code(), "offline", "offline", 1],
    ["429", code(), 429, "busy", 1],
    ["400", code(), 400, "refused", 1],
    ["500", code(), 500, "server", 1],
  ])(
    "behält die alte Verbindung, wenn der neue Code nicht geht: %s",
    async (_name, text, answer, problem, requests) => {
      const messages: Record<string, string> = {
        invalid:
          "Das ist kein Verbindungscode. Kopiere ihn in der GTD-App noch einmal ganz.",
        newer:
          "Dieser Code stammt aus einer neueren GTD-App. Lade ImpfPass neu.",
        revoked:
          "Der Verbindungscode gilt nicht mehr. Hol in der GTD-App einen neuen und verbinde neu.",
        offline: "Dein GTD war nicht erreichbar.",
        busy: "Dein GTD nimmt gerade nichts an. Öffne es einmal, damit es die wartenden Erinnerungen übernimmt.",
        refused:
          "Dein GTD hat die Erinnerungen abgelehnt. Lade beide Apps neu.",
        server: "In deiner GTD-App ist etwas schiefgegangen.",
      };
      await seed({ settings: GTD, gtdConnection: connection });
      const gtd = server({ get: [answer] });
      const { user, data, container } = await open();
      await nothingToSend();

      await enter(user, text);

      const alert = await screen.findByRole("alert");
      expect(alert.textContent).toBe(messages[problem]);
      expect(field().value).toBe(text);
      expect(field().getAttribute("aria-describedby")).toContain(alert.id);
      // Nur ein unbrauchbarer Code macht das Feld falsch.
      expect(field().getAttribute("aria-invalid")).toBe(
        requests === 0 ? "true" : null,
      );
      expect(gtd.calls.filter((c) => c.method === "GET")).toHaveLength(
        requests,
      );
      expect(data().gtd.connection).toEqual(connection);
      expect(await stored()).toEqual(connection);
      expect(
        screen.getByText(`Verbunden mit gtd.example seit ${SINCE}.`),
      ).toBeTruthy();
      // Weder Zugangswort noch Schlüssel stehen auf der Seite.
      const shown = container.cloneNode(true) as HTMLElement;
      shown.querySelector("textarea")!.remove();
      for (const secret of [TOKEN, NEW_TOKEN, connection.key]) {
        expect(shown.innerHTML).not.toContain(secret);
      }
    },
  );

  it("meldet, wenn sich die Verbindung nicht speichern lässt", async () => {
    await seed({ settings: GTD });
    server();
    const { user, data } = await open();
    const put = IDBObjectStore.prototype.put;
    vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(function (
      this: IDBObjectStore,
      value,
      key,
    ) {
      if (this.name === "gtdConnection") {
        throw new DOMException("voll", "QuotaExceededError");
      }
      return put.call(this, value, key);
    });

    await enter(user, code());

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Speichern hat nicht geklappt. Bitte versuche es noch einmal.",
    );
    expect(field().value).toBe(code());
    expect(data().gtd.connection).toBeNull();
  });

  it("verbindet nicht mehr, wenn die Seite während der Prüfung verlassen ist", async () => {
    await seed({ settings: GTD });
    const check = deferred();
    const gtd = server({ get: [check.promise] });
    const { user, data } = await open();
    await enter(user, code());

    await act(async () => {
      window.location.hash = "/anderswo";
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    await waitFor(() => expect(noButton("Verbinden")).toBeNull());
    await act(async () => check.resolve(204));
    await settle();

    expect(data().gtd.connection).toBeNull();
    expect(await stored()).toBeNull();
    expect(gtd.posts()).toHaveLength(0);
  });
});

describe("Zustand der Verbindung", () => {
  it("ohne Verbindung steht nur das Formular da", async () => {
    await seed({ settings: GTD });
    server();
    await open();
    expect(button("Verbinden")).toBeTruthy();
    expect(screen.queryByText(/^Verbunden mit/)).toBeNull();
    expect(noButton("Trennen")).toBeNull();
    expect(noButton("Alles noch einmal schicken")).toBeNull();
    // Die Verbindung steht über der Adresse.
    expect(
      field().compareDocumentPosition(
        screen.getByLabelText("Adresse der Übernahmeseite"),
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("behauptet bei einer zweiten GTD-App nicht, dass sie etwas bekommen hat", async () => {
    // Was die erste bekommen hat, gilt weiter als übergeben.
    await seed({ settings: GTD, gtdConnection: connection });
    const gtd = server();
    const { user, container } = await open();
    const first = await nothingToSend();
    expect(gtd.posts()).toHaveLength(1);

    await enter(user, code({ url: "https://zweites.example/api/impfpass" }));
    await screen.findByText(/^Verbunden mit zweites\.example seit/);
    await settle();

    expect(gtd.posts()).toHaveLength(1);
    expect(screen.getByRole("status").textContent).toBe(
      "Gerade ist nichts zu schicken. Fehlt im GTD etwas? Dann nimm „Alles noch einmal schicken“.",
    );
    expect(button("Alles noch einmal schicken")).toBeTruthy();
    // Sonst sagt ein Screenreader den Satz kein zweites Mal an.
    expect(screen.getByRole("status")).not.toBe(first);
    expect(container.textContent).not.toMatch(
      /hat alle|angekommen|neuesten Stand/,
    );
  });

  it("verweist nicht auf einen Knopf, den es nicht gibt", async () => {
    // Ohne Profil gibt es keine Erinnerung, und geschickt ist auch noch keine.
    await seed({ persons: [], settings: GTD, gtdConnection: connection });
    server();
    await open();
    expect(screen.getByRole("status").textContent).toBe(
      "Gerade ist nichts zu schicken.",
    );
    expect(noButton("Alles noch einmal schicken")).toBeNull();
  });

  it("nennt das Problem, versucht es noch einmal und behält den Fokus", async () => {
    await seed({ settings: GTD, gtdConnection: connection });
    const again = deferred();
    const gtd = server({ post: [500, again.promise, 201] });
    const { user } = await open();
    await screen.findByText("In deiner GTD-App ist etwas schiefgegangen.");

    await user.click(button("Noch einmal versuchen"));

    expect(screen.getByRole("status").textContent).toBe(
      "Schicke Erinnerungen…",
    );
    const retry = button("Noch einmal versuchen");
    expect(retry.getAttribute("aria-disabled")).toBe("true");
    expect(document.activeElement).toBe(retry);
    await user.click(retry);
    await act(async () => again.resolve(500));
    await screen.findByRole("alert");
    await settle();
    expect(gtd.posts()).toHaveLength(2);

    await user.click(button("Noch einmal versuchen"));

    await nothingToSend();
    await settle();
    expect(gtd.posts()).toHaveLength(3);
    expect(noButton("Noch einmal versuchen")).toBeNull();
    expect(document.activeElement).toBe(heading());
  });

  /** Ein anderer Tab hält die Sperre: Es bleibt offen, ohne Problem. */
  function otherTabSends() {
    Object.defineProperty(navigator, "locks", {
      value: {
        request: async (
          _n: string,
          _o: unknown,
          run: (lock: null) => unknown,
        ) => run(null),
      },
      configurable: true,
    });
  }

  it("nennt die Zahl, wenn etwas offen ist und kein Problem vorliegt", async () => {
    otherTabSends();
    await seed({ settings: GTD, gtdConnection: connection });
    server();
    const { data } = await open();
    await settle();
    const n = data().gtd.changes.upserts.length;
    expect(
      screen.getByText(`${n} Erinnerungen noch nicht im GTD`),
    ).toBeTruthy();
    // Der Versuch bleibt ohne Problem: Der Knopf geht kurz weg, der Fokus
    // nicht verloren.
    await userEvent.setup().click(button("Noch einmal versuchen"));
    await settle();
    expect(document.activeElement).toBe(heading());
    expect(button("Noch einmal versuchen")).toBeTruthy();
  });

  it("zählt Rückzüge nicht als Erinnerungen, die im GTD fehlen", async () => {
    otherTabSends();
    await seed({ settings: GTD, gtdConnection: connection, gtdSent: gone(3) });
    server();
    const { data } = await open();
    await settle();
    const n = data().gtd.changes.upserts.length;
    expect(
      screen.getByText(`${n} Erinnerungen noch nicht im GTD`),
    ).toBeTruthy();
    expect(
      screen.getByText(
        "3 Erinnerungen entfallen und werden im GTD zurückgezogen.",
      ),
    ).toBeTruthy();
  });

  it("nennt nur die Rückzüge, wenn sonst nichts offen ist", async () => {
    otherTabSends();
    await seed({
      persons: [],
      settings: GTD,
      gtdConnection: connection,
      gtdSent: gone(1),
    });
    server();
    await open();
    await settle();
    expect(
      screen.getByText("1 Erinnerung entfällt und wird im GTD zurückgezogen."),
    ).toBeTruthy();
    expect(screen.queryByText(/noch nicht im GTD/)).toBeNull();
  });

  it("nach 401: neu verbinden, trennen geht, alles noch einmal nicht", async () => {
    await seed({
      settings: GTD,
      gtdConnection: { ...connection, revoked: true },
    });
    server();
    await open();
    expect(screen.getByRole("alert").textContent).toBe(
      "Der Verbindungscode gilt nicht mehr. Hol in der GTD-App einen neuen und verbinde neu.",
    );
    expect(button("Trennen")).toBeTruthy();
    expect(noButton("Alles noch einmal schicken")).toBeNull();
    expect(noButton("Noch einmal versuchen")).toBeNull();
  });
});

describe("Alles noch einmal schicken und Trennen", () => {
  it("fragt vor Alles noch einmal schicken und schickt dann auch die Rückzüge", async () => {
    const gone = "ip-0000000000000000";
    await seed({
      settings: GTD,
      gtdConnection: connection,
      gtdSent: [{ ref: gone, state: "withdrawn" }],
    });
    const gtd = server();
    const { user, data } = await open();
    await nothingToSend();
    expect(gtd.posts()).toHaveLength(1);

    await user.click(button("Alles noch einmal schicken"));
    const dialog = screen.getByRole("alertdialog", {
      name: "Alles noch einmal schicken",
    });
    expect(dialog.textContent).toContain(
      "ImpfPass schickt alle aktuellen Erinnerungen und alle Rückzüge noch einmal. Aktionen, die du im GTD endgültig gelöscht hast, kommen dadurch wieder.",
    );
    await user.click(within(dialog).getByRole("button", { name: "Abbrechen" }));
    await settle();
    expect(gtd.posts()).toHaveLength(1);
    expect(document.activeElement).toBe(button("Alles noch einmal schicken"));

    await user.click(button("Alles noch einmal schicken"));
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Alles noch einmal schicken",
      }),
    );

    await waitFor(() => expect(gtd.posts()).toHaveLength(2));
    await nothingToSend();
    await settle();
    expect(gtd.posts()).toHaveLength(2);
    const items = await gtd.items(1);
    expect(items.filter((i) => i.op === "cancel").map((i) => i.ref)).toEqual([
      gone,
    ]);
    expect(
      items
        .filter((i) => i.op === "upsert")
        .map((i) => i.ref)
        .sort(),
    ).toEqual(
      data()
        .gtd.reminders.map((r) => r.ref)
        .sort(),
    );
    expect(document.activeElement).toBe(button("Alles noch einmal schicken"));
  });

  it("schickt auch dann alles noch einmal, wenn sich nichts geändert hat", async () => {
    // Nach einem gescheiterten Versuch ist alles schon vorgemerkt.
    await seed({ settings: GTD, gtdConnection: connection });
    const gtd = server({ post: [500, 201] });
    const { user } = await open();
    await screen.findByRole("alert");
    const resend = async () => {
      await user.click(button("Alles noch einmal schicken"));
      await user.click(
        within(screen.getByRole("alertdialog")).getByRole("button", {
          name: "Alles noch einmal schicken",
        }),
      );
    };

    await resend();

    await nothingToSend();
    expect(gtd.posts()).toHaveLength(2);

    // Auch dann, wenn nichts mehr offen ist und derselbe Brief entsteht.
    await resend();
    await waitFor(() => expect(gtd.posts()).toHaveLength(3));
    await nothingToSend();
    expect(await gtd.items(2)).toEqual(await gtd.items(1));
  });

  it("wechselt nach dem Schicken den Text im selben Element, damit er angesagt wird", async () => {
    await seed({ settings: GTD, gtdConnection: connection });
    const answer = deferred();
    server({ post: [201, answer.promise] });
    const { user } = await open();
    await nothingToSend();
    await user.click(button("Alles noch einmal schicken"));
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Alles noch einmal schicken",
      }),
    );
    const status = await screen.findByText("Schicke Erinnerungen…");

    answer.resolve(201);

    expect(await nothingToSend()).toBe(status);
  });

  it("meldet, wenn sich das Vormerken nicht speichern lässt", async () => {
    await seed({ settings: GTD, gtdConnection: connection });
    const gtd = server();
    const { user } = await open();
    await nothingToSend();
    const put = IDBObjectStore.prototype.put;
    vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(function (
      this: IDBObjectStore,
      value,
      key,
    ) {
      if (this.name === "gtdSent") {
        throw new DOMException("voll", "QuotaExceededError");
      }
      return put.call(this, value, key);
    });

    await user.click(button("Alles noch einmal schicken"));
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Alles noch einmal schicken",
      }),
    );

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Speichern hat nicht geklappt. Bitte versuche es noch einmal.",
    );
    expect(gtd.posts()).toHaveLength(1);
  });

  it("trennt nach Rückfrage und schickt danach nichts mehr", async () => {
    await seed({ settings: GTD, gtdConnection: connection });
    const gtd = server();
    const { user, data } = await open();
    await nothingToSend();

    await user.click(button("Trennen"));
    const dialog = screen.getByRole("alertdialog", { name: "Trennen" });
    expect(dialog.textContent).toContain(
      "ImpfPass schickt dann nichts mehr von selbst. Trenne auch in der GTD-App, damit der Code nicht mehr gilt.",
    );
    await user.click(within(dialog).getByRole("button", { name: "Abbrechen" }));
    expect(await stored()).toEqual(connection);

    await user.click(button("Trennen"));
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Trennen",
      }),
    );

    await waitFor(() => expect(noButton("Trennen")).toBeNull());
    expect(await stored()).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(heading()));
    await act(() =>
      data().actions.updatePerson("p1", (p) => ({ ...p, name: "Berta" })),
    );
    await settle();
    expect(gtd.posts()).toHaveLength(1);
  });
});

it("der Datenschutz-Satz nennt die Verbindung", async () => {
  await seed({});
  await renderWithData(<InfoScreen />);
  expect(
    screen.getByText(
      "Deine Daten liegen auf diesem Gerät. ImpfPass schickt nichts ins Internet, solange du es nicht mit deinem GTD verbindest. Danach gehen neue und geänderte Erinnerungen von selbst dorthin, verschlüsselt, sodass nur deine GTD-App sie lesen kann. Alles andere verlässt das Gerät nur, wenn du es selbst auslöst, zum Beispiel beim Speichern einer Sicherung oder einer Kalenderdatei.",
    ),
  ).toBeTruthy();
});

describe("Trennen während einer Prüfung", () => {
  const confirmDisconnect = async (
    user: ReturnType<typeof userEvent.setup>,
  ) => {
    await user.click(button("Trennen"));
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Trennen",
      }),
    );
  };

  async function checking() {
    await seed({ settings: GTD, gtdConnection: connection });
    const check = deferred();
    const gtd = server({ get: [check.promise, 204] });
    const opened = await open();
    await nothingToSend();
    await enter(opened.user, code());
    expect(screen.getByText(CHECKING)).toBeTruthy();
    return { ...opened, gtd, check };
  }

  /** Die Prüfung ist vorbei, der Code steht noch da, und nichts verbindet. */
  async function expectDropped() {
    await settle();
    expect(screen.queryByText(CHECKING)).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(field().value).toBe(code());
    expect(field().readOnly).toBe(false);
    expect(button("Verbinden").getAttribute("aria-disabled")).toBeNull();
  }

  it.each<[string, number]>([
    ["und die Prüfung gelingt", 204],
    ["und die Prüfung scheitert", 500],
  ])("eine Antwort danach %s: nichts ändert sich", async (_n, status) => {
    const { user, data, check, gtd } = await checking();
    await confirmDisconnect(user);
    await waitFor(() => expect(data().gtd.connection).toBeNull());
    await expectDropped();

    await act(async () => check.resolve(status));

    await expectDropped();
    expect(await stored()).toBeNull();
    expect(gtd.posts()).toHaveLength(1);
    // Verbinden geht wieder.
    await user.click(button("Verbinden"));
    await waitFor(async () => expect((await stored())?.token).toBe(NEW_TOKEN));
  });

  it("eine Antwort, während das Trennen gespeichert wird, verbindet nicht", async () => {
    const { user, data, check } = await checking();
    const connect = vi.fn(data().actions.connectGtd);
    data().actions.connectGtd = connect;
    // Das Speichern des Trennens wartet, bis die Antwort da ist.
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    const disconnect = data().actions.disconnectGtd;
    data().actions.disconnectGtd = async () => {
      await held;
      await disconnect();
    };

    await confirmDisconnect(user);
    await act(async () => check.resolve(204));
    await expectDropped();
    expect(connect).not.toHaveBeenCalled();
    expect(await stored()).toEqual(connection);
    await act(async () => release());

    await waitFor(() => expect(data().gtd.connection).toBeNull());
    await expectDropped();
    expect(await stored()).toBeNull();
  });

  it("wartet das Speichern noch, leert die überholte Prüfung das Feld nicht", async () => {
    const { user, data, check } = await checking();
    // Vor beidem wird noch etwas anderes gespeichert.
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    const { connectGtd, disconnectGtd } = data().actions;
    const connected = vi.fn(connectGtd);
    data().actions.connectGtd = async (parts) => {
      await held;
      await connected(parts);
    };
    data().actions.disconnectGtd = async () => {
      await held;
      await disconnectGtd();
    };

    await act(async () => check.resolve(204));
    await confirmDisconnect(user);
    await act(async () => release());

    await waitFor(() => expect(data().gtd.connection).toBeNull());
    expect(connected).toHaveBeenCalledTimes(1);
    await expectDropped();
    expect(await stored()).toBeNull();
  });

  it("trennt ein anderer Tab, verbindet die Prüfung nicht", async () => {
    const { data, check } = await checking();
    await act(() => data().actions.disconnectGtd());
    await expectDropped();

    await act(async () => check.resolve(204));

    await expectDropped();
    expect(await stored()).toBeNull();
  });
});

describe("Safari auf dem iPhone", () => {
  // Ein angetippter Knopf bekommt dort den Fokus nicht.
  it.each([
    ["ohne Fokus", false],
    ["mit dem Fokus auf dem Element darüber", true],
  ])(
    "der Knopf geht %s: Der Fokus geht an die Überschrift",
    async (_n, above) => {
      await seed({ settings: GTD, gtdConnection: connection });
      server({ post: [500, 201] });
      const { container } = await open();
      await screen.findByRole("alert");
      if (above) {
        container.tabIndex = -1;
        act(() => container.focus());
      }

      act(() => button("Noch einmal versuchen").click());

      await nothingToSend();
      expect(document.activeElement).toBe(heading());
    },
  );

  it("wer inzwischen woanders ist, bleibt dort", async () => {
    await seed({ settings: GTD, gtdConnection: connection });
    const again = deferred();
    server({ post: [500, again.promise] });
    await open();
    await screen.findByRole("alert");
    act(() => button("Noch einmal versuchen").click());
    act(() => field().focus());

    await act(async () => again.resolve(201));

    await nothingToSend();
    expect(document.activeElement).toBe(field());
  });
});

describe("Nach Wiederherstellung, neuem Verbinden und Fehlern", () => {
  it.each(["restore", "import"])(
    "%s während der Prüfung: Die Antwort verbindet trotzdem",
    async (kind) => {
      await seed({ settings: GTD });
      const check = deferred();
      server({ get: [check.promise] });
      const { user, data } = await open();
      await enter(user, code());
      const before = data().restoreCount;

      await act(async () => {
        if (kind === "import") {
          await data().actions.importProfiles(() => ({
            persons: [],
            vaccinations: [],
            deleteVaccinationIds: [],
            decisions: [],
          }));
        } else {
          const stored = await data().actions.exportData();
          await data().actions.restore({
            ...stored,
            settings: data().settings,
            createdAt: "2026-11-27T10:00:00.000Z",
          } as BackupFile);
        }
      });
      expect(data().restoreCount).toBeGreaterThan(before);
      expect(screen.getByText(CHECKING)).toBeTruthy();
      expect(field().value).toBe(code());

      await act(async () => check.resolve(204));

      await screen.findByText(/^Verbunden mit/);
      // Auch der Brief soll ankommen, bevor der Test endet.
      await nothingToSend();
      expect((await stored())?.token).toBe(NEW_TOKEN);
    },
  );

  it.each(["Trennen", "Alles noch einmal schicken"])(
    "ein offener Dialog bleibt offen, wenn eine Prüfung gelingt: %s",
    async (name) => {
      await seed({ settings: GTD, gtdConnection: connection });
      const check = deferred();
      const gtd = server({ get: [check.promise] });
      const { user } = await open();
      await nothingToSend();
      await enter(user, code());
      await user.click(button(name));

      await act(async () => check.resolve(204));
      await waitFor(async () =>
        expect((await stored())?.token).toBe(NEW_TOKEN),
      );
      await settle();

      await user.click(
        within(screen.getByRole("alertdialog", { name })).getByRole("button", {
          name,
        }),
      );
      // Das Ja gilt der neuen Verbindung.
      if (name === "Trennen") {
        await waitFor(() => expect(noButton("Trennen")).toBeNull());
        expect(await stored()).toBeNull();
      } else {
        await waitFor(() => expect(gtd.posts()).toHaveLength(2));
        expect(gtd.posts()[1].token).toBe(NEW_TOKEN);
        await nothingToSend();
      }
    },
  );

  it("die Meldung über ein gescheitertes Trennen geht mit der alten Verbindung", async () => {
    await seed({ settings: GTD, gtdConnection: connection });
    server();
    const { user } = await open();
    await nothingToSend();
    const remove = IDBObjectStore.prototype.delete;
    const spy = vi
      .spyOn(IDBObjectStore.prototype, "delete")
      .mockImplementation(function (this: IDBObjectStore, key) {
        if (this.name === "gtdConnection") {
          throw new DOMException("voll", "QuotaExceededError");
        }
        return remove.call(this, key);
      });
    await user.click(button("Trennen"));
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Trennen",
      }),
    );
    await screen.findByText(
      "Speichern hat nicht geklappt. Bitte versuche es noch einmal.",
    );
    spy.mockRestore();

    await enter(user, code());

    await screen.findByText(
      `Verbunden mit gtd.example seit ${formatLocalDay(new Date().toISOString())}.`,
    );
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("derselbe unbrauchbare Code wird noch einmal gemeldet", async () => {
    await seed({ settings: GTD });
    server();
    const { user } = await open();
    await enter(user, "Unsinn");
    const first = screen.getByRole("alert");

    await user.click(button("Verbinden"));

    const second = screen.getByRole("alert");
    expect(second.textContent).toBe(first.textContent);
    expect(second).not.toBe(first);
  });
});
