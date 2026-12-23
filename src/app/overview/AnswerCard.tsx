import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Button } from "@/components/ui/button";
import { T } from "@/texts";
import { ignoreHeldEnter, useDoubleTapGuard } from "../doubleTap";
import { moveFocus } from "../moveFocus";
import { holdPlace } from "./holdPlace";

interface Choice {
  label: string;
  variant: ComponentProps<typeof Button>["variant"];
  save: () => Promise<void>;
}

/**
 * Karte mit einer Frage und den Knöpfen zur Antwort. Beantwortet bleibt sie
 * stehen und zeigt statt der Frage die Bestätigung mit „Rückgängig“. Sonst
 * rückte die nächste Karte unter den Finger, und ein zweites Tippen
 * beantwortete sie.
 */
export function AnswerCard({
  nameId,
  name,
  question,
  questionKey,
  choices,
  answered,
}: {
  /** Kennung des Namens in `name`; so heißen die Gruppen der Knöpfe. */
  nameId: string;
  /** Bleibt nach der Antwort stehen. */
  name: ReactNode;
  question: ReactNode;
  /** Wechselt, wenn dieselbe Karte nach etwas anderem fragt. */
  questionKey: string;
  /** Leer, wenn sich der Fall nicht mit einem Knopf klären lässt. */
  choices: Choice[];
  /** Die gespeicherte Antwort. */
  answered?: { text: string; undo: () => Promise<void> };
}) {
  const [failed, setFailed] = useState(false);
  const cardRef = useRef<HTMLLIElement>(null);
  const choicesRef = useRef<HTMLDivElement>(null);
  const confirmationRef = useRef<HTMLParagraphElement>(null);
  // Wo die Knöpfe zur Antwort beim Tippen auf dem Bildschirm standen.
  const tappedAt = useRef<number | null>(null);
  const [saves, setSaves] = useState(0);
  const tooSoon = useDoubleTapGuard(questionKey);
  // Solange nach `holdPlace` noch Abstand an der Karte ist.
  const stopWaiting = useRef(() => {});
  useEffect(() => () => stopWaiting.current(), []);

  // Der angetippte Knopf ist weg, der Fokus fiele auf body.
  useLayoutEffect(() => {
    const element = cardRef.current;
    if (tappedAt.current === null) return;
    // Die ganze Karte: Die Knöpfe zur Antwort sind nur unsichtbar, nicht weg,
    // und Safari gibt beim Tippen auf einen Knopf der Karte den Fokus.
    moveFocus(confirmationRef.current ?? element, element);
  }, [answered?.text]);

  // Mit der Antwort kommt oder geht auch etwas über und unter der Karte, etwa
  // der Hinweis auf Erinnerungen. Die Karte bleibt trotzdem unter dem Finger,
  // sonst träfe ein zweites Tippen eine andere. `saves`: Fragt die Karte gleich
  // zur nächsten Dosis weiter, gibt es keine Bestätigung.
  useLayoutEffect(() => {
    if (!cardRef.current || !choicesRef.current || tappedAt.current === null)
      return;
    stopWaiting.current();
    stopWaiting.current = holdPlace(
      cardRef.current,
      choicesRef.current,
      tappedAt.current,
    );
    tappedAt.current = null;
  }, [answered?.text, saves]);

  const run = (save: () => Promise<void>) => {
    tappedAt.current = choicesRef.current?.getBoundingClientRect().top ?? null;
    setFailed(false);
    save().then(
      () => setSaves((n) => n + 1),
      () => {
        tappedAt.current = null;
        setFailed(true);
      },
    );
  };
  // Beantwortet halten Frage und Knöpfe unsichtbar ihren Platz: So rückt nichts
  // nach, auch wenn sich die Breite ändert, und unter dem Finger ist es leer.
  const whileAsking = { visibility: answered ? "hidden" : undefined } as const;
  const error = failed && <ErrorAlert>{T.common.saveFailed}</ErrorAlert>;

  return (
    <li
      ref={cardRef}
      tabIndex={-1}
      className="flex flex-col gap-2 rounded-lg border p-4 wrap-anywhere outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      {name}
      <div className="grid *:col-start-1 *:row-start-1">
        <div style={whileAsking} className="flex flex-col gap-2">
          {question}
        </div>
        {answered && (
          // Unten, dicht über den alten Knöpfen und damit beim Finger.
          <div
            role="group"
            aria-labelledby={nameId}
            className="relative flex flex-col items-start gap-2 self-end"
          >
            <p
              ref={confirmationRef}
              role="status"
              tabIndex={-1}
              className="font-medium outline-none"
            >
              {answered.text}
            </p>
            <Button variant="outline" onClick={() => run(answered.undo)}>
              {T.overview.undo}
            </Button>
            {/* Auf der leeren Fläche der alten Knöpfe, damit nichts rückt. */}
            {error && (
              <div className="absolute inset-x-0 top-full pt-2">{error}</div>
            )}
          </div>
        )}
      </div>
      {choices.length > 0 && (
        <div
          ref={choicesRef}
          style={whileAsking}
          role="group"
          aria-labelledby={nameId}
          className="flex flex-wrap gap-2"
          onKeyDown={ignoreHeldEnter}
        >
          {choices.map(({ label, variant, save }) => (
            <Button
              key={label}
              variant={variant}
              // transition-all hielte die Knöpfe nach der Antwort noch kurz
              // sichtbar.
              className="transition-colors"
              onClick={() => {
                if (!tooSoon()) run(save);
              }}
            >
              {label}
            </Button>
          ))}
        </div>
      )}
      {/* Ganz unten, damit die Meldung die Knöpfe nicht unter dem Finger verschiebt. */}
      {!answered && error}
    </li>
  );
}
