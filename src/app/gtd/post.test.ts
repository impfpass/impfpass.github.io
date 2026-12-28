import { afterEach, describe, expect, it, vi } from "vitest";
import type { ConnectionParts } from "@/core/gtd/connection";
import { checkConnection, postLetter } from "./post";

const connection: ConnectionParts = {
  url: "https://gtd.example/api/impfpass",
  token: "Zugang-nur-im-Test",
  key: "Schluessel-nur-im-Test",
};
const LETTER = "IMPFPASS-BRIEF:1:abc";

function answer(status: number) {
  const fetchStub = vi.fn<typeof fetch>(
    async () => new Response(null, { status }),
  );
  vi.stubGlobal("fetch", fetchStub);
  return fetchStub;
}

/** Antwortet nie, bricht aber ab, wenn die Anfrage abgebrochen wird. */
function never() {
  const fetchStub = vi.fn<typeof fetch>(
    (_url, init) =>
      new Promise<Response>((_resolve, reject) => {
        init!.signal!.addEventListener("abort", () =>
          reject(new DOMException("abgebrochen", "AbortError")),
        );
      }),
  );
  vi.stubGlobal("fetch", fetchStub);
  return fetchStub;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const requests = {
  GET: () => checkConnection(connection),
  POST: () => postLetter(connection, LETTER),
};

describe("Anfrage an das GTD", () => {
  it("POST: nur 201 gilt als übergeben", async () => {
    for (const [status, result] of [
      [201, "ok"],
      [200, "server"],
      [204, "server"],
    ] as const) {
      answer(status);
      expect(await requests.POST(), String(status)).toBe(result);
    }
  });

  it("GET: nur 204 gilt als verbunden", async () => {
    for (const [status, result] of [
      [204, "ok"],
      [200, "server"],
      [201, "server"],
    ] as const) {
      answer(status);
      expect(await requests.GET(), String(status)).toBe(result);
    }
  });

  it("deutet die Antworten", async () => {
    for (const [status, result] of [
      [401, "revoked"],
      [429, "busy"],
      [400, "refused"],
      [413, "refused"],
      [403, "server"],
      [404, "server"],
      [500, "server"],
    ] as const) {
      for (const [method, request] of Object.entries(requests)) {
        answer(status);
        expect(await request(), `${method} ${status}`).toBe(result);
      }
    }
  });

  it("eine abgelehnte Anfrage heißt offline", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("kein Netz")));
    expect(await requests.GET()).toBe("offline");
    expect(await requests.POST()).toBe("offline");
  });

  it("bricht nach 20 Sekunden ab und meldet offline", async () => {
    vi.useFakeTimers();
    const fetchStub = never();
    let result: string | undefined;
    void requests.POST().then((r) => (result = r));

    await vi.advanceTimersByTimeAsync(19_999);
    expect(result).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    expect(result).toBe("offline");
    expect(fetchStub).toHaveBeenCalledTimes(1);
  });

  it("schickt den Brief als JSON, das Zugangswort nur im Kopf", async () => {
    const fetchStub = answer(201);
    await requests.POST();
    const [url, init] = fetchStub.mock.calls[0];
    expect(url).toBe(connection.url);
    expect(init).toMatchObject({
      method: "POST",
      headers: {
        Authorization: `Bearer ${connection.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ letter: LETTER }),
    });
    expect(`${String(url)}${String(init!.body)}`).not.toContain(
      connection.token,
    );
  });

  it("prüft mit GET ohne Körper", async () => {
    const fetchStub = answer(204);
    await requests.GET();
    const [url, init] = fetchStub.mock.calls[0];
    expect(url).toBe(connection.url);
    expect(init).toMatchObject({
      method: "GET",
      headers: { Authorization: `Bearer ${connection.token}` },
    });
    expect(init!.body).toBeUndefined();
  });

  it("ohne Cookies, ohne Zwischenspeicher und ohne Umleitung", async () => {
    const fetchStub = answer(204);
    await requests.GET();
    await requests.POST();
    for (const [, init] of fetchStub.mock.calls) {
      expect(init).toMatchObject({
        credentials: "omit",
        cache: "no-store",
        redirect: "error",
      });
    }
  });
});
