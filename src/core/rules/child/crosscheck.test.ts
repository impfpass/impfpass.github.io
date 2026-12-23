/**
 * Gegenprüfung der Regeln für Kinder. Die Erwartungen in `crosscheck.cases.ts`
 * stammen aus einer unabhängigen Ableitung aus Epid. Bull. 4/2026 und 37/2026
 * vom 23.12.2026, ohne Kenntnis des Codes. Wo ein Kommentar steht, gilt
 * stattdessen der Wert der App, aus dem genannten Grund. Eine Abweichung wird
 * am STIKO-Text geklärt, nicht durch Anpassen der Zahl.
 *
 * Die Ableitung kennt weniger Unterscheidungen als die App. Von ihr stammen
 * daher: „future“ oder „soon“ für „nicht dran“ (Vorlauf nach dem Entwurf),
 * „expired“ oder „not_applicable“ für „nicht mehr vorgesehen“ und ob eine
 * Dosisnummer dasteht. „Nicht dran“ kann auch „protected <Tag>“ sein, wenn bis
 * zu einer Auffrischung Schutz besteht. Der letzte mögliche Tag („bis“) wird nur
 * bei Rotaviren und RSV verglichen.
 */
import { describe, expect, it } from "vitest";
import type { Decision } from "@/core/model";
import { freeShot, person, shot } from "@/test/rules";
import { evaluate } from "../evaluate";
import { RULEBOOK } from "../rulebook";
import type { Recommendation } from "../types";
import { CASES, type CrosscheckCase } from "./crosscheck.cases";

const format = (r: Recommendation) =>
  [
    r.status,
    r.dose && `${r.dose.number}/${r.dose.of}`,
    r.dueDate,
    r.latestDate && `bis ${r.latestDate}`,
  ]
    .filter(Boolean)
    .join(" ");

/** Die Empfehlungen, die verglichen werden; die übrigen (COVID-19, FSME …) fehlen. */
function actual(c: CrosscheckCase) {
  const child = person(c.born, {
    chronicIllness: c.ill ?? false,
    preterm: c.preterm,
  });
  const vaccinations = c.given.map(([date, product]) =>
    product ? shot(date, product) : freeShot(date, ["rotavirus"]),
  );
  const decisions: Decision[] = c.ill
    ? (["influenza", "pneumococcal"] as const).map((recommendationId) => ({
        personId: child.id,
        recommendationId,
        kind: "doctor_recommends",
        at: `${c.today}T09:00:00.000Z`,
      }))
    : [];
  const all = evaluate(child, vaccinations, decisions, c.today, RULEBOOK, {
    leadMonths: 6,
    seasonDay: "09-01",
  });
  return Object.fromEntries(
    all.filter((r) => r.id in c.expected).map((r) => [r.id, format(r)]),
  );
}

describe("Gegenprüfung der Regeln für Kinder mit dem STIKO-Text", () => {
  it.each(CASES)("$name", (c) => {
    expect(actual(c)).toStrictEqual(c.expected);
  });
});
