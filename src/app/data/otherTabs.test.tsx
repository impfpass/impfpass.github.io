import { act, waitFor } from "@testing-library/react";
import {
  createBackup,
  parseBackup,
  serializeBackup,
} from "@/core/formats/backup";
import { DEFAULT_SETTINGS, type Person } from "@/core/model";
import { dbName } from "@/core/storage/db";
import { openRepository } from "@/core/storage/repository";
import { ReloadFailedError } from "./reloadFailed";
import {
  renderWithData,
  seed,
  testPerson,
  testVaccination,
} from "@/test/helpers";

// Zwei Tabs sind hier zwei Provider auf derselben Datenbank. Der BroadcastChannel
// ist der von Node.

const TODAY = { today: "2026-11-27" };
const tab = () => renderWithData(null, "/", TODAY);
const ben = testPerson({
  id: "p2",
  name: "Ben",
  createdAt: "2026-11-28T10:00:00.000Z",
});
const rename = (name: string) => (p: Person) => ({ ...p, name });
const importOf = (...persons: Person[]) => ({
  persons,
  vaccinations: [],
  deleteVaccinationIds: [],
  decisions: [],
});
const backup = (persons = [testPerson()]) =>
  parseBackup(
    serializeBackup(
      createBackup(
        {
          persons,
          vaccinations: [],
          decisions: [],
          settings: DEFAULT_SETTINGS,
        },
        new Date("2026-11-20T10:00:00.000Z"),
      ),
    ),
  );
/** Zeit für Nachrichten und das, was sie auslösen. */
const settle = () =>
  act(() => new Promise<void>((resolve) => setTimeout(resolve, 100)));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("was ein Tab speichert, steht gleich danach auch im anderen; Formulare bleiben stehen", async () => {
  await seed({ vaccinations: [testVaccination()] });
  const [a, b] = [await tab(), await tab()];
  const { actions } = a.data();
  await act(async () => {
    await actions.updatePerson("p1", rename("Christa B."));
    await actions.saveVaccination(testVaccination({ id: "v2" }));
    await actions.saveDecisions(["zoster"], { kind: "declined" });
    await actions.answerPractice(
      [{ recommendationId: "td", vaccinationId: "v1" }],
      "complete",
    );
    await actions.updateSettings((s) => ({ ...s, leadMonths: 3 }));
  });
  await waitFor(() => expect(b.data().settings.leadMonths).toBe(3));
  expect(b.data().person?.name).toBe("Christa B.");
  expect(b.data().vaccinations.map((v) => v.id)).toEqual(["v1", "v2"]);
  expect(b.data().vaccinations[0].practice).toEqual({ td: "complete" });
  expect(b.data().decisions).toEqual(a.data().decisions);
  expect(b.data().recommendations.find((r) => r.id === "zoster")?.status).toBe(
    "declined",
  );
  expect(b.data().restoreCount).toBe(0);
});

it("Laden und Nachladen melden nichts weiter, sonst liefen die Tabs im Kreis", async () => {
  const post = vi.spyOn(BroadcastChannel.prototype, "postMessage");
  const repo = await seed({});
  const [a, b] = [await tab(), await tab()];
  await waitFor(async () => expect(await repo.getRuleState("p1")).toBeTruthy());
  await settle();
  expect(post).not.toHaveBeenCalled();

  // Damit ändert sich in beiden Tabs auch der Regel-Stand.
  await act(() => a.data().actions.saveVaccination(testVaccination()));
  await waitFor(() => expect(b.data().vaccinations).toHaveLength(1));
  await settle();
  expect(b.data().ruleState).toEqual(await repo.getRuleState("p1"));
  expect(post).toHaveBeenCalledTimes(1);
});

it("scheitert das Speichern, erfahren die anderen nichts", async () => {
  const post = vi.spyOn(BroadcastChannel.prototype, "postMessage");
  await seed({});
  const { data } = await renderWithData(null, "/", {
    ...TODAY,
    open: async () => ({
      ...(await openRepository()),
      savePerson: () => Promise.reject(new Error("kaputt")),
    }),
  });
  await expect(
    act(() => data().actions.updatePerson("p1", rename("Christa B."))),
  ).rejects.toThrow("kaputt");
  expect(post).not.toHaveBeenCalled();
});

it("jeder Tab zeigt weiter sein Profil; ist es weg, das des anderen", async () => {
  await seed({ persons: [testPerson(), ben] });
  const [a, b] = [await tab(), await tab()];
  await act(() => a.data().actions.selectPerson("p2"));
  await act(() => a.data().actions.updatePerson("p1", rename("Christa B.")));
  await waitFor(() => expect(b.data().person?.name).toBe("Christa B."));
  expect(a.data().person?.id).toBe("p2");

  await act(() => a.data().actions.deletePerson("p1"));
  await waitFor(() => expect(b.data().person?.id).toBe("p2"));
  expect(b.data().persons).toHaveLength(1);
});

it("übernimmt ein Tab Profile, zeigt er weiter sein Profil, auch wenn der andere inzwischen gewechselt hat", async () => {
  await seed({ persons: [testPerson(), ben], vaccinations: [] });
  const [a, b] = [await tab(), await tab()];
  await act(() => a.data().actions.selectPerson("p2"));
  await settle();
  const anna = testPerson({ id: "p3", name: "Anna" });
  await act(() => b.data().actions.importProfiles(() => importOf(anna)));
  await waitFor(() => expect(a.data().persons).toHaveLength(3));
  expect(b.data().person?.id).toBe("p1");
  expect(a.data().person?.id).toBe("p2");
});

it("nach einer Übernahme und einer Wiederherstellung bauen sich die Formulare auch im anderen Tab neu auf", async () => {
  await seed({});
  const [a, b] = [await tab(), await tab()];
  await act(() => a.data().actions.importProfiles(() => importOf(ben)));
  await waitFor(() => expect(b.data().persons).toHaveLength(2));
  expect(b.data().restoreCount).toBe(1);
  await act(() => a.data().actions.restore(backup()));
  await waitFor(() => expect(b.data().persons).toHaveLength(1));
  expect(b.data().restoreCount).toBe(2);
});

it("eine wartende Änderung holt nichts zurück, was ein anderer Tab durch eine Sicherung ersetzt hat", async () => {
  await seed({ persons: [testPerson(), ben] });
  let finish = () => {};
  const waiting = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const a = await tab();
  const b = await renderWithData(null, "/", {
    ...TODAY,
    open: async () => ({
      ...(await openRepository()),
      saveSettings: () => waiting,
    }),
  });
  const { updateSettings, updatePerson } = b.data().actions;
  const first = updateSettings((s) => s);
  const second = updatePerson("p2", rename("Benno")).then(
    () => "gespeichert",
    () => "abgelehnt",
  );
  await act(() => a.data().actions.restore(backup()));
  await settle();
  await act(async () => {
    finish();
    await first;
  });
  expect(await second).toBe("abgelehnt");
  await waitFor(() => expect(b.data().persons).toEqual([testPerson()]));
  expect(await (await openRepository()).getPersons()).toEqual([testPerson()]);
});

it("eine Änderung, die während des Ladens kommt, geht nicht unter", async () => {
  await seed({});
  const a = await tab();
  let reads = 0;
  let finish = () => {};
  const loading = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const b = renderWithData(null, "/", {
    ...TODAY,
    open: async () => {
      const repo = await openRepository();
      return {
        ...repo,
        exportAll: async () => {
          const read = await repo.exportAll();
          reads += 1;
          if (reads === 1) await loading;
          return read;
        },
      };
    },
  });
  await waitFor(() => expect(reads).toBe(1));
  await act(() => a.data().actions.updatePerson("p1", rename("Christa B.")));
  await settle();
  finish();
  const { data } = await b;
  await waitFor(() => expect(data().person?.name).toBe("Christa B."));
});

it("was man speichert, während die Änderung aus dem anderen Tab lädt, bleibt sichtbar", async () => {
  await seed({});
  const a = await tab();
  // Das Nachladen hat schon gelesen, der Stand kommt aber noch nicht an.
  let reads = 0;
  let finish = () => {};
  const loading = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const b = await renderWithData(null, "/", {
    ...TODAY,
    open: async () => {
      const repo = await openRepository();
      return {
        ...repo,
        exportAll: async () => {
          const read = await repo.exportAll();
          reads += 1;
          if (reads === 2) await loading;
          return read;
        },
      };
    },
  });
  await act(() =>
    a.data().actions.updateSettings((s) => ({ ...s, leadMonths: 3 })),
  );
  await waitFor(() => expect(reads).toBe(2));
  await act(async () => {
    const saving = b.data().actions.saveVaccination(testVaccination());
    // Zeit genug, um am Nachladen vorbei zu schreiben.
    await new Promise((resolve) => setTimeout(resolve, 30));
    finish();
    await saving;
  });
  await waitFor(() => expect(b.data().settings.leadMonths).toBe(3));
  expect(b.data().vaccinations.map((v) => v.id)).toEqual(["v1"]);
});

it("scheitert nur das eigene Neuladen, erfahren die anderen trotzdem davon", async () => {
  await seed({});
  const a = await tab();
  let written = false;
  const b = await renderWithData(null, "/", {
    ...TODAY,
    open: async () => {
      const repo = await openRepository();
      return {
        ...repo,
        applyProfileWrites: async (plan) => {
          await repo.applyProfileWrites(plan);
          written = true;
        },
        exportAll: () =>
          written ? Promise.reject(new Error("kaputt")) : repo.exportAll(),
      };
    },
  });
  await act(() =>
    expect(
      b.data().actions.importProfiles(() => importOf(ben)),
    ).rejects.toThrow(ReloadFailedError),
  );
  await waitFor(() => expect(a.data().persons).toHaveLength(2));
});

it("reißt die Verbindung zum Speicher ab, zeigt der Tab danach weiter sein Profil", async () => {
  await seed({ persons: [testPerson(), ben] });
  const a = await tab();
  let terminate = () => {};
  let opened = 0;
  const b = await renderWithData(null, "/", {
    ...TODAY,
    open: (events) => {
      terminate = () => events?.onTerminated?.();
      opened += 1;
      return openRepository(events);
    },
  });
  await act(() => a.data().actions.selectPerson("p2"));
  await settle();
  expect(b.data().person?.id).toBe("p1");

  act(() => terminate());
  await settle();
  expect(opened).toBe(2);
  expect(b.data().person?.id).toBe("p1");
  // Ein neuer Tab beginnt mit dem zuletzt gewählten.
  const c = await tab();
  expect(c.data().person?.id).toBe("p2");
});

it("ohne BroadcastChannel läuft die App wie bisher", async () => {
  vi.stubGlobal("BroadcastChannel", undefined);
  await seed({});
  const { data } = await tab();
  await act(() => data().actions.updatePerson("p1", rename("Christa B.")));
  expect(data().person?.name).toBe("Christa B.");
});

it("der Kanal heißt wie die Datenbank und wird beim Schließen geschlossen", async () => {
  const opened: string[] = [];
  const closed: string[] = [];
  vi.stubGlobal(
    "BroadcastChannel",
    class extends BroadcastChannel {
      constructor(name: string) {
        super(name);
        opened.push(name);
      }
      close() {
        closed.push(this.name);
        super.close();
      }
    },
  );
  await seed({});
  const { unmount } = await tab();
  expect(opened).toEqual([dbName()]);
  expect(closed).toEqual([]);
  unmount();
  expect(closed).toEqual([dbName()]);
});

it("ein anderer Tab erfährt von Verbindung und Trennen", async () => {
  await seed({});
  const [a, b] = [await tab(), await tab()];
  const parts = {
    url: "https://gtd.example/api/impfpass",
    token: "Zugangswort-nur-im-Test",
    key: "Schluessel-nur-im-Test",
  };

  await act(() => a.data().actions.connectGtd(parts));
  await waitFor(() => expect(b.data().gtd.connection).toMatchObject(parts));
  expect(b.data().reminderTarget).toBe("gtd");

  await act(() => b.data().actions.markGtdRevoked(parts.token));
  await waitFor(() => expect(a.data().gtd.connection?.revoked).toBe(true));

  await act(() => a.data().actions.disconnectGtd());
  await waitFor(() => expect(b.data().gtd.connection).toBeNull());
  expect(b.data().restoreCount).toBe(0);
});
