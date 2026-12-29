import type { UnclearCause } from "./core/rules/types";
import { personTexts, T } from "./texts";

/** Alle Texte und Textfunktionen mit ihrem Pfad, etwa „answers.chronic“. */
function leaves(node: unknown, path = ""): [string, unknown][] {
  if (typeof node !== "object" || node === null) return [[path, node]];
  return Object.entries(node).flatMap(([key, value]) =>
    leaves(value, path ? `${path}.${key}` : key),
  );
}

const UNCLEAR: UnclearCause[] = [
  { kind: "last_gap", months: 6 },
  { kind: "birth_dose" },
  { kind: "rotavirus_start" },
  { kind: "rotavirus_product" },
  { kind: "rotavirus_mixed" },
];
const EXPIRED = [
  "rotavirus",
  "rotarix",
  "rsv_antibody",
  "pneumococcal",
  "hib",
  "meningococcal_b",
] as const;

/** Beispiele für Funktionen, denen Zahlen nicht genügen. */
const SAMPLES: Record<string, unknown[][]> = {
  "rec.detail.reason.schedule": [[[2, 4, 11], 1]],
  "rec.detail.reason.schedulePreterm": [[[2, 3, 4, 11], 2]],
  "rec.detail.reason.unclear": UNCLEAR.map((cause) => [cause]),
  "rec.detail.reason.expired": EXPIRED.map((cause) => [cause, 2]),
  "rec.detail.notes.tooClose": [["measles"], ["varicella"]],
};

function rendered(path: string, leaf: unknown): string {
  if (typeof leaf !== "function") return String(leaf);
  const samples = SAMPLES[path] ?? [Array<number>(leaf.length).fill(2)];
  return samples.map((args) => String(leaf(...args))).join("\n");
}

const adult = new Map(
  leaves({ answers: T.answers, overview: T.overview, rec: T.rec }),
);
const textsFor = (audience: "pediatric" | "doctor") =>
  new Map(
    leaves(personTexts(audience)).map(([path, leaf]) => [
      path,
      rendered(path, leaf),
    ]),
  );
const pediatric = textsFor("pediatric");
const doctor = textsFor("doctor");

const P = personTexts("pediatric");
const R = P.rec.detail.reason;
const N = P.rec.detail.notes;

it("unter 15 „Kinderarztpraxis“, ab 15 „Arztpraxis“, bei Erwachsenen unverändert", () => {
  const all = [...pediatric.values()];
  expect(
    all.filter((t) => t.includes("Kinderarztpraxis")).length,
  ).toBeGreaterThan(15);
  expect(all.filter((t) => t.includes("Arztpraxis"))).toEqual([]);

  // Ab 15 ändert sich nur die Praxis und die Überschrift über den Berufsfragen.
  expect(P.answers.jobTitle).toBe("Tierkontakt");
  expect(personTexts("doctor").answers.jobTitle).toBe("Beruf und Tierkontakt");
  for (const [path, text] of pediatric)
    if (path !== "answers.jobTitle")
      expect([path, doctor.get(path)]).toEqual([
        path,
        text.replaceAll("Kinderarztpraxis", "Arztpraxis"),
      ]);

  const forAdults = new Map(leaves(personTexts("adult")));
  for (const [path, leaf] of adult) expect(forAdults.get(path)).toBe(leaf);
  for (const [path, leaf] of adult)
    expect(rendered(path, leaf)).not.toMatch(/Kinderarztpraxis|dein Kind/i);
});

it("in keinem Kindertext steht „dein Arzt“, „deine Ärztin“ oder „Ich “", () => {
  const changed = [...pediatric].filter(
    ([path, text]) =>
      !adult.has(path) || rendered(path, adult.get(path)) !== text,
  );
  expect(changed.length).toBeGreaterThan(40);
  expect(
    changed.filter(([, text]) =>
      /dein(e[rsmn]?)? (Arzt|Ärzt)|\bIch |\bmir\b/.test(text),
    ),
  ).toEqual([]);
});

it("kein Text an die Eltern hat Lücken oder doppelte Leerzeichen", () => {
  for (const [path, text] of [...pediatric, ...doctor])
    expect([path, text]).toEqual([
      path,
      expect.not.stringMatching(/undefined|null|NaN|\[object| {2}|^ | $/),
    ]);
});

it("Serie nach Kalender: nennt die Alter und die Zahl der Dosen, ohne Dosis nur die Alter", () => {
  const plan =
    "Die STIKO empfiehlt die Impfung im Alter von 2, 4 und 11 Monaten.";
  expect(R.schedule([2, 4, 11], 0)).toBe(plan);
  expect(R.schedule([2, 4, 11], 1)).toBe(`${plan} Eingetragen ist 1 Dosis.`);
  expect(R.schedule([2, 4, 11], 2)).toBe(`${plan} Eingetragen sind 2 Dosen.`);
  expect(R.schedule([11, 15], 0)).toBe(
    "Die STIKO empfiehlt die Impfung im Alter von 11 und 15 Monaten.",
  );
  expect(R.schedulePreterm([2, 3, 4, 11], 2)).toBe(
    "Die STIKO empfiehlt die Impfung nach einer Frühgeburt im Alter von 2, 3, 4 und 11 Monaten. Eingetragen sind 2 Dosen.",
  );
});

it("Nachholen: zählt die Impfungen der Grundimmunisierung; reicht eine und fehlt sie, steht das da", () => {
  const rest =
    "der Grundimmunisierung. Fehlende werden nachgeholt, ohne neu anzufangen. Stehen frühere Impfungen in einem anderen Impfpass, trag sie hier ein, auch wenn nur das Jahr bekannt ist.";
  expect(R.catchUp(1, 3)).toBe(`Eingetragen ist 1 von 3 Impfungen ${rest}`);
  expect(R.catchUp(2, 3)).toBe(`Eingetragen sind 2 von 3 Impfungen ${rest}`);
  expect(R.catchUp(0, 3)).toBe(`Eingetragen sind 0 von 3 Impfungen ${rest}`);
  expect(R.catchUp(0, 1)).toBe(
    "Noch keine Dosis eingetragen. In diesem Alter reicht eine Dosis.",
  );
});

it("angefangene Serie: „ist“ bei einer Impfung", () => {
  const rest =
    "Eine angefangene Serie wird zu Ende geführt, fehlende Impfungen werden nachgeholt, ohne neu anzufangen.";
  expect(R.started(1, 3)).toBe(`Eingetragen ist 1 von 3 Impfungen. ${rest}`);
  expect(R.started(1, 2)).toBe(`Eingetragen ist 1 von 2 Impfungen. ${rest}`);
  expect(R.started(2, 3)).toBe(`Eingetragen sind 2 von 3 Impfungen. ${rest}`);
});

it("Zahl der Impfungen bei Erwachsenen: „ist“ nur bei einer", () => {
  const { series, catchUp, started } = T.rec.detail.reason;
  for (const text of [series, catchUp, started]) {
    expect(text(0, 3)).toMatch(/^Eingetragen sind 0 von 3 Impfungen[. ]/);
    expect(text(1, 3)).toMatch(/^Eingetragen ist 1 von 3 Impfungen[. ]/);
    expect(text(2, 3)).toMatch(/^Eingetragen sind 2 von 3 Impfungen[. ]/);
    expect(text(0, 1)).toMatch(/^Eingetragen sind 0 von 1 Impfung[. ]/);
  }
});

it("letzte Impfung: „am“ steht nur vor einem Tag", () => {
  expect(R.booster("01.02.2036", 10)).toBe(
    "Letzte Impfung am 01.02.2036. Die nächste Auffrischung ist 10 Jahre danach vorgesehen.",
  );
  expect(R.booster("2036", 10, false)).toBe(
    "Letzte Impfung 2036. Die nächste Auffrischung ist 10 Jahre danach vorgesehen.",
  );
  expect(R.boosterRange("01.10.2032")).toBe(
    "Letzte Impfung am 01.10.2032. Die STIKO empfiehlt die nächste Auffrischung 5 bis 10 Jahre danach.",
  );
  expect(R.boosterRange("10/2032", false)).toBe(
    "Letzte Impfung 10/2032. Die STIKO empfiehlt die nächste Auffrischung 5 bis 10 Jahre danach.",
  );
});

it("frühere Impfung: „vom“ steht nur vor einem Tag", () => {
  const { afterDose } = T.rec.detail.reason;
  expect(afterDose("01.03.2024", 6)).toBe(
    "Eingetragen ist eine Impfung vom 01.03.2024. Die STIKO empfiehlt die nächste frühestens 6 Jahre danach.",
  );
  expect(afterDose("2024", 6, false)).toBe(
    "Eingetragen ist eine Impfung von 2024. Die STIKO empfiehlt die nächste frühestens 6 Jahre danach.",
  );
  expect(afterDose("03/2024", 1, false)).toBe(
    "Eingetragen ist eine Impfung von 03/2024. Die STIKO empfiehlt die nächste frühestens 1 Jahr danach.",
  );
});

it("Antwort der Praxis zu Dosen: Überschrift in der Ein- und Mehrzahl", () => {
  const headings = (audience: "pediatric" | "doctor" | "adult") =>
    [1, 2].map(personTexts(audience).rec.detail.doseAnswer);
  expect(headings("pediatric")).toEqual([
    "Antwort der Kinderarztpraxis zu dieser Dosis",
    "Antwort der Kinderarztpraxis zu diesen Dosen",
  ]);
  expect(headings("doctor")).toEqual([
    "Antwort der Arztpraxis zu dieser Dosis",
    "Antwort der Arztpraxis zu diesen Dosen",
  ]);
  expect(headings("adult")).toEqual([
    "Antwort deiner Ärztin oder deines Arztes zu dieser Dosis",
    "Antwort deiner Ärztin oder deines Arztes zu diesen Dosen",
  ]);
});

it("nicht mehr vorgesehen: vor dem Grund steht die Zahl der Dosen, wenn es welche gibt", () => {
  expect(R.expired("hib", 0)).toBe(
    "Die Impfung wird nur bis zum 5. Geburtstag nachgeholt.",
  );
  expect(R.expired("pneumococcal", 1)).toBe(
    "Eingetragen ist 1 Dosis. Allen Kindern empfiehlt die STIKO die Impfung nur bis zum 2. Geburtstag.",
  );
  expect(R.expired("rotavirus", 2)).toBe(
    "Eingetragen sind 2 Dosen. Die Impfung muss bis zum Alter von 32 Wochen abgeschlossen sein. Das ist jetzt nicht mehr möglich.",
  );
  expect(R.expired("rotarix", 1)).toBe(
    "Eingetragen ist 1 Dosis. Die Impfung muss bis zum Alter von 24 Wochen abgeschlossen sein. Das ist jetzt nicht mehr möglich.",
  );
});

it.each([3, 5, 6, 12] as const)(
  "unklar wegen des Abstands: nennt zweimal %i Monate",
  (months) => {
    expect(R.unclear({ kind: "last_gap", months })).toBe(
      `Zwischen den letzten beiden Dosen lagen weniger als ${months} Monate. Damit der Schutz lange hält, sollen es mindestens ${months} sein. Ob noch eine Dosis nötig ist, entscheidet die Kinderarztpraxis.`,
    );
  },
);

it("nicht zählende Dosen stehen in der Ein- und Mehrzahl da, mit dem passenden Grund", () => {
  expect(N.notCounted(1)).toBe(
    "Eine eingetragene Dosis zählt nicht mit, weil der Abstand zur vorigen zu kurz war.",
  );
  expect(N.notCounted(2)).toBe(
    "2 eingetragene Dosen zählen nicht mit, weil der Abstand zur vorigen zu kurz war.",
  );
  expect(N.tooYoung(1)).toBe(
    "Eine eingetragene Dosis zählt nicht mit, weil dein Kind dafür noch zu jung war.",
  );
  expect(N.tooYoung(2)).toBe(
    "2 eingetragene Dosen zählen nicht mit, weil dein Kind dafür noch zu jung war.",
  );
});

it("MMR und Windpocken zu dicht: nennt die jeweils andere Impfung", () => {
  expect(N.tooClose("varicella")).toBe(
    "Zwischen dieser Impfung und der gegen Windpocken lagen weniger als 4 Wochen. Frag in der Kinderarztpraxis nach, ob eine davon wiederholt werden soll.",
  );
  expect(N.tooClose("measles")).toMatch(/und der gegen Masern lagen/);
});

it("ein Datum vor der Geburt heißt beim Eintragen und beim Übernehmen gleich", () => {
  const text = "Das Datum liegt vor dem Geburtsdatum.";
  expect(T.entry.errors.dateBeforeBirth).toBe(text);
  expect(T.transfer.preview.dateBeforeBirth).toBe(text);
});

it("Tour: spricht auch Eltern an und nennt alle Gruppen der Übersicht der Reihe nach", () => {
  const cards = T.tour.phone("impfpass.github.io/import/", T.tour.privacy);
  expect(cards[0].text).toContain("für dich und deine Kinder");
  const groups = Object.values(T.overview.groups).map((g) => g.toLowerCase());
  expect(groups).toHaveLength(5);
  expect(cards[2].text).toContain(`: ${groups.join(", ")}.`);
});

it("die Hinweise zur Sicherung stimmen auch, wenn Erinnerungen das Gerät verlassen", () => {
  const cards = T.tour.phone("impfpass.github.io/import/", T.tour.privacy);
  expect(cards[4].text).toBe(
    "Dein Impfpass liegt nur auf diesem Gerät. Speichere ab und zu eine Sicherung, unter Einstellungen. Dann ist er auch bei einem neuen Handy noch da.",
  );
  expect(T.backupHint.text).toBe(
    "Dein Impfpass liegt nur auf diesem Gerät. Speichere die Sicherung in iCloud Drive oder auf einem anderen Gerät, dann ist er auch geschützt, wenn das Handy verloren geht.",
  );
});
