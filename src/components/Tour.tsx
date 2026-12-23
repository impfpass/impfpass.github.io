import { useId, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { T } from "@/texts";

export interface TourCard {
  icon: LucideIcon;
  title: string;
  text: string;
}

interface TourProps {
  open: boolean;
  cards: TourCard[];
  /** Zustand des Kästchens „Beim Start nicht mehr zeigen“. */
  dismissed: boolean;
  onDismissedChange(dismissed: boolean): void;
  /** Überspringen, „Los geht’s“ oder Escape. */
  onClose(): void;
  /** Meldung unter dem Kästchen, etwa wenn das Speichern scheitert. */
  error?: string;
}

/**
 * Tour aus Karten zum Durchblättern, für Handy-App und PC-App. Sie lässt sich
 * jederzeit schließen und beginnt bei jedem Öffnen mit der ersten Karte.
 */
export function Tour(props: TourProps) {
  const title = useRef<HTMLHeadingElement>(null);
  // Was vor dem Öffnen den Fokus hatte, etwa „Tour ansehen“. Radix gibt den
  // Fokus nur an einen DialogTrigger zurück, und den gibt es hier nicht.
  const before = useRef<HTMLElement | null>(null);
  return (
    <Dialog
      open={props.open}
      onOpenChange={(open) => {
        if (!open) props.onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        // Quer gehaltenes Handy oder große Schrift: Die Karte bleibt im Bild
        // und rollt, statt „Überspringen“ und das Kästchen abzuschneiden.
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md"
        onOpenAutoFocus={(e) => {
          // Die Karte zuerst vorlesen, nicht den Knopf „Überspringen“.
          e.preventDefault();
          before.current =
            document.activeElement instanceof HTMLElement
              ? document.activeElement
              : null;
          title.current?.focus();
        }}
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          before.current?.focus();
        }}
      >
        {/* Eigene Komponente: Ihr Zustand beginnt bei jedem Öffnen neu. */}
        <TourCards {...props} titleRef={title} />
      </DialogContent>
    </Dialog>
  );
}

function TourCards({
  cards,
  dismissed,
  onDismissedChange,
  onClose,
  error,
  titleRef,
}: TourProps & { titleRef: React.RefObject<HTMLHeadingElement | null> }) {
  const [index, setIndex] = useState(0);
  const checkboxId = useId();
  const nextButton = useRef<HTMLButtonElement>(null);
  const card = cards[index];
  const last = index === cards.length - 1;
  const Icon = card.icon;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted-foreground">
          {T.tour.progress(index + 1, cards.length)}
        </p>
        <Button type="button" variant="ghost" onClick={onClose}>
          {T.tour.skip}
        </Button>
      </div>
      <Icon aria-hidden="true" className="size-12 text-primary" />
      {/* Nach „Weiter“ oder „Zurück“ bleibt der Fokus auf dem Knopf; die neue
          Karte sagt der Screenreader über diesen Bereich an. */}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="flex flex-col gap-4"
      >
        <DialogTitle
          ref={titleRef}
          tabIndex={-1}
          className="text-xl leading-snug outline-none"
        >
          {card.title}
        </DialogTitle>
        <DialogDescription className="text-foreground">
          {card.text}
        </DialogDescription>
      </div>
      <div aria-hidden="true" className="flex justify-center gap-2">
        {cards.map((c, i) => (
          <span
            key={c.title}
            className={cn(
              "size-2 rounded-full",
              i === index ? "bg-primary" : "bg-muted-foreground/30",
            )}
          />
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {index > 0 ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              // Auf Karte 1 verschwindet „Zurück“ samt Fokus. Der Fokus geht
              // vorher auf „Weiter“, sonst fiele er auf den Dialog.
              if (index === 1) nextButton.current?.focus();
              setIndex(index - 1);
            }}
          >
            {T.tour.back}
          </Button>
        ) : (
          // Platzhalter, damit „Weiter“ auf der ersten Karte nicht springt.
          <span />
        )}
        <Button
          ref={nextButton}
          type="button"
          onClick={() => (last ? onClose() : setIndex(index + 1))}
        >
          {last ? T.tour.done : T.tour.next}
        </Button>
      </div>
      <div className="flex min-h-11 items-center gap-3">
        <Checkbox
          id={checkboxId}
          checked={dismissed}
          onCheckedChange={(checked) => onDismissedChange(checked === true)}
        />
        <Label htmlFor={checkboxId} className="min-h-11 flex-1 font-normal">
          {T.tour.dontShow}
        </Label>
      </div>
      {error && <ErrorAlert>{error}</ErrorAlert>}
    </div>
  );
}
