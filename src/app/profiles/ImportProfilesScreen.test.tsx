import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createBackup, serializeBackup } from "@/core/formats/backup";
import {
  createProfileFile,
  serializeProfileFile,
} from "@/core/formats/profiles";
import {
  DEFAULT_SETTINGS,
  type Decision,
  type Person,
  type Vaccination,
} from "@/core/model";
import { openRepository } from "@/core/storage/repository";
import {
  renderWithData,
  seed,
  seedChild,
  testPerson,
  testVaccination,
} from "@/test/helpers";
import { App } from "../App";
import { ImportProfilesScreen } from "./ImportProfilesScreen";

const LATER = "2026-12-01T10:00:00.000Z";
const ben = testPerson({
  id: "p2",
  name: "Ben",
  birthDate: "1970-02-01",
  createdAt: "2026-11-28T10:00:00.000Z",
});
const carl = testPerson({
  id: "p3",
  name: "Carl",
  createdAt: "2026-11-29T10:00:00.000Z",
});

function profileFile(
  persons: Person[],
  vaccinations: Vaccination[] = [],
  decisions: Decision[] = [],
) {
  const f = createProfileFile(
    { persons, vaccinations, decisions, settings: DEFAULT_SETTINGS },
    persons.map((p) => p.id),
    new Date(LATER),
  );
  return new File([serializeProfileFile(f)], "impfpass-profile.json", {
    type: "application/json",
  });
}

async function upload(user: ReturnType<typeof userEvent.setup>, file: File) {
  await user.upload(
    document.querySelector<HTMLInputElement>('input[type="file"]')!,
    file,
  );
}

/** Der Block eines Profils in der Vorschau. */
const block = (name: string) =>
  screen
    .getAllByRole("listitem")
    .find((li) => li.querySelector("label")?.textContent?.startsWith(name))!;

it("zeigt für jedes Profil der Datei, was neu oder geändert ist", async () => {
  await seed({ vaccinations: [testVaccination()] });
  const user = userEvent.setup();
  await renderWithData(<ImportProfilesScreen />, "/profile/uebernehmen");
  expect(
    screen.getByRole("heading", { level: 1, name: "Profile übernehmen" }),
  ).toBeTruthy();

  const benVaccinations = Array.from({ length: 23 }, (_, i) =>
    testVaccination({
      id: `b${i}`,
      personId: "p2",
      date: `${1990 + i}-01-01`,
    }),
  );
  await upload(
    user,
    profileFile(
      [testPerson({ updatedAt: LATER, bloodGroup: "A" }), ben],
      [
        testVaccination({ label: "Boostrix", updatedAt: LATER }),
        testVaccination({
          id: "n1",
          date: "2011-01-01",
          diseases: ["measles"],
        }),
        testVaccination({ id: "n2", date: "2012-01-01", diseases: ["mumps"] }),
        ...benVaccinations,
      ],
    ),
  );

  await screen.findByRole("button", { name: "Übernehmen" });
  expect(block("Christa").textContent).toContain(
    "2 neue Impfungen, 1 geänderte Impfung, Angaben geändert",
  );
  expect(block("Ben").textContent).toContain("neu, 23 Impfungen");
  for (const name of ["Christa", "Ben"]) {
    expect(
      within(block(name))
        .getAllByRole("checkbox")[0]
        .getAttribute("aria-checked"),
    ).toBe("true");
  }
});

it("nach der Wahl der Datei springt der Fokus zur Vorschau", async () => {
  await seed({ vaccinations: [testVaccination()] });
  const user = userEvent.setup();
  await renderWithData(<ImportProfilesScreen />, "/profile/uebernehmen");

  await upload(user, profileFile([testPerson(), ben]));

  const preview = await screen.findByRole("heading", {
    level: 2,
    name: "Profile in der Datei",
  });
  expect(document.activeElement).toBe(preview);
});

it("ein Profil ohne Änderungen heißt „nichts Neues“", async () => {
  await seed({ vaccinations: [testVaccination()] });
  const user = userEvent.setup();
  await renderWithData(<ImportProfilesScreen />, "/profile/uebernehmen");

  await upload(user, profileFile([testPerson()], [testVaccination()]));

  await screen.findByRole("button", { name: "Übernehmen" });
  expect(block("Christa").textContent).toContain("nichts Neues");
});

it("sind nur Entscheidungen neu oder neuer, nennt die Zusammenfassung die Entscheidungen", async () => {
  const decision = (recommendationId: string, at: string): Decision => ({
    personId: "p1",
    recommendationId,
    kind: "declined",
    at,
  });
  await seed({
    vaccinations: [testVaccination()],
    decisions: [decision("hepatitis_b", "2026-11-26T10:00:00.000Z")],
  });
  const user = userEvent.setup();
  await renderWithData(<ImportProfilesScreen />, "/profile/uebernehmen");

  await upload(
    user,
    profileFile(
      [testPerson()],
      [testVaccination()],
      [decision("hepatitis_b", LATER), decision("varicella", LATER)],
    ),
  );

  await screen.findByRole("button", { name: "Übernehmen" });
  expect(block("Christa").textContent).toContain(
    "1 neue Entscheidung, 1 geänderte Entscheidung",
  );
  expect(block("Christa").textContent).not.toContain("Angaben");
});

it("doppelt eingetragene Impfungen sind zum Zusammenlegen vorausgewählt", async () => {
  await seed({ vaccinations: [testVaccination()] });
  const user = userEvent.setup();
  const { data } = await renderWithData(
    <ImportProfilesScreen />,
    "/profile/uebernehmen",
  );

  await upload(
    user,
    profileFile(
      [testPerson()],
      [testVaccination({ id: "x1", batch: "X1", updatedAt: LATER })],
    ),
  );

  await screen.findByRole("button", { name: "Übernehmen" });
  const christa = block("Christa");
  expect(christa.textContent).toContain("1 Impfung doppelt eingetragen:");
  expect(christa.textContent).toContain("04.05.2020");
  expect(christa.textContent).toContain("Boostrix Polio");
  const merge = within(christa).getByRole("checkbox", {
    name: "zusammenlegen",
  });
  expect(merge.getAttribute("aria-checked")).toBe("true");

  await user.click(screen.getByRole("button", { name: "Übernehmen" }));
  expect(await screen.findByText("1 Profil übernommen.")).toBeTruthy();
  const stored = await (await openRepository()).getVaccinations("p1");
  expect(stored.map((v) => [v.id, v.batch])).toEqual([["v1", "X1"]]);
  expect(data().vaccinations.map((v) => v.id)).toEqual(["v1"]);
});

it("ändert nur das Zusammenlegen etwas, nennt die Zusammenfassung die doppelte Impfung", async () => {
  await seed({ vaccinations: [testVaccination()] });
  const user = userEvent.setup();
  await renderWithData(<ImportProfilesScreen />, "/profile/uebernehmen");

  await upload(
    user,
    profileFile(
      [testPerson()],
      [testVaccination({ id: "x1", batch: "X1", updatedAt: LATER })],
    ),
  );

  await screen.findByRole("button", { name: "Übernehmen" });
  const label = block("Christa").querySelector("label")!;
  expect(label.textContent).toBe("Christa1 doppelte Impfung");
});

it("ein schon zusammengelegtes Paar erscheint nicht als doppelt", async () => {
  await seed({ vaccinations: [testVaccination({ updatedAt: LATER })] });
  const user = userEvent.setup();
  await renderWithData(<ImportProfilesScreen />, "/profile/uebernehmen");

  await upload(
    user,
    profileFile([testPerson()], [testVaccination({ id: "x1", batch: "X1" })]),
  );

  await screen.findByRole("button", { name: "Übernehmen" });
  const christa = block("Christa");
  expect(christa.textContent).toContain("nichts Neues");
  expect(christa.textContent).not.toContain("doppelt eingetragen");
  expect(
    within(christa).queryByRole("checkbox", { name: "zusammenlegen" }),
  ).toBeNull();
});

it("abgewählt bleiben beide Impfungen erhalten", async () => {
  await seed({ vaccinations: [testVaccination()] });
  const user = userEvent.setup();
  await renderWithData(<ImportProfilesScreen />, "/profile/uebernehmen");

  await upload(
    user,
    profileFile(
      [testPerson()],
      [testVaccination({ id: "x1", batch: "X1", updatedAt: LATER })],
    ),
  );
  // Erst die Vorschau abwarten: Die Datei wird asynchron gelesen.
  await screen.findByRole("button", { name: "Übernehmen" });
  await user.click(
    within(block("Christa")).getByRole("checkbox", { name: "zusammenlegen" }),
  );
  await user.click(screen.getByRole("button", { name: "Übernehmen" }));

  expect(await screen.findByText("1 Profil übernommen.")).toBeTruthy();
  const stored = await (await openRepository()).getVaccinations("p1");
  expect(stored.map((v) => v.id).sort()).toEqual(["v1", "x1"]);
});

it("nicht angekreuzte Profile werden nicht übernommen", async () => {
  await seed({});
  const user = userEvent.setup();
  const { data } = await renderWithData(
    <ImportProfilesScreen />,
    "/profile/uebernehmen",
  );

  await upload(user, profileFile([ben, carl]));
  await screen.findByRole("button", { name: "Übernehmen" });
  const boxOf = (name: string) =>
    within(block(name)).getAllByRole("checkbox")[0];

  await user.click(boxOf("Ben"));
  await user.click(boxOf("Carl"));
  await user.click(screen.getByRole("button", { name: "Übernehmen" }));
  expect((await screen.findByRole("alert")).textContent).toBe(
    "Wähl mindestens ein Profil aus.",
  );

  await user.click(boxOf("Ben"));
  await user.click(screen.getByRole("button", { name: "Übernehmen" }));
  expect(await screen.findByText("1 Profil übernommen.")).toBeTruthy();
  expect(
    screen.getByRole("link", { name: "Zur Übersicht" }).getAttribute("href"),
  ).toBe("#/");
  expect(data().persons.map((p) => p.id)).toEqual(["p1", "p2"]);
  expect(data().person?.id).toBe("p1");
});

it("die Meldung zählt nur Profile, an denen sich etwas ändert", async () => {
  await seed({ vaccinations: [testVaccination()] });
  const user = userEvent.setup();
  await renderWithData(<ImportProfilesScreen />, "/profile/uebernehmen");

  await upload(user, profileFile([testPerson(), ben], [testVaccination()]));
  await user.click(await screen.findByRole("button", { name: "Übernehmen" }));

  expect(await screen.findByText("1 Profil übernommen.")).toBeTruthy();
});

it("ändert sich an keinem gewählten Profil etwas, sagt die Meldung das", async () => {
  await seed({ vaccinations: [testVaccination()] });
  const user = userEvent.setup();
  await renderWithData(<ImportProfilesScreen />, "/profile/uebernehmen");

  await upload(user, profileFile([testPerson()], [testVaccination()]));
  await user.click(await screen.findByRole("button", { name: "Übernehmen" }));

  expect(
    await screen.findByText(
      "Das Profil auf diesem Gerät war schon auf dem neuesten Stand.",
    ),
  ).toBeTruthy();
});

it("klappt das Schreiben und scheitert erst das Neuladen, bittet ImpfPass ums Neuöffnen", async () => {
  await seed({});
  const user = userEvent.setup();
  let written = false;
  window.location.hash = "#/profile/uebernehmen";
  render(
    <App
      tourOnStart={false}
      open={async () => {
        const repo = await openRepository();
        return {
          ...repo,
          applyProfileWrites: async (w) => {
            await repo.applyProfileWrites(w);
            written = true;
          },
          exportAll: () =>
            written ? Promise.reject(new Error("kaputt")) : repo.exportAll(),
        };
      }}
    />,
  );
  await screen.findByRole("heading", { level: 1, name: "Profile übernehmen" });

  await upload(user, profileFile([ben]));
  await user.click(await screen.findByRole("button", { name: "Übernehmen" }));

  // Der alte Stand bleibt nicht bedienbar, sonst überschriebe er die Daten.
  expect(
    await screen.findByRole("heading", {
      level: 1,
      name: "ImpfPass neu öffnen",
    }),
  ).toBeTruthy();
  expect(screen.getByRole("alert").textContent).toBe(
    "Die Daten sind gespeichert, ImpfPass zeigt aber noch den alten Stand. Schließe ImpfPass ganz und öffne es wieder.",
  );
  expect(screen.queryByRole("button", { name: "Übernehmen" })).toBeNull();
  const persons = await (await openRepository()).getPersons();
  expect(persons.map((p) => p.id).sort()).toEqual(["p1", "p2"]);
});

it("eine Sicherung als Quelle übernimmt keine Einstellungen", async () => {
  await seed({
    settings: { ...DEFAULT_SETTINGS, gtdUrl: "https://a.example/gtd" },
  });
  const user = userEvent.setup();
  const { data } = await renderWithData(
    <ImportProfilesScreen />,
    "/profile/uebernehmen",
  );
  const backup = createBackup(
    {
      persons: [ben],
      vaccinations: [testVaccination({ id: "b1", personId: "p2" })],
      decisions: [],
      settings: {
        ...DEFAULT_SETTINGS,
        gtdUrl: "https://b.example/gtd",
        activePersonId: "p2",
      },
    },
    new Date(LATER),
  );

  await upload(
    user,
    new File([serializeBackup(backup)], "sicherung.json", {
      type: "application/json",
    }),
  );
  await screen.findByRole("button", { name: "Übernehmen" });
  expect(block("Ben").textContent).toContain("neu, 1 Impfung");
  await user.click(screen.getByRole("button", { name: "Übernehmen" }));

  expect(await screen.findByText("1 Profil übernommen.")).toBeTruthy();
  expect(data().settings.gtdUrl).toBe("https://a.example/gtd");
  expect(data().person?.id).toBe("p1");
  expect(data().persons.map((p) => p.id)).toEqual(["p1", "p2"]);
});

it("meldet eine zu große Datei und eine unlesbare", async () => {
  await seed({});
  const user = userEvent.setup();
  await renderWithData(<ImportProfilesScreen />, "/profile/uebernehmen");

  const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], "video.mov");
  const read = vi.spyOn(big, "text");
  await upload(user, big);
  expect((await screen.findByRole("alert")).textContent).toBe(
    "Diese Datei ist zu groß für eine ImpfPass-Sicherung.",
  );
  expect(read).not.toHaveBeenCalled();

  await upload(
    user,
    new File(["hallo"], "kaputt.json", { type: "application/json" }),
  );
  await waitFor(() =>
    expect(screen.getByRole("alert").textContent).toBe(
      "Diese Datei enthält weder Profile noch eine Sicherung von ImpfPass.",
    ),
  );
  expect(screen.queryByRole("button", { name: "Übernehmen" })).toBeNull();
});

it("eine Änderung, die noch gespeichert wird, ist neuer als die Datei und bleibt", async () => {
  await seed({});
  const user = userEvent.setup();
  let finish = () => {};
  const { data } = await renderWithData(
    <ImportProfilesScreen />,
    "/profile/uebernehmen",
    {
      open: async () => {
        const repo = await openRepository();
        return {
          ...repo,
          savePerson: async (p) => {
            await new Promise<void>((resolve) => (finish = resolve));
            await repo.savePerson(p);
          },
        };
      },
    },
  );
  let saving: Promise<void> | undefined;
  act(() => {
    saving = data().actions.updatePerson("p1", (p) => ({
      ...p,
      name: "Christa B.",
    }));
  });

  const file = profileFile([
    testPerson({ bloodGroup: "A", updatedAt: "2026-11-27T10:00:00.000Z" }),
  ]);
  const text = vi.spyOn(file, "text");
  await upload(user, file);
  // Erst fertig speichern, wenn die Datei gelesen ist und der Vergleich mit
  // dem Speicher ansteht.
  await waitFor(() => expect(text).toHaveBeenCalled());
  await act(() => text.mock.results[0].value);
  await act(async () => {
    finish();
    await saving;
  });

  await user.click(await screen.findByRole("button", { name: "Übernehmen" }));
  await screen.findByRole("status");
  expect(data().person?.name).toBe("Christa B.");
});

// Zwei Tabs sind hier zwei Provider auf derselben Datenbank.
describe("ändern sich die Daten in einem anderen Tab, während die Vorschau offen ist,", () => {
  const TODAY = { today: "2027-08-20" };
  const NOTICE =
    "Die Daten haben sich inzwischen geändert. Sieh dir die Vorschau bitte noch einmal an.";
  const TOMORROW = () => new Date(Date.now() + 86_400_000).toISOString();
  const press = (user: ReturnType<typeof userEvent.setup>) =>
    user.click(screen.getByRole("button", { name: "Übernehmen" }));
  const polio = (data: Awaited<ReturnType<typeof renderWithData>>["data"]) =>
    data().recommendations.find((r) => r.id === "polio")?.status;
  const answer = [{ recommendationId: "polio", vaccinationId: "v3" }];

  /** Der andere Tab und dieser mit der Vorschau von `file`. */
  async function preview(file: () => File | Promise<File>) {
    const user = userEvent.setup();
    const other = await renderWithData(null, "/", TODAY);
    const here = await renderWithData(
      <ImportProfilesScreen />,
      "/profile/uebernehmen",
      TODAY,
    );
    await upload(user, await file());
    await screen.findByRole("button", { name: "Übernehmen" });
    return { user, here: here.data, other: other.data };
  }

  /** Polio ist beantwortet, die Datei hat die dritte Impfung ohne Antwort. */
  async function answered(updatedAt: () => string) {
    const repo = await seedChild({
      shots: [
        ["2027-03-14", "infanrix-hexa"],
        ["2027-05-14", "infanrix-hexa"],
        ["2027-07-14", "infanrix-hexa"],
      ],
    });
    const third = async () =>
      (await repo.getVaccinations("p1")).find((v) => v.id === "v3")!;
    const bare = await third();
    await repo.saveVaccination({ ...bare, practice: { polio: "complete" } });
    const tabs = await preview(() =>
      profileFile(
        [testPerson({ birthDate: "2027-01-14" })],
        [{ ...bare, note: "Arm links", updatedAt: updatedAt() }],
      ),
    );
    expect(polio(tabs.other)).toBe("protected");
    return { ...tabs, third };
  }

  it("kommt eine zurückgenommene Antwort der Praxis nicht wieder", async () => {
    const { user, here, other, third } = await answered(TOMORROW);
    await act(() => other().actions.answerPractice(answer, null));
    expect(polio(other)).toBe("discuss");

    // Die Vorschau sähe jetzt genauso aus, die Datei ist weiter neuer.
    await press(user);
    expect(await screen.findByText("1 Profil übernommen.")).toBeTruthy();
    expect((await third()).note).toBe("Arm links");
    expect(polio(here)).toBe("discuss");
    await waitFor(() => expect(other().restoreCount).toBe(1));
    expect(polio(other)).toBe("discuss");
  });

  it("auch nicht, wenn der Eintrag hier dadurch neuer ist als der in der Datei", async () => {
    const { user, here, other, third } = await answered(() =>
      new Date().toISOString(),
    );
    await act(() => other().actions.answerPractice(answer, null));
    const before = await third();

    await press(user);
    expect(await screen.findByText(NOTICE)).toBeTruthy();
    expect(block("Christa").textContent).toContain("nichts Neues");
    expect(await third()).toEqual(before);
    await waitFor(() => expect(polio(here)).toBe("discuss"));
  });

  it("kommt für ein gelöschtes Profil nichts in den Speicher, bis man die neue Vorschau gesehen hat", async () => {
    const repo = await seed({ persons: [testPerson(), ben, carl] });
    const { user, here, other } = await preview(() =>
      profileFile(
        [testPerson({ name: "Christa B.", updatedAt: LATER }), ben, carl],
        [testVaccination({ id: "b1", personId: "p2" })],
      ),
    );
    expect(block("Ben").textContent).toContain("1 neue Impfung");
    const boxOf = (name: string) =>
      within(block(name)).getAllByRole("checkbox")[0];
    await user.click(boxOf("Carl"));
    await act(() => other().actions.deletePerson("p2"));

    await press(user);
    const notice = await screen.findByText(NOTICE);
    const heading = screen.getByRole("heading", {
      level: 2,
      name: "Profile in der Datei",
    });
    expect(document.activeElement).toBe(heading);
    expect(heading.getAttribute("aria-describedby")).toBe(notice.id);
    expect(block("Ben").textContent).toContain("neu, 1 Impfung");
    expect(boxOf("Ben").getAttribute("aria-checked")).toBe("true");
    expect(boxOf("Carl").getAttribute("aria-checked")).toBe("false");
    const stored = await repo.exportAll();
    expect(stored.persons.map((p) => p.name)).toEqual(["Christa", "Carl"]);
    expect(stored.vaccinations).toEqual([]);
    // Der andere Tab erfährt nur, was wirklich gespeichert ist.
    expect(other().restoreCount).toBe(0);

    await press(user);
    expect(await screen.findByText("2 Profile übernommen.")).toBeTruthy();
    expect(here().persons.map((p) => p.name)).toEqual([
      "Christa B.",
      "Ben",
      "Carl",
    ]);
    expect(here().vaccinationCounts.get("p2")).toBe(1);
  });

  it("bleibt eine Änderung aus dem anderen Tab, die neuer ist als die Datei", async () => {
    const repo = await seed({ vaccinations: [testVaccination()] });
    const { user, other } = await preview(() =>
      profileFile(
        [testPerson()],
        [testVaccination({ batch: "Datei", updatedAt: LATER })],
      ),
    );
    expect(block("Christa").textContent).toContain("1 geänderte Impfung");
    const edited = testVaccination({
      batch: "Tab",
      updatedAt: "2026-12-02T10:00:00.000Z",
    });
    await act(() => other().actions.saveVaccination(edited));

    await press(user);
    expect(await screen.findByText(NOTICE)).toBeTruthy();
    expect(block("Christa").textContent).toContain("nichts Neues");
    expect(await repo.getVaccinations("p1")).toEqual([edited]);
  });

  it("bleibt „zusammenlegen“ abgewählt, und eine neu gewählte Datei hat keinen Hinweis mehr", async () => {
    const repo = await seed({ vaccinations: [testVaccination()] });
    const file = () =>
      profileFile(
        [testPerson()],
        [
          testVaccination({ id: "x1", batch: "X1", updatedAt: LATER }),
          testVaccination({ id: "n1", date: "2012-01-01" }),
        ],
      );
    const { user, other } = await preview(file);
    const merge = () =>
      within(block("Christa")).getByRole("checkbox", { name: "zusammenlegen" });
    await user.click(merge());
    await act(() =>
      other().actions.saveVaccination(
        testVaccination({ id: "n1", date: "2012-01-01" }),
      ),
    );

    await press(user);
    await screen.findByText(NOTICE);
    expect(merge().getAttribute("aria-checked")).toBe("false");
    await upload(user, file());
    await waitFor(() => expect(screen.queryByText(NOTICE)).toBeNull());
    await screen.findByRole("button", { name: "Übernehmen" });
    await user.click(merge());
    await press(user);
    await screen.findByText("1 Profil übernommen.");
    const stored = await repo.getVaccinations("p1");
    expect(stored.map((v) => v.id).sort()).toEqual(["n1", "v1", "x1"]);
  });
});
