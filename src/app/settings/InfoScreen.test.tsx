import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DEFAULT_SETTINGS } from "@/core/model";
import { RULEBOOK } from "@/core/rules/rulebook";
import { openRepository } from "@/core/storage/repository";
import { renderWithData, seed } from "@/test/helpers";
import { InfoScreen } from "./InfoScreen";
import { versionLine } from "./version";

it("zeigt die Version direkt unter der Überschrift, vor „Tour ansehen“", async () => {
  await seed({});
  await renderWithData(<InfoScreen />);
  const isBefore = (a: Element, b: Element) =>
    (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
  // Nur einmal auf der Seite, getByText scheitert sonst.
  const version = screen.getByText(versionLine());
  const title = screen.getByRole("heading", { level: 1, name: "Info" });
  const tour = screen.getByRole("button", { name: "Tour ansehen" });
  expect(isBefore(title, version)).toBe(true);
  expect(isBefore(version, tour)).toBe(true);
});

it("verweist innerhalb der App auf die verwendete Software", async () => {
  await seed({});
  await renderWithData(<InfoScreen />);
  expect(
    screen.getByRole("heading", { level: 2, name: "Verwendete Software" }),
  ).toBeTruthy();
  expect(
    screen.getByText(/Eine Übersicht zeigt, welche das sind/),
  ).toBeTruthy();
  // Eindeutig auch ohne Umgebung, etwa in der Linkliste von VoiceOver, wo
  // sonst der Reiter „Übersicht“ daneben steht.
  const link = screen.getByRole("link", {
    name: "Software und Lizenzen ansehen",
  });
  expect(link.getAttribute("href")).toBe("#/einstellungen/info/lizenzen");
  // Kein neues Fenster: In der App vom Home-Bildschirm käme man nicht zurück.
  expect(link.getAttribute("target")).toBeNull();
});

it("nennt STIKO-Stand, Regelwerk-Version und Quellen", async () => {
  await seed({});
  await renderWithData(<InfoScreen />);
  expect(screen.getByText(`STIKO-Stand: ${RULEBOOK.edition}`)).toBeTruthy();
  expect(
    screen.getByText(`Regelwerk-Version: ${RULEBOOK.version}`),
  ).toBeTruthy();
  for (const s of RULEBOOK.sources) {
    expect(
      screen.getByRole("link", { name: s.label }).getAttribute("href"),
    ).toBe(s.url);
  }
  expect(
    screen.getByText(/selbst aus den Empfehlungen der STIKO/),
  ).toBeTruthy();
});

it("Datenschutz nennt die Verbindung zum GTD, Sicherung und Kalenderdatei als Wege aus dem Gerät", async () => {
  await seed({});
  await renderWithData(<InfoScreen />);
  expect(
    screen.getByText(
      "Deine Daten liegen auf diesem Gerät. ImpfPass schickt nichts ins Internet, solange du es nicht mit deinem GTD verbindest. Danach gehen neue und geänderte Erinnerungen von selbst dorthin, verschlüsselt, sodass nur deine GTD-App sie lesen kann. Alles andere verlässt das Gerät nur, wenn du es selbst auslöst, zum Beispiel beim Speichern einer Sicherung oder einer Kalenderdatei.",
    ),
  ).toBeTruthy();
});

it("zeigt das Regelwerk aus dem Kontext, nicht das eingebaute", async () => {
  await seed({});
  await renderWithData(<InfoScreen />, "/", {
    rulebook: {
      ...RULEBOOK,
      edition: "Testausgabe 2030",
      version: "2030-01-02.1",
      sources: [{ label: "Testquelle", url: "https://example.org/quelle" }],
    },
  });
  expect(screen.getByText("STIKO-Stand: Testausgabe 2030")).toBeTruthy();
  expect(screen.getByText("Regelwerk-Version: 2030-01-02.1")).toBeTruthy();
  expect(
    screen.getByRole("link", { name: "Testquelle" }).getAttribute("href"),
  ).toBe("https://example.org/quelle");
});

it("nennt die Lizenz der STIKO-Empfehlungen", async () => {
  await seed({});
  await renderWithData(<InfoScreen />);
  expect(
    screen.getByText(
      "Die STIKO-Empfehlungen erscheinen im Epidemiologischen Bulletin des Robert Koch-Instituts unter der Lizenz Creative Commons Namensnennung 4.0 International (CC BY 4.0).",
    ),
  ).toBeTruthy();
  const link = screen.getByRole("link", { name: "Lizenz CC BY 4.0 ansehen" });
  expect(link.getAttribute("href")).toBe(
    "https://creativecommons.org/licenses/by/4.0/deed.de",
  );
  expect(link.getAttribute("target")).toBe("_blank");
  expect(link.getAttribute("rel")).toBe("noreferrer");
});

it("nennt den Urheber, die Lizenz von ImpfPass selbst und den Quellcode", async () => {
  await seed({});
  await renderWithData(<InfoScreen />);
  expect(
    screen.getByText(
      "ImpfPass © 2026 Dr. Christian Teitzel ist freie Software unter der MIT-Lizenz. Der Quellcode ist öffentlich.",
    ),
  ).toBeTruthy();
  const license = screen.getByRole("link", { name: "Lizenz ansehen" });
  expect(license.getAttribute("href")).toBe(
    "https://github.com/impfpass/impfpass.github.io/blob/main/LICENSE",
  );
  expect(license.getAttribute("target")).toBe("_blank");
  expect(license.getAttribute("rel")).toBe("noreferrer");
  const link = screen.getByRole("link", {
    name: "Quellcode auf GitHub ansehen",
  });
  expect(link.getAttribute("href")).toBe(
    "https://github.com/impfpass/impfpass.github.io",
  );
  expect(link.getAttribute("target")).toBe("_blank");
  expect(link.getAttribute("rel")).toBe("noreferrer");
});

it("„Tour ansehen“ öffnet die Tour bei Karte 1 mit dem gespeicherten Zustand", async () => {
  await seed({ settings: { ...DEFAULT_SETTINGS, tourDismissed: true } });
  const user = userEvent.setup();
  await renderWithData(<InfoScreen />);
  const open = screen.getByRole("button", { name: "Tour ansehen" });

  await user.click(open);
  expect(
    screen.getByRole("dialog", { name: "Dein Impfpass auf dem Handy" }),
  ).toBeTruthy();
  expect(
    screen
      .getByRole("checkbox", { name: "Beim Start nicht mehr zeigen" })
      .getAttribute("aria-checked"),
  ).toBe("true");

  await user.click(screen.getByRole("button", { name: "Weiter" }));
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(document.activeElement).toBe(open);

  await user.click(open);
  expect(
    screen.getByRole("dialog", { name: "Dein Impfpass auf dem Handy" }),
  ).toBeTruthy();
});

it("abwählen schaltet die Tour beim Start wieder ein", async () => {
  await seed({ settings: { ...DEFAULT_SETTINGS, tourDismissed: true } });
  const user = userEvent.setup();
  await renderWithData(<InfoScreen />);
  await user.click(screen.getByRole("button", { name: "Tour ansehen" }));

  await user.click(
    screen.getByRole("checkbox", { name: "Beim Start nicht mehr zeigen" }),
  );

  await waitFor(async () =>
    expect((await (await openRepository()).getSettings()).tourDismissed).toBe(
      false,
    ),
  );
});

it("verweist auf die ausführliche Anleitung im Wiki", async () => {
  await seed({});
  await renderWithData(<InfoScreen />);
  const link = screen.getByRole("link", {
    name: "Ausführliche Anleitung im Wiki",
  });
  expect(link.getAttribute("href")).toBe(
    "https://github.com/impfpass/impfpass.github.io/wiki",
  );
  expect(link.getAttribute("target")).toBe("_blank");
  expect(link.getAttribute("rel")).toBe("noreferrer");
});
