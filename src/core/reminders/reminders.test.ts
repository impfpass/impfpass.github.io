import { describe, expect, it } from "vitest";
import type { Vaccination } from "@/core/model";
import { remindersFor as gtdRemindersFor } from "@/core/gtd/reminders";
import { evaluate } from "@/core/rules/evaluate";
import { RULEBOOK } from "@/core/rules/rulebook";
import type { Recommendation } from "@/core/rules/types";
import { rec } from "@/test/gtd";
import { person, shot } from "@/test/rules";
import { T } from "@/texts";
import { remindersFor } from "./reminders";

const input = (recommendations: Recommendation[]) => ({
  personId: "p1",
  personName: "Anna",
  recommendations,
  leadMonths: 6,
  seasonDay: "09-01",
  rulebook: RULEBOOK,
});

const dueNow = rec({ id: "td", status: "due" });
const booster = rec({
  id: "td",
  status: "protected",
  dueDate: "2030-05-04",
  reason: { kind: "booster", lastDate: "2020-05-04", intervalYears: 10 },
});
const season = rec({
  id: "influenza",
  status: "future",
  timing: "season",
  dueDate: "2027-09-01",
});
const question = rec({
  id: "pneumococcal",
  status: "discuss",
  reason: { kind: "discuss", topic: "chronic", normalAge: null },
});

describe("remindersFor mit übergebenen Texten", () => {
  it("nutzt die übergebenen Texte für Titel, Beschreibung und Checkliste", () => {
    const [one] = remindersFor(input([dueNow]), T.calendar.reminders);
    expect(one.title).toBe(
      "Anna: Impfung gegen Tetanus und Diphtherie, Termin beim Arzt ausmachen",
    );
    expect(one.checklist).toEqual([
      "Termin beim Arzt ausmachen",
      "Impfpass zum Termin mitnehmen",
      "Nach der Impfung in ImpfPass eintragen",
    ]);
    expect(one.description).toBe("Jetzt fällig laut STIKO (Epid Bull 4/2026).");
  });

  it("die ref hängt nicht an den Texten", () => {
    const recs = [dueNow, booster, season, question];
    const calendar = remindersFor(input(recs), T.calendar.reminders);
    const gtd = gtdRemindersFor(input(recs));
    expect(calendar.length).toBeGreaterThan(3);
    expect(calendar.map((r) => r.ref)).toEqual(gtd.map((r) => r.ref));
    expect(calendar.map((r) => r.day)).toEqual(gtd.map((r) => r.day));
    expect(calendar.map((r) => r.title)).toEqual(gtd.map((r) => r.title));
  });

  it("kein Kalender-Text enthält GTD oder die Versionszeile", () => {
    const all = remindersFor(
      input([dueNow, booster, season, question]),
      T.calendar.reminders,
    );
    // Einzel-, Saison- und Sammel-Erinnerung sind dabei.
    expect(all.some((r) => r.title.includes("Saison"))).toBe(true);
    expect(all.some((r) => r.title.includes("Arztbesuch"))).toBe(true);
    const text = JSON.stringify(all);
    expect(text).not.toMatch(/\bGTD\b/);
    expect(text).not.toMatch(/, Stand /);
    expect(text).not.toMatch(/Kalender-Aktion/);
  });
});

describe("Empfehlungen eines Kindes", () => {
  // Chronisch krank, damit auch Karten zum Besprechen dabei sind.
  const child = person("2027-01-14", { chronicIllness: true, fsme: "yes" });
  const recsOn = (today: string, vaccinations = [] as Vaccination[]) =>
    evaluate(child, vaccinations, [], today, RULEBOOK, {
      leadMonths: 6,
      seasonDay: "09-01",
    });
  /** Mit 2, 4 und 6 Monaten: ein unklarer Fall. */
  const unclear = ["2027-03-14", "2027-05-14", "2027-07-14"].map((date) =>
    shot(date, "infanrix-hexa"),
  );

  it.each([
    "2027-01-14",
    "2027-04-10",
    "2027-08-01",
    "2029-01-14",
    "2032-01-14",
    "2039-01-14",
    "2045-01-13",
  ])("ergeben am %s Erinnerungen mit eigener Kennung je Termin", (today) => {
    for (const vaccinations of [[], unclear]) {
      const recs = recsOn(today, vaccinations);
      for (const reminders of [
        remindersFor(input(recs), T.calendar.reminders),
        gtdRemindersFor(input(recs)),
      ]) {
        expect(reminders.length).toBeGreaterThan(0);
        expect(new Set(reminders.map((r) => r.ref)).size).toBe(
          reminders.length,
        );
      }
    }
  });

  it("„nicht mehr vorgesehen“ ergibt keine", () => {
    const expired = recsOn("2032-01-14").filter((r) => r.status === "expired");
    expect(expired.map((r) => r.id)).toEqual(["hib", "rotavirus"]);
    expect(remindersFor(input(expired), T.calendar.reminders)).toEqual([]);
  });
});
