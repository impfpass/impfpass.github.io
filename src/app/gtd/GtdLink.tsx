/* eslint-disable react-refresh/only-export-components -- Provider und Hook gehören zusammen */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  buildPayload,
  contentHash,
  firstLetter,
  type GtdChanges,
} from "@/core/gtd/handover";
import { sealLetter } from "@/core/gtd/letter";
import type { GtdConnection } from "@/core/model";
import { useAppData } from "../data/AppData";
import { postLetter, type SendProblem } from "./post";

export type LinkProblem = SendProblem | "storage";

interface GtdLink {
  sending: boolean;
  problem: LinkProblem | null;
  /** Ein weiterer Versuch, sofern gesendet werden darf. */
  retry: () => void;
}

const LOCK = "impfpass-gtd-send";

/** Was offen ist, als Text; leer, wenn nichts offen ist. */
function contentOf({ upserts, cancels }: GtdChanges): string {
  if (upserts.length + cancels.length === 0) return "";
  return JSON.stringify([upserts.map((r) => [r.ref, contentHash(r)]), cancels]);
}

/**
 * Führt `run` aus, wenn kein anderer Tab gerade sendet, sonst nichts. Ohne Web
 * Locks gibt es keine Sperre.
 */
async function alone<T>(run: () => Promise<T>): Promise<T | undefined> {
  const locks: LockManager | undefined = navigator.locks;
  if (!locks) return run();
  return locks.request(LOCK, { ifAvailable: true }, async (lock) =>
    lock ? run() : undefined,
  );
}

/**
 * Woran der Sender eine Verbindung erkennt. Derselbe Code noch einmal ergibt
 * eine neue.
 */
function idOf({ token, connectedAt }: GtdConnection): string {
  return `${connectedAt} ${token}`;
}

const GtdLinkContext = createContext<GtdLink | null>(null);

/**
 * Schickt von selbst, was offen ist, einen Brief nach dem anderen. Ein Versuch
 * folgt nur auf einen Anlass: geladen, anderer offener Inhalt als beim letzten
 * Versuch, neue Verbindung, wieder sichtbar, wieder online, `retry`. Kommt
 * ein Brief an, wird weniger offen, und so geht der nächste hinaus.
 */
export function GtdLinkProvider({ children }: { children: ReactNode }) {
  const { status, reminderTarget, gtd, today, actions } = useAppData();
  const { changes, connection } = gtd;
  // Nach jedem Neuladen ein neues Objekt, deshalb zählen nur diese Angaben.
  const id = connection ? idOf(connection) : undefined;
  const revoked = connection?.revoked ?? false;
  const content = useMemo(() => contentOf(changes), [changes]);
  const allowed =
    status === "ready" &&
    reminderTarget === "gtd" &&
    id !== undefined &&
    !revoked &&
    content !== "";

  const [sending, setSending] = useState(false);
  // Das Problem gilt nur der Verbindung, mit der gesendet wurde.
  const [result, setResult] = useState<{
    id: string;
    problem: LinkProblem | null;
  } | null>(null);
  // Zähler, damit der Effekt unten noch einmal läuft.
  const [nudges, setNudges] = useState(0);
  const [ended, setEnded] = useState(0);

  const running = useRef(false);
  const wanted = useRef(false);
  /** Der letzte Versuch. `sent`: Sein Brief ging hinaus. */
  const last = useRef<{ id: string; content: string; sent: boolean } | null>(
    null,
  );
  // Für den Versuch: der neueste Stand, nicht der beim Anlegen der Funktion.
  const newest = useRef({
    allowed,
    connection,
    changes,
    content,
    today,
    actions,
  });
  useEffect(() => {
    newest.current = {
      allowed,
      connection,
      changes,
      content,
      today,
      actions,
    };
  });

  // Nichts offen: Die Meldung des letzten Versuchs ist überholt.
  if (content === "" && !sending && result !== null) setResult(null);

  /** Ein Brief. Ohne Ergebnis, wenn nichts zu schicken war. */
  const sendLetter = useCallback(async () => {
    const { allowed, connection, changes, content, today, actions } =
      newest.current;
    if (!allowed || !connection) return;
    const { token } = connection;
    const id = idOf(connection);
    last.current = { id, content, sent: false };
    const outcome = (problem: LinkProblem | null) => ({ id, problem });
    const letter = firstLetter(changes);
    try {
      // Erst vormerken: Ein Brief ohne Antwort kann angekommen sein.
      await actions.markUnconfirmed([
        ...letter.upserts.map((r) => r.ref),
        ...letter.cancels,
      ]);
    } catch {
      return outcome("storage");
    }
    let sealed: string;
    try {
      sealed = await sealLetter(
        buildPayload(letter, today, new Date()),
        connection.key,
      );
    } catch {
      return outcome("refused");
    }
    last.current = { id, content, sent: true };
    const answer = await postLetter(connection, sealed);
    try {
      if (answer === "ok") await actions.markHandedOver(letter, token);
      if (answer === "revoked") await actions.markGtdRevoked(token);
    } catch {
      // Nach 401 bleibt es dabei; die Verbindung merkt es beim nächsten Mal.
      return outcome(answer === "ok" ? "storage" : "revoked");
    }
    return outcome(answer === "ok" ? null : answer);
  }, []);

  const attempt = useCallback(async () => {
    running.current = true;
    wanted.current = false;
    setSending(true);
    try {
      const done = await alone(sendLetter);
      if (done) setResult(done);
    } catch {
      // Die Sperre ließ sich nicht holen; der nächste Anlass versucht es neu.
    } finally {
      running.current = false;
      setSending(false);
      setEnded((n) => n + 1);
    }
  }, [sendLetter]);

  useEffect(() => {
    // Eine verdeckte Seite wartet: Eingefroren behielte sie die Sperre.
    if (!allowed || document.visibilityState !== "visible") {
      // Ist nur nichts offen, bleibt ein hinausgegangener Brief gemerkt. Sonst
      // wäre es ein neuer Anlass, wenn die Bestätigung eines anderen Fensters
      // dasselbe wieder öffnet, und zwei, die verschieden rechnen, schickten
      // abwechselnd ohne Ende. Ging keiner hinaus, weil er sich nicht vormerken
      // ließ, ist dieselbe Änderung später ein neuer Anlass.
      if (content !== "" || reminderTarget !== "gtd" || !last.current?.sent) {
        last.current = null;
      }
      wanted.current = false;
      return;
    }
    // Ein Anlass während eines Briefs bleibt gemerkt.
    if (running.current) return;
    const before = last.current;
    if (!wanted.current && before?.id === id && before?.content === content) {
      return;
    }
    last.current = { id: id!, content, sent: false };
    void attempt();
  }, [allowed, id, content, reminderTarget, nudges, ended, attempt]);

  const retry = useCallback(() => {
    wanted.current = true;
    setNudges((n) => n + 1);
  }, []);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "visible") retry();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", retry);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", retry);
    };
  }, [retry]);

  const problem: LinkProblem | null = revoked
    ? "revoked"
    : result && result.id === id
      ? result.problem
      : null;
  const value = useMemo(
    () => ({ sending, problem, retry }),
    [sending, problem, retry],
  );
  return (
    <GtdLinkContext.Provider value={value}>{children}</GtdLinkContext.Provider>
  );
}

export function useGtdLink(): GtdLink {
  const value = useContext(GtdLinkContext);
  if (!value) throw new Error("useGtdLink braucht einen GtdLinkProvider");
  return value;
}
