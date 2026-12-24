import { describe, expect, it } from "vitest";
import { keepCreatedAt } from "@/core/createdAt";
import type { DatePrecision, ISODate, Vaccination } from "@/core/model";
import { freeShot, person, run, shot } from "@/test/rules";
import { polioRule } from "./polio";

const p = person("1967-03-01");

describe("polioRule", () => {
  it("Polio: ohne Eintrag ist die Grundimmunisierung jetzt fällig (Epid Bull 4/2026, S. 18)", () => {
    expect(run(polioRule, { person: p, today: "2026-11-27" })).toMatchObject({
      status: "due",
      dueDate: null,
      dose: { number: 1, of: 3 },
      reason: { kind: "catch_up", given: 0, total: 3 },
    });
    expect(polioRule.id).toBe("polio");
    expect(polioRule.diseases).toEqual(["polio"]);
    expect(polioRule.source).toMatchObject({
      page: 18,
      section: "Tab. 2, Poliomyelitis",
    });
  });

  it("Polio: 2. Dosis frühestens 1 Monat nach der 1., 3. Dosis frühestens 6 Monate nach der 2. (Epid Bull 4/2026, S. 68)", () => {
    const one = [shot("2026-10-31", "ipv-merieux")];
    expect(
      run(polioRule, {
        person: p,
        vaccinations: one,
        today: "2026-11-29",
        leadMonths: 0,
      }),
    ).toMatchObject({
      status: "future",
      dueDate: "2026-11-30",
      latestDate: null,
      timing: "follow_up",
      dose: { number: 2, of: 3 },
      reason: { kind: "catch_up", given: 1, total: 3 },
    });
    expect(
      run(polioRule, {
        person: p,
        vaccinations: one,
        today: "2026-11-30",
        leadMonths: 0,
      }).status,
    ).toBe("due");
    const two = [
      shot("2026-01-31", "ipv-merieux"),
      shot("2026-02-28", "ipv-merieux"),
    ];
    expect(
      run(polioRule, {
        person: p,
        vaccinations: two,
        today: "2026-11-27",
        leadMonths: 0,
      }),
    ).toMatchObject({
      status: "due",
      dueDate: "2026-08-28",
      latestDate: null,
      dose: { number: 3, of: 3 },
      reason: { kind: "catch_up", given: 2, total: 3 },
    });
  });

  it("Polio: nach 3 Dosen einmalige Auffrischung (Epid Bull 4/2026, S. 68)", () => {
    const vs = [
      shot("1975-05-01", "ipv-merieux"),
      shot("1975-06-01", "ipv-merieux"),
      shot("2016-11-27", "ipv-merieux"),
    ];
    const at = (today: string) =>
      run(polioRule, { person: p, vaccinations: vs, today });
    expect(at("2026-05-26").status).toBe("protected");
    expect(at("2026-05-27").status).toBe("soon");
    expect(at("2026-11-26").status).toBe("soon");
    expect(at("2026-11-27")).toMatchObject({
      status: "overdue",
      dueDate: "2026-11-27",
      latestDate: null,
      dose: null,
      timing: "normal",
      reason: { kind: "series", given: 3, total: 4 },
      source: { page: 68, section: "Tab. 11E" },
    });
  });

  it("Polio: vollständig nach Grundimmunisierung und einer Auffrischung (Epid Bull 4/2026, S. 18)", () => {
    const vs = [
      shot("1975-05-01", "ipv-merieux"),
      shot("1975-06-01", "ipv-merieux"),
      shot("1976-01-01", "ipv-merieux"),
      shot("2016-11-27", "ipv-merieux"),
    ];
    expect(
      run(polioRule, { person: p, vaccinations: vs, today: "2046-01-01" }),
    ).toMatchObject({
      status: "protected",
      dueDate: null,
      latestDate: null,
      dose: null,
      reason: { kind: "complete" },
    });
  });

  it("Polio: Schluckimpfung (historisch) und Kombi-Impfstoffe zählen (Epid Bull 4/2026, S. 18)", () => {
    const vs = [
      shot("1975-05-01", "polio-oral"),
      shot("1975-06-01", "ipv-merieux"),
      shot("2016-11-27", "boostrix-polio"),
    ];
    expect(
      run(polioRule, { person: p, vaccinations: vs, today: "2026-11-27" }),
    ).toMatchObject({
      dueDate: "2026-11-27",
      reason: { kind: "series", given: 3, total: 4 },
    });
  });
});

describe("polioRule: Auffrischung nach der Grundimmunisierung", () => {
  const born1970 = person("1970-05-05");
  const ipv = (...dates: ISODate[]) =>
    dates.map((date) => shot(date, "ipv-merieux"));
  /** Älteres Schema: vier Dosen im 1. Lebensjahr. */
  const infant = () =>
    ipv("1970-08-01", "1970-09-01", "1970-10-01", "1971-06-01");
  /** Grundimmunisierung erst als Erwachsener, 3. Dosis am 01.05.1990. */
  const late = () => ipv("1989-09-01", "1989-10-01", "1990-05-01");
  const polio = (vaccinations: Vaccination[], today: ISODate = "2026-12-22") =>
    run(polioRule, { person: born1970, vaccinations, today });

  const complete = {
    status: "protected",
    dueDate: null,
    reason: { kind: "complete" },
  };
  const open = (dueDate: ISODate) => ({
    status: "overdue",
    dueDate,
    latestDate: null,
    dose: null,
    timing: "normal",
    reason: { kind: "polio_booster" },
    source: { page: 68, section: "Tab. 11E" },
  });

  it("vier Dosen im 1. Lebensjahr sind nur die Grundimmunisierung (Epid Bull 4/2026, S. 18)", () => {
    expect(polio(infant())).toMatchObject(open("1981-06-01"));
  });

  it.each([
    ["2001-10-29", "protected"],
    ["2001-10-30", "soon"],
    ["2002-04-29", "soon"],
    ["2002-04-30", "overdue"],
  ])(
    "die Auffrischung ist 10 Jahre nach der letzten Dosis überfällig (Epid Bull 4/2026, S. 68): heute %s → %s",
    (today, status) => {
      expect(polio([...late(), ...ipv("1992-04-30")], today)).toMatchObject({
        ...open("2002-04-30"),
        status,
      });
    },
  );

  it("Auffrischung zählt ab dem 4. Geburtstag und 2 Jahre nach der 3. Dosis (Epid Bull 4/2026, S. 18)", () => {
    expect(polio([...infant(), ...ipv("1974-05-04")])).toMatchObject(
      open("1984-05-04"),
    );
    expect(polio([...infant(), ...ipv("1974-05-05")])).toMatchObject(complete);
    expect(polio([...late(), ...ipv("1992-04-30")])).toMatchObject(
      open("2002-04-30"),
    );
    expect(polio([...late(), ...ipv("1992-05-01")])).toMatchObject(complete);
  });

  it("nach einer zu frühen Dosis zählt die nächste, und eine weitere ändert nichts mehr (Epid Bull 4/2026, S. 18)", () => {
    const early = [...late(), ...ipv("1992-04-30")];
    expect(polio([...early, ...ipv("1992-05-01")])).toMatchObject(complete);
    expect(polio([...early, ...ipv("2002-04-30")])).toMatchObject(complete);
    expect(
      polio([...infant(), ...ipv("1974-05-05", "1975-01-01")]),
    ).toMatchObject(complete);
  });

  describe("fehlt vor der 3. Dosis IPV der lange Abstand, schließt erst eine spätere die Grundimmunisierung ab (Epid Bull 4/2026, S. 32, S. 67)", () => {
    const [first, second, third] = ipv(
      "1970-07-05",
      "1970-08-05",
      "1970-09-05",
    );
    const lateFourth = ipv("1975-06-01");
    const answered = (v: Vaccination, polio: "another" | "complete") => ({
      ...v,
      practice: { polio },
    });
    /** Die späte Dosis wäre sonst die Auffrischung, das nennt die Seite. */
    const openLate = (dueDate: ISODate) => ({
      ...open(dueDate),
      reason: { kind: "polio_booster", lateClosing: true },
    });

    it("eine späte 4. Dosis ist noch keine Auffrischung, erst eine 2 Jahre danach", () => {
      const four = [first, second, third, ...lateFourth];
      expect(polio(four)).toMatchObject(openLate("1985-06-01"));
      expect(polio([...four, ...ipv("1977-05-31")])).toMatchObject(
        openLate("1987-05-31"),
      );
      expect(polio([...four, ...ipv("1977-06-01")])).toMatchObject(complete);
    });

    it.each<[string, Vaccination[], ISODate, ISODate]>([
      [
        "als Baby begonnen, 6 Monate",
        [first, second],
        "1971-02-04",
        "1971-02-05",
      ],
      [
        "am Tag vor dem 5. Geburtstag begonnen, 6 Monate",
        ipv("1975-05-04", "1975-06-05"),
        "1975-12-04",
        "1975-12-05",
      ],
      [
        "am 5. Geburtstag begonnen, 5 Monate",
        ipv("1975-05-05", "1975-06-05"),
        "1975-11-04",
        "1975-11-05",
      ],
      [
        "„1975“ kann der 5. Geburtstag gewesen sein, 5 Monate",
        [shot("1975-01-01", "ipv-merieux", "year"), ...ipv("1975-06-05")],
        "1975-11-04",
        "1975-11-05",
      ],
      [
        "„April 1975“ lag davor, 6 Monate",
        [shot("1975-04-01", "ipv-merieux", "month"), ...ipv("1975-06-05")],
        "1975-12-04",
        "1975-12-05",
      ],
    ])(
      "der Abstand zur 2. hängt am Alter beim Beginn wie bei Kindern: %s",
      (_name, two, short, long) => {
        const at = (third: ISODate) =>
          polio([...two, ...ipv(third, "1981-06-01")]);
        expect(at(short)).toMatchObject(openLate("1991-06-01"));
        expect(at(long)).toMatchObject(complete);
      },
    );

    it("fehlt die späte Dosis noch, nennt der Grund nur die Auffrischung", () => {
      expect(polio(infant()).reason).toEqual({ kind: "polio_booster" });
    });

    it("mit Schluckimpfung oder ohne Impfstoff bleibt es bei „vollständig“, der Eintrag zeigt nicht, welcher Abstand galt", () => {
      for (const early of [
        shot("1970-07-05", "polio-oral"),
        freeShot("1970-07-05", ["polio"]),
      ])
        expect(polio([early, second, third, ...lateFourth])).toMatchObject(
          complete,
        );
    });

    it("ein späterer Eintrag ohne Impfstoff ändert nichts am Abschluss davor", () => {
      expect(
        polio([
          ...ipv("1970-07-05", "1970-08-05", "1971-02-05", "1975-06-01"),
          freeShot("1980-06-01", ["polio"]),
        ]),
      ).toMatchObject(complete);
    });

    it("die 2. Dosis zählt, auch wenn sie wenige Tage nach der 1. kam", () => {
      expect(
        polio(ipv("1970-07-05", "1970-07-15", "1971-01-15", "1975-06-01")),
      ).toMatchObject(complete);
    });

    it("steht am selben Tag auch ein Eintrag ohne Impfstoff, zählt der mit Impfstoff, gleich in welcher Folge sie in der Liste stehen", () => {
      const free = freeShot("1970-07-05", ["polio"]);
      const rest = [second, third, ...lateFourth];
      for (const day of [
        [free, first],
        [first, free],
      ])
        expect(polio([...day, ...rest])).toMatchObject(openLate("1985-06-01"));
    });

    /** Nur das Jahr ist bekannt, eingetragen noch im selben Jahr. */
    const year = (savedOn: ISODate): Vaccination => ({
      ...shot(savedOn, "ipv-merieux", "year"),
      createdAt: `${savedOn}T12:00:00.000Z`,
      updatedAt: `${savedOn}T12:00:00.000Z`,
    });

    it("5 Monate genügen nur, wenn auch der Beginn ab dem 5. Geburtstag gewesen sein kann", () => {
      // Vom 6. Mai sind es keine 5 Monate, vom 2. Januar 6.
      const at = (third: ISODate) =>
        polio([
          year("1975-06-30"),
          year("1975-06-30"),
          ...ipv(third, "1981-06-01"),
        ]);
      expect(at("1975-07-01")).toMatchObject(openLate("1991-06-01"));
      expect(at("1975-07-02")).toMatchObject(complete);
    });

    it("kann eine Dosis „1970“ 6 Monate nach den anderen gewesen sein, schloss sie ab", () => {
      const at = (savedOn: ISODate) =>
        polio([
          year(savedOn),
          ...ipv("1970-06-05", "1970-06-20"),
          ...lateFourth,
        ]);
      expect(at("1970-12-20")).toMatchObject(complete);
      expect(at("1970-12-19")).toMatchObject(openLate("1985-06-01"));
    });

    it("nach „Noch eine Dosis nötig“ schließt erst die verlangte Dosis ab, trotz des langen Abstands (Entwurf, „Unklare Fälle“)", () => {
      // Der Abstand zur 2. war lang genug, der Grund nennt also keinen zu kurzen.
      const [a, b, asked, next] = ipv(
        "2010-05-19",
        "2010-06-22",
        "2011-02-19",
        "2013-02-19",
      );
      expect(polio([a, b, asked, next])).toMatchObject(complete);
      expect(polio([a, b, answered(asked, "another"), next]).reason).toEqual({
        kind: "polio_booster",
      });
    });

    it("ohne Impfstoff schließt nach „Noch eine Dosis nötig“ erst eine Dosis 5 Monate danach ab (Entwurf, „Unklare Fälle“)", () => {
      const at = (third: ISODate) =>
        polio([
          freeShot("2000-03-25", ["polio"]),
          answered(freeShot("2002-04-03", ["polio"]), "another"),
          ...ipv(third, "2012-08-31"),
        ]);
      expect(at("2002-08-31")).toMatchObject(open("2022-08-31"));
      expect(at("2002-09-03")).toMatchObject(complete);
      // Auch die 3. Dosis schließt nicht ab, wenn die Antwort an ihr steht.
      const free = (date: ISODate) => freeShot(date, ["polio"]);
      const three = (last: Vaccination) =>
        polio([
          free("2000-03-25"),
          free("2000-04-25"),
          last,
          ...ipv("2012-08-31"),
        ]);
      expect(three(free("2000-05-25"))).toMatchObject(complete);
      expect(three(answered(free("2000-05-25"), "another")).reason).toEqual({
        kind: "polio_booster",
      });
    });

    it("ohne Impfstoff ist auch eine nach der Antwort eingetragene Dosis „2010“ die verlangte (Entwurf, „Unklare Fälle“)", () => {
      const at = (savedOn: ISODate) =>
        run(polioRule, {
          person: person("2008-01-10"),
          vaccinations: [
            freeShot("2009-05-18", ["polio"]),
            {
              ...answered(freeShot("2010-01-13", ["polio"]), "another"),
              updatedAt: "2010-01-18T12:00:00.000Z",
            },
            year(savedOn),
            ...ipv("2014-08-31"),
          ],
          today: "2026-12-22",
        });
      // Sie war spätestens am Tag des Eintragens, 5 Monate sind am 13.06. um.
      expect(at("2010-06-13")).toMatchObject(complete);
      expect(at("2010-06-12")).toMatchObject(open("2024-08-31"));
    });

    it("sagt die Praxis „Keine weitere Dosis nötig“, schloss diese Dosis ab, auch nach „Noch eine Dosis nötig“ (Entwurf, „Unklare Fälle“)", () => {
      expect(
        polio([first, second, answered(third, "complete"), ...lateFourth]),
      ).toMatchObject(complete);
      expect(
        polio([
          first,
          second,
          answered(third, "another"),
          ...ipv("1970-10-05").map((v) => answered(v, "complete")),
          ...lateFourth,
        ]),
      ).toMatchObject(complete);
      // Die App fragt erst ab der 3. Dosis.
      expect(
        polio([first, answered(second, "complete"), third, ...lateFourth]),
      ).toMatchObject(openLate("1985-06-01"));
    });
  });

  it("nur das Jahr bekannt: „1974“ kann nach dem 4. Geburtstag liegen und zählt (Epid Bull 4/2026, S. 18)", () => {
    const fourth = (date: ISODate, precision: "month" | "year") =>
      polio([...infant(), shot(date, "ipv-merieux", precision)]);
    expect(fourth("1974-01-01", "year")).toMatchObject(complete);
    expect(fourth("1973-01-01", "year")).toMatchObject(open("1983-01-01"));
    expect(fourth("1974-05-01", "month")).toMatchObject(complete);
    expect(fourth("1974-04-01", "month")).toMatchObject(open("1984-04-01"));
  });

  it("„1974“ geht neben einer genauen Dosis vom 1. Januar 1974 nicht verloren (Epid Bull 4/2026, S. 18)", () => {
    const exact = shot("1974-01-01", "ipv-merieux");
    const year = shot("1974-01-01", "ipv-merieux", "year");
    expect(polio([...infant(), exact])).toMatchObject(open("1984-01-01"));
    expect(polio([...infant(), exact, year])).toMatchObject(complete);
    expect(polio([...infant(), year, exact])).toMatchObject(complete);
  });

  it("eine 3. Dosis „1990“ schließt frühestens 5 Monate nach der 2. ab (Epid Bull 4/2026, S. 18, S. 67)", () => {
    const series = [
      ...ipv("1989-09-01", "1989-10-01"),
      shot("1990-01-01", "ipv-merieux", "year"),
    ];
    expect(polio([...series, ...ipv("1992-02-28")])).toMatchObject(
      open("2002-02-28"),
    );
    expect(polio([...series, ...ipv("1992-03-01")])).toMatchObject(complete);
  });

  it("„2026“ liegt nicht nach heute und nicht nach dem Tag des Eintragens (Epid Bull 4/2026, S. 18)", () => {
    // Als Auffrischung zählt eine Dosis hier ab dem 01.12.2026.
    const at = (today: ISODate, savedOn: ISODate) =>
      polio(
        [
          ...ipv("2024-05-01", "2024-06-01", "2024-12-01"),
          {
            ...shot("2026-01-01", "ipv-merieux", "year"),
            createdAt: `${savedOn}T12:00:00.000Z`,
          },
        ],
        today,
      );
    const missing = {
      status: "protected",
      dueDate: "2036-01-01",
      reason: { kind: "polio_booster" },
    };
    expect(at("2026-12-22", "2026-11-30")).toMatchObject(missing);
    expect(at("2026-11-30", "2026-12-01")).toMatchObject(missing);
    expect(at("2026-12-01", "2026-12-01")).toMatchObject(complete);
  });

  it("eine Notiz an einer auf „2026“ berichtigten Auffrischung verschiebt nichts (Epid Bull 4/2026, S. 18)", () => {
    // Am 30.11.2026 berichtigt, als Auffrischung zählt sie erst ab dem 01.12.2026.
    const corrected: Vaccination = {
      ...shot("2026-01-01", "ipv-merieux", "year"),
      createdAt: "2025-12-20T12:00:00.000Z",
      updatedAt: "2026-11-30T12:00:00.000Z",
    };
    const noted = keepCreatedAt(corrected, {
      ...corrected,
      note: "links",
      updatedAt: "2026-12-20T12:00:00.000Z",
    });
    for (const booster of [corrected, noted])
      expect(
        polio(
          [...ipv("2024-05-01", "2024-06-01", "2024-12-01"), booster],
          "2026-12-22",
        ),
      ).toMatchObject({
        status: "protected",
        dueDate: "2036-01-01",
        reason: { kind: "polio_booster" },
      });
  });

  it.each([
    ["1970-10-01", "1980-10-01"],
    // auch wenn sie nach dem 4. Geburtstag und lange nach der 2. kam
    ["1990-05-01", "2000-05-01"],
  ])(
    "mit genau drei Dosen bleibt alles wie bisher (Epid Bull 4/2026, S. 68): 3. Dosis %s → %s",
    (third, dueDate) => {
      expect(polio(ipv("1970-08-01", "1970-09-01", third))).toMatchObject({
        ...open(dueDate),
        reason: { kind: "series", given: 3, total: 4 },
      });
    },
  );

  it.each<[string, ISODate[], ISODate]>([
    ["die 3. Dosis fehlt", ["1970-08-01"], "1971-07-01"],
    ["die Auffrischung fehlt", ["1970-08-01", "1970-09-01"], "1981-01-01"],
    [
      "nach vier Dosen fehlt die Auffrischung",
      ["1970-08-01", "1970-09-01", "1970-10-01"],
      "1981-01-01",
    ],
  ])(
    "ist die letzte Dosis ungenau, sagt ein Hinweis, dass der Termin ungefähr ist (Epid Bull 4/2026, S. 68): %s",
    (_name, before, dueDate) => {
      const at = (first: DatePrecision, last: DatePrecision) =>
        polio([
          ...before.map((date, i) =>
            shot(date, "ipv-merieux", i === 0 ? first : "day"),
          ),
          shot("1971-01-01", "ipv-merieux", last),
        ]);
      for (const precision of ["year", "month"] as const)
        expect(at("day", precision)).toMatchObject({
          dueDate,
          notes: [{ kind: "imprecise" }],
        });
      // Eine frühere ungenaue Dosis ändert am Termin nichts.
      expect(at("month", "day")).toMatchObject({ dueDate });
      expect(at("month", "day")).not.toHaveProperty("notes");
    },
  );

  it("Einträge mit derselben Jahreszahl sind einzelne Dosen (Epid Bull 4/2026, S. 18, S. 68)", () => {
    const at = (count: number) =>
      run(polioRule, {
        person: person("1975-02-01"),
        vaccinations: Array.from({ length: count }, () =>
          shot("1975-01-01", "ipv-merieux", "year"),
        ),
        today: "2026-12-23",
      });
    expect(at(2)).toMatchObject({
      dose: { number: 3, of: 3 },
      reason: { kind: "catch_up", given: 2, total: 3 },
    });
    expect(at(3)).toMatchObject({
      ...open("1985-01-01"),
      reason: { kind: "series", given: 3, total: 4 },
    });
    expect(at(4)).toMatchObject(open("1985-01-01"));
  });
});
