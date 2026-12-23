import { render, screen } from "@testing-library/react";
import { Label } from "./label";

it("mehrzeilige Beschriftungen haben Abstand zwischen den Zeilen", () => {
  render(<Label>Mein Kind arbeitet in einer Kita</Label>);
  const { className } = screen.getByText(/Kita/);
  expect(className).toContain("leading-snug");
  expect(className).not.toContain("leading-none");
});
