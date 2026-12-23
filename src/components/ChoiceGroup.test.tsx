import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ChoiceGroup } from "./ChoiceGroup";

type Choice = "a" | "b" | "c";

const OPTIONS: { value: Choice; label: string }[] = [
  { value: "a", label: "Erste" },
  { value: "b", label: "Zweite" },
  { value: "c", label: "Dritte" },
];

it("zeigt die Möglichkeiten als Gruppe und markiert die gewählte", () => {
  render(
    <ChoiceGroup
      aria-label="Auswahl"
      options={OPTIONS}
      value="b"
      onChange={() => {}}
    />,
  );
  const group = screen.getByRole("radiogroup", { name: "Auswahl" });
  const radios = within(group).getAllByRole("radio");
  expect(radios.map((r) => r.textContent)).toEqual([
    "Erste",
    "Zweite",
    "Dritte",
  ]);
  expect(radios.map((r) => r.getAttribute("aria-checked"))).toEqual([
    "false",
    "true",
    "false",
  ]);
});

it("meldet die neue Wahl", async () => {
  const onChange = vi.fn<(value: Choice) => void>();
  render(<ChoiceGroup options={OPTIONS} value="a" onChange={onChange} />);
  await userEvent.click(screen.getByRole("radio", { name: "Dritte" }));
  expect(onChange).toHaveBeenCalledTimes(1);
  expect(onChange).toHaveBeenCalledWith("c");
});

it("ein Tipp auf die gewählte Möglichkeit ändert nichts", async () => {
  const onChange = vi.fn<(value: Choice) => void>();
  render(<ChoiceGroup options={OPTIONS} value="a" onChange={onChange} />);
  await userEvent.click(screen.getByRole("radio", { name: "Erste" }));
  expect(onChange).not.toHaveBeenCalled();
});

it("mit clearable hebt ein zweiter Tipp die Auswahl auf", async () => {
  const onChange = vi.fn<(value: Choice | undefined) => void>();
  render(
    <ChoiceGroup clearable options={OPTIONS} value="a" onChange={onChange} />,
  );
  await userEvent.click(screen.getByRole("radio", { name: "Erste" }));
  expect(onChange).toHaveBeenCalledTimes(1);
  expect(onChange).toHaveBeenCalledWith(undefined);
});

it("mit clearable darf die Auswahl fehlen, dann ist nichts markiert", async () => {
  const onChange = vi.fn<(value: Choice | undefined) => void>();
  render(
    <ChoiceGroup
      clearable
      options={OPTIONS}
      value={undefined}
      onChange={onChange}
    />,
  );
  for (const radio of screen.getAllByRole("radio")) {
    expect(radio.getAttribute("aria-checked")).toBe("false");
  }
  await userEvent.click(screen.getByRole("radio", { name: "Zweite" }));
  expect(onChange).toHaveBeenCalledWith("b");
});

it("verweist auf Beschriftung und Erklärung außerhalb der Gruppe", () => {
  render(
    <>
      <p id="frage">Frage</p>
      <ChoiceGroup
        aria-labelledby="frage"
        aria-describedby="hilfe"
        options={OPTIONS}
        value="a"
        onChange={() => {}}
      />
      <p id="hilfe">Erklärung</p>
    </>,
  );
  const group = screen.getByRole("radiogroup", { name: "Frage" });
  expect(group.getAttribute("aria-describedby")).toBe("hilfe");
});

it("jede Fläche ist mindestens 44 px hoch, der Text darf umbrechen", () => {
  render(<ChoiceGroup options={OPTIONS} value="a" onChange={() => {}} />);
  for (const radio of screen.getAllByRole("radio")) {
    expect(radio.className).toMatch(/\bmin-h-11\b/);
    expect(radio.className).toMatch(/\bwhitespace-normal\b/);
  }
});

it("die gewählte Fläche hat die Farben eines gedrückten Knopfs, auch unter dem Zeiger", () => {
  render(<ChoiceGroup options={OPTIONS} value="a" onChange={() => {}} />);
  const { className } = screen.getByRole("radio", { name: "Erste" });
  const chosen = className
    .split(" ")
    .filter((name) => name.startsWith("data-[state=on]:"));
  expect(chosen).toContain("data-[state=on]:bg-primary");
  expect(chosen).toContain("data-[state=on]:text-primary-foreground");
  expect(chosen).toContain("data-[state=on]:hover:bg-primary/90");
  expect(chosen).toContain("data-[state=on]:hover:text-primary-foreground");
  expect(chosen.filter((name) => name.includes("accent"))).toEqual([]);
});

it("verteilt die Möglichkeiten auf gleich breite Spalten", () => {
  const { rerender } = render(
    <ChoiceGroup options={OPTIONS} value="a" onChange={() => {}} />,
  );
  expect(screen.getByRole("radiogroup").className).toMatch(/\bgrid-cols-3\b/);
  rerender(
    <ChoiceGroup options={OPTIONS.slice(0, 2)} value="a" onChange={() => {}} />,
  );
  expect(screen.getByRole("radiogroup").className).toMatch(/\bgrid-cols-2\b/);
  rerender(
    <ChoiceGroup
      options={[...OPTIONS, { value: "d", label: "Vierte" }]}
      value="a"
      onChange={() => {}}
    />,
  );
  expect(screen.getByRole("radiogroup").className).toMatch(/\bgrid-cols-4\b/);
});
