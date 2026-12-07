import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { parseProfileSource } from "@/core/formats/profiles";
import { saveFile } from "@/lib/saveFile";
import {
  renderWithData,
  seed,
  testPerson,
  testVaccination,
} from "@/test/helpers";
import { ExportProfilesScreen } from "./ExportProfilesScreen";

vi.mock("@/lib/saveFile", () => ({ saveFile: vi.fn() }));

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

const box = (name: string) => screen.getByRole("checkbox", { name });

afterEach(() => {
  vi.mocked(saveFile).mockReset();
});

it("das angezeigte Profil ist vorausgewählt", async () => {
  await seed({ persons: [testPerson(), ben] });
  await renderWithData(<ExportProfilesScreen />, "/profile/weitergeben");
  expect(
    screen.getByRole("heading", { level: 1, name: "Profile weitergeben" }),
  ).toBeTruthy();
  expect(box("Christa").getAttribute("aria-checked")).toBe("true");
  expect(box("Ben").getAttribute("aria-checked")).toBe("false");
});

it("Weitergeben ohne Auswahl meldet exportNone", async () => {
  await seed({ persons: [testPerson(), ben] });
  const user = userEvent.setup();
  await renderWithData(<ExportProfilesScreen />, "/profile/weitergeben");

  await user.click(box("Christa"));
  await user.click(screen.getByRole("button", { name: "Datei erstellen" }));

  expect((await screen.findByRole("alert")).textContent).toBe(
    "Wähl mindestens ein Profil aus.",
  );
  expect(saveFile).not.toHaveBeenCalled();
});

it("Weitergeben erzeugt eine Datei nur mit den gewählten Profilen", async () => {
  await seed({
    persons: [testPerson(), ben, carl],
    vaccinations: [
      testVaccination(),
      testVaccination({ id: "b1", personId: "p2" }),
      testVaccination({ id: "c1", personId: "p3" }),
    ],
  });
  vi.mocked(saveFile).mockResolvedValue("shared");
  const user = userEvent.setup();
  await renderWithData(<ExportProfilesScreen />, "/profile/weitergeben");

  await user.click(box("Ben"));
  await user.click(screen.getByRole("button", { name: "Datei erstellen" }));

  expect(await screen.findByText("Die Datei ist erstellt.")).toBeTruthy();
  const file = vi.mocked(saveFile).mock.calls[0][0];
  expect(file.name).toMatch(/^impfpass-profile-\d{4}-\d{2}-\d{2}\.json$/);
  const parsed = parseProfileSource(await file.text());
  expect(parsed.persons.map((p) => p.id)).toEqual(["p1", "p2"]);
  expect(parsed.vaccinations.map((v) => v.id).sort()).toEqual(["b1", "v1"]);
});

it("abgebrochenes Teilen zeigt keine Meldung, ein Fehler zeigt exportFailed", async () => {
  await seed({});
  const user = userEvent.setup();
  await renderWithData(<ExportProfilesScreen />, "/profile/weitergeben");

  vi.mocked(saveFile).mockResolvedValueOnce("cancelled");
  await user.click(screen.getByRole("button", { name: "Datei erstellen" }));
  await waitFor(() => expect(saveFile).toHaveBeenCalledTimes(1));
  expect(screen.queryByText("Die Datei ist erstellt.")).toBeNull();
  expect(screen.queryByRole("alert")).toBeNull();

  vi.mocked(saveFile).mockRejectedValueOnce(new Error("kaputt"));
  await user.click(screen.getByRole("button", { name: "Datei erstellen" }));
  expect((await screen.findByRole("alert")).textContent).toBe(
    "Die Datei konnte nicht erstellt werden. Bitte versuche es noch einmal.",
  );
});
