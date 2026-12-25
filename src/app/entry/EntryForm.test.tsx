import { act, screen, waitFor, within } from "@testing-library/react";
import { DEFAULT_SETTINGS, type Vaccination } from "@/core/model";
import userEvent from "@testing-library/user-event";
import { openRepository } from "@/core/storage/repository";
import {
  renderWithData,
  seed,
  testPerson,
  testVaccination,
} from "@/test/helpers";
import { EntryForm } from "./EntryForm";

it("Impfstoff aus Vorschlägen wählen zeigt die Krankheiten und speichert", async () => {
  await seed({ persons: [testPerson()] });
  const user = userEvent.setup();
  const { data } = await renderWithData(<EntryForm />, "/impfungen/neu");

  await user.type(screen.getByLabelText("Impfstoff"), "Boos");
  await user.click(screen.getByRole("button", { name: "Boostrix Polio" }));
  expect(
    screen.getByText("Tetanus, Diphtherie, Keuchhusten, Kinderlähmung (Polio)"),
  ).toBeTruthy();

  await user.click(screen.getByRole("button", { name: "Speichern" }));

  await waitFor(() => expect(data().vaccinations).toHaveLength(1));
  const saved = data().vaccinations[0];
  expect(saved).toMatchObject({
    personId: "p1",
    productId: "boostrix-polio",
    label: "Boostrix Polio",
    diseases: ["tetanus", "diphtheria", "pertussis", "polio"],
    datePrecision: "day",
    source: "manual",
  });
  const repo = await openRepository();
  expect(await repo.getVaccinations("p1")).toHaveLength(1);
  expect(await screen.findByText("Sicherung speichern?")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Jetzt sichern" })).toBeTruthy();
});

it("Vorschläge nennen unter dem Namen, wovor der Impfstoff schützt", async () => {
  await seed({ persons: [testPerson()] });
  const user = userEvent.setup();
  const { data } = await renderWithData(<EntryForm />, "/impfungen/neu");

  // „Infanrix“ steht über „Infanrix hexa“ und schützt nur vor der Hälfte.
  await user.type(screen.getByLabelText("Impfstoff"), "Inf");
  expect(
    screen.getByRole("button", {
      name: "Infanrix",
      description: "Tetanus, Diphtherie, Keuchhusten",
    }),
  ).toBeTruthy();
  const hexa = screen.getByRole("button", {
    name: "Infanrix hexa",
    description:
      "Tetanus, Diphtherie, Keuchhusten, Kinderlähmung (Polio), Hepatitis B, Hib",
  });
  const text = within(hexa).getByText(/Hepatitis B, Hib$/);
  expect(text.className).toContain("text-muted-foreground");

  // Die Zeile gehört zur Tippfläche und wählt den Impfstoff mit.
  await user.click(text);
  expect(screen.getByLabelText<HTMLInputElement>("Impfstoff").value).toBe(
    "Infanrix hexa",
  );
  await user.click(screen.getByRole("button", { name: "Speichern" }));
  await waitFor(() => expect(data().vaccinations).toHaveLength(1));
  expect(data().vaccinations[0].productId).toBe("infanrix-hexa");
});

it.each([
  ["RSV", "Impfung für Erwachsene"],
  ["RSV-Schutz (Antikörper)", "für Babys, zum Beispiel Beyfortus"],
])(
  "erklärt „%s“ unter dem Namen, die Erklärung wählt mit",
  async (name, hint) => {
    await seed({ persons: [testPerson()] });
    await renderWithData(<EntryForm />, "/impfungen/neu");
    const box = screen.getByRole<HTMLInputElement>("checkbox", {
      name,
      description: hint,
    });
    const text = screen.getByText(hint);
    expect(text.className).toContain("text-muted-foreground");
    await userEvent.click(text);
    expect(box.checked).toBe(true);
  },
);

it("ordnet die Krankheiten alphabetisch, gespeichert wird in der Reihenfolge der Krankheitsliste", async () => {
  await seed({ persons: [testPerson()] });
  const user = userEvent.setup();
  const { data } = await renderWithData(<EntryForm />, "/impfungen/neu");
  const names = screen
    .getAllByRole("checkbox")
    .map(
      (box) => box.closest("label")!.querySelector("span span")!.textContent,
    );
  expect(names.slice(0, 5)).toEqual([
    "Chikungunya",
    "Cholera",
    "COVID-19",
    "Dengue",
    "Diphtherie",
  ]);
  expect(names.slice(-3)).toEqual(["Tuberkulose", "Typhus", "Windpocken"]);

  await user.click(screen.getByRole("checkbox", { name: "Diphtherie" }));
  await user.click(screen.getByRole("checkbox", { name: "Tetanus" }));
  await user.click(screen.getByRole("button", { name: "Speichern" }));
  await waitFor(() => expect(data().vaccinations).toHaveLength(1));
  expect(data().vaccinations[0].diseases).toEqual(["tetanus", "diphtheria"]);
});

it("erklärt sonst keine Krankheit", async () => {
  await seed({ persons: [testPerson()] });
  await renderWithData(<EntryForm />, "/impfungen/neu");
  const boxes = screen.getAllByRole("checkbox");
  expect(boxes.map((box) => box.closest("label")!.textContent)).toContain(
    "Tetanus",
  );
  expect(
    boxes.filter((box) => box.hasAttribute("aria-describedby")),
  ).toHaveLength(2);
});

it("Freitext ohne Impfstoff verlangt Krankheiten", async () => {
  await seed({ persons: [testPerson()] });
  const user = userEvent.setup();
  const { data } = await renderWithData(<EntryForm />, "/impfungen/neu");

  await user.type(screen.getByLabelText("Impfstoff"), "Tetanus-Impfung");
  await user.click(screen.getByRole("button", { name: "Speichern" }));
  expect(
    await screen.findByText(
      "Bitte einen Impfstoff wählen oder mindestens eine Krankheit angeben.",
    ),
  ).toBeTruthy();
  expect(data().vaccinations).toHaveLength(0);

  await user.click(screen.getByRole("checkbox", { name: "Tetanus" }));
  await user.click(screen.getByRole("button", { name: "Speichern" }));

  await waitFor(() => expect(data().vaccinations).toHaveLength(1));
  expect(data().vaccinations[0]).toMatchObject({
    productId: null,
    label: "Tetanus-Impfung",
    diseases: ["tetanus"],
  });
});

it("nur das Jahr bekannt: gespeichert wird der 1. Januar", async () => {
  await seed({ persons: [testPerson()] });
  const user = userEvent.setup();
  const { data } = await renderWithData(<EntryForm />, "/impfungen/neu");

  await user.click(screen.getByRole("radio", { name: "nur Jahr" }));
  // Bei „nur Jahr“ geht es fast immer um alte Einträge: Feld leer, direkt tippen
  const yearInput = screen.getByLabelText("Jahr") as HTMLInputElement;
  expect(yearInput.value).toBe("");
  await user.type(yearInput, "1975");
  await user.type(screen.getByLabelText("Impfstoff"), "Pocken");
  await user.click(screen.getByRole("button", { name: "Pocken-Impfstoff" }));
  await user.click(screen.getByRole("button", { name: "Speichern" }));

  await waitFor(() => expect(data().vaccinations).toHaveLength(1));
  expect(data().vaccinations[0]).toMatchObject({
    date: "1975-01-01",
    datePrecision: "year",
    productId: "pocken",
    diseases: ["smallpox"],
  });
});

it("Datum vor dem Geburtstag wird abgelehnt", async () => {
  await seed({ persons: [testPerson({ birthDate: "1967-03-15" })] });
  const user = userEvent.setup();
  const { data } = await renderWithData(<EntryForm />, "/impfungen/neu");

  const date = screen.getByLabelText("Datum");
  await user.clear(date);
  await user.type(date, "1960-01-01");
  await user.type(screen.getByLabelText("Impfstoff"), "Td-pur");
  await user.click(screen.getByRole("button", { name: "Speichern" }));

  expect(
    await screen.findByText("Das Datum liegt vor dem Geburtsdatum."),
  ).toBeTruthy();
  expect(data().vaccinations).toHaveLength(0);
});

it("Bearbeiten ändert den vorhandenen Eintrag", async () => {
  const existing = testVaccination({ batch: "AB12" });
  await seed({ persons: [testPerson()], vaccinations: [existing] });
  const user = userEvent.setup();
  const { data } = await renderWithData(
    <EntryForm existing={existing} />,
    "/impfungen/v1/bearbeiten",
  );

  const batch = screen.getByLabelText("Charge");
  expect((batch as HTMLInputElement).value).toBe("AB12");
  await user.clear(batch);
  await user.type(batch, "CD34");
  await user.click(screen.getByRole("button", { name: "Speichern" }));

  await waitFor(() => expect(data().vaccinations[0].batch).toBe("CD34"));
  expect(data().vaccinations).toHaveLength(1);
  expect(data().vaccinations[0].id).toBe("v1");
  expect(data().vaccinations[0].createdAt).toBe(existing.createdAt);
  expect(await screen.findByText("Sicherung speichern?")).toBeTruthy();
});

describe("Bearbeiten: seit wann die Dosis mit diesem Datum da steht", () => {
  const createdAt = "2025-12-20T10:00:00.000Z";
  const updatedAt = "2026-03-10T10:00:00.000Z";
  type User = ReturnType<typeof userEvent.setup>;

  async function edit(
    over: Partial<Vaccination>,
    change: (user: User) => Promise<void>,
  ) {
    const existing = testVaccination({ createdAt, updatedAt, ...over });
    await seed({ persons: [testPerson()], vaccinations: [existing] });
    const user = userEvent.setup();
    const { data } = await renderWithData(
      <EntryForm existing={existing} />,
      "/impfungen/v1/bearbeiten",
    );
    await change(user);
    await user.click(screen.getByRole("button", { name: "Speichern" }));
    await waitFor(() =>
      expect(data().vaccinations[0].updatedAt).not.toBe(updatedAt),
    );
    return data().vaccinations[0];
  }

  const retype = (label: string, value: string) => async (user: User) => {
    const input = screen.getByLabelText(label);
    await user.clear(input);
    await user.type(input, value);
  };
  const year = (y: string) =>
    ({ date: `${y}-01-01`, datePrecision: "year" }) as const;

  it("Jahr geändert: ab jetzt, wenn es nach dem Eintragen beginnt", async () => {
    const saved = await edit(year("2025"), retype("Jahr", "2026"));
    expect(saved.date).toBe("2026-01-01");
    expect(saved.createdAt).toBe(saved.updatedAt);
  });

  it("Jahr geändert, aber früher: wie bisher", async () => {
    const saved = await edit(year("2025"), retype("Jahr", "2024"));
    expect(saved.date).toBe("2024-01-01");
    expect(saved.createdAt).toBe(createdAt);
  });

  it("nur eine Notiz an einem schon berichtigten Eintrag: seit der Berichtigung", async () => {
    const saved = await edit(year("2026"), retype("Notiz", "links"));
    expect(saved.note).toBe("links");
    expect(saved.createdAt).toBe(updatedAt);
  });

  it("taggenau: genauso", async () => {
    const saved = await edit(
      { date: "2025-12-10" },
      retype("Datum", "2026-02-10"),
    );
    expect(saved.date).toBe("2026-02-10");
    expect(saved.createdAt).toBe(saved.updatedAt);
  });
});

it("beim Wechsel der Genauigkeit bleiben Jahr und Monat des eingegebenen Datums", async () => {
  await seed({ persons: [testPerson()] });
  const user = userEvent.setup();
  await renderWithData(<EntryForm />, "/impfungen/neu");

  const day = screen.getByLabelText("Datum");
  await user.clear(day);
  await user.type(day, "2016-12-05");
  await user.click(screen.getByRole("radio", { name: "nur Monat" }));
  expect((screen.getByLabelText("Monat") as HTMLInputElement).value).toBe(
    "2016-12",
  );
  await user.click(screen.getByRole("radio", { name: "nur Jahr" }));
  expect((screen.getByLabelText("Jahr") as HTMLInputElement).value).toBe(
    "2016",
  );
});

it("ein genau erkannter Name lässt längere Namen weiter zur Auswahl", async () => {
  await seed({ persons: [testPerson()] });
  const user = userEvent.setup();
  await renderWithData(<EntryForm />, "/impfungen/neu");

  await user.type(screen.getByLabelText("Impfstoff"), "Boostrix");
  expect(screen.getByText("Tetanus, Diphtherie, Keuchhusten")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Boostrix Polio" }));
  expect(
    screen.getByText("Tetanus, Diphtherie, Keuchhusten, Kinderlähmung (Polio)"),
  ).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Boostrix Polio" })).toBeNull();
});

it("bei Fehlern springt der Fokus ins Feld, die Meldung hängt am Feld", async () => {
  await seed({ persons: [testPerson({ birthDate: "1967-03-15" })] });
  const user = userEvent.setup();
  await renderWithData(<EntryForm />, "/impfungen/neu");

  await user.click(screen.getByRole("button", { name: "Speichern" }));

  const product = screen.getByLabelText("Impfstoff");
  expect(document.activeElement).toBe(product);
  const describedBy = product.getAttribute("aria-describedby") ?? "";
  const messages = describedBy
    .split(" ")
    .map((id) => document.getElementById(id)?.textContent);
  expect(messages.join(" ")).toContain(
    screen.getByText(/Bitte einen Impfstoff/).textContent,
  );

  const date = screen.getByLabelText("Datum");
  await user.clear(date);
  await user.type(date, "1960-01-01");
  await user.click(screen.getByRole("button", { name: "Speichern" }));
  expect(document.activeElement).toBe(date);
});

it("Monatsfeld nennt das Format für Browser ohne Monatsauswahl", async () => {
  await seed({});
  const user = userEvent.setup();
  await renderWithData(<EntryForm />, "/impfungen/neu");
  await user.click(screen.getByRole("radio", { name: "nur Monat" }));
  expect(screen.getByLabelText("Monat").getAttribute("placeholder")).toBe(
    "JJJJ-MM",
  );
});

it("„Arzt oder Praxis“ ohne Autokorrektur und Rechtschreibprüfung", async () => {
  // Arztnamen korrigiert das iPhone sonst in andere Wörter um.
  await seed({ persons: [testPerson()] });
  await renderWithData(<EntryForm />, "/impfungen/neu");
  const doctor = screen.getByLabelText("Arzt oder Praxis");
  expect(doctor.getAttribute("autocorrect")).toBe("off");
  expect(doctor.getAttribute("spellcheck")).toBe("false");
});

it("„Charge“ ohne Autokorrektur und Rechtschreibprüfung", async () => {
  // Chargen wie AC52B123AB sind keine Wörter.
  await seed({ persons: [testPerson()] });
  await renderWithData(<EntryForm />, "/impfungen/neu");
  const batch = screen.getByLabelText("Charge");
  expect(batch.getAttribute("autocorrect")).toBe("off");
  expect(batch.getAttribute("spellcheck")).toBe("false");
});

it("„Arzt oder Praxis“ schlägt bisher eingetragene Ärzte vor", async () => {
  await seed({
    persons: [testPerson()],
    vaccinations: [
      testVaccination({
        id: "a",
        date: "2019-03-01",
        doctor: "Praxis Dr. Muster",
      }),
      testVaccination({
        id: "b",
        date: "2024-10-12",
        doctor: "Hausarztpraxis Nord",
      }),
    ],
  });
  const user = userEvent.setup();
  const { data } = await renderWithData(<EntryForm />, "/impfungen/neu");
  const doctor = screen.getByLabelText("Arzt oder Praxis") as HTMLInputElement;

  // Ohne Eingabe: zuletzt besuchte zuerst
  const offered = screen
    .getAllByRole("button")
    .map((b) => b.textContent)
    .filter((t) => t === "Praxis Dr. Muster" || t === "Hausarztpraxis Nord");
  expect(offered).toEqual(["Hausarztpraxis Nord", "Praxis Dr. Muster"]);

  await user.type(doctor, "must");
  expect(
    screen.queryByRole("button", { name: "Hausarztpraxis Nord" }),
  ).toBeNull();
  await user.click(screen.getByRole("button", { name: "Praxis Dr. Muster" }));
  expect(doctor.value).toBe("Praxis Dr. Muster");
  expect(
    screen.queryByRole("button", { name: "Praxis Dr. Muster" }),
  ).toBeNull();

  await user.type(screen.getByLabelText("Impfstoff"), "Boostrix Polio");
  await user.click(screen.getByRole("button", { name: "Speichern" }));
  await waitFor(() => expect(data().vaccinations).toHaveLength(3));
  expect(data().vaccinations.at(-1)?.doctor).toBe("Praxis Dr. Muster");
});

it("„Arzt oder Praxis“ ohne bisherige Ärzte zeigt keine Vorschläge", async () => {
  await seed({ persons: [testPerson()], vaccinations: [testVaccination()] });
  await renderWithData(<EntryForm />, "/impfungen/neu");
  expect(screen.queryByText("Bisher eingetragen")).toBeNull();
});

it("nach dem Speichern bietet die App die GTD-Übergabe an, wenn sich Erinnerungen ändern", async () => {
  await seed({
    persons: [testPerson()],
    settings: { ...DEFAULT_SETTINGS, gtdUrl: "https://gtd.example/x" },
  });
  const user = userEvent.setup();
  const { data } = await renderWithData(<EntryForm />, "/impfungen/neu");
  await act(() => data().actions.markHandedOver(data().gtd.changes));
  expect(screen.queryByText(/noch nicht im GTD/)).toBeNull();

  await user.type(screen.getByLabelText("Impfstoff"), "Boos");
  await user.click(screen.getByRole("button", { name: "Boostrix Polio" }));
  await user.click(screen.getByRole("button", { name: "Speichern" }));

  expect(await screen.findByText("Sicherung speichern?")).toBeTruthy();
  expect(screen.getByText(/Erinnerungen? noch nicht im GTD/)).toBeTruthy();
  expect(
    screen
      .getByRole("link", { name: "Ins GTD übernehmen" })
      .getAttribute("href"),
  ).toBe("#/gtd");
});

it("nach dem Speichern weist die App bei Ziel Kalender auf die Änderungen hin", async () => {
  await seed({
    persons: [testPerson()],
    settings: { ...DEFAULT_SETTINGS, reminderTarget: "calendar" },
  });
  const user = userEvent.setup();
  const { data } = await renderWithData(<EntryForm />, "/impfungen/neu");
  await act(() =>
    data().actions.markCalendarExported(data().calendar.changes.add),
  );

  await user.type(screen.getByLabelText("Impfstoff"), "Boos");
  await user.click(screen.getByRole("button", { name: "Boostrix Polio" }));
  await user.click(screen.getByRole("button", { name: "Speichern" }));

  expect(await screen.findByText("Sicherung speichern?")).toBeTruthy();
  expect(screen.getByText(/Änderung(en)? für deinen Kalender/)).toBeTruthy();
  expect(
    screen
      .getByRole("link", { name: "In den Kalender übernehmen" })
      .getAttribute("href"),
  ).toBe("#/kalender");
});

it("nach dem Speichern drängt die App ohne Wahl nicht zu Erinnerungen", async () => {
  await seed({ persons: [testPerson()] });
  const user = userEvent.setup();
  await renderWithData(<EntryForm />, "/impfungen/neu");

  await user.type(screen.getByLabelText("Impfstoff"), "Boos");
  await user.click(screen.getByRole("button", { name: "Boostrix Polio" }));
  await user.click(screen.getByRole("button", { name: "Speichern" }));

  expect(await screen.findByText("Sicherung speichern?")).toBeTruthy();
  expect(screen.queryByText("An Impfungen erinnern lassen?")).toBeNull();
});

it("Bearbeiten der Charge behält die Antwort, Bearbeiten des Datums löscht sie", async () => {
  const practice = { polio: "another" as const };
  const first = testVaccination({ id: "a", practice });
  const second = testVaccination({ id: "b", practice });
  await seed({ persons: [testPerson()], vaccinations: [first, second] });
  const user = userEvent.setup();

  const batch = await renderWithData(<EntryForm existing={first} />);
  await user.type(screen.getByLabelText("Charge"), "AC52");
  await user.click(screen.getByRole("button", { name: "Speichern" }));
  await screen.findByRole("status");
  const repo = await openRepository();
  const stored = async (id: string) =>
    (await repo.getVaccinations("p1")).find((v) => v.id === id);
  expect(await stored("a")).toMatchObject({ batch: "AC52", practice });
  batch.unmount();

  await renderWithData(<EntryForm existing={second} />);
  const date = screen.getByLabelText("Datum");
  await user.clear(date);
  await user.type(date, "2020-05-05");
  await user.click(screen.getByRole("button", { name: "Speichern" }));
  await screen.findByRole("status");
  expect(await stored("b")).toMatchObject({ date: "2020-05-05" });
  expect(await stored("b")).not.toHaveProperty("practice");
});
