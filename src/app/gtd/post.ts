import type { ConnectionParts } from "@/core/gtd/connection";

export type SendProblem = "offline" | "revoked" | "busy" | "refused" | "server";

/** Eine Anfrage, die so lange dauert, gilt als gescheitert. */
const TIMEOUT_MS = 20_000;

async function request(
  { url, token }: ConnectionParts,
  success: number,
  init: { method: string; headers?: Record<string, string>; body?: string },
): Promise<"ok" | SendProblem> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const { status } = await fetch(url, {
      ...init,
      headers: { ...init.headers, Authorization: `Bearer ${token}` },
      credentials: "omit",
      // Eine gespeicherte 204 verdeckte, dass der Code widerrufen ist.
      cache: "no-store",
      // Brief und Zugangswort gehen an keine andere Adresse als die im Code.
      redirect: "error",
      signal: abort.signal,
    });
    if (status === success) return "ok";
    if (status === 401) return "revoked";
    if (status === 429) return "busy";
    return status === 400 || status === 413 ? "refused" : "server";
  } catch {
    return "offline";
  } finally {
    clearTimeout(timer);
  }
}

/** Prüft, ob das GTD diesen Zugang kennt. */
export function checkConnection(
  c: ConnectionParts,
): Promise<"ok" | SendProblem> {
  return request(c, 204, { method: "GET" });
}

/** Übergeben ist der Brief nur mit der Antwort 201. */
export function postLetter(
  c: ConnectionParts,
  letter: string,
): Promise<"ok" | SendProblem> {
  return request(c, 201, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ letter }),
  });
}
