import type { Vaccination } from "../../model";
import { ageOrDoctor, latestAfter } from "../ageOrDoctor";
import { compareDoses, precisionOf, preferKnownProduct } from "../helpers";
import type { Rule, RuleResult } from "../types";
import { eb4 } from "./eb4";

const SOURCE = eb4(17, "Tab. 2, Pneumokokken, Kategorie S");
const DISCUSS_SOURCE = eb4(31, "Kap. 3.2, Pneumokokken, Indikationsimpfung");
const AGE = 60;

/** PCV10, PCV13 und PCV15. */
const CONJUGATES = ["synflorix", "prevenar-13", "vaxneuvance"];

/** Eine Dosis PCV20 genügt, eine Wiederholung empfiehlt die STIKO nicht (S. 17). */
export function hasPcv20(doses: Vaccination[]): boolean {
  // offen: Capvaxive (PCV21) zählt wie PCV20, die STIKO nennt PCV21 nicht.
  return doses.some(
    (d) => d.productId === "prevenar-20" || d.productId === "capvaxive",
  );
}

/** Wie viele Jahre nach dieser Dosis PCV20 frühestens kommt. */
export function pcv20IntervalYears({ productId }: Vaccination): number {
  // offen: nach PCV13/PCV15 1 Jahr gilt laut STIKO für die Indikationsgruppe,
  // für die Standardgruppe ab 60 sagt sie nichts.
  const conjugate = productId !== null && CONJUGATES.includes(productId);
  // Auslegung: Eintrag ohne Impfstoff zählt wie PPSV23 (6 Jahre).
  return conjugate ? 1 : 6;
}

/** Die Dosis, die den Termin für PCV20 bestimmt, mit ihrem Abstand (S. 17). */
const pneumococcalAfter = (doses: Vaccination[]) =>
  latestAfter(
    doses
      // Bei gleichem Termin nennt die Begründung die spätere Dosis.
      .toSorted((a, b) => compareDoses(b, a))
      .map((v) => ({
        lastDate: v.date,
        ...precisionOf(v),
        intervalYears: pcv20IntervalYears(v),
      })),
  );

export const pneumococcalRule: Rule = {
  id: "pneumococcal",
  diseases: ["pneumococcal"],
  source: SOURCE,
  discussTopic: "chronic",
  discussEarlier: true,
  discussTargetGroup:
    "Kinder, Jugendliche und Erwachsene mit erhöhter gesundheitlicher Gefährdung infolge einer Grunderkrankung",
  evaluate(ctx): RuleResult {
    // Auch am selben Tag zählt jeder bekannte Impfstoff: PCV20 genügt, PPSV23
    // verlangt den längeren Abstand, gleich welcher zuerst in der Liste steht.
    const doses = preferKnownProduct(ctx.vaccinations, "pneumococcal");
    if (hasPcv20(doses)) {
      return {
        status: "protected",
        dueDate: null,
        latestDate: null,
        dose: null,
        timing: "normal",
        reason: { kind: "complete" },
        source: SOURCE,
      };
    }
    return ageOrDoctor(ctx, {
      age: AGE,
      discussFrom: 18,
      source: SOURCE,
      discussSource: DISCUSS_SOURCE,
      after: pneumococcalAfter(doses),
    });
  },
};
