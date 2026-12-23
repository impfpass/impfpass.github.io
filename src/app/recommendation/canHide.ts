import type { Recommendation, RecStatus } from "@/core/rules/types";

/** Ausblenden nur, wenn etwas ansteht: nicht bei grünen und grauen Einträgen. */
const PENDING: readonly RecStatus[] = ["overdue", "due", "soon", "discuss"];

/** Bietet die Seite „Möchte ich nicht“ und „Nicht nötig“ an? */
export const canHide = ({ id, status }: Recommendation): boolean =>
  PENDING.includes(status) ||
  // Ob die Mutter geimpft wurde, steht lange vor der Saison fest.
  (id === "rsv_antibody" && status === "future");
