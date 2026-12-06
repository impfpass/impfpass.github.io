import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Camera, House, Plus } from "lucide-react";
import type { ComponentProps } from "react";
import { vi } from "vitest";
import { Tour, type TourCard } from "./Tour";

const CARDS: TourCard[] = [
  { icon: House, title: "Eins", text: "Text der ersten Karte." },
  { icon: Plus, title: "Zwei", text: "Text der zweiten Karte." },
  { icon: Camera, title: "Drei", text: "Text der dritten Karte." },
];

function props(
  overrides: Partial<ComponentProps<typeof Tour>> = {},
): ComponentProps<typeof Tour> {
  return {
    open: true,
    cards: CARDS,
    dismissed: false,
    onDismissedChange: vi.fn(),
    onClose: vi.fn(),
    ...overrides,
  };
}

it("zeigt die erste Karte als Dialog mit Fortschritt", () => {
  render(<Tour {...props()} />);
  expect(screen.getByRole("dialog", { name: "Eins" })).toBeTruthy();
  expect(screen.getByText("1 von 3")).toBeTruthy();
  expect(screen.getByText("Text der ersten Karte.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Zurück" })).toBeNull();
});

it("„Weiter“ und „Zurück“ blättern, auf der letzten Karte heißt „Weiter“ „Los geht’s“", async () => {
  const user = userEvent.setup();
  render(<Tour {...props()} />);
  await user.click(screen.getByRole("button", { name: "Weiter" }));
  await user.click(screen.getByRole("button", { name: "Weiter" }));
  expect(screen.getByRole("dialog", { name: "Drei" })).toBeTruthy();
  expect(screen.getByText("3 von 3")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Los geht’s" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Weiter" })).toBeNull();

  await user.click(screen.getByRole("button", { name: "Zurück" }));
  expect(screen.getByRole("dialog", { name: "Zwei" })).toBeTruthy();
});

it("schließt mit „Überspringen“", async () => {
  const user = userEvent.setup();
  const p = props();
  render(<Tour {...p} />);
  await user.click(screen.getByRole("button", { name: "Überspringen" }));
  expect(p.onClose).toHaveBeenCalledTimes(1);
});

it("schließt mit „Los geht’s“", async () => {
  const user = userEvent.setup();
  const p = props();
  render(<Tour {...p} />);
  await user.click(screen.getByRole("button", { name: "Weiter" }));
  await user.click(screen.getByRole("button", { name: "Weiter" }));
  await user.click(screen.getByRole("button", { name: "Los geht’s" }));
  expect(p.onClose).toHaveBeenCalledTimes(1);
});

it("schließt mit Escape", async () => {
  const user = userEvent.setup();
  const p = props();
  render(<Tour {...p} />);
  await user.keyboard("{Escape}");
  expect(p.onClose).toHaveBeenCalledTimes(1);
});

it("das Kästchen meldet Änderungen und zeigt den übergebenen Zustand", async () => {
  const user = userEvent.setup();
  const p = props();
  const { rerender } = render(<Tour {...p} />);
  const box = () =>
    screen.getByRole("checkbox", { name: "Beim Start nicht mehr zeigen" });
  expect(box().getAttribute("aria-checked")).toBe("false");

  await user.click(box());
  expect(p.onDismissedChange).toHaveBeenCalledWith(true);

  rerender(<Tour {...p} dismissed />);
  expect(box().getAttribute("aria-checked")).toBe("true");
});

it("zeigt eine Fehlermeldung unter dem Kästchen", () => {
  render(
    <Tour
      {...props({
        error: "Speichern hat nicht geklappt. Bitte versuche es noch einmal.",
      })}
    />,
  );
  expect(screen.getByRole("alert").textContent).toBe(
    "Speichern hat nicht geklappt. Bitte versuche es noch einmal.",
  );
});

it("der Fokus steht beim Öffnen auf der Überschrift der Karte", async () => {
  render(<Tour {...props()} />);
  await waitFor(() =>
    expect(document.activeElement).toBe(
      screen.getByRole("heading", { name: "Eins" }),
    ),
  );
});

it("öffnet wieder bei der ersten Karte", async () => {
  const user = userEvent.setup();
  const p = props();
  const { rerender } = render(<Tour {...p} />);
  await user.click(screen.getByRole("button", { name: "Weiter" }));
  expect(screen.getByRole("dialog", { name: "Zwei" })).toBeTruthy();

  rerender(<Tour {...p} open={false} />);
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  rerender(<Tour {...p} open />);
  expect(screen.getByRole("dialog", { name: "Eins" })).toBeTruthy();
});

it("die Karte passt in den Bildschirm und rollt, wenn sie zu hoch wird", () => {
  // Quer gehaltenes Handy oder große Schrift: Ohne Höchsthöhe ragen
  // „Überspringen“ und das Kästchen aus dem Bild. jsdom misst kein Layout,
  // deshalb prüft der Test die Klassen.
  render(<Tour {...props()} />);
  const dialog = screen.getByRole("dialog", { name: "Eins" });
  expect(dialog.className).toContain("max-h-[calc(100dvh-2rem)]");
  expect(dialog.className).toContain("overflow-y-auto");
});

it("nach „Zurück“ auf die erste Karte steht der Fokus auf „Weiter“", async () => {
  // Auf Karte 1 gibt es kein „Zurück“. Ohne Abhilfe fiele der Fokus aus dem
  // verschwundenen Knopf auf den Dialog, und Tab begänne wieder oben.
  const user = userEvent.setup();
  render(<Tour {...props()} />);
  await user.click(screen.getByRole("button", { name: "Weiter" }));
  await user.click(screen.getByRole("button", { name: "Zurück" }));

  expect(screen.getByText("1 von 3")).toBeTruthy();
  expect(document.activeElement).toBe(
    screen.getByRole("button", { name: "Weiter" }),
  );
});

it("Überschrift und Text der Karte stehen in einem Bereich, den Screenreader ansagen", async () => {
  // Der Fokus bleibt nach „Weiter“ auf dem Knopf, damit man weiterblättern
  // kann. Die neue Karte sagt der Screenreader über aria-live an.
  const user = userEvent.setup();
  render(<Tour {...props()} />);
  await user.click(screen.getByRole("button", { name: "Weiter" }));

  const live = screen
    .getByText("Text der zweiten Karte.")
    .closest('[aria-live="polite"]');
  expect(live).not.toBeNull();
  expect(live?.contains(screen.getByRole("heading", { name: "Zwei" }))).toBe(
    true,
  );
  expect(document.activeElement).toBe(
    screen.getByRole("button", { name: "Weiter" }),
  );
});
