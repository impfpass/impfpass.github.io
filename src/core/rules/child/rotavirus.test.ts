import { describe, expect, it } from "vitest";
import type { DatePrecision, ISODate, Vaccination } from "@/core/model";
import { freeShot, person, run, shot } from "@/test/rules";
import { childRotavirusRule } from "./rotavirus";

// Geboren am 14.01.2027, Alter in Wochen:
// 6: 25.02. · 12: 08.04. · 24: 01.07. · 28: 29.07. · 30: 12.08. · 32: 26.08.
const kid = person("2027-01-14");

const rotarix = (...dates: ISODate[]) => dates.map((d) => shot(d, "rotarix"));
const rotateq = (...dates: ISODate[]) => dates.map((d) => shot(d, "rotateq"));
const unknown = (...dates: ISODate[]) =>
  dates.map((d) => freeShot(d, ["rotavirus"]));

const month = (m: string, product: string) => shot(`${m}-01`, product, "month");
const year = (y: string, product: string) =>
  shot(`${y}-01-01`, product, "year");
const unknownAt = (date: ISODate, precision: DatePrecision): Vaccination => ({
  ...shot(date, "rotarix", precision),
  productId: null,
});

const at = (vaccinations: Vaccination[], today: ISODate, who = kid) =>
  run(childRotavirusRule, { person: who, vaccinations, today });

const complete = {
  status: "protected",
  dueDate: null,
  latestDate: null,
  dose: null,
  reason: { kind: "complete" },
};

const unclear = (
  kind: "rotavirus_start" | "rotavirus_product" | "rotavirus_mixed",
) => ({
  status: "discuss",
  dueDate: null,
  latestDate: null,
  dose: null,
  reason: {
    kind: "discuss",
    topic: "unclear",
    cause: { kind },
    answerFor: null,
    normalAge: null,
  },
});

const expired = (cause: "rotavirus" | "rotarix", given: number) => ({
  status: "expired",
  dueDate: null,
  latestDate: null,
  dose: null,
  reason: { kind: "expired", cause, given },
});

const open = (
  number: number,
  of: number,
  dueDate: ISODate,
  latestDate: ISODate,
) => ({
  dose: { number, of },
  dueDate,
  latestDate,
  timing: "follow_up",
  reason: { kind: "rotavirus" },
});

describe("childRotavirusRule (S. 34 Kap. 3.2 Rotaviren)", () => {
  it("gehört zu den Rotaviren und nennt die Fundstelle", () => {
    expect(childRotavirusRule).toMatchObject({
      id: "rotavirus",
      diseases: ["rotavirus"],
      source: {
        edition: "Epid Bull 4/2026",
        page: 34,
        section: "Kap. 3.2 Rotaviren",
      },
    });
  });

  describe("1. Dosis: ab 6 Wochen, spätestens mit 12 Wochen (S. 34)", () => {
    it.each<[ISODate, string]>([
      ["2027-01-14", "future"],
      ["2027-01-27", "future"],
      ["2027-01-28", "soon"],
      ["2027-02-24", "soon"],
      ["2027-02-25", "due"],
      ["2027-04-08", "due"],
    ])("heute %s → %s, nie überfällig", (today, status) => {
      expect(at([], today)).toEqual({
        status,
        dueDate: "2027-02-25",
        latestDate: "2027-04-08",
        overdueFrom: null,
        dose: { number: 1, of: 3 },
        timing: "normal",
        reason: { kind: "rotavirus" },
      });
    });

    it.each<[ISODate]>([["2027-04-09"], ["2027-07-01"]])(
      "nach 12 Wochen bis 24 Wochen unklar: heute %s",
      (today) => {
        expect(at([], today)).toMatchObject(unclear("rotavirus_start"));
      },
    );

    it("ab dem Tag nach 24 Wochen nicht mehr vorgesehen (S. 34, S. 61)", () => {
      expect(at([], "2027-07-02")).toMatchObject(expired("rotavirus", 0));
      expect(at([], "2035-07-02")).toMatchObject(expired("rotavirus", 0));
    });
  });

  describe("Rotarix: 2 Dosen, abgeschlossen bis 24 Wochen (S. 34)", () => {
    it.each<[ISODate, string]>([
      ["2027-02-25", "soon"],
      ["2027-03-24", "soon"],
      ["2027-03-25", "due"],
      ["2027-04-07", "due"],
      ["2027-04-08", "overdue"],
      ["2027-07-01", "overdue"],
    ])("2. Dosis 4 Wochen nach der 1.: heute %s → %s", (today, status) => {
      expect(at(rotarix("2027-02-25"), today)).toMatchObject({
        status,
        ...open(2, 2, "2027-03-25", "2027-07-01"),
        overdueFrom: "2027-04-08",
      });
    });

    it("ohne 2. Dosis ist es am Tag nach 24 Wochen vorbei", () => {
      expect(at(rotarix("2027-02-25"), "2027-07-02")).toMatchObject(
        expired("rotarix", 1),
      );
    });

    it("die 2. Dosis passt noch genau mit 24 Wochen, einen Tag später nicht mehr", () => {
      expect(at(rotarix("2027-06-03"), "2027-06-10")).toMatchObject({
        status: "soon",
        ...open(2, 2, "2027-07-01", "2027-07-01"),
      });
      expect(at(rotarix("2027-06-03"), "2027-07-01")).toMatchObject({
        status: "due",
      });
      expect(at(rotarix("2027-06-04"), "2027-06-04")).toMatchObject(
        expired("rotarix", 1),
      );
    });

    it("zwei Dosen mit 28 Tagen Abstand sind vollständig, auch Jahre später", () => {
      const doses = rotarix("2027-02-25", "2027-03-25");
      expect(at(doses, "2027-03-25")).toMatchObject(complete);
      expect(at(doses, "2035-01-01")).toMatchObject(complete);
      expect(at(doses, "2027-03-25")).not.toHaveProperty("notes");
    });

    it("nach 27 Tagen zählt die zweite nicht, gerechnet wird ab der letzten", () => {
      expect(
        at(rotarix("2027-02-25", "2027-03-24"), "2027-04-01"),
      ).toMatchObject({
        status: "soon",
        ...open(2, 2, "2027-04-21", "2027-07-01"),
        overdueFrom: "2027-05-05",
        notes: [{ kind: "not_counted", count: 1 }],
      });
    });

    it("eine nicht zählende Dosis kann das Zeitfenster schließen", () => {
      expect(
        at(rotarix("2027-06-03", "2027-06-20"), "2027-06-21"),
      ).toMatchObject({
        ...expired("rotarix", 1),
        notes: [{ kind: "not_counted", count: 1 }],
      });
    });

    it("eine 2. Dosis nach 24 Wochen ist gegeben und schließt ab", () => {
      expect(
        at(rotarix("2027-06-10", "2027-07-08"), "2027-07-08"),
      ).toMatchObject(complete);
    });
  });

  describe("RotaTeq: 3 Dosen, abgeschlossen bis 32 Wochen (S. 34)", () => {
    it.each<[ISODate, string]>([
      ["2027-03-24", "soon"],
      ["2027-03-25", "due"],
      ["2027-04-08", "overdue"],
      ["2027-07-29", "overdue"],
    ])("2. Dosis spätestens mit 28 Wochen: heute %s → %s", (today, status) => {
      expect(at(rotateq("2027-02-25"), today)).toMatchObject({
        status,
        ...open(2, 3, "2027-03-25", "2027-07-29"),
        overdueFrom: "2027-04-08",
      });
    });

    it("ohne 2. Dosis ist es am Tag nach 28 Wochen vorbei", () => {
      expect(at(rotateq("2027-02-25"), "2027-07-30")).toMatchObject(
        expired("rotavirus", 1),
      );
    });

    it.each<[ISODate, string]>([
      ["2027-04-21", "soon"],
      ["2027-04-22", "due"],
      ["2027-05-05", "due"],
      ["2027-05-06", "overdue"],
      ["2027-08-26", "overdue"],
    ])("3. Dosis spätestens mit 32 Wochen: heute %s → %s", (today, status) => {
      expect(at(rotateq("2027-02-25", "2027-03-25"), today)).toMatchObject({
        status,
        ...open(3, 3, "2027-04-22", "2027-08-26"),
        overdueFrom: "2027-05-06",
      });
    });

    it("ohne 3. Dosis ist es am Tag nach 32 Wochen vorbei", () => {
      expect(
        at(rotateq("2027-02-25", "2027-03-25"), "2027-08-27"),
      ).toMatchObject(expired("rotavirus", 2));
    });

    it("die 2. Dosis passt noch genau mit 28 Wochen, einen Tag später nicht mehr", () => {
      expect(at(rotateq("2027-07-01"), "2027-07-01")).toMatchObject(
        open(2, 3, "2027-07-29", "2027-07-29"),
      );
      expect(at(rotateq("2027-07-02"), "2027-07-02")).toMatchObject(
        expired("rotavirus", 1),
      );
    });

    it("die 3. Dosis passt noch genau mit 32 Wochen, einen Tag später nicht mehr", () => {
      expect(
        at(rotateq("2027-07-01", "2027-07-29"), "2027-07-29"),
      ).toMatchObject(open(3, 3, "2027-08-26", "2027-08-26"));
      expect(
        at(rotateq("2027-07-01", "2027-07-30"), "2027-07-30"),
      ).toMatchObject(expired("rotavirus", 2));
    });

    it("der Abstand gilt zur vorigen zählenden Dosis, auch nach einer langen Pause", () => {
      expect(
        at(rotateq("2027-02-25", "2027-04-22", "2027-05-06"), "2027-05-06"),
      ).toMatchObject({
        ...open(3, 3, "2027-06-03", "2027-08-26"),
        notes: [{ kind: "not_counted", count: 1 }],
      });
    });

    it("drei Dosen sind vollständig, wenn jede zählt", () => {
      expect(
        at(rotateq("2027-02-25", "2027-03-25", "2027-04-22"), "2027-04-22"),
      ).toMatchObject(complete);
      expect(
        at(rotateq("2027-02-25", "2027-03-25", "2027-04-21"), "2027-04-22"),
      ).toMatchObject({
        ...open(3, 3, "2027-05-19", "2027-08-26"),
        notes: [{ kind: "not_counted", count: 1 }],
      });
    });
  });

  describe("Impfstoff fehlt (S. 34: Rotarix 2, RotaTeq 3 Dosen)", () => {
    it("nach der 1. Dosis gelten vorsichtig 24 Wochen", () => {
      for (const today of ["2027-03-25", "2027-07-01"])
        expect(at(unknown("2027-02-25"), today)).toMatchObject(
          open(2, 3, "2027-03-25", "2027-07-01"),
        );
      expect(at(unknown("2027-06-03"), "2027-06-03")).toMatchObject(
        open(2, 3, "2027-07-01", "2027-07-01"),
      );
    });

    it("passt die 2. Dosis nicht mehr bis 24 Wochen, ist es unklar bis 28 Wochen: So lange ginge es bei RotaTeq", () => {
      const early = unknown("2027-02-25");
      const late = unknown("2027-06-04");
      expect(at(early, "2027-07-02")).toMatchObject(
        unclear("rotavirus_product"),
      );
      for (const today of ["2027-06-04", "2027-07-29"])
        expect(at(late, today)).toMatchObject(unclear("rotavirus_product"));
      for (const doses of [early, late])
        expect(at(doses, "2027-07-30")).toMatchObject(expired("rotavirus", 1));
    });

    it("passt die 2. Dosis auch bis 28 Wochen nicht mehr, ist es gleich vorbei", () => {
      expect(at(unknown("2027-07-01"), "2027-07-01")).toMatchObject(
        unclear("rotavirus_product"),
      );
      expect(at(unknown("2027-07-02"), "2027-07-02")).toMatchObject(
        expired("rotavirus", 1),
      );
    });

    it("eine zweite, die nicht zählt, rettet die Serie bei keinem der Impfstoffe", () => {
      const doses = unknown("2027-02-25", "2027-03-10");
      expect(at(doses, "2027-07-29")).toMatchObject(
        unclear("rotavirus_product"),
      );
      expect(at(doses, "2027-07-30")).toMatchObject({
        ...expired("rotavirus", 1),
        notes: [{ kind: "not_counted", count: 1 }],
      });
    });

    it("zwei Dosen reichen nur bei Rotarix: unklar bis 32 Wochen", () => {
      const doses = unknown("2027-02-25", "2027-03-25");
      for (const today of ["2027-03-25", "2027-08-12", "2027-08-26"])
        expect(at(doses, today)).toMatchObject(unclear("rotavirus_product"));
      expect(at(doses, "2027-08-27")).toMatchObject(expired("rotavirus", 2));
    });

    it("zwei späte Dosen bleiben unklar: Bei Rotarix fehlt keine mehr", () => {
      expect(
        at(unknown("2027-07-10", "2027-08-07"), "2027-08-26"),
      ).toMatchObject(unclear("rotavirus_product"));
    });

    it("drei Dosen sind vollständig", () => {
      expect(
        at(unknown("2027-02-25", "2027-03-25", "2027-04-22"), "2027-04-22"),
      ).toMatchObject(complete);
    });

    it("es genügt, dass der Impfstoff bei einer Dosis fehlt", () => {
      for (const known of [rotarix, rotateq]) {
        const doses = [...known("2027-02-25"), ...unknown("2027-03-25")];
        expect(at(doses, "2027-04-01")).toMatchObject(
          unclear("rotavirus_product"),
        );
        expect(
          at([...doses, ...known("2027-04-22")], "2027-04-22"),
        ).toMatchObject(complete);
      }
    });

    it("auch bei einer Dosis, die nicht zählt", () => {
      const doses = [...rotateq("2027-02-25"), ...unknown("2027-03-10")];
      expect(at(doses, "2027-04-01")).toMatchObject({
        ...open(2, 3, "2027-04-07", "2027-07-01"),
        notes: [{ kind: "not_counted", count: 1 }],
      });
    });
  });

  describe("verschiedene Impfstoffe (S. 34)", () => {
    it.each<[string, Vaccination[], number]>([
      [
        "Rotarix, dann RotaTeq",
        [...rotarix("2027-02-25"), ...rotateq("2027-03-25")],
        2,
      ],
      [
        "RotaTeq, dann Rotarix",
        [...rotateq("2027-02-25"), ...rotarix("2027-03-25")],
        2,
      ],
      [
        "drei Dosen",
        [...rotarix("2027-02-25"), ...rotateq("2027-03-25", "2027-04-22")],
        3,
      ],
      [
        "drei Dosen, eine ohne Impfstoff",
        [
          ...rotarix("2027-02-25"),
          ...unknown("2027-03-25"),
          ...rotateq("2027-04-22"),
        ],
        3,
      ],
    ])("%s: unklar bis 32 Wochen, dann vorbei", (_, doses, given) => {
      for (const today of ["2027-04-22", "2027-08-26"])
        expect(at(doses, today)).toMatchObject(unclear("rotavirus_mixed"));
      expect(at(doses, "2027-08-27")).toMatchObject(
        expired("rotavirus", given),
      );
    });

    it("auch wenn die zweite zu früh kam und nicht zählt", () => {
      expect(
        at([...rotarix("2027-02-25"), ...rotateq("2027-03-10")], "2027-03-10"),
      ).toMatchObject({
        ...unclear("rotavirus_mixed"),
        notes: [{ kind: "not_counted", count: 1 }],
      });
    });

    it("nach einer vollständigen Serie ändert eine weitere Dosis nichts (S. 62)", () => {
      const result = at(
        [
          ...rotarix("2027-02-25", "2027-03-25"),
          ...rotateq("2027-03-30", "2027-04-22"),
        ],
        "2027-04-22",
      );
      expect(result).toMatchObject(complete);
      expect(result).not.toHaveProperty("notes");
    });
  });

  describe("zwei Einträge am selben Tag (S. 34)", () => {
    it.each<[string, (known: Vaccination, free: Vaccination) => Vaccination[]]>(
      [
        ["zuerst", (known, free) => [known, free]],
        ["danach", (known, free) => [free, known]],
      ],
    )(
      "der Eintrag mit Impfstoff zählt, auch wenn er %s eingetragen ist",
      (_name, both) => {
        const [first] = rotarix("2027-02-25");
        const doses = [
          ...both(first, unknown("2027-02-25")[0]),
          ...both(rotarix("2027-03-25")[0], unknown("2027-03-25")[0]),
        ];
        const result = at(doses, "2027-04-01");
        expect(result).toMatchObject(complete);
        expect(result).not.toHaveProperty("notes");
      },
    );

    it("von zwei Impfstoffen entscheidet RotaTeq mit drei Dosen, gleich in welcher Reihenfolge", () => {
      const both = [...rotarix("2027-02-25"), ...rotateq("2027-02-25")];
      const [free] = unknown("2027-02-25");
      for (const day of [both, both.toReversed(), [free, ...both]])
        expect(
          at([...day, ...rotateq("2027-03-25")], "2027-04-01"),
        ).toMatchObject(open(3, 3, "2027-04-22", "2027-08-26"));
    });
  });

  it("Frühgeborene: Es zählt das Alter seit der Geburt (S. 34)", () => {
    const pretermKid = person("2027-01-14", { preterm: true });
    const histories = [
      [],
      rotarix("2027-02-25"),
      rotateq("2027-02-25", "2027-03-25"),
      unknown("2027-06-04"),
    ];
    for (const doses of histories)
      for (const today of ["2027-02-25", "2027-04-09", "2027-07-02"])
        expect(at(doses, today, pretermKid)).toEqual(at(doses, today));
  });

  describe("vor dem Alter von 6 Wochen (S. 34)", () => {
    it("eine frühe Dosis zählt, die nächste ist frühestens mit 6 Wochen dran", () => {
      expect(at(rotarix("2027-01-28"), "2027-02-01")).toMatchObject(
        open(2, 2, "2027-02-25", "2027-07-01"),
      );
      expect(at(rotarix("2027-01-29"), "2027-02-01")).toMatchObject(
        open(2, 2, "2027-02-26", "2027-07-01"),
      );
    });

    it("eine Dosis vor der Geburt stört nicht", () => {
      expect(at(rotarix("2026-02-25"), "2027-03-01")).toMatchObject({
        status: "due",
        ...open(2, 2, "2027-02-25", "2027-07-01"),
        overdueFrom: "2027-03-11",
      });
    });
  });

  describe("ungenaues Datum (S. 34)", () => {
    const imprecise = [{ kind: "imprecise" }];

    it("nur der Monat: gerechnet wird ab dem ersten Tag", () => {
      expect(at([month("2027-03", "rotarix")], "2027-04-01")).toMatchObject({
        status: "due",
        ...open(2, 2, "2027-03-29", "2027-07-01"),
        overdueFrom: "2027-04-12",
        notes: imprecise,
      });
    });

    it("nur das Jahr: gerechnet wird ab dem Alter von 6 Wochen (S. 34, S. 70)", () => {
      expect(at([year("2027", "rotateq")], "2027-03-01")).toMatchObject({
        status: "soon",
        ...open(2, 3, "2027-03-25", "2027-07-29"),
        overdueFrom: "2027-04-08",
        notes: imprecise,
      });
    });

    it("auch ein Monat beginnt frühestens mit 6 Wochen, wenn er so weit reicht (S. 34, S. 70)", () => {
      const february = month("2027-02", "rotarix");
      expect(at([february], "2027-03-25")).toMatchObject({
        status: "due",
        ...open(2, 2, "2027-03-25", "2027-07-01"),
        overdueFrom: "2027-04-08",
        notes: imprecise,
      });
      // 28 Tage nach dem 25.02., am Tag davor nicht
      const second = (date: ISODate) =>
        at([february, ...rotarix(date)], "2027-04-01").status;
      expect(second("2027-03-25")).toBe("protected");
      expect(second("2027-03-24")).not.toBe("protected");
      // Am 25.02. eingetragen reicht er bis zu den 6 Wochen, am 24. nicht.
      const saved = (day: ISODate) =>
        at([{ ...february, createdAt: `${day}T08:00:00.000Z` }], "2027-03-01");
      expect(saved("2027-02-25").dueDate).toBe("2027-03-25");
      expect(saved("2027-02-24").dueDate).toBe("2027-03-01");
      expect(at([month("2027-01", "rotarix")], "2027-03-01")).toMatchObject(
        open(2, 2, "2027-02-25", "2027-07-01"),
      );
    });

    it("ein taggenaues Datum vor 6 Wochen bleibt, wie es ist", () => {
      expect(at(rotarix("2027-02-20"), "2027-03-01").dueDate).toBe(
        "2027-03-20",
      );
    });

    it("das Zeitfenster gilt als offen, wenn der erste Tag noch passt", () => {
      // 01.06. + 28 Tage liegt vor dem 01.07., 01.07. + 28 Tage danach.
      expect(at([month("2027-06", "rotarix")], "2027-06-30")).toMatchObject(
        open(2, 2, "2027-06-29", "2027-07-01"),
      );
      expect(at([month("2027-07", "rotarix")], "2027-07-01")).toMatchObject(
        expired("rotarix", 1),
      );
    });

    it("ein Kind mit reinen Jahresangaben ist vollständig", () => {
      const y = (product: string) => year("2027", product);
      expect(at([y("rotarix"), y("rotarix")], "2030-01-01")).toMatchObject({
        ...complete,
        notes: imprecise,
      });
      expect(
        at([y("rotateq"), y("rotateq"), y("rotateq")], "2030-01-01"),
      ).toMatchObject(complete);
      const free = () => unknownAt("2027-01-01", "year");
      expect(at([free(), free(), free()], "2030-01-01")).toMatchObject(
        complete,
      );
      expect(at([free(), free()], "2030-01-01")).toMatchObject(
        expired("rotavirus", 2),
      );
    });

    it("zwei Dosen in einem Monat zählen beide, wenn er lang genug ist", () => {
      const doses = (m: string) => [month(m, "rotarix"), month(m, "rotarix")];
      expect(at(doses("2027-03"), "2027-05-01")).toMatchObject(complete);
      // Mit 6 Wochen am 25.02. bleiben bis zum 28.02. nur 3 Tage. Gerechnet wird
      // ab der zweiten, sie war frühestens am 26.02.
      expect(at(doses("2027-02"), "2027-05-01")).toMatchObject({
        ...open(2, 2, "2027-03-26", "2027-07-01"),
        notes: [{ kind: "not_counted", count: 1 }, ...imprecise],
      });
    });

    it("drei Dosen in einem Monat sind nie alle drei möglich", () => {
      const march = () => month("2027-03", "rotateq");
      expect(at([march(), march(), march()], "2027-05-01")).toMatchObject({
        ...open(3, 3, "2027-04-26", "2027-08-26"),
        notes: [{ kind: "not_counted", count: 1 }, ...imprecise],
      });
    });

    it("eine ungenaue Dosis kann auch nach der genauen gewesen sein", () => {
      // Vor dem 03.03. bleiben keine 28 Tage, am 31.03. sind es genau 28.
      const doses = [month("2027-03", "rotarix"), ...rotarix("2027-03-03")];
      expect(at(doses, "2027-05-01")).toMatchObject(complete);
      const later = [month("2027-03", "rotarix"), ...rotarix("2027-03-04")];
      expect(at(later, "2027-05-01")).toMatchObject(
        open(2, 2, "2027-04-01", "2027-07-01"),
      );
    });

    it("dann rechnet die nächste ab dem Tag, an dem sie frühestens zählte", () => {
      // „03/2027“ zählt nur als zweite Dosis, und zwar ab dem 30.03.
      const doses = [month("2027-03", "rotateq"), ...rotateq("2027-03-02")];
      expect(at(doses, "2027-05-01")).toMatchObject({
        ...open(3, 3, "2027-04-27", "2027-08-26"),
        notes: imprecise,
      });
    });

    it("vor einer Dosis mit anderem Impfstoff ist sie nur an möglichen Tagen fertig", () => {
      // „03/2027“ zählt erst ab dem 25.03., also nach RotaTeq am 10.03.
      const doses = [
        ...rotarix("2027-02-25"),
        month("2027-03", "rotarix"),
        ...rotateq("2027-03-10"),
      ];
      expect(at(doses, "2027-05-01")).toMatchObject(unclear("rotavirus_mixed"));
    });

    it("sie liegt nie am Tag einer anderen Dosis (S. 34)", () => {
      // „03/2027“ zählt ab dem 25.03., da war schon RotaTeq.
      const doses = (other: ISODate) => [
        ...rotarix("2027-02-25"),
        ...rotateq(other),
        month("2027-03", "rotarix"),
      ];
      expect(at(doses("2027-03-25"), "2027-05-01")).toMatchObject(
        unclear("rotavirus_mixed"),
      );
      expect(at(doses("2027-03-26"), "2027-05-01")).toMatchObject(complete);
    });

    it("zwei im selben Monat mit verschiedenem Impfstoff zählen in beiden Reihenfolgen (S. 34)", () => {
      // Rotarix am 30.03. und RotaTeq am 31.03., umgekehrt wäre es gemischt.
      const both = [month("2027-03", "rotateq"), month("2027-03", "rotarix")];
      for (const march of [both, [...both].reverse()]) {
        const doses = (first: ISODate) => [...rotarix(first), ...march];
        expect(at(doses("2027-03-02"), "2027-05-01")).toMatchObject(complete);
        expect(at(doses("2027-03-03"), "2027-05-01")).toMatchObject(
          unclear("rotavirus_mixed"),
        );
      }
    });

    it("schließt eine Reihenfolge ab, in der jede Dosis zählt, fehlt der Hinweis (S. 34)", () => {
      // „2027“ mit Rotarix kann am 31.03. oder danach gewesen sein. Auch davor
      // wäre die Serie vollständig, eine Dosis aber zu früh.
      const years = [year("2027", "rotateq"), year("2027", "rotarix")];
      for (const first of [years, [...years].reverse()])
        expect(
          at([...first, ...rotarix("2027-03-03", "2027-04-05")], "2027-12-01"),
        ).toMatchObject({ ...complete, notes: [{ kind: "imprecise" }] });
      // Hier kommt in jeder Reihenfolge eine zu früh.
      expect(
        at(rotarix("2027-03-03", "2027-03-30", "2027-03-31"), "2027-12-01"),
      ).toMatchObject({
        ...complete,
        notes: [{ kind: "not_counted", count: 1 }],
      });
    });

    it("eine ungenaue Dosis kann zwischen zwei genauen gelegen haben (S. 34)", () => {
      // 14.01., 11.02., 11.03.: Vor dem 14.01. passen keine 4 Wochen, nach dem
      // 11.03. sind sie noch nicht um.
      const december = person("2026-12-01");
      const doses = (last: ISODate) => [
        year("2027", "rotateq"),
        ...rotateq("2027-01-14", last),
      ];
      expect(at(doses("2027-03-11"), "2027-03-20", december)).toMatchObject(
        complete,
      );
      expect(at(doses("2027-03-10"), "2027-03-20", december)).toMatchObject({
        dose: { number: 3, of: 3 },
        dueDate: "2027-04-07",
      });
    });

    it("das gilt auch bei vielen Einträgen mit verschiedenem Impfstoff (S. 62)", () => {
      // Erst zweimal Rotarix, der Rest danach: eine von 60 Reihenfolgen
      const doses = [
        year("2027", "rotateq"),
        year("2027", "rotateq"),
        unknownAt("2027-01-01", "year"),
        year("2027", "rotarix"),
        ...rotarix("2027-03-05"),
      ];
      expect(at(doses, "2027-05-05")).toMatchObject(complete);
    });

    it("eine Dosis mit anderem Impfstoff kann nach der Serie gekommen sein (S. 62)", () => {
      const doses = [
        year("2027", "rotateq"),
        ...rotarix("2027-02-25", "2027-03-25"),
      ];
      expect(at(doses, "2027-05-01")).toMatchObject(complete);
      // Am 24.03. war die Serie noch nicht fertig.
      expect(at(doses.slice(0, 2), "2027-03-24")).toMatchObject(
        unclear("rotavirus_mixed"),
      );
    });
  });
});
