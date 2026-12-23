import type { ComponentProps } from "react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import { WHOLE_WORDS } from "@/lib/wholeWords";

type Labelling = Pick<
  ComponentProps<typeof ToggleGroup>,
  "aria-label" | "aria-labelledby" | "aria-describedby"
>;

// Der Typ der Werte kommt allein aus `options`.
type ChoiceGroupProps<T extends string> = Labelling & {
  options: readonly { value: T; label: string }[];
} & (
    | {
        /** Ein zweiter Tipp auf die gewählte Möglichkeit hebt die Auswahl auf. */
        clearable: true;
        value: NoInfer<T> | undefined;
        onChange(value: NoInfer<T> | undefined): void;
      }
    | {
        clearable?: false;
        /** `undefined`: Noch ist nichts gewählt. */
        value: NoInfer<T> | undefined;
        onChange(value: NoInfer<T>): void;
      }
  );

/**
 * Auswahl aus zwei bis vier Möglichkeiten als Reihe gleich breiter
 * Tipp-Flächen. Jede ist mindestens 44 px hoch, der Text darf zwischen den
 * Wörtern umbrechen. Ist die Reihe zu schmal, wird sie zu zweien.
 * Ohne `clearable` lässt sich eine Wahl nur wechseln, nicht aufheben.
 */
export function ChoiceGroup<T extends string>(props: ChoiceGroupProps<T>) {
  const { options, value } = props;

  function change(next: string) {
    const chosen = options.find((o) => o.value === next)?.value;
    if (chosen !== undefined) props.onChange(chosen);
    else if (props.clearable) props.onChange(undefined);
  }

  return (
    <ToggleGroup
      type="single"
      variant="outline"
      spacing={1}
      value={value ?? ""}
      onValueChange={change}
      aria-label={props["aria-label"]}
      aria-labelledby={props["aria-labelledby"]}
      aria-describedby={props["aria-describedby"]}
      className="w-full flex-wrap items-stretch"
    >
      {options.map((o) => (
        <ToggleGroupItem
          key={o.value}
          value={o.value}
          className={cn(
            WHOLE_WORDS,
            // Gewählt wie ein gedrückter Knopf. Mit dem Fokus gehört der Rand
            // dem Fokusring, sonst ginge er auf der dunklen Fläche unter.
            "data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:not-focus-visible:border-primary",
            "data-[state=on]:hover:bg-primary/90 data-[state=on]:hover:text-primary-foreground",
          )}
        >
          {o.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
