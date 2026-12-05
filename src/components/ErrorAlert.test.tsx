import { render, screen } from "@testing-library/react";
import { ErrorAlert } from "./ErrorAlert";

it("meldet den Fehler als Alert in der Fehlerfarbe", () => {
  render(<ErrorAlert>Das Speichern hat nicht geklappt.</ErrorAlert>);
  const alert = screen.getByRole("alert");
  expect(alert.textContent).toBe("Das Speichern hat nicht geklappt.");
  expect(alert.className).toMatch(/\btext-destructive\b/);
});

it("trägt eine id, damit ein Feld auf die Meldung verweisen kann", () => {
  render(<ErrorAlert id="fehler">Ungültig.</ErrorAlert>);
  expect(screen.getByRole("alert").id).toBe("fehler");
});
