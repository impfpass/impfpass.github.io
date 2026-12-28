import { describe, expect, it } from "vitest";
import type { GtdSent, GtdState } from "@/core/model";
import { RULEBOOK } from "@/core/rules/rulebook";
import type { Recommendation } from "@/core/rules/types";
import { rec } from "@/test/gtd";
import {
  allRefs,
  applyHandoverAll,
  buildPayload,
  contentHash,
  firstLetter,
  LETTER_ITEMS,
  pendingChangesAll,
  type GtdChanges,
} from "./handover";
import { remindersFor } from "./reminders";

const AT = "2026-11-28T12:00:00.000Z";

function reminders(
  recs: Recommendation[],
  leadMonths = 6,
  personId = "p1",
  personName = "Anna",
) {
  return remindersFor({
    personId,
    personName,
    recommendations: recs,
    leadMonths,
    seasonDay: "09-01",
    rulebook: RULEBOOK,
  });
}

/** Die Stände nach einer Übergabe, so wie AppData sie speichert. */
function handOver(
  states: GtdState[],
  changes: GtdChanges,
  at = AT,
): GtdState[] {
  const { put, remove } = applyHandoverAll(states, changes, at);
  const byPerson = new Map(states.map((s) => [s.personId, s]));
  for (const id of remove) byPerson.delete(id);
  for (const s of put) byPerson.set(s.personId, s);
  return [...byPerson.values()];
}

const booster = (dueDate: string) =>
  rec({
    id: "td",
    status: "protected",
    dueDate,
    reason: { kind: "booster", lastDate: "2020-05-04", intervalYears: 10 },
  });
const zoster = rec({ id: "zoster", status: "soon", dueDate: "2027-06-01" });

describe("pendingChangesAll", () => {
  it("ohne Stand ist alles neu, nach der Übergabe nichts mehr", () => {
    const current = reminders([booster("2030-05-04"), zoster]);
    const changes = pendingChangesAll(current, [], []);
    expect(changes.upserts).toEqual(current);
    expect(changes.cancels).toEqual([]);
    const states = handOver([], changes);
    expect(pendingChangesAll(current, states, [])).toEqual({
      upserts: [],
      cancels: [],
    });
  });

  it("anderer Vorlauf: dieselbe ref, geänderter Inhalt", () => {
    const before = reminders([booster("2030-05-04"), zoster]);
    const states = handOver([], pendingChangesAll(before, [], []));
    const after = reminders([booster("2030-05-04"), zoster], 3);
    const changes = pendingChangesAll(after, states, []);
    expect(changes.upserts).toHaveLength(2);
    expect(changes.upserts.map((r) => r.ref).sort()).toEqual(
      before.map((r) => r.ref).sort(),
    );
    expect(changes.cancels).toEqual([]);
  });

  it("Spec 13: geändertes Datum gibt eine neue ref und zieht die alte zurück", () => {
    const before = reminders([booster("2030-05-04")]);
    const states = handOver([], pendingChangesAll(before, [], []));
    const after = reminders([booster("2036-05-04")]);
    const changes = pendingChangesAll(after, states, []);
    expect(changes.upserts).toEqual(after);
    expect(after[0].ref).not.toBe(before[0].ref);
    expect(changes.cancels).toEqual([before[0].ref]);
  });

  it("Review Focus 1: vergangene Erinnerungstage gelten nicht als geändert", () => {
    // Übergeben am 28.11.2026 mit Erinnerungstag 01.12.2026; Wochen später
    // ist der Tag vorbei, die Erinnerung bleibt dieselbe.
    const recs = [rec({ id: "zoster", status: "soon", dueDate: "2027-06-01" })];
    const handedOver = reminders(recs);
    expect(handedOver[0].day).toBe("2026-12-01");
    const states = handOver([], pendingChangesAll(handedOver, [], []));
    const weeksLater = reminders([
      rec({ id: "zoster", status: "due", dueDate: "2027-06-01" }),
    ]);
    expect(pendingChangesAll(weeksLater, states, [])).toEqual({
      upserts: [],
      cancels: [],
    });
  });

  it("pendingChangesAll vergleicht über alle Personen", () => {
    const anna = reminders([zoster]);
    const ben = reminders([booster("2030-05-04")], 6, "p2", "Ben");
    const states = handOver([], pendingChangesAll(anna, [], []));
    expect(pendingChangesAll([...anna, ...ben], states, [])).toEqual({
      upserts: ben,
      cancels: [],
    });
  });

  it("Stände einer Person ohne Erinnerungen ergeben Rückzüge", () => {
    // Ein gelöschtes Profil: Sein Stand ist noch da, Erinnerungen hat es keine.
    const anna = reminders([zoster]);
    const ben = reminders([booster("2030-05-04"), zoster], 6, "p2", "Ben");
    const states = handOver([], pendingChangesAll([...anna, ...ben], [], []));
    expect(pendingChangesAll(anna, states, [])).toEqual({
      upserts: [],
      cancels: ben.map((r) => r.ref).sort(),
    });
  });

  it("ein geänderter Titel ergibt ein upsert mit derselben ref", () => {
    const before = reminders([zoster]);
    const states = handOver([], pendingChangesAll(before, [], []));
    const renamed = reminders([zoster], 6, "p1", "Anna B.");
    const changes = pendingChangesAll(renamed, states, []);
    expect(changes.upserts).toEqual(renamed);
    expect(changes.upserts[0].ref).toBe(before[0].ref);
    expect(changes.upserts[0].title).toMatch(/^Anna B\.: /);
    expect(changes.cancels).toEqual([]);
  });
});

describe("applyHandoverAll", () => {
  it("übernimmt upserts, entfernt cancels und lässt den Rest stehen", () => {
    const first = reminders([booster("2030-05-04"), zoster]);
    const states = handOver([], pendingChangesAll(first, [], []));
    const later = "2027-01-05T08:00:00.000Z";
    const second = reminders([booster("2036-05-04"), zoster]);
    const [next] = handOver(
      states,
      pendingChangesAll(second, states, []),
      later,
    );
    expect(next.personId).toBe("p1");
    const zosterRef = second.find((r) => r.title.includes("Gürtelrose"))!.ref;
    const tdRef = second.find((r) => r.title.includes("Tetanus"))!.ref;
    expect(next.handedOver).toEqual(
      expect.arrayContaining([
        { ref: zosterRef, contentHash: expect.any(String), at: AT },
        {
          ref: tdRef,
          contentHash: contentHash(second.find((r) => r.ref === tdRef)!),
          at: later,
        },
      ]),
    );
    expect(next.handedOver).toHaveLength(2);
  });

  it("applyHandoverAll schreibt upserts in den Stand ihrer Person und legt fehlende an", () => {
    const annaZoster = reminders([zoster]);
    const states = handOver([], pendingChangesAll(annaZoster, [], []));
    const annaTd = reminders([booster("2030-05-04")]);
    const ben = reminders([zoster], 6, "p2", "Ben");
    const later = "2027-01-05T08:00:00.000Z";
    const { put, remove } = applyHandoverAll(
      states,
      { upserts: [...annaTd, ...ben], cancels: [] },
      later,
    );
    expect(remove).toEqual([]);
    const byPerson = new Map(put.map((s) => [s.personId, s]));
    expect([...byPerson.keys()].sort()).toEqual(["p1", "p2"]);
    expect(byPerson.get("p1")!.handedOver.map((h) => h.ref).sort()).toEqual(
      [annaZoster[0].ref, annaTd[0].ref].sort(),
    );
    expect(byPerson.get("p2")!.handedOver).toEqual([
      { ref: ben[0].ref, contentHash: contentHash(ben[0]), at: later },
    ]);
  });

  it("applyHandoverAll entfernt Rückzüge und meldet leere Stände in remove", () => {
    const anna = reminders([zoster]);
    const ben = reminders([booster("2030-05-04")], 6, "p2", "Ben");
    const annaTd = reminders([booster("2030-05-04")]);
    const states = handOver(
      [],
      pendingChangesAll([...anna, ...annaTd, ...ben], [], []),
    );
    const { put, remove } = applyHandoverAll(
      states,
      { upserts: [], cancels: [ben[0].ref, annaTd[0].ref] },
      AT,
    );
    expect(remove).toEqual(["p2"]);
    expect(put).toEqual([
      {
        personId: "p1",
        handedOver: [{ ref: anna[0].ref, contentHash: contentHash(anna[0]), at: AT }],
      },
    ]);
  });

  it("unveränderte Stände stehen nicht in put", () => {
    const anna = reminders([zoster]);
    const ben = reminders([booster("2030-05-04")], 6, "p2", "Ben");
    const states = handOver([], pendingChangesAll([...anna, ...ben], [], []));
    const annaTd = reminders([booster("2030-05-04")]);
    const { put, remove } = applyHandoverAll(
      states,
      { upserts: annaTd, cancels: [] },
      AT,
    );
    expect(put.map((s) => s.personId)).toEqual(["p1"]);
    expect(remove).toEqual([]);
  });
});

describe("pendingChangesAll mit Kennungen", () => {
  const current = reminders([booster("2030-05-04"), zoster]);
  const [first, second] = current;
  const handedOver = handOver([], pendingChangesAll(current, [], []));
  const nothing = { upserts: [], cancels: [] };

  it("hält ohne Kennungen alles wie bisher", () => {
    expect(pendingChangesAll(current, [], [])).toEqual({
      upserts: current,
      cancels: [],
    });
    expect(pendingChangesAll(current, handedOver, [])).toEqual(nothing);
    expect(pendingChangesAll([first], handedOver, [])).toEqual({
      upserts: [],
      cancels: [second.ref],
    });
  });

  it("schickt eine unbestätigte Erinnerung noch einmal, auch wenn sie unverändert ist", () => {
    const sent: GtdSent[] = [
      { ref: first.ref, state: "unconfirmed" },
      { ref: second.ref, state: "sent" },
    ];
    expect(pendingChangesAll(current, handedOver, sent)).toEqual({
      upserts: [first],
      cancels: [],
    });
  });

  it("zieht eine Kennung zurück, die nur in einem verlorenen Brief stand", () => {
    const sent: GtdSent[] = [
      { ref: "ip-bbbbbbbbbbbbbbbb", state: "unconfirmed" },
      { ref: "ip-aaaaaaaaaaaaaaaa", state: "sent" },
    ];
    expect(pendingChangesAll(current, handedOver, sent)).toEqual({
      upserts: [],
      cancels: ["ip-aaaaaaaaaaaaaaaa", "ip-bbbbbbbbbbbbbbbb"],
    });
  });

  it("schickt eine Erinnerung wieder, deren Rückzug unbestätigt blieb und die wieder gilt", () => {
    // Der Rückzug stand in einem Brief ohne Antwort: Der Stand kennt die
    // Erinnerung noch, das GTD hat sie vielleicht schon entfernt.
    const sent: GtdSent[] = [{ ref: second.ref, state: "unconfirmed" }];
    expect(pendingChangesAll(current, handedOver, sent)).toEqual({
      upserts: [second],
      cancels: [],
    });
  });

  it("schickt den alten Stand wieder, wenn eine unbestätigte Änderung zurückgenommen wurde", () => {
    const changed = reminders([booster("2030-05-04"), zoster], 3);
    const lost = pendingChangesAll(changed, handedOver, []);
    const sent: GtdSent[] = lost.upserts.map((r) => ({
      ref: r.ref,
      state: "unconfirmed",
    }));
    expect(pendingChangesAll(current, handedOver, sent)).toEqual({
      upserts: current,
      cancels: [],
    });
  });

  it.each(["sent", "unconfirmed", "withdrawn"] as const)(
    "nennt eine Kennung aus Stand und Kennungen (%s) nur einmal als Rückzug",
    (state) => {
      // Das GTD lehnt einen ganzen Brief ab, der eine ref zweimal nennt.
      const sent: GtdSent[] = [{ ref: second.ref, state }];
      expect(pendingChangesAll([first], handedOver, sent).cancels).toEqual([
        second.ref,
      ]);
    },
  );

  it("zieht eine bestätigt zurückgezogene Kennung nicht noch einmal zurück", () => {
    const sent: GtdSent[] = [
      { ref: "ip-aaaaaaaaaaaaaaaa", state: "withdrawn" },
    ];
    expect(pendingChangesAll(current, handedOver, sent)).toEqual(nothing);
    // Gilt sie wieder, steht sie in keinem Stand und ist damit neu.
    expect(
      pendingChangesAll([first], [], [{ ref: first.ref, state: "withdrawn" }]),
    ).toEqual({ upserts: [first], cancels: [] });
  });
});

describe("applyHandoverAll mit Kennungen", () => {
  const before = reminders([booster("2030-05-04"), zoster]);
  const states = handOver([], pendingChangesAll(before, [], []));

  it("nennt nach einer Übergabe die Kennungen mit ihrem Stand", () => {
    const after = reminders([booster("2036-05-04"), zoster], 3);
    const changes = pendingChangesAll(after, states, []);
    const { sent } = applyHandoverAll(states, changes, AT);
    const expected: GtdSent[] = [
      ...changes.upserts.map((r): GtdSent => ({ ref: r.ref, state: "sent" })),
      ...changes.cancels.map((ref): GtdSent => ({ ref, state: "withdrawn" })),
    ];
    expect(changes.cancels).toHaveLength(1);
    expect(sent).toEqual(expected.sort((a, b) => a.ref.localeCompare(b.ref)));
  });

  it("lässt offen, was sich während des Sendens geändert hat", () => {
    const changes = pendingChangesAll(before, [], []);
    const during = reminders([booster("2030-05-04"), zoster], 3);
    const { put, sent } = applyHandoverAll([], changes, AT);
    expect(pendingChangesAll(during, put, sent)).toEqual({
      upserts: during,
      cancels: [],
    });
  });
});

describe("allRefs", () => {
  it("nennt alle Kennungen für Alles noch einmal schicken", () => {
    const current = reminders([zoster]);
    const handedOver = handOver(
      [],
      pendingChangesAll(reminders([booster("2030-05-04"), zoster]), [], []),
    );
    const sent: GtdSent[] = [
      { ref: current[0].ref, state: "sent" },
      { ref: "ip-aaaaaaaaaaaaaaaa", state: "withdrawn" },
      { ref: "ip-bbbbbbbbbbbbbbbb", state: "unconfirmed" },
    ];
    const newOne = reminders([zoster], 6, "p2", "Ben");
    const expected = [
      ...new Set([
        ...handedOver[0].handedOver.map((h) => h.ref),
        newOne[0].ref,
        "ip-aaaaaaaaaaaaaaaa",
        "ip-bbbbbbbbbbbbbbbb",
      ]),
    ].sort();
    expect(expected).toHaveLength(5);
    expect(allRefs([...current, ...newOne], handedOver, sent)).toEqual(
      expected,
    );
  });
});

describe("firstLetter", () => {
  const [one] = reminders([zoster]);
  const upserts = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ ...one, ref: `ip-u${i}` }));
  const cancels = (n: number) =>
    Array.from({ length: n }, (_, i) => `ip-c${i}`);

  it("teilt mehr als 200 Änderungen auf", () => {
    expect(LETTER_ITEMS).toBe(200);
    const changes = { upserts: upserts(300), cancels: cancels(150) };
    expect(firstLetter(changes)).toEqual({
      upserts: changes.upserts.slice(0, 50),
      cancels: changes.cancels,
    });
    const many = { upserts: upserts(200), cancels: cancels(250) };
    expect(firstLetter(many)).toEqual({
      upserts: [],
      cancels: many.cancels.slice(0, 200),
    });
  });

  it("lässt ganz, was in einen Brief passt", () => {
    const changes = { upserts: upserts(120), cancels: cancels(80) };
    expect(firstLetter(changes)).toEqual(changes);
  });
});

describe("contentHash", () => {
  it("hat 16 Hex-Zeichen und ändert sich mit Tag, Titel, Text und Checkliste", () => {
    const [r] = reminders([zoster]);
    expect(contentHash(r)).toMatch(/^[0-9a-f]{16}$/);
    expect(contentHash({ ...r, day: "2026-12-02" })).not.toBe(contentHash(r));
    expect(contentHash({ ...r, title: "x" })).not.toBe(contentHash(r));
    expect(contentHash({ ...r, description: "x" })).not.toBe(contentHash(r));
    expect(contentHash({ ...r, checklist: [] })).not.toBe(contentHash(r));
  });

  it("die personId geht nicht in den Hash ein", () => {
    const [r] = reminders([zoster]);
    expect(contentHash({ ...r, personId: "p9" })).toBe(contentHash(r));
  });
});

describe("buildPayload", () => {
  it("zieht sofort und vergangene Tage auf heute vor, cancels kommen zuletzt", () => {
    const [now, past, future] = [
      rec({ id: "polio", status: "due", dose: { number: 1, of: 3 } }),
      rec({ id: "zoster", status: "soon", dueDate: "2027-03-01" }),
      booster("2030-05-04"),
    ];
    const upserts = reminders([now, past, future]);
    const payload = buildPayload(
      { upserts, cancels: ["ip-fedcba9876543210"] },
      "2026-11-28",
      new Date(AT),
    );
    expect(payload).toEqual({
      format: "impfpass-gtd",
      version: 1,
      created: AT,
      items: [
        ...upserts.map((r) => ({
          ref: r.ref,
          op: "upsert",
          title: r.title,
          date: r.day === "2029-11-04" ? "2029-11-04" : "2026-11-28",
          time: null,
          description: r.description,
          checklist: r.checklist,
        })),
        { ref: "ip-fedcba9876543210", op: "cancel" },
      ],
    });
  });
});

describe("Grenzen der GTD-App", () => {
  // Sie lehnt die ganze Übergabe ab, wenn ein Text zu lang ist, und bei einem
  // Brief erst, nachdem er als angekommen gilt. Ein Profilname hat keine Grenze.
  const question = rec({
    id: "pneumococcal",
    status: "discuss",
    reason: { kind: "discuss", topic: "chronic", normalAge: null },
  });
  const upsert = (changes: GtdChanges) => {
    const [item] = buildPayload(changes, "2026-11-28", new Date(AT)).items;
    if (item.op !== "upsert") throw new Error("kein upsert");
    return item;
  };
  const only = (r: GtdChanges["upserts"][number]) => ({
    upserts: [r],
    cancels: [],
  });

  it("kürzt Titel auf 500 und Beschreibung auf 5000 Zeichen, mit „…“ am Ende", () => {
    const [r] = reminders([question], 6, "p1", "N".repeat(6000));
    const before = structuredClone(r);

    const item = upsert(only(r));

    expect(item.title).toBe(`${"N".repeat(499)}…`);
    expect(item.description).toHaveLength(5000);
    expect(item.description).toBe(`${r.description.slice(0, 4999)}…`);
    expect(item.checklist).toEqual(r.checklist);
    // Gemerkt wird die ungekürzte Fassung, sonst bliebe sie für immer offen.
    expect(r).toEqual(before);
    const states = handOver([], only(r));
    expect(pendingChangesAll([r], states, []).upserts).toEqual([]);
  });

  it("lässt Texte an der Grenze stehen", () => {
    const [r] = reminders([zoster]);
    const exact = {
      ...r,
      title: "T".repeat(500),
      description: "B".repeat(5000),
    };
    expect(upsert(only(exact))).toMatchObject({
      title: exact.title,
      description: exact.description,
    });
  });

  it("zerschneidet beim Kürzen kein Zeichen", () => {
    const [r] = reminders([zoster]);
    const item = upsert(only({ ...r, title: `${"T".repeat(498)}😀😀` }));
    expect(item.title).toBe(`${"T".repeat(498)}…`);
  });
});
