import { render, screen } from "@testing-library/react";
import { Button } from "./button";

const classes = () => [...screen.getByRole("button").classList];

// jsdom rechnet kein Layout. Bei großer Schrift ist ein Wort breiter als der
// Platz: Der Text muss umbrechen und der Knopf mitwachsen.
it.each([
  ["default", "min-h-11"],
  ["lg", "min-h-12"],
  ["sm", "min-h-10"],
] as const)("Text darf umbrechen, der Knopf wächst mit: %s", (size, height) => {
  render(<Button size={size}>Zusammenführen</Button>);
  expect(classes()).toEqual(
    expect.arrayContaining([
      height,
      "max-w-full",
      "whitespace-normal",
      "wrap-anywhere",
      "hyphens-auto",
    ]),
  );
  expect(classes().filter((c) => /^h-|nowrap/.test(c))).toEqual([]);
});

it("ein Knopf nur mit Symbol behält seine Größe", () => {
  render(<Button size="icon" aria-label="Schließen" />);
  expect(classes()).toContain("size-11");
});
