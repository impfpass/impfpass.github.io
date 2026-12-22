import { testVaccination } from "@/test/helpers";
import {
  combine,
  COMBINED_IDS,
  partsOf,
  type Card,
} from "@/core/rules/combine";
import type { Recommendation } from "@/core/rules/types";
import { groupForOverview, lightOf } from "./lights";

function rec(
  id: Recommendation["id"],
  status: Recommendation["status"],
  timing: Recommendation["timing"] = "normal",
  diseases: Recommendation["diseases"] = [],
): Recommendation {
  return {
    id,
    diseases,
    status,
    dueDate: null,
    latestDate: null,
    dose: null,
    timing,
    reason: { kind: "none" },
    source: {
      edition: "x",
      date: "2026-01-01",
      section: "x",
      page: null,
      url: "",
    },
  };
}

const idsOf = (cards: Card[]) =>
  cards.map((card) =>
    partsOf(card)
      .map((r) => r.id)
      .join("+"),
  );

it.each([
  ["overdue", "normal", "red"],
  ["overdue", "follow_up", "red"],
  ["due", "normal", "orange"],
  ["due", "follow_up", "orange"],
  ["due", "season", "yellow"],
  ["soon", "normal", "yellow"],
  ["protected", "normal", "green"],
  ["future", "normal", "grey"],
  ["discuss", "normal", null],
  ["declined", "normal", null],
  ["not_needed", "normal", null],
  ["not_applicable", "normal", null],
  ["expired", "normal", null],
] as const)("%s/%s → %s", (status, timing, light) => {
  expect(lightOf(rec("td", status, timing))).toBe(light);
});

it("Gruppen sind alphabetisch, Reiseimpfungen landen unter „Weitere Impfungen“", () => {
  const groups = groupForOverview(
    combine([
      rec("zoster", "due"),
      rec("covid19", "overdue"),
      rec("td", "due", "normal", ["tetanus", "diphtheria"]),
      rec("mmr", "discuss"),
      rec("rsv", "declined"),
      rec("tbe", "not_applicable", "normal", ["tbe"]),
    ]),
    [
      testVaccination({
        id: "gf",
        productId: null,
        label: "Gelbfieber",
        diseases: ["yellow_fever"],
      }),
      testVaccination({ id: "td", diseases: ["tetanus", "diphtheria"] }),
    ],
  );
  expect(idsOf(groups.red)).toEqual(["covid19"]);
  expect(idsOf(groups.orange)).toEqual(["zoster", "td"]);
  expect(idsOf(groups.discuss)).toEqual(["mmr"]);
  expect(idsOf(groups.hidden)).toEqual(["rsv"]);
  expect(groups.others.map((o) => o.disease)).toEqual(["yellow_fever"]);
});

it("die 2. Grippedosis der ersten Saison ist gelb wie alle jährlichen Impfungen", () => {
  const second: Recommendation = {
    ...rec("influenza", "due", "follow_up"),
    dose: { number: 2, of: 2 },
    reason: { kind: "season", label: "2026/27" },
  };
  expect(lightOf(second)).toBe("yellow");
});

it("„Nicht mehr vorgesehen“ steht alphabetisch in `expired` und nicht zusätzlich unter „Weitere Impfungen“", () => {
  const groups = groupForOverview(
    combine([
      rec("rotavirus", "expired", "normal", ["rotavirus"]),
      rec("hib", "expired", "normal", ["hib"]),
    ]),
    [
      testVaccination({ id: "rv", diseases: ["rotavirus"] }),
      testVaccination({ id: "hib", diseases: ["hib"] }),
    ],
  );
  expect(idsOf(groups.expired)).toEqual(["hib", "rotavirus"]);
  expect(groups.others).toEqual([]);
  expect(groups.hidden).toEqual([]);
});

describe("zusammengefasste Karten", () => {
  const five = (status: Recommendation["status"]) =>
    COMBINED_IDS.map((id) =>
      rec(id, status, "normal", id === "hib" ? ["hib"] : ["polio"]),
    );

  it("stehen nach ihrem angezeigten Namen in der Gruppe ihres Status", () => {
    const groups = groupForOverview(
      combine([
        rec("varicella", "due"),
        ...five("due"),
        rec("rotavirus", "due"),
      ]),
      [],
    );
    // Rotaviren, Sechsfach-Impfung, Windpocken
    expect(idsOf(groups.orange)).toEqual([
      "rotavirus",
      COMBINED_IDS.join("+"),
      "varicella",
    ]);
  });

  it("decken die Krankheiten aller Bestandteile ab", () => {
    const groups = groupForOverview(combine(five("declined")), [
      testVaccination({ id: "hib", diseases: ["hib", "polio"] }),
    ]);
    expect(idsOf(groups.hidden)).toEqual([COMBINED_IDS.join("+")]);
    expect(groups.others).toEqual([]);
  });
});
