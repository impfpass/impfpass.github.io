import { act, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppDataProvider, useAppData, type AppData } from "@/app/data/AppData";
import {
  DEFAULT_SETTINGS,
  type GtdConnection,
  type Settings,
} from "@/core/model";
import { RULEBOOK } from "@/core/rules/rulebook";
import type { Rulebook } from "@/core/rules/types";
import { dbName } from "@/core/storage/db";
import { openRepository } from "@/core/storage/repository";
import { openLetter } from "@/test/gtd";
import { renderWithData, seed, testVaccination } from "@/test/helpers";
import vector from "@/test/letter-vector.json";
import { GtdLinkProvider, useGtdLink } from "./GtdLink";

const TODAY = "2026-11-28";
const connection: GtdConnection = {
  url: "https://gtd.example/api/impfpass",
  token: "Zugang-nur-im-Test",
  key: vector.recipient.publicKey,
  connectedAt: "2026-11-27T10:00:00.000Z",
  revoked: false,
};
const GTD: Settings = { ...DEFAULT_SETTINGS, reminderTarget: "gtd" };
const empty = { upserts: [], cancels: [] };

type Link = ReturnType<typeof useGtdLink>;

/** Antwort je Anfrage, der Reihe nach; die letzte gilt für alle weiteren. */
type Answer = number | "offline" | "never" | Promise<number>;

function server(...answers: Answer[]) {
  const tokens: string[] = [];
  const letters: string[] = [];
  const bodies: string[] = [];
  let calls = 0;
  let running = 0;
  let most = 0;
  let before: (() => Promise<void>) | undefined;
  const fetchStub = vi.fn<typeof fetch>(async (_url, init) => {
    const n = calls++;
    const answer = answers[Math.min(n, answers.length - 1)];
    const headers = init!.headers as Record<string, string>;
    tokens.push(headers.Authorization.replace("Bearer ", ""));
    bodies.push(String(init!.body));
    letters.push((JSON.parse(String(init!.body)) as { letter: string }).letter);
    running += 1;
    most = Math.max(most, running);
    try {
      await before?.();
      if (answer === "offline") throw new TypeError("kein Netz");
      if (answer === "never") {
        await new Promise((_resolve, reject) =>
          init!.signal!.addEventListener("abort", () =>
            reject(new DOMException("abgebrochen", "AbortError")),
          ),
        );
      }
      return new Response(null, { status: await (answer as number) });
    } finally {
      running -= 1;
    }
  });
  vi.stubGlobal("fetch", fetchStub);
  return {
    fetch: fetchStub,
    tokens,
    bodies,
    most: () => most,
    set before(run: () => Promise<void>) {
      before = run;
    },
    /** Die Einträge des n-ten Briefs. */
    items: async (n: number) =>
      (await openLetter(letters[n], vector.recipient.privateJwk)).items,
  };
}

/** Web Locks, soweit der Sender sie braucht: nur mit `ifAvailable`. */
function locks() {
  const held = new Set<string>();
  const fake = {
    held,
    onRelease: undefined as (() => Promise<void>) | undefined,
    requests: [] as { name: string; ifAvailable?: boolean }[],
    async request(
      name: string,
      options: LockOptions,
      run: (lock: unknown) => Promise<unknown>,
    ) {
      fake.requests.push({ name, ifAvailable: options.ifAvailable });
      if (held.has(name)) {
        if (!options.ifAvailable) throw new Error("würde warten");
        return run(null);
      }
      held.add(name);
      try {
        return await run({ name });
      } finally {
        await fake.onRelease?.();
        held.delete(name);
      }
    },
  };
  Object.defineProperty(navigator, "locks", {
    value: fake,
    configurable: true,
  });
  return fake;
}

/**
 * BroadcastChannel, bei dem sich die Nachrichten an einen Tab zurückhalten
 * lassen. `tabs` steht in der Reihenfolge, in der die Tabs geöffnet wurden.
 */
function channels() {
  class Channel {
    static tabs: Channel[] = [];
    onmessage: ((e: { data: unknown }) => void) | null = null;
    held: unknown[] | null = null;
    closed = false;
    readonly name: string;
    constructor(name: string) {
      this.name = name;
      Channel.tabs.push(this);
    }
    postMessage(data: unknown) {
      for (const other of Channel.tabs) {
        if (other !== this && other.name === this.name) other.receive(data);
      }
    }
    receive(data: unknown) {
      if (this.held) this.held.push(data);
      else {
        setTimeout(() => {
          if (!this.closed) this.onmessage?.({ data });
        });
      }
    }
    release() {
      const held = this.held ?? [];
      this.held = null;
      for (const data of held) this.receive(data);
    }
    close() {
      this.closed = true;
    }
  }
  vi.stubGlobal("BroadcastChannel", Channel);
  return Channel.tabs;
}

let lock: ReturnType<typeof locks>;
beforeEach(() => {
  lock = locks();
});

afterEach(() => {
  Reflect.deleteProperty(navigator, "locks");
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function open(options: { rulebook?: Rulebook } = {}) {
  let link: Link | null = null;
  const seen: boolean[] = [];
  function Probe() {
    link = useGtdLink();
    seen.push(link.sending);
    return null;
  }
  const result = await renderWithData(
    <GtdLinkProvider>
      <Probe />
    </GtdLinkProvider>,
    "/",
    { today: TODAY, ...options },
  );
  return { ...result, link: () => link!, seen };
}

/**
 * Lässt alles auslaufen, was noch unterwegs ist: auch Unerwünschtes. In vielen
 * kurzen Runden, weil React erst am Ende eines `act` zeichnet.
 */
async function settle() {
  for (let i = 0; i < 10; i++) {
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 10)));
  }
}

const visibility = (value: DocumentVisibilityState) =>
  vi.spyOn(document, "visibilityState", "get").mockReturnValue(value);
const appear = () =>
  act(async () => {
    visibility("visible");
    document.dispatchEvent(new Event("visibilitychange"));
  });

const storedSent = async () => (await openRepository()).getGtdSent();
const openCount = (data: AppData) =>
  data.gtd.changes.upserts.length + data.gtd.changes.cancels.length;

const seeded = (more: Parameters<typeof seed>[0] = {}) =>
  seed({ settings: GTD, gtdConnection: connection, ...more });

/** Kennungen übergebener Erinnerungen, die es nicht mehr gibt: Rückzüge. */
const gone = (n: number) => [
  {
    personId: "p1",
    handedOver: Array.from({ length: n }, (_, i) => ({
      ref: `ip-${String(i).padStart(16, "0")}`,
      contentHash: "0123456789abcdef",
      at: "2026-11-27T10:00:00.000Z",
    })),
  },
];

/** So viele Erinnerungen ergibt die Testperson ohne Impfungen. */
async function reminderCount() {
  await seed({ settings: GTD });
  const { data, unmount } = await renderWithData(null, "/", { today: TODAY });
  const n = data().gtd.reminders.length;
  unmount();
  return n;
}

describe("Senden", () => {
  it("schickt beim Start, was offen ist, und danach nichts mehr", async () => {
    await seeded();
    const gtd = server(201);
    const { data, link } = await open();

    await waitFor(() => expect(data().gtd.changes).toEqual(empty));
    await settle();
    expect(gtd.fetch).toHaveBeenCalledTimes(1);
    expect(gtd.fetch.mock.calls[0][0]).toBe(connection.url);
    expect(gtd.tokens).toEqual([connection.token]);
    expect((await gtd.items(0)).map((i) => i.ref)).toEqual(
      data().gtd.reminders.map((r) => r.ref),
    );
    expect(link().problem).toBeNull();
    expect(link().sending).toBe(false);
  });

  it("schickt nach einer gespeicherten Impfung von selbst", async () => {
    await seeded();
    const gtd = server(201);
    const { data } = await open();
    await waitFor(() => expect(data().gtd.changes).toEqual(empty));

    await act(() =>
      data().actions.saveVaccination(testVaccination({ date: "2020-05-04" })),
    );

    await waitFor(() => expect(gtd.fetch).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(data().gtd.changes).toEqual(empty));
  });

  it.each([
    ["ohne Verbindung", { settings: GTD }],
    [
      "bei Ziel Kalender",
      {
        settings: { ...GTD, reminderTarget: "calendar" as const },
        gtdConnection: connection,
      },
    ],
    [
      "bei Ziel Aus",
      {
        settings: { ...GTD, reminderTarget: "off" as const },
        gtdConnection: connection,
      },
    ],
    [
      "nach 401, auch nach einem Neustart",
      { settings: GTD, gtdConnection: { ...connection, revoked: true } },
    ],
  ])("schickt nichts %s", async (_name, stored) => {
    await seed(stored);
    const gtd = server(201);
    const { link } = await open();
    await settle();
    await appear();
    act(() => link().retry());
    await act(async () => window.dispatchEvent(new Event("online")));
    await settle();

    expect(gtd.fetch).not.toHaveBeenCalled();
    expect(link().sending).toBe(false);
    expect(link().problem).toBe(
      "gtdConnection" in stored && stored.gtdConnection?.revoked
        ? "revoked"
        : null,
    );
  });

  it("merkt nach 401 die Verbindung als widerrufen und schickt nicht mehr", async () => {
    await seeded();
    const gtd = server(401);
    const { data, link } = await open();

    await waitFor(() => expect(data().gtd.connection?.revoked).toBe(true));
    await appear();
    await settle();
    expect(gtd.fetch).toHaveBeenCalledTimes(1);
    expect(link().problem).toBe("revoked");
    expect(openCount(data())).toBeGreaterThan(0);
  });

  it("eine neue Verbindung beginnt ohne Problem und schickt", async () => {
    await seeded();
    let answer!: (status: number) => void;
    const gtd = server(401, new Promise<number>((r) => (answer = r)));
    const { data, link } = await open();
    await waitFor(() => expect(link().problem).toBe("revoked"));

    await act(() =>
      data().actions.connectGtd({ ...connection, token: "neuer-Zugang" }),
    );

    await waitFor(() => expect(gtd.fetch).toHaveBeenCalledTimes(2));
    expect(link().problem).toBeNull();
    expect(gtd.tokens[1]).toBe("neuer-Zugang");
    await act(async () => answer(201));
    await waitFor(() => expect(data().gtd.changes).toEqual(empty));
  });

  it("schickt, wenn die App wieder sichtbar wird und wenn das Netz zurückkommt", async () => {
    await seeded();
    const gtd = server("offline");
    const { link } = await open();
    await waitFor(() => expect(link().problem).toBe("offline"));
    await settle();
    expect(gtd.fetch).toHaveBeenCalledTimes(1);

    await appear();
    await waitFor(() => expect(gtd.fetch).toHaveBeenCalledTimes(2));
    await settle();

    await act(async () => window.dispatchEvent(new Event("online")));
    await waitFor(() => expect(gtd.fetch).toHaveBeenCalledTimes(3));
    await settle();

    act(() => link().retry());
    await waitFor(() => expect(gtd.fetch).toHaveBeenCalledTimes(4));
    await settle();
    expect(gtd.fetch).toHaveBeenCalledTimes(4);
  });

  it("schickt nichts, solange die Seite verdeckt ist", async () => {
    await seeded();
    const gtd = server(201);
    visibility("hidden");
    const { data, link } = await open();
    await act(async () => window.dispatchEvent(new Event("online")));
    act(() => link().retry());
    await settle();
    expect(gtd.fetch).not.toHaveBeenCalled();

    await appear();
    await waitFor(() => expect(data().gtd.changes).toEqual(empty));
    expect(gtd.fetch).toHaveBeenCalledTimes(1);
  });

  it("merkt die Kennungen vor, bevor die Anfrage hinausgeht", async () => {
    await seeded();
    const gtd = server(201);
    let atRequest: Awaited<ReturnType<typeof storedSent>> = [];
    gtd.before = async () => {
      atRequest = await storedSent();
    };
    const { data } = await open();
    await waitFor(() => expect(data().gtd.changes).toEqual(empty));

    expect(atRequest.length).toBeGreaterThan(0);
    expect(atRequest.map((s) => [s.ref, s.state]).sort()).toEqual(
      data()
        .gtd.reminders.map((r) => [r.ref, "unconfirmed"])
        .sort(),
    );
  });

  it("schickt nicht, wenn das Vormerken scheitert", async () => {
    await seeded();
    const gtd = server(201);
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
    const { link } = await open();

    await waitFor(() => expect(link().problem).toBe("storage"));
    await settle();
    expect(gtd.fetch).not.toHaveBeenCalled();
    expect(link().sending).toBe(false);
    expect(lock.held.size).toBe(0);
    // Ein Versuch, der nächste braucht einen neuen Anlass.
    expect(lock.requests).toHaveLength(1);
  });

  it("dieselbe Änderung geht hinaus, wenn ihr Vormerken gescheitert und sie dann zurückgenommen war", async () => {
    await seeded();
    const gtd = server(201);
    const { data, link } = await open();
    await waitFor(() => expect(data().gtd.changes).toEqual(empty));
    await settle();
    const put = IDBObjectStore.prototype.put;
    let full = true;
    vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(function (
      this: IDBObjectStore,
      value,
      key,
    ) {
      if (full && this.name === "gtdSent") {
        throw new DOMException("voll", "QuotaExceededError");
      }
      return put.call(this, value, key);
    });
    const vaccination = testVaccination({ date: "2020-05-04" });
    const save = () => act(() => data().actions.saveVaccination(vaccination));

    await save();
    await waitFor(() => expect(link().problem).toBe("storage"));
    full = false;
    await act(() => data().actions.deleteVaccination(vaccination.id));
    await waitFor(() => expect(data().gtd.changes).toEqual(empty));
    await settle();
    expect(gtd.fetch).toHaveBeenCalledTimes(1);

    await save();
    await waitFor(() => expect(gtd.fetch).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(data().gtd.changes).toEqual(empty));
  });

  it("lässt die Kennungen offen, wenn die Bestätigung nicht zu speichern ist", async () => {
    await seeded();
    const gtd = server(201);
    const put = IDBObjectStore.prototype.put;
    vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(function (
      this: IDBObjectStore,
      value,
      key,
    ) {
      if (this.name === "gtdStates") {
        throw new DOMException("voll", "QuotaExceededError");
      }
      return put.call(this, value, key);
    });
    const { data, link } = await open();

    await waitFor(() => expect(link().problem).toBe("storage"));
    await settle();
    expect(gtd.fetch).toHaveBeenCalledTimes(1);
    expect(openCount(data())).toBeGreaterThan(0);
    for (const s of await storedSent()) expect(s.state).toBe("unconfirmed");
  });

  it("schickt einen Brief nach dem anderen und nur Offenes", async () => {
    const n = await reminderCount();
    await seeded({ gtdStates: gone(450) });
    const gtd = server(201);
    const { data } = await open();

    await waitFor(() => expect(data().gtd.changes).toEqual(empty), {
      timeout: 5000,
    });
    await settle();
    expect(gtd.fetch).toHaveBeenCalledTimes(3);
    expect(gtd.most()).toBe(1);
    const letters = [
      await gtd.items(0),
      await gtd.items(1),
      await gtd.items(2),
    ];
    expect(letters.map((l) => l.length)).toEqual([200, 200, 50 + n]);
    const refs = letters.flat().map((i) => i.ref);
    expect(new Set(refs).size).toBe(450 + n);
  });

  it("behält nach einem Abbruch den Rest", async () => {
    const n = await reminderCount();
    await seeded({ gtdStates: gone(450 - n) });
    const gtd = server(201, "offline");
    const { data, link } = await open();

    await waitFor(() => expect(link().problem).toBe("offline"));
    await settle();
    expect(gtd.fetch).toHaveBeenCalledTimes(2);
    expect(openCount(data())).toBe(250);
    expect(link().sending).toBe(false);
  });

  it("versucht es nach einem Fehler erst beim nächsten Anlass wieder", async () => {
    await seeded();
    const gtd = server(500);
    const { data, link } = await open();
    await waitFor(() => expect(link().problem).toBe("server"));
    await settle();

    // Weder eine Änderung ohne Folgen noch das Neuladen durch einen anderen
    // Tab ist ein Anlass.
    await act(() =>
      data().actions.updateSettings((s) => ({ ...s, lastBackupAt: TODAY })),
    );
    const before = data().gtd.connection;
    const channel = new BroadcastChannel(dbName());
    channel.postMessage("edited");
    await waitFor(() => expect(data().gtd.connection).not.toBe(before));
    channel.close();
    await settle();

    expect(gtd.fetch).toHaveBeenCalledTimes(1);
    expect(link().problem).toBe("server");
    expect(openCount(data())).toBeGreaterThan(0);
  });

  it("behält die Meldung, während der nächste Versuch läuft", async () => {
    await seeded();
    let answer!: (status: number) => void;
    const gtd = server(500, new Promise<number>((r) => (answer = r)));
    const { link } = await open();
    await waitFor(() => expect(link().problem).toBe("server"));

    act(() => link().retry());
    await waitFor(() => expect(gtd.fetch).toHaveBeenCalledTimes(2));
    expect(link().sending).toBe(true);
    expect(link().problem).toBe("server");

    await act(async () => answer(201));
    await waitFor(() => expect(link().sending).toBe(false));
    expect(link().problem).toBeNull();
  });

  it("vergisst den Versuch, sobald das Ziel nicht mehr GTD ist", async () => {
    await seeded();
    const gtd = server(500);
    const { data, link } = await open();
    await waitFor(() => expect(link().problem).toBe("server"));

    const target = (reminderTarget: "gtd" | "calendar") =>
      act(() =>
        data().actions.updateSettings((s) => ({ ...s, reminderTarget })),
      );
    await target("calendar");
    await settle();
    expect(link().problem).toBeNull();
    await target("gtd");

    await waitFor(() => expect(gtd.fetch).toHaveBeenCalledTimes(2));
  });

  it("hängt nicht, wenn die Anfrage nie antwortet", async () => {
    await seeded();
    const gtd = server("never", 201);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    let link!: Link;
    let data!: AppData;
    function Probe() {
      link = useGtdLink();
      data = useAppData();
      return null;
    }
    render(
      <AppDataProvider today={TODAY}>
        <GtdLinkProvider>
          <Probe />
        </GtdLinkProvider>
      </AppDataProvider>,
    );
    // fake-indexeddb arbeitet mit setImmediate, das bleibt echt. Gewartet wird
    // nach der Uhr: Packen und Verschlüsseln laufen in eigenen Threads, und wie
    // viele Runden das dauert, hängt vom Rechner ab.
    const until = async (done: () => boolean) => {
      const end = performance.now() + 4000;
      while (!done() && performance.now() < end) {
        await act(() => new Promise<void>((r) => setImmediate(r)));
      }
      expect(done()).toBe(true);
    };
    await until(() => gtd.fetch.mock.calls.length === 1);
    expect(link.sending).toBe(true);

    await act(() => vi.advanceTimersByTimeAsync(20_000));
    await until(() => !link.sending);
    expect(link.problem).toBe("offline");
    expect(lock.held.size).toBe(0);

    await appear();
    await until(() => data.gtd.changes.upserts.length === 0);
    expect(gtd.fetch).toHaveBeenCalledTimes(2);
  });

  it("merkt sich einen Anlass, der während des Sendens kommt", async () => {
    // Auf dem iPhone kommt die App zurück, bevor die alte Anfrage gescheitert
    // ist.
    await seeded();
    let fail!: (status: number) => void;
    const gtd = server(new Promise<number>((r) => (fail = r)), 201);
    const { data } = await open();
    await waitFor(() => expect(gtd.fetch).toHaveBeenCalledTimes(1));

    await appear();
    await appear();
    await settle();
    expect(gtd.fetch).toHaveBeenCalledTimes(1);
    await act(async () => fail(500));

    await waitFor(() => expect(data().gtd.changes).toEqual(empty));
    await settle();
    expect(gtd.fetch).toHaveBeenCalledTimes(2);
  });

  it("schickt nach, was sich während des Sendens geändert hat", async () => {
    await seeded();
    let answer!: (status: number) => void;
    const gtd = server(new Promise<number>((r) => (answer = r)), 201);
    const { data } = await open();
    await waitFor(() => expect(gtd.fetch).toHaveBeenCalledTimes(1));

    await act(() =>
      data().actions.updatePerson("p1", (p) => ({ ...p, name: "Berta" })),
    );
    await settle();
    expect(gtd.fetch).toHaveBeenCalledTimes(1);
    await act(async () => answer(201));

    await waitFor(() => expect(data().gtd.changes).toEqual(empty));
    expect(gtd.fetch).toHaveBeenCalledTimes(2);
    const titles = async (n: number) =>
      (await gtd.items(n)).map((i) => (i.op === "upsert" ? i.title : ""));
    expect((await titles(0))[0]).toMatch(/^Christa: /);
    expect((await titles(1))[0]).toMatch(/^Berta: /);
  });

  it("nach neuem Verbinden während eines Briefs bekommt der neue Briefkasten dieselben Erinnerungen", async () => {
    await seeded();
    let answer!: (status: number) => void;
    const gtd = server(new Promise<number>((r) => (answer = r)), 201);
    const { data } = await open();
    await waitFor(() => expect(gtd.fetch).toHaveBeenCalledTimes(1));

    await act(() =>
      data().actions.connectGtd({ ...connection, token: "neuer-Zugang" }),
    );
    await act(async () => answer(201));

    await waitFor(() => expect(data().gtd.changes).toEqual(empty));
    await settle();
    expect(gtd.tokens).toEqual([connection.token, "neuer-Zugang"]);
    expect(await gtd.items(1)).toEqual(await gtd.items(0));
  });

  it("der Fehler eines alten Briefkastens zählt für den neuen nicht", async () => {
    await seeded();
    let fail!: (status: number) => void;
    let answer!: (status: number) => void;
    const gtd = server(
      new Promise<number>((r) => (fail = r)),
      new Promise<number>((r) => (answer = r)),
    );
    const { data, link } = await open();
    await waitFor(() => expect(gtd.fetch).toHaveBeenCalledTimes(1));

    await act(() =>
      data().actions.connectGtd({ ...connection, token: "neuer-Zugang" }),
    );
    await act(async () => fail(401));

    await waitFor(() => expect(gtd.fetch).toHaveBeenCalledTimes(2));
    expect(link().problem).toBeNull();
    expect(data().gtd.connection?.revoked).toBe(false);
    await act(async () => answer(201));
    await waitFor(() => expect(link().sending).toBe(false));
  });

  it("zwei Tabs, einer nicht neu geladen: am Ende ist der neueste Stand übergeben", async () => {
    await seeded();
    const gtd = server(201);
    const tabs = channels();
    // Beim Öffnen schickt keiner der beiden.
    lock.held.add("impfpass-gtd-send");
    const a = await open();
    const b = await open();
    await settle();
    lock.held.clear();
    tabs[1].held = [];

    await act(() =>
      a.data().actions.updatePerson("p1", (p) => ({ ...p, name: "Berta" })),
    );
    await waitFor(() => expect(a.data().gtd.changes).toEqual(empty));

    // Der andere Tab weiß davon nichts und schickt seinen alten Stand.
    await act(async () => window.dispatchEvent(new Event("online")));
    await settle();
    await act(async () => tabs[1].release());

    await waitFor(() => expect(b.data().gtd.changes).toEqual(empty));
    await settle();
    expect(a.data().gtd.changes).toEqual(empty);
    expect(b.data().gtd.changes).toEqual(empty);
    const names: string[] = [];
    for (let n = 0; n < gtd.fetch.mock.calls.length; n++) {
      const [item] = await gtd.items(n);
      names.push(item.op === "upsert" ? item.title.split(":")[0] : item.op);
    }
    expect(names.slice(0, 2)).toEqual(["Berta", "Christa"]);
    expect(names.at(-1)).toBe("Berta");
    expect(gtd.most()).toBe(1);
  });

  it("zwei Fenster mit verschiedenen Versionen der App schicken nicht abwechselnd ohne Ende", async () => {
    await seeded();
    const gtd = server(201);
    channels();
    const sent = () => gtd.fetch.mock.calls.length;
    const windows: Awaited<ReturnType<typeof open>>[] = [];
    // Zählt mit, denn auf das Ende zu warten hieße vielleicht, ewig zu warten.
    const quiet = async () => {
      let before;
      do {
        before = sent();
        await settle();
      } while (
        sent() < 30 &&
        (sent() > before || windows.some((w) => w.link().sending))
      );
    };
    windows.push(await open());
    await quiet();
    // Die andere Version nennt in jeder Erinnerung einen neueren Stand.
    windows.push(
      await open({
        rulebook: {
          ...RULEBOOK,
          rules: RULEBOOK.rules.map((r) => ({
            ...r,
            source: { ...r.source, edition: "Epid. Bull. 4/2099" },
          })),
        },
      }),
    );
    await quiet();

    await act(() =>
      windows[0]
        .data()
        .actions.updatePerson("p1", (p) => ({ ...p, name: "Berta" })),
    );
    await quiet();

    expect(sent()).toBeLessThanOrEqual(8);
    const [last] = await gtd.items(sent() - 1);
    expect(last.op === "upsert" && last.title).toMatch(/^Berta: /);
  });

  it("derselbe Code nach 401 beginnt ohne Problem", async () => {
    await seeded();
    let answer!: (status: number) => void;
    const gtd = server(401, new Promise<number>((r) => (answer = r)));
    const { data, link } = await open();
    await waitFor(() => expect(link().problem).toBe("revoked"));
    await settle();

    await act(() => data().actions.connectGtd(connection));

    await waitFor(() => expect(gtd.fetch).toHaveBeenCalledTimes(2));
    expect(link().problem).toBeNull();
    await act(async () => answer(201));
    await waitFor(() => expect(data().gtd.changes).toEqual(empty));
  });

  it("derselbe Code noch einmal ist eine neue Verbindung", async () => {
    await seeded();
    let answer!: (status: number) => void;
    const gtd = server("offline", new Promise<number>((r) => (answer = r)));
    const { data, link } = await open();
    await waitFor(() => expect(link().problem).toBe("offline"));
    await settle();

    await act(() => data().actions.connectGtd(connection));

    await waitFor(() => expect(gtd.fetch).toHaveBeenCalledTimes(2));
    expect(link().problem).toBeNull();
    await act(async () => answer(201));
    await waitFor(() => expect(data().gtd.changes).toEqual(empty));
  });

  it("meldet 401 auch, wenn sich der Widerruf nicht speichern lässt", async () => {
    await seeded();
    server(401);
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
    const { data, link } = await open();

    await waitFor(() => expect(link().problem).toBe("revoked"));
    expect(data().gtd.connection?.revoked).toBe(false);
  });

  it("zeigt in der Anfrage keinen Klartext", async () => {
    await seeded();
    const gtd = server(201);
    const { data } = await open();
    await waitFor(() => expect(data().gtd.changes).toEqual(empty));

    for (const secret of [
      "Impf",
      "Christa",
      "Tetanus",
      connection.token,
      ...data().gtd.reminders.map((r) => r.ref),
    ]) {
      expect(gtd.bodies[0].replace("IMPFPASS-BRIEF:1:", "")).not.toContain(
        secret,
      );
    }
  });

  it("ein Schlüssel, der keiner ist, lässt nichts hängen und nichts hinaus", async () => {
    const bytes = new Uint8Array(65).fill(1);
    bytes[0] = 4;
    const key = btoa(String.fromCharCode(...bytes))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    await seed({ settings: GTD, gtdConnection: { ...connection, key } });
    const gtd = server(201);
    const { link } = await open();

    await waitFor(() => expect(link().problem).toBe("refused"));
    await settle();
    expect(link().sending).toBe(false);
    expect(lock.held.size).toBe(0);
    expect(gtd.fetch).not.toHaveBeenCalled();
  });

  it("lässt nur einen Tab senden", async () => {
    lock.held.add("impfpass-gtd-send");
    await seeded();
    const gtd = server(201);
    const { data, link, seen } = await open();
    await settle();

    expect(lock.requests).toEqual([
      { name: "impfpass-gtd-send", ifAvailable: true },
    ]);
    expect(gtd.fetch).not.toHaveBeenCalled();
    expect(await storedSent()).toEqual([]);
    expect(link().sending).toBe(false);
    expect(link().problem).toBeNull();
    expect(seen.at(-1)).toBe(false);
    expect(openCount(data())).toBeGreaterThan(0);

    // Der nächste Anlass versucht es wieder.
    lock.held.clear();
    await appear();
    await waitFor(() => expect(data().gtd.changes).toEqual(empty));
  });

  it("hält die Sperre, bis die Bestätigung gespeichert ist", async () => {
    await seeded();
    server(201);
    let atRelease: Awaited<ReturnType<typeof storedSent>> = [];
    lock.onRelease = async () => {
      atRelease = await storedSent();
    };
    const { data } = await open();
    await waitFor(() => expect(data().gtd.changes).toEqual(empty));
    await waitFor(() => expect(lock.held.size).toBe(0));

    expect(atRelease.length).toBeGreaterThan(0);
    for (const s of atRelease) expect(s.state).toBe("sent");
  });

  it("schickt auch in einem Browser ohne Web Locks", async () => {
    Reflect.deleteProperty(navigator, "locks");
    await seeded();
    server(201);
    const { data } = await open();
    await waitFor(() => expect(data().gtd.changes).toEqual(empty));
  });

  it("ohne Provider wirft der Hook", () => {
    function Probe() {
      useGtdLink();
      return null;
    }
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<Probe />)).toThrow("GtdLinkProvider");
  });
});
