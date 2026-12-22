import { addDays, addMonths, addYears } from "../../dates";
import type { ISODate } from "../../model";
import { dosesOf } from "../helpers";
import { eb37 } from "../recommendations/eb37";
import type { Note, Rule } from "../types";
import {
  childStatus,
  complete,
  expired,
  laterOf,
  NOT_APPLICABLE,
} from "./status";

const NOTES: Note[] = [
  { kind: "mother_vaccinated" },
  { kind: "rsv_infection" },
];

/** Ältere Kinder konnten den Schutz oft gar nicht bekommen, es gibt ihn erst seit 2024. */
const EXPIRED_UNTIL_AGE = 2;

/**
 * Die STIKO schreibt „im Herbst vor Beginn“ der Saison und nennt für sie „in der
 * Regel“ Oktober bis März (S. 3 und 4). 1. September und 31. März hat Claude
 * festgelegt.
 */
function firstSeason(birthDate: ISODate): {
  due: ISODate;
  overdueFrom: ISODate;
  end: ISODate;
} {
  const year = Number(birthDate.slice(0, 4));
  const month = Number(birthDate.slice(5, 7));
  const end = `${month <= 3 ? year : year + 1}-03-31`;
  const bornInSeason = month <= 3 || month >= 10;
  return bornInSeason
    ? // Bis zur U2, also bis zum 10. Lebenstag; der Tag der Geburt ist der erste.
      { due: birthDate, overdueFrom: addDays(birthDate, 10), end }
    : {
        due: laterOf(birthDate, `${year}-09-01`),
        overdueFrom: laterOf(addMonths(birthDate, 1), `${year}-10-01`),
        end,
      };
}

export const childRsvAntibodyRule: Rule = {
  id: "rsv_antibody",
  diseases: ["rsv_antibody"],
  source: eb37(3, "Anmerkungen zur Umsetzung"),
  evaluate(ctx) {
    const { birthDate } = ctx.person;
    const { due, overdueFrom, end } = firstSeason(birthDate);
    // Eine Dosis genügt, egal wann und wie genau sie eingetragen ist.
    const given = dosesOf(ctx.vaccinations, "rsv_antibody").length > 0;
    if (ctx.today > end)
      return given || ctx.today >= addYears(birthDate, EXPIRED_UNTIL_AGE)
        ? NOT_APPLICABLE
        : expired("rsv_antibody", 0, NOTES);
    if (given) return complete();
    return {
      status: childStatus(due, overdueFrom, ctx),
      dueDate: due,
      latestDate: end,
      overdueFrom,
      dose: null,
      timing: "normal",
      reason: { kind: "rsv_antibody" },
      notes: NOTES,
    };
  },
};
