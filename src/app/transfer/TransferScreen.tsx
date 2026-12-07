import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Link } from "wouter";
import { ChoiceGroup } from "@/components/ChoiceGroup";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatLocalDay, todayISO } from "@/core/dates";
import {
  MAX_TRANSFER_BYTES,
  missingParts,
  readTransferLines,
  readTransferText,
  type TransferCollector,
  type TransferReading,
} from "@/core/formats/transfer";
import {
  planImport,
  resolveImport,
  type ImportItem,
} from "@/core/import/merge";
import type { TransferPayload } from "@/core/model";
import { useAppData } from "../data/AppData";
import { BackupHint } from "../entry/BackupHint";
import { importPageAddress } from "../importAddress";
import { T } from "@/texts";
import { ImportPreview } from "./ImportPreview";
import { Scanner } from "./Scanner";

type View =
  | { kind: "collect" }
  | {
      kind: "preview";
      payload: TransferPayload;
      items: ImportItem[];
      notice: string | null;
    }
  | { kind: "done"; count: number; replaced: number };

type Way = "scan" | "file" | "text";

const WAYS: { value: Way; label: string }[] = [
  { value: "scan", label: T.transfer.scanCodes },
  { value: "file", label: T.transfer.openFile },
  { value: "text", label: T.transfer.pasteText },
];

/** Zeilen einer Eingabe ab der ersten, die nicht zu den gesammelten Teilen passt. */
interface Rest {
  lines: readonly string[];
  /** Der Inhalt des Textfelds, wenn die Zeilen daraus stammen. */
  pasted?: string;
}

interface Problem {
  message: string;
  /** Passt nicht zu den gesammelten Teilen: „Neu beginnen“ liest ab hier neu. */
  restartWith?: Rest;
  /** Taugt auch allein nicht als Anfang: „Von vorn beginnen“ verwirft die Teile. */
  startOver?: boolean;
}

/** Ist der Fokus verloren, etwa weil der fokussierte Knopf verschwunden ist? */
function focusLost(): boolean {
  const active = document.activeElement;
  return active === null || active === document.body;
}

/** Zeitpunkt einer Übertragung, etwa „27.11.2026, 12:00 Uhr“. */
function createdAtText(iso: string): string {
  const time = new Date(iso).toLocaleTimeString("de-DE", {
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${formatLocalDay(iso)}, ${time} Uhr`;
}

/**
 * „Impfungen übernehmen“: sammelt die Teile einer Übertragung vom PC in
 * beliebiger Reihenfolge, zeigt die Vorschau und übernimmt die gewählten
 * Einträge.
 */
export function TransferScreen() {
  const { person, actions, vaccinations } = useAppData();
  const [view, setView] = useState<View>({ kind: "collect" });
  const [collector, setCollectorState] = useState<TransferCollector | null>(
    null,
  );
  // Der Scanner liefert mitunter mehrere Teile, bevor React neu rendert. Der
  // Ref hält immer den neuesten Stand.
  const latest = useRef<TransferCollector | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [text, setText] = useState("");
  const [way, setWay] = useState<Way>("scan");
  const fileInput = useRef<HTMLInputElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const problemRef = useRef<HTMLDivElement>(null);
  const doneRef = useRef<HTMLParagraphElement>(null);
  // „Neu beginnen“ oder „Von vorn beginnen“ wurde gedrückt; der Knopf
  // verschwindet danach oft.
  const pressed = useRef(false);

  // Wechselt die Ansicht, geht der Fokus dorthin, damit Screenreader sie
  // vorlesen; die Vorschau setzt ihn selbst. Fehler nehmen den Fokus nicht,
  // sie sind Alerts. Ist der gedrückte Knopf verschwunden, geht der Fokus auf
  // den Knopf, der das noch angezeigte Problem löst, sonst auf die Überschrift
  // statt auf body.
  const shownKind = useRef(view.kind);
  useEffect(() => {
    const kindChanged = view.kind !== shownKind.current;
    shownKind.current = view.kind;
    const afterButton = pressed.current;
    pressed.current = false;
    if (kindChanged) {
      if (view.kind === "done") doneRef.current?.focus();
      if (view.kind === "collect") headingRef.current?.focus();
    } else if (afterButton && focusLost()) {
      const recovery = problemRef.current?.querySelector("button");
      (recovery ?? headingRef.current)?.focus();
    }
  }, [view.kind, problem]);

  function setCollector(c: TransferCollector | null) {
    latest.current = c;
    setCollectorState(c);
  }

  function showPreview(payload: TransferPayload, notice: string | null = null) {
    setView({
      kind: "preview",
      payload,
      notice,
      items: planImport(
        vaccinations,
        payload.entries,
        person?.birthDate ?? null,
        todayISO(),
      ),
    });
  }

  /**
   * Zeigt, was das Lesen ergeben hat: die Vorschau, den Fortschritt oder das
   * Problem mit seinem Ausweg. `pasted` ist der Inhalt des Textfelds, wenn
   * die Zeilen daher stammen. `false`, wenn das Lesen gescheitert ist.
   */
  function show(reading: TransferReading, pasted?: string): boolean {
    if ("payload" in reading) {
      setCollector(null);
      setProblem(null);
      showPreview(
        reading.payload,
        reading.skipped
          ? T.transfer.preview.newestOf(
              createdAtText(reading.payload.createdAt),
            )
          : null,
      );
      return true;
    }
    setCollector(reading.collector);
    if ("failed" in reading) {
      setProblem({
        message: T.transfer.errors[reading.failed],
        restartWith: reading.restartLines && {
          lines: reading.restartLines,
          pasted,
        },
        startOver: reading.startOver,
      });
      return false;
    }
    setProblem(null);
    return true;
  }

  /** Eine neue Übertragung mit den Zeilen ab der ersten unpassenden. */
  function restart({ lines, pasted }: Rest) {
    pressed.current = true;
    // Gelesener Text verschwindet aus dem Feld wie nach „Einlesen“, sofern
    // es inzwischen nicht geändert wurde.
    if (show(readTransferLines(lines, null), pasted) && pasted !== undefined) {
      setText((t) => (t === pasted ? "" : t));
    }
  }

  function startOver() {
    pressed.current = true;
    setCollector(null);
    setProblem(null);
  }

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    // Zurücksetzen, damit dieselbe Datei noch einmal gewählt werden kann.
    e.target.value = "";
    if (!file) return;
    // Eine echte Übertragung ist viel kleiner; schützt vor versehentlich
    // gewählten großen Dateien.
    if (file.size > MAX_TRANSFER_BYTES) {
      setProblem({ message: T.transfer.fileTooLarge });
      return;
    }
    let content: string;
    try {
      content = await file.text();
    } catch {
      setProblem({ message: T.transfer.errors.notTransfer });
      return;
    }
    show(readTransferText(content, latest.current));
  }

  async function importEntries(chosen: ImportItem[]) {
    if (view.kind !== "preview" || !person) throw new Error("Keine Vorschau");
    // Die Vorschau kennt den Stand von damals. Ersetzt wird der heutige
    // Eintrag; ist er inzwischen gelöscht, kommt der Eintrag neu dazu.
    const current = chosen.map((item) => ({
      ...item,
      duplicateOf:
        vaccinations.find((v) => v.id === item.duplicateOf?.id) ?? null,
    }));
    const result = resolveImport(current, {
      personId: person.id,
      importId: view.payload.id,
      now: new Date(),
      newId: () => crypto.randomUUID(),
    });
    await actions.importVaccinations(result.vaccinations);
    setView({
      kind: "done",
      count: result.vaccinations.length,
      replaced: result.replaced,
    });
  }

  function cancel() {
    setCollector(null);
    setProblem(null);
    setView({ kind: "collect" });
  }

  const heading = (
    <h1
      ref={headingRef}
      tabIndex={-1}
      className="text-2xl font-semibold outline-none"
    >
      {T.transfer.title}
    </h1>
  );

  if (view.kind === "preview") {
    return (
      <div className="flex flex-col gap-5">
        {heading}
        <ImportPreview
          items={view.items}
          notice={view.notice ?? undefined}
          onImport={importEntries}
          onCancel={cancel}
        />
      </div>
    );
  }

  if (view.kind === "done") {
    return (
      <div className="flex flex-col gap-5">
        {heading}
        <p ref={doneRef} tabIndex={-1} className="outline-none">
          {T.transfer.done(view.count, view.replaced)}
        </p>
        <BackupHint />
        <Button asChild variant="outline">
          <Link href="/impfungen">{T.transfer.toList}</Link>
        </Button>
      </div>
    );
  }

  const missing = collector ? missingParts(collector) : [];
  const restartWith = problem?.restartWith;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        {heading}
        <p>{T.transfer.intro(importPageAddress(import.meta.env.BASE_URL))}</p>
        {person && <p>{T.transfer.forProfile(person.name)}</p>}
      </div>
      {/* Der Bereich steht immer im DOM, damit Screenreader den Fortschritt vorlesen. */}
      <p role="status" className={collector ? "font-semibold" : "sr-only"}>
        {collector
          ? T.transfer.progress(
              collector.total - missing.length,
              collector.total,
              missing,
            )
          : ""}
      </p>
      {problem && (
        <div ref={problemRef} className="flex flex-col gap-3">
          <ErrorAlert>{problem.message}</ErrorAlert>
          {restartWith !== undefined && (
            <Button
              type="button"
              variant="outline"
              onClick={() => restart(restartWith)}
            >
              {T.transfer.restart}
            </Button>
          )}
          {problem.startOver && (
            <Button type="button" variant="outline" onClick={startOver}>
              {T.transfer.startOver}
            </Button>
          )}
        </div>
      )}
      <ChoiceGroup
        aria-label={T.transfer.waysLabel}
        options={WAYS}
        value={way}
        onChange={setWay}
      />
      {way === "scan" && (
        <Scanner
          onCode={(line) => {
            show(readTransferLines([line], latest.current));
          }}
          onFallback={(w) => setWay(w)}
        />
      )}
      {way === "file" && (
        <>
          <Button
            type="button"
            variant="outline"
            onClick={() => fileInput.current?.click()}
          >
            {T.transfer.openFile}
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept=".txt,text/plain"
            className="hidden"
            onChange={(e) => void onFile(e)}
            data-testid="transfer-file"
          />
        </>
      )}
      {way === "text" && (
        <div className="flex flex-col gap-2">
          <Label htmlFor="transfer-text">{T.transfer.pasteText}</Label>
          <Textarea
            id="transfer-text"
            rows={4}
            className="font-mono"
            // Base45 ist kein Text: nichts korrigieren oder großschreiben
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <Button
            type="button"
            disabled={text.trim() === ""}
            onClick={() => {
              if (show(readTransferText(text, latest.current), text)) {
                setText("");
              }
            }}
          >
            {T.transfer.read}
          </Button>
        </div>
      )}
    </div>
  );
}
