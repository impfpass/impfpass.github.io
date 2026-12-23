import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DEFAULT_ANSWERS, type PersonAnswers } from "@/core/model";
import { T } from "@/texts";
import { AnswersFields } from "./AnswersFields";

const ADULT = "1967-03-15";

beforeEach(() => {
  // Die Alter unten gelten am 22.12.2026.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 22, 12, 0));
});
afterEach(() => {
  vi.useRealTimers();
});

function Harness({
  onChange = () => {},
  birthDate = ADULT,
  askPreterm,
  initial = DEFAULT_ANSWERS,
}: {
  onChange?(a: PersonAnswers): void;
  birthDate?: string;
  askPreterm?: boolean;
  initial?: PersonAnswers;
}) {
  const [value, setValue] = useState(initial);
  return (
    <AnswersFields
      idPrefix="t"
      birthDate={birthDate}
      askPreterm={askPreterm}
      value={value}
      onChange={(change) => {
        const next = change(value);
        setValue(next);
        onChange(next);
      }}
    />
  );
}

const answers = (
  job: Partial<PersonAnswers["job"]>,
  rest: Partial<PersonAnswers> = {},
): PersonAnswers => ({
  ...DEFAULT_ANSWERS,
  ...rest,
  job: { ...DEFAULT_ANSWERS.job, ...job },
});

const PRETERM = "Vor der vollendeten 37. Schwangerschaftswoche geboren";
const PATIENTS =
  "Mein Kind arbeitet mit Patienten oder Pflegebedürftigen, auch in Ausbildung oder Praktikum.";
const ANIMALS =
  "Mein Kind hat regelmäßig direkten Kontakt zu Geflügel, Schweinen, Wildvögeln oder ähnlichen Tieren.";
const COMPANY_DOCTOR = /Betriebsärztin oder der Betriebsarzt/;

const preterm = () => screen.queryByRole("switch", { name: PRETERM });

it("FSME hat drei Antworten und den Link zur RKI-Karte", async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  render(<Harness onChange={onChange} />);
  expect(screen.getByRole("radio", { name: "Ja" })).toBeTruthy();
  expect(screen.getByRole("radio", { name: "Nein" })).toBeTruthy();
  expect(screen.getByRole("radio", { name: "Weiß ich nicht" })).toBeTruthy();
  const link = screen.getByRole("link", {
    name: "Karte der FSME-Risikogebiete (RKI)",
  });
  expect(link.getAttribute("href")).toBe(
    "https://www.rki.de/DE/Themen/Infektionskrankheiten/Infektionskrankheiten-A-Z/F/FSME/Karte.html",
  );
  expect(link.getAttribute("target")).toBe("_blank");
  expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  await user.click(screen.getByRole("radio", { name: "Ja" }));
  expect(onChange).toHaveBeenLastCalledWith(
    expect.objectContaining({ fsme: "yes" }),
  );
});

it("die FSME-Auswahl trägt die Frage als Namen und den Hinweis als Beschreibung", () => {
  render(<Harness />);
  const group = screen.getByRole("radiogroup", {
    name: T.answers.fsmeQuestion,
  });
  const help = document.getElementById(
    group.getAttribute("aria-describedby") ?? "",
  );
  expect(help?.textContent).toBe(T.answers.fsmeHelp);
});

it("der Schalter für die chronische Erkrankung ändert die Angabe", async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  render(<Harness onChange={onChange} />);
  await user.click(
    screen.getByRole("switch", { name: "Ich habe eine chronische Erkrankung" }),
  );
  expect(onChange).toHaveBeenLastCalledWith(
    expect.objectContaining({ chronicIllness: true }),
  );
});

it("der Hinweis zum Betriebsarzt erscheint, sobald eine Tätigkeit angekreuzt ist", async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  render(<Harness onChange={onChange} />);
  expect(screen.queryByText(COMPANY_DOCTOR)).toBeNull();
  await user.click(
    screen.getByRole("checkbox", {
      name: "Ich arbeite mit Patienten oder Pflegebedürftigen.",
    }),
  );
  expect(screen.getByText(COMPANY_DOCTOR)).toBeTruthy();
  expect(onChange).toHaveBeenLastCalledWith(
    expect.objectContaining({
      job: expect.objectContaining({ patients: true }),
    }),
  );
});

describe("Angaben zum Kind", () => {
  it.each([
    [
      "2 Monate",
      "2026-10-22",
      { preterm: true, chronic: true, fsme: false, animals: true, jobs: false },
    ],
    [
      "1 Jahr, am Tag davor",
      "2025-12-23",
      { preterm: true, chronic: true, fsme: false, animals: true, jobs: false },
    ],
    [
      "1 Jahr",
      "2025-12-22",
      { preterm: false, chronic: true, fsme: true, animals: true, jobs: false },
    ],
    [
      "14 Jahre",
      "2012-12-22",
      { preterm: false, chronic: true, fsme: true, animals: true, jobs: false },
    ],
    [
      "15 Jahre, am Tag davor",
      "2011-12-23",
      { preterm: false, chronic: true, fsme: true, animals: true, jobs: false },
    ],
    [
      "15 Jahre",
      "2011-12-22",
      { preterm: false, chronic: true, fsme: true, animals: true, jobs: true },
    ],
    [
      "18 Jahre, am Tag davor",
      "2008-12-23",
      { preterm: false, chronic: true, fsme: true, animals: true, jobs: true },
    ],
    [
      "18 Jahre",
      "2008-12-22",
      { preterm: false, chronic: true, fsme: true, animals: true, jobs: true },
    ],
  ])("zeigt mit %s die passenden Fragen", (_age, birthDate, expected) => {
    render(<Harness birthDate={birthDate} />);
    const checkboxes = screen.getAllByRole("checkbox");
    expect({
      preterm: preterm() !== null,
      chronic:
        screen.queryByRole("switch", { name: /chronische Erkrankung/ }) !==
        null,
      fsme: screen.queryByRole("radiogroup", { name: /FSME/ }) !== null,
      animals: screen.queryByRole("checkbox", { name: /Geflügel/ }) !== null,
      jobs: checkboxes.length === 4,
    }).toEqual(expected);
    // Die drei Berufsfragen stehen gemeinsam da oder gar nicht.
    expect(checkboxes.length).toBe(expected.jobs ? 4 : 1);
  });

  it("am Tag vor dem 18. Geburtstag spricht das Formular die Eltern an, am 18. den Erwachsenen", () => {
    const { rerender } = render(<Harness birthDate="2008-12-23" />);
    expect(
      screen.getByRole("switch", {
        name: "Mein Kind hat eine chronische Erkrankung",
      }),
    ).toBeTruthy();
    rerender(<Harness birthDate="2008-12-22" />);
    expect(
      screen.getByRole("switch", {
        name: "Ich habe eine chronische Erkrankung",
      }),
    ).toBeTruthy();
    expect(screen.queryByText(/[Mm]ein Kind|dein Kind/)).toBeNull();
  });

  it("Frühgeburt und chronische Erkrankung tragen ihre Hilfe als Beschreibung", () => {
    render(<Harness birthDate="2026-10-22" />);
    const help = (name: string) =>
      document.getElementById(
        screen.getByRole("switch", { name }).getAttribute("aria-describedby") ??
          "",
      )?.textContent;
    expect(help(PRETERM)).toBe(
      "Frühgeborene bekommen im 1. Lebensjahr eine zusätzliche Dosis mit 3 Monaten.",
    );
    expect(help("Mein Kind hat eine chronische Erkrankung")).toBe(
      "Bei bestimmten Grunderkrankungen empfiehlt die STIKO Kindern weitere Impfungen, zum Beispiel jedes Jahr gegen Grippe. Ob das für dein Kind gilt, entscheidet die Kinderarztpraxis. ImpfPass zeigt dir dafür Karten „In der Kinderarztpraxis besprechen“.",
    );
  });

  it("ab 1 Jahr fragt das Formular nach dem Aufenthalt des Kindes in FSME-Gebieten", () => {
    render(<Harness birthDate="2025-12-22" />);
    expect(
      screen.getByRole("radiogroup", {
        name: "Hält sich dein Kind in FSME-Risikogebieten im Freien auf, zu Hause oder im Urlaub (Garten, Wald, Wandern)?",
      }),
    ).toBeTruthy();
  });

  it("nach dem 1. Geburtstag erscheint die Frühgeburt bei askPreterm oder wenn sie angekreuzt ist", () => {
    const birthDate = "2023-12-22";
    const plain = render(<Harness birthDate={birthDate} />);
    expect(preterm()).toBeNull();
    plain.unmount();

    const asked = render(<Harness birthDate={birthDate} askPreterm />);
    expect(preterm()?.getAttribute("aria-checked")).toBe("false");
    asked.unmount();

    render(
      <Harness
        birthDate={birthDate}
        initial={answers({}, { preterm: true })}
      />,
    );
    expect(preterm()?.getAttribute("aria-checked")).toBe("true");
  });

  it("Erwachsene fragt das Formular nicht nach der Frühgeburt", () => {
    render(<Harness askPreterm />);
    expect(preterm()).toBeNull();
  });

  it("eine gespeicherte Frühgeburt können Erwachsene ausschalten; der Schalter bleibt danach stehen", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Harness initial={answers({}, { preterm: true })} onChange={onChange} />,
    );
    expect(preterm()?.getAttribute("aria-checked")).toBe("true");
    expect(
      document.getElementById(preterm()!.getAttribute("aria-describedby")!)
        ?.textContent,
    ).toBe(
      "Für Empfehlungen ab 18 Jahren spielt das keine Rolle. Du kannst die Angabe ausschalten.",
    );

    await user.click(preterm()!);
    expect(onChange.mock.lastCall?.[0]).toStrictEqual(DEFAULT_ANSWERS);
    expect(preterm()?.getAttribute("aria-checked")).toBe("false");
    expect(document.activeElement).toBe(preterm());
  });

  it("Ankreuzen speichert preterm: true", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness birthDate="2026-10-22" onChange={onChange} />);
    await user.click(preterm()!);
    expect(onChange).toHaveBeenLastCalledWith({
      ...DEFAULT_ANSWERS,
      preterm: true,
    });
  });

  it("Abwählen entfernt das Feld preterm", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Harness
        birthDate="2026-10-22"
        initial={answers({}, { preterm: true })}
        onChange={onChange}
      />,
    );
    await user.click(preterm()!);
    expect(onChange).toHaveBeenCalledOnce();
    expect(onChange.mock.calls[0][0]).toStrictEqual(DEFAULT_ANSWERS);
  });

  it("nach dem Abwählen bleibt die Frage stehen, auch nach dem 1. Geburtstag", async () => {
    const user = userEvent.setup();
    render(
      <Harness
        birthDate="2023-12-22"
        initial={answers({}, { preterm: true })}
      />,
    );
    await user.click(preterm()!);
    expect(preterm()?.getAttribute("aria-checked")).toBe("false");
    expect(document.activeElement).toBe(preterm());
  });

  it("verdeckte Angaben bleiben gespeichert", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const initial = answers(
      { patients: true, communityFacility: true },
      { fsme: "yes", preterm: true },
    );
    const teen = render(
      <Harness birthDate="2012-12-22" initial={initial} onChange={onChange} />,
    );
    await user.click(screen.getByRole("checkbox", { name: ANIMALS }));
    expect(onChange).toHaveBeenLastCalledWith({
      ...initial,
      job: { ...initial.job, animalContact: true },
    });
    teen.unmount();

    render(
      <Harness birthDate="2026-10-22" initial={initial} onChange={onChange} />,
    );
    await user.click(preterm()!);
    expect(onChange).toHaveBeenLastCalledWith(
      answers({ patients: true, communityFacility: true }, { fsme: "yes" }),
    );
  });

  it("die Überschrift heißt unter 15 „Tierkontakt“, der Hinweis zum Betriebsarzt fehlt", async () => {
    const user = userEvent.setup();
    render(
      <Harness birthDate="2012-12-22" initial={answers({ patients: true })} />,
    );
    expect(screen.getByRole("group", { name: "Tierkontakt" })).toBeTruthy();
    await user.click(screen.getByRole("checkbox", { name: ANIMALS }));
    expect(screen.queryByText(COMPANY_DOCTOR)).toBeNull();
  });

  it("ab 15 heißt sie „Beruf und Tierkontakt“, und der Hinweis kommt wie bei Erwachsenen", async () => {
    const user = userEvent.setup();
    render(<Harness birthDate="2011-12-22" />);
    expect(
      screen.getByRole("group", { name: "Beruf und Tierkontakt" }),
    ).toBeTruthy();
    for (const name of [
      PATIENTS,
      "Mein Kind arbeitet in einer Kita, Schule oder anderen Gemeinschaftseinrichtung, auch in Ausbildung oder Praktikum.",
      "Mein Kind hat bei der Arbeit Kontakt mit Blut oder anderen Körperflüssigkeiten.",
      ANIMALS,
    ])
      expect(screen.getByRole("checkbox", { name })).toBeTruthy();
    expect(screen.queryByText(COMPANY_DOCTOR)).toBeNull();
    await user.click(screen.getByRole("checkbox", { name: PATIENTS }));
    expect(screen.getByText(COMPANY_DOCTOR)).toBeTruthy();
  });
});
