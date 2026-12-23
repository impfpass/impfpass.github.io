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
