import { deflateSync, Inflate } from "fflate";
import { z } from "zod";
import { T } from "@/texts";
import { DISEASE_IDS, diseaseLabel } from "../catalog/diseases";
import { getProduct } from "../catalog/products";
import {
  isValidISODate,
  normalizeToPrecision,
  SIGNIFICANT_LENGTH,
  todayISO,
} from "../dates";
import type { DatePrecision, TransferEntry, TransferPayload } from "../model";
import { decodeBase45, encodeBase45 } from "./base45";
import { crc32 } from "./crc32";
import { diseaseIdSchema, timestampSchema } from "./schemas";

/**
 * Übertragung vom PC aufs Handy (Spec 8.2): kompaktes JSON, mit deflate
 * gepackt, in Base45 geschrieben und auf Teilzeilen verteilt. Eine Teilzeile:
 * `IP:<Version>:<n>/<gesamt>:<ID>:<Base45>:<CRC-32>`. Die Prüfsumme gilt über
 * die gepackten Bytes und steht am Ende, damit kein Leerzeichen am Zeilenende
 * verloren gehen kann.
 */

/** Datenzeichen je QR-Code. Für Datei und Text gibt es keine Grenze. */
export const QR_PART_CHARS = 700;

/** Größer wird keine echte Übertragung; schützt beim Entpacken vor Datenbomben. */
export const MAX_TRANSFER_BYTES = 1_000_000;

const TRANSFER_VERSION = 1;
const MAX_PARTS = 99;
/** Grenzen, die das Handy beim Lesen durchsetzt; der PC hält sie beim Erzeugen ein. */
export const MAX_TRANSFER_ENTRIES = 2000;
export const MAX_TEXT_LENGTH = 500;

const ID_CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const ID_LENGTH = 6;
const ID_PATTERN = /^[0-9A-Z]{6}$/;

/** Base45 kann selbst ":" enthalten, die Prüfsumme steht nach dem letzten. */
const PART_PATTERN =
  /^IP:1:(\d{1,2})\/(\d{1,2}):([0-9A-Z]{6}):(.+):([0-9A-F]{8})$/;

/** Bytes je Schritt beim Entpacken. Aus einem gepackten Byte werden höchstens etwa 1032. */
const INFLATE_STEP = 256;

export type TransferErrorCode =
  "notTransfer" | "otherTransfer" | "tooNew" | "corrupt";

/** Ein Code oder Text lässt sich nicht als Übertragung lesen. Die Meldung ist für Anwender. */
export class TransferError extends Error {
  readonly code: TransferErrorCode;
  constructor(code: TransferErrorCode, options?: ErrorOptions) {
    super(T.transfer.errors[code], options);
    this.name = "TransferError";
    this.code = code;
  }
}

/** Gelesene Teile einer Übertragung, in beliebiger Reihenfolge gescannt. */
export interface TransferCollector {
  id: string;
  total: number;
  crc: string;
  chunks: (string | undefined)[];
}

// Das Datum trägt seine Genauigkeit über die Länge: 2016, 2016-12, 2016-12-05.
const WIRE_DATE = /^\d{4}(-\d{2}(-\d{2})?)?$/;

function precisionOf(wireDate: string): DatePrecision {
  if (wireDate.length === SIGNIFICANT_LENGTH.year) return "year";
  if (wireDate.length === SIGNIFICANT_LENGTH.month) return "month";
  return "day";
}

const wireDateSchema = z
  .string()
  .regex(WIRE_DATE)
  .refine((s) => isValidISODate(normalizeToPrecision(s, precisionOf(s))));
const textSchema = z.string().min(1).max(MAX_TEXT_LENGTH);
/** `0` steht für die Voreinstellung, Nullen am Ende entfallen. */
const orDefault = <S extends z.ZodType>(schema: S) =>
  z.union([z.literal(0), schema]).optional();

// [datum, productId|0, label|0, diseases|0, batch|0, doctor|0, note|0]
const wireEntrySchema = z.tuple([
  wireDateSchema,
  orDefault(z.string().min(1)),
  orDefault(textSchema),
  orDefault(z.array(diseaseIdSchema).min(1)),
  orDefault(textSchema),
  orDefault(textSchema),
  orDefault(textSchema),
]);

const wireSchema = z.object({
  i: z.string().regex(ID_PATTERN),
  c: timestampSchema,
  e: z.array(wireEntrySchema).max(MAX_TRANSFER_ENTRIES),
});

type WireEntry = z.infer<typeof wireEntrySchema>;
type WireValue = string | 0 | readonly string[];

function toWire(e: TransferEntry): WireValue[] {
  const product = e.productId ? getProduct(e.productId) : undefined;
  const sameDiseases =
    product !== undefined &&
    product.diseases.length === e.diseases.length &&
    product.diseases.every((d, i) => d === e.diseases[i]);
  const defaultLabel = product ? product.name : diseaseLabel(e.diseases);
  const wire: WireValue[] = [
    e.date.slice(0, SIGNIFICANT_LENGTH[e.datePrecision]),
    e.productId || 0,
    // Eine leere Bezeichnung bekommt beim Lesen ebenfalls die Voreinstellung.
    e.label === defaultLabel || e.label === "" ? 0 : e.label,
    sameDiseases ? 0 : e.diseases,
    e.batch || 0,
    e.doctor || 0,
    e.note || 0,
  ];
  while (wire.at(-1) === 0) wire.pop();
  return wire;
}

function fromWire(e: WireEntry): TransferEntry {
  const [date, productId, label, wireDiseases, batch, doctor, note] = e;
  const datePrecision = precisionOf(date);
  const product = productId ? getProduct(productId) : undefined;
  const diseases = wireDiseases || product?.diseases;
  if (!diseases) throw new TransferError("corrupt");
  return {
    date: normalizeToPrecision(date, datePrecision),
    datePrecision,
    productId: productId || null,
    label: label || (product ? product.name : diseaseLabel(diseases)),
    diseases: [...diseases],
    ...(batch && { batch }),
    ...(doctor && { doctor }),
    ...(note && { note }),
  };
}

const KNOWN_DISEASES: ReadonlySet<string> = new Set(DISEASE_IDS);

/** Eine neuere App kennt Impfstoffe oder Krankheiten, die diese Version noch nicht kennt. */
function hasUnknownIds(raw: unknown): boolean {
  const entries = (raw as { e?: unknown } | null)?.e;
  if (!Array.isArray(entries)) return false;
  return entries.some((e: unknown) => {
    if (!Array.isArray(e)) return false;
    const [, productId, , diseases] = e as unknown[];
    return (
      (typeof productId === "string" && getProduct(productId) === undefined) ||
      (Array.isArray(diseases) &&
        diseases.some((d) => typeof d === "string" && !KNOWN_DISEASES.has(d)))
    );
  });
}

function formatCrc(bytes: Uint8Array): string {
  return crc32(bytes).toString(16).toUpperCase().padStart(8, "0");
}

/** Entpackt und bricht ab, sobald mehr als MAX_TRANSFER_BYTES herauskommen. */
function inflateLimited(data: Uint8Array): Uint8Array {
  const chunks: Uint8Array[] = [];
  let size = 0;
  const inflater = new Inflate((chunk) => {
    size += chunk.length;
    if (size > MAX_TRANSFER_BYTES) throw new TransferError("corrupt");
    chunks.push(chunk);
  });
  // Inflate entpackt bei jedem push alles bisher Gelieferte. In kleinen
  // Schritten geliefert, wächst die Ausgabe je Schritt höchstens um rund 260 KB.
  for (let start = 0; start < data.length; start += INFLATE_STEP) {
    const end = start + INFLATE_STEP;
    inflater.push(data.subarray(start, end), end >= data.length);
  }
  const out = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

/** Sechs Zeichen aus 0-9 und A-Z. */
export function newTransferId(): string {
  // 256 ist kein Vielfaches von 36. Die kleine Schieflage stört bei einer ID,
  // die nur Übertragungen auseinanderhält, nicht.
  const bytes = crypto.getRandomValues(new Uint8Array(ID_LENGTH));
  return Array.from(bytes, (b) => ID_CHARS[b % ID_CHARS.length]).join("");
}

/**
 * Teilzeilen mit höchstens `maxChars` Datenzeichen. Mit `Infinity` ist es ein
 * einziger Teil, für Datei und Text.
 */
export function encodeTransfer(
  p: TransferPayload,
  maxChars: number = QR_PART_CHARS,
): string[] {
  if (!ID_PATTERN.test(p.id)) {
    throw new RangeError(`Invalid transfer id: ${p.id}`);
  }
  if (!(maxChars >= 1)) {
    throw new RangeError(`Invalid characters per part: ${maxChars}`);
  }
  const json = JSON.stringify({
    i: p.id,
    c: p.createdAt,
    e: p.entries.map(toWire),
  });
  const bytes = deflateSync(new TextEncoder().encode(json), { level: 9 });
  const crc = formatCrc(bytes);
  const data = encodeBase45(bytes);
  const chunks: string[] = [];
  for (let start = 0; start < data.length; start += maxChars) {
    chunks.push(data.slice(start, start + maxChars));
  }
  if (chunks.length > MAX_PARTS) {
    throw new RangeError(`Too many parts: ${chunks.length}`);
  }
  return chunks.map(
    (chunk, i) =>
      `IP:${TRANSFER_VERSION}:${i + 1}/${chunks.length}:${p.id}:${chunk}:${crc}`,
  );
}

/**
 * Für Datei und Text: Base45 enthält Leerzeichen, an denen Mailprogramme lange
 * Zeilen umbrechen. "_" kommt im Base45-Alphabet nicht vor; `addPart` macht
 * es beim Lesen wieder zum Leerzeichen.
 */
export function toTextLine(line: string): string {
  return line.replaceAll(" ", "_");
}

interface Part {
  n: number;
  total: number;
  id: string;
  data: string;
  crc: string;
}

function parsePart(rawLine: string): Part {
  // Die Textform ersetzt Leerzeichen durch "_", siehe toTextLine.
  const line = rawLine.replaceAll("_", " ");
  // Ohne `IP:<Version>:` ist es keine Teilzeile, etwa „IP: 192.168.0.1“ in einer Mail.
  const version = /^IP:(\d+):/.exec(line);
  if (!version) throw new TransferError("notTransfer");
  // Die Version vor dem Aufbau: Eine neuere Version darf die Zeile anders aufbauen.
  if (Number(version[1]) > TRANSFER_VERSION) throw new TransferError("tooNew");
  // Mit Versionskennung ist es ein Code von ImpfPass; passt der Aufbau nicht, ist er beschädigt.
  const m = PART_PATTERN.exec(line);
  if (!m) throw new TransferError("corrupt");
  const n = Number(m[1]);
  const total = Number(m[2]);
  if (n < 1 || n > total) throw new TransferError("corrupt");
  return { n, total, id: m[3], data: m[4], crc: m[5] };
}

/**
 * Nimmt eine gescannte Teilzeile auf. `null` beginnt eine neue Übertragung.
 * Der übergebene Sammler bleibt unverändert.
 */
export function addPart(
  c: TransferCollector | null,
  line: string,
): { collector: TransferCollector; added: boolean } {
  const part = parsePart(line);
  const collector: TransferCollector = c ?? {
    id: part.id,
    total: part.total,
    crc: part.crc,
    chunks: new Array<string | undefined>(part.total).fill(undefined),
  };
  if (part.id !== collector.id) throw new TransferError("otherTransfer");
  if (part.total !== collector.total || part.crc !== collector.crc) {
    throw new TransferError("corrupt");
  }
  const known = collector.chunks[part.n - 1];
  if (known !== undefined) {
    if (known !== part.data) throw new TransferError("corrupt");
    return { collector, added: false };
  }
  const chunks = [...collector.chunks];
  chunks[part.n - 1] = part.data;
  return { collector: { ...collector, chunks }, added: true };
}

/** Nummern der fehlenden Teile, 1-basiert. */
export function missingParts(c: TransferCollector): number[] {
  return c.chunks.flatMap((chunk, i) => (chunk === undefined ? [i + 1] : []));
}

function unpack(c: TransferCollector): unknown {
  try {
    const bytes = decodeBase45(c.chunks.join(""));
    if (formatCrc(bytes) !== c.crc) throw new TransferError("corrupt");
    const json = new TextDecoder("utf-8", { fatal: true }).decode(
      inflateLimited(bytes),
    );
    return JSON.parse(json);
  } catch (cause) {
    if (cause instanceof TransferError) throw cause;
    throw new TransferError("corrupt", { cause });
  }
}

/** Setzt eine vollständige Übertragung zusammen und prüft sie. */
export function decodeCollected(c: TransferCollector): TransferPayload {
  const missing = missingParts(c);
  if (missing.length > 0) {
    throw new Error(`Transfer incomplete, missing parts: ${missing}`);
  }
  const raw = unpack(c);
  if (hasUnknownIds(raw)) throw new TransferError("tooNew");
  const result = wireSchema.safeParse(raw);
  if (!result.success) {
    throw new TransferError("corrupt", { cause: result.error });
  }
  if (result.data.i !== c.id) throw new TransferError("corrupt");
  return {
    id: result.data.i,
    createdAt: result.data.c,
    entries: result.data.e.map(fromWire),
  };
}

/** Eine vollständige Teilzeile, in QR- oder Textform (siehe toTextLine). */
function isPartLine(line: string): boolean {
  return PART_PATTERN.test(line.replaceAll("_", " "));
}

/**
 * Mailprogramme brechen lange Zeilen um. Eine Zeile, die mit `IP:` beginnt,
 * aber keine vollständige Teilzeile ist, wird mit den folgenden verbunden, bis
 * sie vollständig ist oder die nächste mit `IP:` beginnt. Ergibt die Zeilen
 * getrimmt und ohne Leerzeilen.
 */
export function joinWrappedLines(lines: readonly string[]): string[] {
  const rest = lines.map((line) => line.trim()).filter((line) => line !== "");
  const result: string[] = [];
  for (let i = 0; i < rest.length; i++) {
    let line = rest[i];
    if (line.startsWith("IP:")) {
      while (
        !isPartLine(line) &&
        i + 1 < rest.length &&
        !rest[i + 1].startsWith("IP:")
      ) {
        i += 1;
        line += rest[i];
      }
    }
    result.push(line);
  }
  return result;
}

/**
 * Was das Lesen ergeben hat: die fertige Übertragung, den Stand der
 * gesammelten Teile oder einen Fehler. Nach einem Fehler stehen in `collector`
 * die bis dahin gesammelten Teile. Er ist `null`, wenn es keine gab oder die
 * vollständige Übertragung sich nicht lesen ließ.
 */
export type TransferReading =
  | {
      payload: TransferPayload;
      /** Weitere Übertragungen im selben Text, vollständig oder nicht. */
      skipped?: number;
    }
  | { collector: TransferCollector | null }
  | TransferFailure;

/** Ein Fehler mit höchstens einem Ausweg: neu beginnen oder von vorn. */
type TransferFailure = {
  failed: TransferErrorCode;
  collector: TransferCollector | null;
} & (
  | {
      /**
       * Die Zeilen ab der, die nicht zu den gesammelten Teilen passt, aber
       * allein taugt: Mit ihnen kann eine neue Übertragung beginnen.
       */
      restartLines?: readonly string[];
      startOver?: never;
    }
  | {
      /** Die Zeile taugt auch allein nicht. Weiter geht es nur ohne die gesammelten Teile. */
      startOver: true;
      restartLines?: never;
    }
);

function codeOf(e: unknown): TransferErrorCode {
  return e instanceof TransferError ? e.code : "corrupt";
}

/** Kann eine neue Übertragung mit dieser Zeile beginnen? */
function canStartWith(line: string): boolean {
  try {
    parsePart(line);
    return true;
  } catch {
    return false;
  }
}

/** Zeilen ohne Teil einer Übertragung, etwa Gruß und Unterschrift einer E-Mail. */
function isForeignLine(line: string): boolean {
  try {
    parsePart(line);
    return false;
  } catch (e) {
    return codeOf(e) === "notTransfer";
  }
}

/**
 * Nimmt Teilzeilen zu den gesammelten Teilen auf, eine gescannte oder mehrere
 * aus einem Text. Mit dem letzten fehlenden Teil ist die Übertragung fertig;
 * Zeilen danach bleiben ungelesen. Scheitert eine Zeile, bleiben die Teile
 * davor gesammelt. Lässt sich die vollständige Übertragung nicht lesen, sind
 * ihre Teile verworfen.
 */
export function readTransferLines(
  lines: readonly string[],
  collected: TransferCollector | null,
): TransferReading {
  let collector = collected;
  for (const [i, line] of lines.entries()) {
    let next: TransferCollector;
    try {
      next = addPart(collector, line).collector;
    } catch (e) {
      const failed = codeOf(e);
      // Ohne gesammelte Teile gibt es nichts zu verwerfen.
      if (collector === null) return { failed, collector };
      return canStartWith(line)
        ? { failed, collector, restartLines: lines.slice(i) }
        : { failed, collector, startOver: true };
    }
    if (missingParts(next).length > 0) {
      collector = next;
      continue;
    }
    try {
      return { payload: decodeCollected(next) };
    } catch (e) {
      return { failed: codeOf(e), collector: null };
    }
  }
  return { collector };
}

/**
 * Die neueste vollständige Übertragung in den Zeilen, ohne Rücksicht auf
 * schon gesammelte Teile. Fremde und beschädigte Zeilen stören dabei nicht.
 * Bei gleichem Zeitpunkt gilt die spätere im Text. `null`, wenn keine
 * vollständig und lesbar ist oder eine Zeile aus einer neueren App stammt.
 */
function newestComplete(
  lines: readonly string[],
): { payload: TransferPayload; skipped?: number } | null {
  const collectors = new Map<string, TransferCollector>();
  for (const line of lines) {
    try {
      const { id } = parsePart(line);
      collectors.set(id, addPart(collectors.get(id) ?? null, line).collector);
    } catch (e) {
      const code = codeOf(e);
      if (code !== "notTransfer" && code !== "corrupt") return null;
    }
  }
  let newest: TransferPayload | null = null;
  for (const c of collectors.values()) {
    if (missingParts(c).length > 0) continue;
    try {
      const payload = decodeCollected(c);
      if (!newest || payload.createdAt >= newest.createdAt) newest = payload;
    } catch {
      // Nicht lesbar: Den Fehler meldet das Lesen Zeile für Zeile.
    }
  }
  if (!newest) return null;
  const skipped = collectors.size - 1;
  return skipped > 0 ? { payload: newest, skipped } : { payload: newest };
}

/**
 * Liest eingefügten Text oder eine Datei mit einer oder mehreren Teilzeilen.
 * Leerzeilen und fremde Zeilen, etwa aus einer E-Mail, werden übersprungen,
 * umgebrochene Teilzeilen verbunden.
 *
 * Steht eine vollständige Übertragung im Text, gilt sie, auch neben schon
 * gesammelten Teilen: Datei und Text vom PC sind ein einziger Teil 1/1, und
 * gescannte Teile derselben Übertragung sind anders geteilt. Stehen mehrere
 * im Text, etwa nach zweimaligem Senden, gilt die neueste; `skipped` zählt
 * dann die übrigen. Beschädigte Zeilen stören in diesem Fall nicht.
 *
 * Sonst kommen die Zeilen der Reihe nach zu den gesammelten Teilen, wie in
 * `readTransferLines`.
 */
export function readTransferText(
  text: string,
  collected: TransferCollector | null = null,
): TransferReading {
  const lines = joinWrappedLines(text.split(/\r\n|\r|\n/));
  const whole = newestComplete(lines);
  if (whole) return whole;
  const parts = lines.filter((line) => !isForeignLine(line));
  if (parts.length === 0) {
    // Wie nach einem fremden Code bleiben gesammelte Teile, bis man von vorn beginnt.
    return collected === null
      ? { failed: "notTransfer", collector: null }
      : { failed: "notTransfer", collector: collected, startOver: true };
  }
  return readTransferLines(parts, collected);
}

/** Dateiname mit dem lokalen Datum, etwa `impfpass-uebertragung-2026-11-27.txt`. */
export function transferFileName(now: Date): string {
  return `impfpass-uebertragung-${todayISO(now)}.txt`;
}
