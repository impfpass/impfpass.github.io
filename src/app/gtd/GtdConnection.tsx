import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { ErrorAlert } from "@/components/ErrorAlert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatLocalDay } from "@/core/dates";
import { readConnectionCode } from "@/core/gtd/connection";
import type { GtdConnection } from "@/core/model";
import { T, TG } from "@/texts";
import { useAppData } from "../data/AppData";
import { useGtdLink } from "./GtdLink";
import { checkConnection } from "./post";
import { problemText } from "./problemText";
import { useFocusKeeper } from "./useFocusKeeper";

const HEADING_ID = "settings-gtd-link";
const heading = () => document.getElementById(HEADING_ID);

/** Was mit der bestehenden Verbindung ist, und was man mit ihr tun kann. */
function ConnectionState({
  connection,
  onDisconnect,
}: {
  connection: GtdConnection;
  /** Sofort bei der Zustimmung, noch vor dem Speichern. */
  onDisconnect(): void;
}) {
  const { gtd, actions } = useAppData();
  const { sending, problem, retry } = useGtdLink();
  const [failed, setFailed] = useState(false);
  const keepFocus = useFocusKeeper(heading);
  const { revoked } = connection;
  const open = gtd.changes.upserts.length + gtd.changes.cancels.length;

  let state;
  if (revoked) {
    state = <ErrorAlert>{TG.problems.revoked}</ErrorAlert>;
  } else if (sending) {
    state = <p role="status">{TG.link.sending}</p>;
  } else if (problem) {
    state = <ErrorAlert>{problemText(problem)}</ErrorAlert>;
  } else if (open > 0) {
    state = <p>{TG.gtd.pending(open)}</p>;
  } else {
    state = <p role="status">{TG.link.upToDate}</p>;
  }
  // Während eines neuen Versuchs bleibt der Knopf stehen, der ihn ausgelöst hat.
  const retryable = !revoked && (problem !== null || (!sending && open > 0));

  async function resend() {
    setFailed(false);
    try {
      await actions.markUnconfirmed(gtd.allRefs);
      retry();
    } catch {
      setFailed(true);
    }
  }

  async function disconnect() {
    onDisconnect();
    setFailed(false);
    try {
      await actions.disconnectGtd();
    } catch {
      setFailed(true);
    }
  }

  return (
    <div className="flex flex-col gap-3" {...keepFocus}>
      <p className="wrap-anywhere">
        {TG.link.connected(
          new URL(connection.url).host,
          formatLocalDay(connection.connectedAt),
        )}
      </p>
      {state}
      {retryable && (
        <Button
          type="button"
          variant="outline"
          aria-disabled={sending || undefined}
          onClick={() => {
            if (!sending) retry();
          }}
        >
          {TG.retry}
        </Button>
      )}
      {!revoked && gtd.allRefs.length > 0 && (
        <Confirmed
          name={TG.link.resend}
          text={TG.link.resendConfirm}
          onConfirm={() => void resend()}
        />
      )}
      <Confirmed
        name={TG.link.disconnect}
        text={TG.link.disconnectConfirm}
        destructive
        onConfirm={() => void disconnect()}
      />
      {failed && <ErrorAlert>{T.common.saveFailed}</ErrorAlert>}
    </div>
  );
}

/** Knopf, der erst nach einer Rückfrage wirkt. */
function Confirmed(props: {
  name: string;
  text: string;
  destructive?: boolean;
  onConfirm(): void;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button type="button" variant="outline">
          {props.name}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{props.name}</AlertDialogTitle>
          <AlertDialogDescription>{props.text}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{T.common.cancel}</AlertDialogCancel>
          <AlertDialogAction
            variant={props.destructive ? "destructive" : "default"}
            onClick={props.onConfirm}
          >
            {props.name}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Eingabe und Prüfung des Codes. */
function useConnect() {
  const { gtd, actions } = useAppData();
  const [code, setCode] = useState("");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<{
    text: string;
    /** Je Versuch ein neues Element, sonst wird dieselbe Meldung nicht angesagt. */
    attempt: number;
    /** Am Code selbst liegt es, nicht an der Verbindung. */
    code?: boolean;
  } | null>(null);
  // Beide sofort gesetzt, auch bevor React neu gezeichnet hat. `run` zählt die
  // Prüfungen: Eine abgebrochene erkennt daran, dass sie nicht mehr gilt.
  const busy = useRef(false);
  const run = useRef(0);
  const shown = useRef(true);
  useEffect(() => {
    shown.current = true;
    return () => {
      shown.current = false;
    };
  }, []);

  function abort() {
    run.current += 1;
    busy.current = false;
    setChecking(false);
  }

  // Auch wenn ein anderer Tab trennt, ist eine laufende Prüfung vorbei.
  const connected = gtd.connection !== null;
  const wasConnected = useRef(connected);
  const onDisconnected = useEffectEvent(abort);
  useEffect(() => {
    if (wasConnected.current && !connected) onDisconnected();
    wasConnected.current = connected;
  }, [connected]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy.current) return;
    setError(null);
    const mine = ++run.current;
    const current = () => mine === run.current;
    const fail = (text: string, code?: boolean) =>
      setError({ text, code, attempt: mine });
    const parts = readConnectionCode(code);
    if (typeof parts === "string") {
      const text = parts === "newerVersion" ? TG.link.newer : TG.link.invalid;
      fail(text, true);
      return;
    }
    busy.current = true;
    setChecking(true);
    try {
      const answer = await checkConnection(parts);
      // Wer die Seite verlassen oder getrennt hat, will nicht mehr verbinden.
      if (!shown.current || !current()) return;
      if (answer !== "ok") {
        fail(TG.problems[answer]);
        return;
      }
      await actions.connectGtd(parts);
      if (current()) setCode("");
    } catch {
      if (current()) fail(T.common.saveFailed);
    } finally {
      // Sonst gehörte beides schon der nächsten Prüfung.
      if (current()) {
        busy.current = false;
        setChecking(false);
      }
    }
  }

  return { code, setCode, checking, error, submit, abort };
}

/** Feld für den Code. Ein neuer Code ersetzt die bestehende Verbindung. */
function ConnectForm({
  code,
  setCode,
  checking,
  error,
  submit,
}: ReturnType<typeof useConnect>) {
  return (
    <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
      <div className="flex flex-col gap-2">
        <Label htmlFor="settings-gtd-code">{TG.link.label}</Label>
        <Textarea
          id="settings-gtd-code"
          rows={3}
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          className="break-all"
          value={code}
          readOnly={checking}
          onChange={(e) => setCode(e.target.value)}
          aria-invalid={error?.code ? true : undefined}
          aria-describedby={
            error
              ? "settings-gtd-code-error settings-gtd-code-help"
              : "settings-gtd-code-help"
          }
        />
        {error && (
          <ErrorAlert key={error.attempt} id="settings-gtd-code-error">
            {error.text}
          </ErrorAlert>
        )}
        <p id="settings-gtd-code-help" className="text-muted-foreground">
          {TG.link.help}
        </p>
      </div>
      <Button
        type="submit"
        variant="outline"
        aria-disabled={checking || undefined}
      >
        {TG.link.connect}
      </Button>
      {checking && <p role="status">{TG.link.checking}</p>}
    </form>
  );
}

export function GtdConnectionSection() {
  const { gtd } = useAppData();
  const keepFocus = useFocusKeeper(heading);
  const connect = useConnect();
  return (
    <div className="flex flex-col gap-4" {...keepFocus}>
      <h3 id={HEADING_ID} tabIndex={-1} className="font-semibold outline-none">
        {TG.link.title}
      </h3>
      {gtd.connection && (
        // Mit einer neuen Verbindung beginnt auch ihr Zustand neu.
        <ConnectionState
          key={gtd.connection.connectedAt}
          connection={gtd.connection}
          onDisconnect={connect.abort}
        />
      )}
      <ConnectForm {...connect} />
    </div>
  );
}
