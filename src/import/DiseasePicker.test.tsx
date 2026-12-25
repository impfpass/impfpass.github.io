import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DISEASE_IDS, DISEASES } from "@/core/catalog/diseases";
import { DiseasePicker } from "./DiseasePicker";

it("zeigt die Anzahl im Knopf, mit Zeilennummer im Namen", () => {
  render(
    <DiseasePicker
      value={["tetanus", "measles"]}
      onChange={() => {}}
      rowNumber={3}
    />,
  );
  const trigger = screen.getByRole("button", {
    name: "Krankheiten wählen (2), Zeile 3",
  });
  expect(trigger.textContent).toBe("Krankheiten wählen (2)");
});

it("zeigt im Dialog alle Krankheiten als Kästchen, die gewählten angehakt", async () => {
  render(
    <DiseasePicker value={["measles"]} onChange={() => {}} rowNumber={1} />,
  );
  await userEvent.click(screen.getByRole("button", { name: /Krankheiten/ }));
  expect(
    screen.getByRole("dialog", { name: "Krankheiten für Zeile 1" }),
  ).toBeTruthy();
  expect(screen.getAllByRole("checkbox")).toHaveLength(DISEASE_IDS.length);
  for (const id of DISEASE_IDS) {
    expect(
      screen.getByRole("checkbox", { name: DISEASES[id].name }),
    ).toBeTruthy();
  }
  expect(
    screen
      .getByRole("checkbox", { name: "Masern" })
      .getAttribute("aria-checked"),
  ).toBe("true");
  expect(
    screen
      .getByRole("checkbox", { name: "Tetanus" })
      .getAttribute("aria-checked"),
  ).toBe("false");
});

it("ordnet die Krankheiten alphabetisch nach ihrem Namen", async () => {
  render(<DiseasePicker value={[]} onChange={() => {}} rowNumber={1} />);
  await userEvent.click(screen.getByRole("button", { name: /Krankheiten/ }));
  const names = screen
    .getAllByRole("listitem")
    .map((li) => li.querySelector("label span")!.textContent);
  expect(names).toHaveLength(DISEASE_IDS.length);
  expect(names.slice(0, 9)).toEqual([
    "Chikungunya",
    "Cholera",
    "COVID-19",
    "Dengue",
    "Diphtherie",
    "FSME",
    "Gelbfieber",
    "Grippe",
    "Gürtelrose",
  ]);
  expect(names.slice(-3)).toEqual(["Tuberkulose", "Typhus", "Windpocken"]);
});

it.each([
  ["RSV", "Impfung für Erwachsene"],
  ["RSV-Schutz (Antikörper)", "für Babys, zum Beispiel Beyfortus"],
])(
  "erklärt „%s“ unter dem Namen, die Erklärung wählt mit",
  async (name, hint) => {
    render(<DiseasePicker value={[]} onChange={() => {}} rowNumber={1} />);
    await userEvent.click(screen.getByRole("button", { name: /Krankheiten/ }));
    const box = screen.getByRole("checkbox", { name, description: hint });
    const text = screen.getByText(hint);
    expect(text.className).toContain("text-muted-foreground");
    await userEvent.click(text);
    expect(box.getAttribute("aria-checked")).toBe("true");
  },
);

it("erklärt sonst keine Krankheit", async () => {
  render(<DiseasePicker value={[]} onChange={() => {}} rowNumber={1} />);
  await userEvent.click(screen.getByRole("button", { name: /Krankheiten/ }));
  expect(
    screen
      .getAllByRole("checkbox")
      .filter((box) => box.hasAttribute("aria-describedby")),
  ).toHaveLength(2);
});

it("übernimmt die Auswahl in der Reihenfolge der Krankheitsliste", async () => {
  const onChange = vi.fn();
  render(<DiseasePicker value={[]} onChange={onChange} rowNumber={1} />);
  await userEvent.click(screen.getByRole("button", { name: /Krankheiten/ }));
  await userEvent.click(screen.getByRole("checkbox", { name: "Masern" }));
  await userEvent.click(screen.getByLabelText("Tetanus"));
  await userEvent.click(screen.getByRole("button", { name: "Übernehmen" }));
  expect(onChange).toHaveBeenCalledWith(["tetanus", "measles"]);
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("Abbrechen ändert nichts und verwirft die Auswahl", async () => {
  const onChange = vi.fn();
  render(
    <DiseasePicker value={["measles"]} onChange={onChange} rowNumber={1} />,
  );
  const trigger = screen.getByRole("button", { name: /Krankheiten/ });
  await userEvent.click(trigger);
  await userEvent.click(screen.getByRole("checkbox", { name: "Masern" }));
  await userEvent.click(screen.getByRole("checkbox", { name: "Mumps" }));
  await userEvent.click(screen.getByRole("button", { name: "Abbrechen" }));
  expect(onChange).not.toHaveBeenCalled();
  expect(screen.queryByRole("dialog")).toBeNull();

  await userEvent.click(trigger);
  expect(
    screen
      .getByRole("checkbox", { name: "Masern" })
      .getAttribute("aria-checked"),
  ).toBe("true");
  expect(
    screen
      .getByRole("checkbox", { name: "Mumps" })
      .getAttribute("aria-checked"),
  ).toBe("false");
});
