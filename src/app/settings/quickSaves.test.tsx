import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { parseBackup } from "@/core/formats/backup";
import { DEFAULT_SETTINGS } from "@/core/model";
import { openRepository, type Repository } from "@/core/storage/repository";
import { saveFile } from "@/lib/saveFile";
import { renderWithData, seed, testPerson } from "@/test/helpers";
import { SettingsScreen } from "./SettingsScreen";

vi.mock("@/lib/saveFile", () => ({ saveFile: vi.fn() }));

const ALERT = "Speichern hat nicht geklappt. Bitte versuche es noch einmal.";
const CHRONIC = "Ich habe eine chronische Erkrankung";

const show = (over: (repo: Repository) => Partial<Repository> = () => ({})) =>
  renderWithData(<SettingsScreen />, "/einstellungen", {
    today: "2026-11-27",
    open: async () => {
      const repo = await openRepository();
      return { ...repo, ...over(repo) };
    },
  });
const chronic = () => screen.getByRole("switch", { name: CHRONIC });
const fsme = (name: string) => screen.getByRole("radio", { name });
const isOn = (element: HTMLElement) =>
  element.getAttribute("aria-checked") === "true";
const stored = async () => {
  const repo = await openRepository();
  return {
    persons: await repo.getPersons(),
    settings: await repo.getSettings(),
  };
};

/** Speichern, das wartet, bis der Test es gelingen oder scheitern lässt. */
function heldBack() {
  const waiting: { run(): void; fail(): void }[] = [];
  return {
    waiting,
    savePerson:
      (repo: Repository): Repository["savePerson"] =>
      (p) =>
        new Promise((resolve, reject) => {
          waiting.push({
            run: () => void repo.savePerson(p).then(resolve, reject),
            fail: () => reject(new Error("kaputt")),
          });
        }),
  };
}

// Beides kommt, bevor React neu zeichnet: Der zweite Aufruf kennt nur den Stand
// von vor dem ersten.
describe("zwei schnelle Änderungen hintereinander bleiben beide", () => {
  it("Name und Angaben", async () => {
    await seed({});
    const { data } = await show();
    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Christa M." },
    });
    act(() => {
      screen.getByRole("button", { name: "Profil speichern" }).click();
      chronic().click();
    });

    await screen.findByText("Gespeichert.");
    await waitFor(() =>
      expect(data().person?.answers.chronicIllness).toBe(true),
    );
    expect(data().person?.name).toBe("Christa M.");
    expect((await stored()).persons).toEqual([data().person]);
  });

  it("Vorlauf und Saison-Tag", async () => {
    await seed({});
    const { data } = await show();
    act(() => {
      fireEvent.change(screen.getByLabelText("Vorlauf"), {
        target: { value: "3" },
      });
      fireEvent.change(screen.getByLabelText("Saison-Tag"), {
        target: { value: "10-01" },
      });
    });

    await waitFor(() => expect(data().settings.seasonDay).toBe("10-01"));
    expect(data().settings.leadMonths).toBe(3);
    expect((await stored()).settings).toEqual(data().settings);
  });

  it("Wechsel des Profils und Vorlauf", async () => {
    await seed({
      persons: [
        testPerson(),
        testPerson({ id: "p2", createdAt: "2026-11-28T10:00:00.000Z" }),
      ],
      settings: { ...DEFAULT_SETTINGS, activePersonId: "p1" },
    });
    const { data } = await show();
    const profiles = within(
      screen.getByRole("heading", { name: "Profile" }).closest("section")!,
    );
    act(() => {
      profiles.getByRole("button", { name: "Anzeigen" }).click();
      fireEvent.change(screen.getByLabelText("Vorlauf"), {
        target: { value: "3" },
      });
    });

    await waitFor(() => expect(data().person?.id).toBe("p2"));
    await waitFor(() => expect(data().settings.leadMonths).toBe(3));
    expect(data().person?.id).toBe("p2");
    expect((await stored()).settings).toEqual(data().settings);
  });
});

describe("zwei Angaben, während das Speichern der ersten noch läuft", () => {
  it("beide stehen gleich da und kommen an", async () => {
    await seed({});
    const { waiting, savePerson } = heldBack();
    const { data } = await show((repo) => ({ savePerson: savePerson(repo) }));
    fireEvent.click(chronic());
    fireEvent.click(fsme("Ja"));
    expect([isOn(chronic()), isOn(fsme("Ja"))]).toEqual([true, true]);

    await waitFor(() => expect(waiting).toHaveLength(1));
    await act(async () => waiting[0].run());
    await waitFor(() => expect(waiting).toHaveLength(2));
    expect([isOn(chronic()), isOn(fsme("Ja"))]).toEqual([true, true]);
    await act(async () => waiting[1].run());

    await waitFor(() => expect(data().person?.answers.fsme).toBe("yes"));
    expect(data().person?.answers.chronicIllness).toBe(true);
    expect([isOn(chronic()), isOn(fsme("Ja"))]).toEqual([true, true]);
    expect((await stored()).persons).toEqual([data().person]);
  });

  it("scheitert die erste, springt nur sie zurück; die zweite kommt ohne sie an", async () => {
    await seed({});
    const { waiting, savePerson } = heldBack();
    const { data } = await show((repo) => ({ savePerson: savePerson(repo) }));
    fireEvent.click(chronic());
    fireEvent.click(fsme("Ja"));

    await waitFor(() => expect(waiting).toHaveLength(1));
    await act(async () => waiting[0].fail());
    expect((await screen.findByRole("alert")).textContent).toBe(ALERT);
    expect([isOn(chronic()), isOn(fsme("Ja"))]).toEqual([false, true]);
    await waitFor(() => expect(waiting).toHaveLength(2));
    await act(async () => waiting[1].run());

    await waitFor(() => expect(data().person?.answers.fsme).toBe("yes"));
    expect(data().person?.answers.chronicIllness).toBe(false);
    expect([isOn(chronic()), isOn(fsme("Ja"))]).toEqual([false, true]);
    expect((await stored()).persons).toEqual([data().person]);
    // Die gescheiterte steht wieder auf dem alten Wert; das sagt die Meldung.
    expect(screen.getByRole("alert").textContent).toBe(ALERT);
  });

  it("scheitert die zweite, bleibt die erste", async () => {
    await seed({});
    const { waiting, savePerson } = heldBack();
    const { data } = await show((repo) => ({ savePerson: savePerson(repo) }));
    fireEvent.click(chronic());
    fireEvent.click(fsme("Ja"));

    await waitFor(() => expect(waiting).toHaveLength(1));
    await act(async () => waiting[0].run());
    await waitFor(() => expect(waiting).toHaveLength(2));
    await act(async () => waiting[1].fail());

    expect((await screen.findByRole("alert")).textContent).toBe(ALERT);
    expect([isOn(chronic()), isOn(fsme("Ja"))]).toEqual([true, false]);
    expect(data().person?.answers).toMatchObject({
      chronicIllness: true,
      fsme: "open",
    });
  });
});

it("eine Sicherung, während zwei Angaben noch warten, enthält beide", async () => {
  await seed({});
  vi.mocked(saveFile).mockResolvedValue("downloaded");
  const { waiting, savePerson } = heldBack();
  await show((repo) => ({ savePerson: savePerson(repo) }));
  fireEvent.click(chronic());
  fireEvent.click(fsme("Ja"));
  fireEvent.click(screen.getByRole("button", { name: "Sicherung speichern" }));

  await waitFor(() => expect(waiting).toHaveLength(1));
  await act(async () => waiting[0].run());
  await waitFor(() => expect(waiting).toHaveLength(2));
  expect(saveFile).not.toHaveBeenCalled();
  await act(async () => waiting[1].run());

  await waitFor(() => expect(saveFile).toHaveBeenCalledTimes(1));
  const file = vi.mocked(saveFile).mock.calls[0][0];
  expect(parseBackup(await file.text()).persons[0].answers).toMatchObject({
    chronicIllness: true,
    fsme: "yes",
  });
});
