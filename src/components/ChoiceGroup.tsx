import type { ComponentProps } from "react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";

/** Tailwind braucht die Klassennamen ausgeschrieben. */
const COLUMNS: Partial<Record<number, string>> = {
  2: "grid-cols-2",
  3: "grid-cols-3",
  4: "grid-cols-4",
};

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
 * Tipp-Flächen. Jede ist mindestens 44 px hoch, der Text darf umbrechen.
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
      className={cn("grid w-full", COLUMNS[options.length])}
    >
      {options.map((o) => (
        <ToggleGroupItem
          key={o.value}
          value={o.value}
          className={cn(
            "h-auto min-h-11 w-full whitespace-normal",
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
