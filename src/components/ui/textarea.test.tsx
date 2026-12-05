import { createRef } from "react";
import { render, screen } from "@testing-library/react";
import { Textarea } from "./textarea";

it("ist ein mehrzeiliges Textfeld mit dem Fokusring der anderen Eingabefelder", () => {
  render(<Textarea aria-label="Notiz" rows={3} defaultValue="Text" />);
  const field = screen.getByRole("textbox", { name: "Notiz" });
  expect(field.tagName).toBe("TEXTAREA");
  expect(field.getAttribute("rows")).toBe("3");
  expect(field.className).toMatch(/focus-visible:ring-\[3px\]/);
  // Ab 16 px zoomt das iPhone beim Antippen nicht hinein.
  expect(field.className).toMatch(/\btext-base\b/);
});

it("eigene Klassen kommen dazu und gehen vor", () => {
  render(<Textarea aria-label="Code" className="font-mono text-sm" />);
  const field = screen.getByRole("textbox", { name: "Code" });
  expect(field.className).toMatch(/\bfont-mono\b/);
  expect(field.className).toMatch(/\btext-sm\b/);
  expect(field.className).not.toMatch(/\btext-base\b/);
});

it("reicht den Ref durch", () => {
  const ref = createRef<HTMLTextAreaElement>();
  render(<Textarea ref={ref} aria-label="Notiz" />);
  expect(ref.current).toBe(screen.getByRole("textbox", { name: "Notiz" }));
});
