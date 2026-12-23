import { expect, it } from "vitest";
import { addDays, addYears } from "@/core/dates";
import { sha256Hex } from "@/core/formats/sha256";
import { remindersFor as gtdRemindersFor } from "@/core/gtd/reminders";
import type {
  Decision,
  DiseaseId,
  ISODate,
  Person,
  Vaccination,
} from "@/core/model";
import { cardName, combine, partsOf, toCards } from "@/core/rules/combine";
import { evaluate } from "@/core/rules/evaluate";
import { RULEBOOK } from "@/core/rules/rulebook";
import type { Recommendation, RecStatus } from "@/core/rules/types";
import { person, shot } from "@/test/rules";
import { T } from "@/texts";
import { remindersFor, type Reminder, type RemindersInput } from "./reminders";

// Viele zufällige Kinder mit dem echten Regelwerk. Die Startzahl steht fest,
// jeder Lauf ergibt dasselbe.
const CHILDREN = 400;
const TIMEOUT = 30_000;
const YEAR = 365.25;

/** Kleiner Zufallsgenerator (Park-Miller): eine ganze Zahl von 0 bis max - 1. */
function randomFrom(seed: number) {
  let state = seed;
  return (max: number) => {
    state = (state * 48271) % 2147483647;
    return Math.floor((state / 2147483647) * max);
  };
}
const next = randomFrom(20261223);
const pick = <X>(from: readonly X[]): X => from[next(from.length)];
const chance = (percent: number) => next(100) < percent;

/** Die Impfstoffe für Babys stehen mehrfach da, damit oft Serien entstehen. */
const PRODUCTS = [
  ...Array<string>(6).fill("infanrix-hexa"),
  ...Array<string>(3).fill("prevenar-20"),
  ...Array<string>(3).fill("bexsero"),
  "rotarix",
  "rotateq",
  "beyfortus",
  "priorix",
  "varivax",
  "engerix-b",
  "act-hib",
  "boostrix",
  "boostrix-polio",
  "nimenrix",
  "gardasil-9",
  "influvac",
  "comirnaty",
  "encepur",
  "havrix",
];
const DECISIONS: Decision["kind"][] = [
  "declined",
  "not_needed",
  "doctor_recommends",
  "doctor_not_applicable",
];

interface RandomChild {
  who: Person;
  today: ISODate;
  vaccinations: Vaccination[];
  decisions: Decision[];
  leadMonths: number;
  seasonDay: string;
}

function randomChild(): RandomChild {
  const birthDate = addDays("2024-01-01", next(6 * 365));
  // Die Hälfte ist jünger als 3 Jahre, dort passiert am meisten.
  const age = next((chance(50) ? 3 : 18) * YEAR - 2);
  const today = addDays(birthDate, age);
  // Die meisten Dosen liegen in den ersten beiden Lebensjahren.
  const givenAt = () =>
    addDays(
      birthDate,
      Math.min(age, next(chance(70) ? 2 * YEAR : 18 * YEAR - 2)),
    );
  return {
    who: person(birthDate, {
      chronicIllness: chance(25),
      preterm: chance(15),
      fsme: chance(25) ? "yes" : "open",
      job: { animalContact: chance(25), patients: chance(25) },
    }),
    today,
    vaccinations: Array.from({ length: next(12) }, () =>
      shot(
        givenAt(),
        pick(PRODUCTS),
        chance(85) ? "day" : pick(["month", "year"]),
      ),
    ),
    decisions: Array.from({ length: chance(40) ? 1 + next(3) : 0 }, () => ({
      personId: "p1",
      recommendationId: pick(RULEBOOK.childRules).id,
      kind: pick(DECISIONS),
      at: `${addDays(birthDate, next(age + 1))}T10:00:00.000Z`,
    })),
    leadMonths: pick([1, 3, 6, 12]),
    seasonDay: pick(["08-15", "09-01", "10-01"]),
  };
}

function inputAt(child: RandomChild, today: ISODate): RemindersInput {
  const { who, vaccinations, decisions, leadMonths, seasonDay } = child;
  const options = { leadMonths, seasonDay };
  return {
    personId: "p1",
    personName: "Anna",
    recommendations: evaluate(
      who,
      vaccinations,
      decisions,
      today,
      RULEBOOK,
      options,
    ),
    ...options,
    rulebook: RULEBOOK,
    child: { birthDate: who.birthDate, today, vaccinations },
  };
}

const TARGETS: [string, (input: RemindersInput) => Reminder[]][] = [
  ["Kalender", (i) => remindersFor(i, T.calendar.reminders)],
  ["GTD", gtdRemindersFor],
];

const refOf = (...key: (string | number | null)[]) =>
  `ip-${sha256Hex(JSON.stringify(["p1", ...key])).slice(0, 16)}`;

const ACTIVE: RecStatus[] = ["protected", "soon", "due", "overdue", "future"];
const isActive = (r: Recommendation) => ACTIVE.includes(r.status);
/** Karten zum Besprechen haben ein Datum, wenn es ein Regelalter gibt. */
const isDated = (r: Recommendation) =>
  r.dueDate !== null && (isActive(r) || r.status === "discuss");

const dueDatesOf = (recs: Recommendation[]) =>
  recs.map((r) => r.dueDate ?? "").sort();

const germanDate = (text: string): ISODate =>
  text.split(".").reverse().join("-");
const LINE = /^- (.+?)(?:, \d\. Dosis)?(?: \(spätestens [\d.]+\))?$/;

/**
 * Bestandteile einer offenen Dosis der Sechsfach- oder Kombinationsimpfung, die
 * ab dem 2. und vor dem 5. Geburtstag fällig wird.
 */
function combinedParts(
  recs: Recommendation[],
  birthDate: ISODate,
): Recommendation[] {
  const card = combine(recs).find((c) => c.kind === "combined");
  return (card ? partsOf(card) : []).filter(
    (r) =>
      isActive(r) &&
      r.status !== "protected" &&
      r.dose !== null &&
      r.dueDate !== null &&
      r.dueDate >= addYears(birthDate, 2) &&
      r.dueDate < addYears(birthDate, 5),
  );
}

/** Letzte Zeile der gemeinsamen Erinnerungen im Kalender. */
const NOTE =
  "Bis zum Termin können weitere Impfungen dazukommen. Was aktuell ansteht, zeigt ImpfPass.";

/** Wogegen ein Kind vor dem 2. Geburtstag geimpft wird, ohne Grippe und COVID-19. */
const BABY_DISEASES: DiseaseId[] = [
  "tetanus",
  "diphtheria",
  "pertussis",
  "polio",
  "hib",
  "hepatitis_b",
  "pneumococcal",
  "meningococcal_b",
  "rotavirus",
  "rsv_antibody",
  "measles",
  "mumps",
  "rubella",
  "varicella",
  "hepatitis_a",
  "tbe",
];

/** Der Tag der ersten dieser Impfungen seit `from`, als Teil der Kennung. */
const partlyGiven = (
  { vaccinations, today }: NonNullable<RemindersInput["child"]>,
  from: ISODate,
): ISODate[] =>
  vaccinations
    .filter(
      (v) =>
        v.date >= from &&
        v.date <= today &&
        v.diseases.some((disease) => BABY_DISEASES.includes(disease)),
    )
    .map((v) => v.date)
    .sort()
    .slice(0, 1);

type Kind = "joint" | "combined" | "single" | "season" | "questions";

/**
 * Welche Empfehlungen eine Erinnerung abdeckt, abgelesen an Text und Kennung.
 * Null, wenn sie sich nicht erklären lässt.
 */
function explain(
  reminder: Reminder,
  { recommendations: recs, child }: RemindersInput,
): { kind: Kind; recs: Recommendation[] } | null {
  const { ref, title, description, day } = reminder;
  if (title.includes("Impftermin")) {
    const [first, ...rest] = description.split("\n");
    const lines = rest.filter((line) => line !== NOTE);
    const date = germanDate(/^Fällig ab ([\d.]+) laut STIKO:$/.exec(first)![1]);
    const cards = toCards(recs, child!.birthDate, child!.today);
    const covered = lines.flatMap((line) => {
      const name = LINE.exec(line)![1];
      const card = cards.find((c) => cardName(c) === name);
      return card
        ? partsOf(card)
        : recs.filter((r) => T.rec.names[r.id] === name);
    });
    const dates = dueDatesOf(covered);
    // Gezählt wird, seit etwas davon möglich ist.
    const partly = partlyGiven(child!, dates[0]);
    return ref === refOf("appointment", date, ...partly) &&
      day === addDays(date, -28) &&
      dates.at(-1) === date &&
      dates[0] >= day
      ? { kind: "joint", recs: covered }
      : null;
  }
  if (title.includes("Arztbesuch"))
    return {
      kind: "questions",
      recs: recs.filter((r) => r.status === "discuss"),
    };
  const label = /, Saison (\d{4}\/\d{2}),/.exec(title)?.[1];
  const own = recs.find(
    (r) =>
      ref ===
      (label
        ? refOf(r.id, null, label)
        : refOf(r.id, r.dose?.number ?? null, r.dueDate)),
  );
  if (own) return { kind: label ? "season" : "single", recs: [own] };
  const card = combine(recs).find((c) => c.kind === "combined");
  const [part] = card ? partsOf(card) : [];
  return card &&
    title.startsWith(`Anna: ${cardName(card)}, `) &&
    ref === refOf("combination", part.dose?.number ?? null, part.dueDate)
    ? { kind: "combined", recs: partsOf(card) }
    : null;
}

/** Ist die Impfung an diesem Tag noch erlaubt und nicht überfällig? */
const inTime = ({ latestDate, overdueFrom }: Recommendation, day: ISODate) =>
  (!latestDate || day <= latestDate) && (!overdueFrom || day < overdueFrom);

/** Was an den Erinnerungen eines Kindes nicht stimmt. */
function problemsOf(
  reminders: Reminder[],
  input: RemindersInput,
  seen: Set<Kind>,
): string[] {
  const { recommendations: recs, child } = input;
  const problems: string[] = [];
  if (new Set(reminders.map((r) => r.ref)).size !== reminders.length)
    problems.push("Kennung doppelt");
  if (
    /undefined|null/.test(
      JSON.stringify(reminders.map((r) => ({ ...r, day: "" }))),
    )
  )
    problems.push("undefined oder null im Text");

  const covering = new Map<Recommendation, Kind[]>();
  const visits: Recommendation[][] = [];
  for (const reminder of reminders) {
    const explained = explain(reminder, input);
    if (!explained) {
      problems.push(`nicht erklärt: ${reminder.title}`);
      continue;
    }
    seen.add(explained.kind);
    if (explained.kind === "questions") continue;
    if (explained.kind === "joint") {
      visits.push(explained.recs);
      const day = dueDatesOf(explained.recs).at(-1)!;
      for (const r of explained.recs)
        if (!inTime(r, day))
          problems.push(
            `${r.id}: am Termin ${day} zu spät (spätestens ${r.latestDate}, überfällig ab ${r.overdueFrom})`,
          );
    }
    for (const r of explained.recs)
      covering.set(r, [...(covering.get(r) ?? []), explained.kind]);
  }

  // Der nächste Arzttermin beginnt erst mehr als 28 Tage nach dem Beginn davor,
  // außer für eine der Impfungen davor wäre es dann zu spät.
  const start = (visit: Recommendation[]) => dueDatesOf(visit)[0];
  visits.sort((a, b) => start(a).localeCompare(start(b)));
  visits.forEach((visit, i) => {
    const day = start(visit);
    const before = visits[i - 1];
    if (
      before &&
      day <= addDays(start(before), 28) &&
      before.every((r) => inTime(r, day))
    )
      problems.push(`zu viele Arzttermine: ${start(before)} ${day}`);
  });

  const combined = combinedParts(recs, child!.birthDate);
  for (const r of recs) {
    const kinds = (covering.get(r) ?? []).join(" ");
    const infant =
      r.dueDate !== null && r.dueDate < addYears(child!.birthDate, 2);
    const undated =
      r.dueDate === null && (r.status === "due" || r.status === "overdue");
    let expected = undated ? "single" : "";
    if (isDated(r)) {
      if (r.timing === "season") expected = "season season season";
      else if (r.seasonFrom) expected = "single season season season";
      else if (infant && r.status !== "discuss") expected = "joint";
      else expected = combined.includes(r) ? "combined" : "single";
    }
    if (kinds !== expected)
      problems.push(`${r.id} ${r.status} ${r.dueDate}: „${kinds}“`);
  }
  return problems;
}

it(
  `${CHILDREN} zufällige Kinder: jede Empfehlung mit Termin hat genau eine Erinnerung, kein Arzttermin liegt zu spät, Kennungen und Tage bleiben am nächsten Tag gleich`,
  () => {
    const problems: string[] = [];
    const seen = new Set<Kind>();
    let compared = 0;
    for (let n = 0; n < CHILDREN; n++) {
      const child = randomChild();
      const today = inputAt(child, child.today);
      const tomorrow = inputAt(child, addDays(child.today, 1));
      const same =
        JSON.stringify(today.recommendations) ===
        JSON.stringify(tomorrow.recommendations);
      // Tage, an denen etwas abläuft, unklar oder fällig wird, bleiben mit Absicht
      // außen vor: Was wegfällt, kann den Termin seiner Gruppe verschieben. Der Rest
      // bekommt dann einmal eine neue Erinnerung.
      if (same) compared += 1;
      for (const [target, run] of TARGETS) {
        const reminders = run(today);
        const found = problemsOf(reminders, today, seen);
        const refsAndDays = (all: Reminder[]) =>
          all.map((r) => `${r.ref} ${r.day}`).join();
        if (same && refsAndDays(run(tomorrow)) !== refsAndDays(reminders))
          found.push("am nächsten Tag andere Kennungen oder Tage");
        problems.push(
          ...found.map(
            (text) =>
              `Kind ${n}, geb. ${child.who.birthDate}, am ${child.today}, ${target}: ${text}`,
          ),
        );
      }
    }
    expect(problems).toEqual([]);
    // Die Stichprobe enthält jede Art von Erinnerung und genug gleiche Tage.
    expect([...seen].sort()).toEqual([
      "combined",
      "joint",
      "questions",
      "season",
      "single",
    ]);
    expect(compared).toBeGreaterThan(CHILDREN * 0.8);
  },
  TIMEOUT,
);
