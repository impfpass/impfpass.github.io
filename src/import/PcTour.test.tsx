import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, vi } from "vitest";
import { emptyDraft, newRow, withLabel } from "@/core/import/draft";
import { openDraftStore } from "@/core/storage/draftStore";
import { ImportApp } from "./ImportApp";
import { PC_TOUR_KEY } from "./tourSetting";

const FIRST = "Alte Impfungen übernehmen";
const box = () =>
  screen.getByRole("checkbox", { name: "Beim Start nicht mehr zeigen" });

afterEach(() => {
  vi.restoreAllMocks();
});

it("zeigt die Tour beim Start", async () => {
  render(<ImportApp />);
  expect(await screen.findByRole("dialog", { name: FIRST })).toBeTruthy();
});

it("abgeschaltet erscheint sie nicht", async () => {
  localStorage.setItem(PC_TOUR_KEY, "1");
  render(<ImportApp />);
  await screen.findByText("1 Anleitung");
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("ankreuzen speichert, die Tour bleibt offen", async () => {
  const user = userEvent.setup();
  render(<ImportApp />);
  await screen.findByRole("dialog", { name: FIRST });

  await user.click(box());

  expect(localStorage.getItem(PC_TOUR_KEY)).toBe("1");
  expect(screen.getByRole("dialog", { name: FIRST })).toBeTruthy();
  expect(box().getAttribute("aria-checked")).toBe("true");
});

it("„Entwurf löschen“ lässt die Einstellung stehen", async () => {
  localStorage.setItem(PC_TOUR_KEY, "1");
  const store = await openDraftStore();
  await store.save({
    ...emptyDraft(new Date()),
    rows: [withLabel({ ...newRow("r1"), date: "05.12.2016" }, "Repevax")],
  });
  const user = userEvent.setup();
  render(<ImportApp />);
  await user.click(
    await screen.findByRole("button", { name: "Weiter zum Übertragen" }),
  );
  await user.click(screen.getByRole("button", { name: "Entwurf löschen" }));
  await user.click(await screen.findByRole("button", { name: "Löschen" }));

  await waitFor(async () => expect(await store.load()).toBeNull());
  expect(localStorage.getItem(PC_TOUR_KEY)).toBe("1");
});

it("scheitert localStorage, erscheint die Tour und meldet das Speichern", async () => {
  const fail = () => {
    throw new Error("Speicher gesperrt");
  };
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(fail);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(fail);
  const user = userEvent.setup();
  render(<ImportApp />);
  await screen.findByRole("dialog", { name: FIRST });

  await user.click(box());

  expect(screen.getByRole("alert").textContent).toBe(
    "Speichern hat nicht geklappt. Bitte versuche es noch einmal.",
  );
  expect(box().getAttribute("aria-checked")).toBe("false");
  await user.click(screen.getByRole("button", { name: "Überspringen" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it("„Tour ansehen“ im Fuß öffnet sie mit dem gespeicherten Zustand", async () => {
  localStorage.setItem(PC_TOUR_KEY, "1");
  const user = userEvent.setup();
  render(<ImportApp />);
  await screen.findByText("1 Anleitung");

  await user.click(screen.getByRole("button", { name: "Tour ansehen" }));
  expect(screen.getByRole("dialog", { name: FIRST })).toBeTruthy();
  expect(box().getAttribute("aria-checked")).toBe("true");

  await user.click(box());
  expect(localStorage.getItem(PC_TOUR_KEY)).toBeNull();
});

it("der Fuß verweist aufs Wiki", async () => {
  render(<ImportApp tourOnStart={false} />);
  const link = await screen.findByRole("link", {
    name: "Ausführliche Anleitung im Wiki",
  });
  expect(link.getAttribute("href")).toBe(
    "https://github.com/impfpass/impfpass.github.io/wiki",
  );
  expect(link.getAttribute("target")).toBe("_blank");
  expect(link.getAttribute("rel")).toBe("noreferrer");
});
