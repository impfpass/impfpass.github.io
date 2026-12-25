import {
  CircleAlert,
  CircleCheck,
  CircleDashed,
  Clock,
  TriangleAlert,
} from "lucide-react";

/** Farbe und Symbol je Gruppe; `dot` ist die Farbe als Fläche. */
export const STYLE = {
  red: {
    Icon: TriangleAlert,
    color: "text-red-600 dark:text-red-400",
    border: "border-l-red-600 dark:border-l-red-400",
    dot: "bg-red-600 dark:bg-red-400",
  },
  orange: {
    Icon: CircleAlert,
    color: "text-orange-600 dark:text-orange-400",
    border: "border-l-orange-600 dark:border-l-orange-400",
    dot: "bg-orange-600 dark:bg-orange-400",
  },
  yellow: {
    Icon: Clock,
    color: "text-yellow-650 dark:text-yellow-400",
    border: "border-l-yellow-650 dark:border-l-yellow-400",
    dot: "bg-yellow-650 dark:bg-yellow-400",
  },
  green: {
    Icon: CircleCheck,
    color: "text-green-600 dark:text-green-400",
    border: "border-l-green-600 dark:border-l-green-400",
  },
  grey: {
    Icon: CircleDashed,
    color: "text-muted-foreground",
    border: "border-l-muted-foreground",
  },
} as const;
