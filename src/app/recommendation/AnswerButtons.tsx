import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ignoreHeldEnter } from "../doubleTap";

/**
 * Antworten als Knöpfe, die gewählte ist gedrückt. Auf dem Handy stehen sie
 * untereinander; `className` ordnet sie auf breiteren Bildschirmen an.
 */
export function AnswerButtons<Key extends string>({
  options,
  selected,
  onSelect,
  className,
  ...label
}: {
  options: readonly { key: Key; label: string }[];
  selected: Key;
  onSelect: (key: Key) => void;
  className: string;
} & ({ "aria-label": string } | { "aria-labelledby": string })) {
  return (
    <div
      className={cn("grid gap-2", className)}
      role="group"
      onKeyDown={ignoreHeldEnter}
      {...label}
    >
      {options.map((o) => (
        <Button
          key={o.key}
          type="button"
          variant={o.key === selected ? "default" : "outline"}
          aria-pressed={o.key === selected}
          onClick={() => onSelect(o.key)}
        >
          {o.label}
        </Button>
      ))}
    </div>
  );
}
