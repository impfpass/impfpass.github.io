import { formatDate } from "@/core/dates";
import { enteredDoses } from "@/core/rules/enteredDoses";
import type { Note, Recommendation } from "@/core/rules/types";
import type { PersonTexts } from "@/texts";
import { canHide } from "./canHide";

/**
 * Die Begründung einer Empfehlung, ein Eintrag je Absatz. `targetGroup` ist die
 * Zielgruppe aus der Regel, sie steht nur bei Karten zum Besprechen.
 */
export function reasonTexts(
  rec: Recommendation,
  P: PersonTexts,
  targetGroup?: string,
): string[] {
  const R = P.rec.detail.reason;
  const r = rec.reason;
  switch (r.kind) {
    case "booster":
      return [
        R.booster(
          formatDate(r.lastDate, r.lastPrecision ?? "day"),
          r.intervalYears,
          r.lastPrecision === undefined,
        ),
      ];
    case "after_dose":
      return [
        R.afterDose(
          formatDate(r.lastDate, r.lastPrecision ?? "day"),
          r.intervalYears,
          r.lastPrecision === undefined,
        ),
      ];
    case "age":
      return [R.age(r.age)];
    case "with_td":
      return [R.withTd];
    case "series":
      return [R.series(r.given, r.total)];
    case "catch_up":
      return [R.catchUp(r.given, r.total)];
    case "started":
      return [R.started(r.given, r.total)];
    case "rapid":
      return [R.rapid];
    case "season":
      return [R.season(r.label), ...(r.causes ?? []).map((cause) => R[cause])];
    case "indication":
      return [R[r.indication]];
    case "complete":
      // Der RSV-Schutz ist eine einzelne Gabe, keine Impfserie.
      return [rec.id === "rsv_antibody" ? R.rsvAntibodyGiven : R.complete];
    case "long_protection":
      return [R.longProtection];
    case "discuss": {
      if (r.topic === "unclear") return [R.unclear(r.cause)];
      const D = P.overview.discuss;
      const normal =
        r.normalAge === null ? D.noNormal : D.normalAge(r.normalAge);
      return [
        r.complete ? R.complete : normal,
        ...(r.topic === "serology" ? [D.serology] : []),
        ...(targetGroup ? [D.targetGroup(targetGroup)] : []),
      ];
    }
    case "schedule": {
      const text = r.preterm ? R.schedulePreterm : R.schedule;
      return [text(r.ages, enteredDoses(rec))];
    }
    case "booster_age":
      return [R.boosterAge(r.from, r.to)];
    case "booster_range":
      return [
        R.boosterRange(
          formatDate(r.lastDate, r.lastPrecision ?? "day"),
          r.lastPrecision === undefined,
        ),
      ];
    case "polio_booster":
      return [r.lateClosing ? R.polioLateClosing : R.polioBooster];
    case "acwy":
      return [R.acwy];
    case "hpv":
      return [r.adult ? R.hpvAdult : R.hpv];
    case "rotavirus":
      return [R.rotavirus];
    case "rsv_antibody":
      return [R.rsvAntibody];
    case "expired":
      return [R.expired(r.cause, enteredDoses(rec))];
    case "none":
      return [R.none];
  }
}

/** Auch ausgeblendet oder zum Besprechen kann die Serie vollständig sein. */
const isComplete = ({ status, reason }: Recommendation) =>
  status === "protected" ||
  reason.kind === "complete" ||
  (reason.kind === "discuss" &&
    reason.topic !== "unclear" &&
    reason.complete === true);

/** Die Hinweise der Regel, die zum Stand der Empfehlung passen. */
export function shownNotes(rec: Recommendation): Note[] {
  const { notes = [], status, dueDate, reason } = rec;
  const hidden = status === "declined" || status === "not_needed";
  return notes.filter((note) => {
    switch (note.kind) {
      case "not_counted":
        return (
          note.because !== "unknown" &&
          !hidden &&
          status !== "expired" &&
          !isComplete(rec)
        );
      case "maybe_preterm":
        return !isComplete(rec);
      case "influenza_two_doses":
      case "pneumococcal_product":
      case "early_booster":
      case "catch_up_until":
        return !hidden;
      case "imprecise":
        // Der Satz spricht vom nächsten Termin.
        return dueDate !== null && !hidden;
      case "acwy_earlier":
        // „Diese“ meint die Impfung ab 12, eine Karte davor eine frühere.
        return reason.kind !== "discuss";
      case "mother_vaccinated":
      case "rsv_infection":
        // Der erste nennt den Knopf „Nicht nötig“.
        return canHide(rec);
      default:
        return true;
    }
  });
}

export function noteText(note: Note, P: PersonTexts): string {
  const N = P.rec.detail.notes;
  switch (note.kind) {
    case "not_counted":
      return note.because === "age"
        ? N.tooYoung(note.count)
        : N.notCounted(note.count);
    case "maybe_preterm":
      return N.maybePreterm;
    case "imprecise":
      return N.imprecise;
    case "early_booster":
      return N.earlyBooster;
    case "catch_up_until":
      return N.catchUpUntil(note.age);
    case "menb_continued":
      return N.menbContinued;
    case "acwy_earlier":
      return N.acwyEarlier;
    case "hepb_job":
      return N.hepbJob;
    case "practice_open":
      return note.beforeNext ? N.practiceOpenBefore : N.practiceOpen;
    case "mmr_varicella_gap":
      return N.mmrVaricellaGap;
    case "too_close":
      return N.tooClose(note.other);
    case "measles_proof":
      return N.measlesProof;
    case "early_daycare":
      return N.earlyDaycare;
    case "mother_vaccinated":
      return N.motherVaccinated;
    case "rsv_infection":
      return N.rsvInfection;
    case "spleen":
      return N.spleen;
    case "influenza_two_doses":
      return N.influenzaTwoDoses;
    case "pneumococcal_product":
      return N.pneumococcalProduct;
  }
}
