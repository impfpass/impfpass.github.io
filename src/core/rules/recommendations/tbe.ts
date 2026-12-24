import { ageOn } from "../../dates";
import type { Vaccination } from "../../model";
import {
  addInterval,
  boosterStatus,
  dosesOf,
  impreciseNote,
  nextInSeries,
  precisionOf,
  preferKnownProduct,
  type Interval,
} from "../helpers";
import type { Rule, RuleContext, RuleResult, SourceRef } from "../types";
import { eb4 } from "./eb4";
import { FI_ENCEPUR, FI_FSME_IMMUN } from "./fachinfo";

const SOURCE = eb4(11, "Tab. 2, FSME");

interface Scheme {
  steps: { min: Interval; max: Interval }[];
  /** Alter am Tag der letzten Dosis, ab dem alle 3 Jahre aufgefrischt wird. */
  shortFromAge: number;
  source: SourceRef;
}

// FSME-Schnellschemata werden nicht abgebildet.
const FSME_IMMUN: Scheme = {
  steps: [
    { min: { months: 1 }, max: { months: 3 } },
    { min: { months: 5 }, max: { months: 12 } },
  ],
  shortFromAge: 60,
  source: FI_FSME_IMMUN,
};
const ENCEPUR: Scheme = {
  steps: [
    { min: { days: 14 }, max: { months: 3 } },
    { min: { months: 9 }, max: { months: 12 } },
  ],
  shortFromAge: 50,
  source: FI_ENCEPUR,
};

const FIRST_BOOSTER_YEARS = 3;
const SHORT_YEARS = 3;
// Auslegung: Encepur nennt 5–10 Jahre, umgesetzt wird die untere Grenze.
const LONG_YEARS = 5;

/** Ohne Impfstoff gelten die Werte von FSME-IMMUN. */
const schemeOf = ({ productId }: Vaccination) =>
  productId === "encepur" ? ENCEPUR : FSME_IMMUN;

function nextFor(
  scheme: Scheme,
  doses: Vaccination[],
  last: Vaccination,
  ctx: RuleContext,
): RuleResult {
  const total = scheme.steps.length + 1;
  if (doses.length < total) {
    return {
      ...nextInSeries(doses, scheme.steps, ctx.today, ctx.leadMonths),
      reason: { kind: "indication", indication: "tbe" },
      source: scheme.source,
    };
  }
  const years =
    doses.length === total
      ? FIRST_BOOSTER_YEARS
      : ageOn(ctx.person.birthDate, last.date) >= scheme.shortFromAge
        ? SHORT_YEARS
        : LONG_YEARS;
  const precision = precisionOf(last);
  const dueDate = addInterval(last.date, { years });
  return {
    status: boosterStatus(dueDate, ctx.today, ctx.leadMonths),
    dueDate,
    latestDate: null,
    dose: null,
    timing: "normal",
    reason: {
      kind: "booster",
      lastDate: last.date,
      intervalYears: years,
      ...precision,
    },
    source: scheme.source,
    ...impreciseNote(precision),
  };
}

export const tbeRule: Rule = {
  id: "tbe",
  diseases: ["tbe"],
  source: SOURCE,
  evaluate(ctx): RuleResult {
    if (ctx.person.answers.fsme !== "yes") {
      return {
        status: "not_applicable",
        dueDate: null,
        latestDate: null,
        dose: null,
        timing: "normal",
        reason: { kind: "none" },
      };
    }
    const own = preferKnownProduct(ctx.vaccinations, "tbe");
    const doses = dosesOf(own, "tbe");
    const last = doses.at(-1);
    if (!last) {
      return {
        ...nextInSeries(doses, FSME_IMMUN.steps, ctx.today, ctx.leadMonths),
        reason: { kind: "indication", indication: "tbe" },
        source: SOURCE,
      };
    }
    // Den Impfstoff bestimmt die letzte Dosis. Stehen an ihrem Datum zwei
    // verschiedene, gilt der spätere Termin.
    const schemes = own
      .filter(
        (v) => v.date === last.date && v.datePrecision === last.datePrecision,
      )
      .map(schemeOf);
    return [FSME_IMMUN, ENCEPUR]
      .filter((scheme) => schemes.includes(scheme))
      .map((scheme) => nextFor(scheme, doses, last, ctx))
      .reduce((a, b) => ((b.dueDate ?? "") > (a.dueDate ?? "") ? b : a));
  },
};
