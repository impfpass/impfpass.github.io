# First Tour und Wiki – Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Handy-App und PC-App bekommen je eine abschaltbare Tour aus fünf Karten, das Repo bekommt ein Wiki auf Deutsch und Englisch, das bei jeder Release aus `docs/wiki/` aktualisiert wird.

**Architecture:** Ein gemeinsamer Baustein `src/components/Tour.tsx` (Radix-Dialog aus `src/components/ui/dialog.tsx`) zeigt die Karten. Die Handy-App merkt sich das Abschalten in `Settings.tourDismissed` (IndexedDB, mit in der Sicherung), die PC-App in `localStorage`. Die Wiki-Seiten liegen als Markdown in `docs/wiki/`, ein Test prüft Gegenstücke und Links, ein Job `wiki` in `pages.yml` schiebt sie nach dem Deploy aus dem Tag der neuesten Release ins Wiki.

**Tech Stack:** React 19, TypeScript, Tailwind 4, shadcn/Radix (`radix-ui`), lucide-react, Vitest 4 mit jsdom und fake-indexeddb, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-06-first-tour-und-wiki-design.md` (freigegeben 2026-12-06, Commit 48076e8)

## Global Constraints

- Alle Regeln aus `CLAUDE.md` gelten: TDD, vor jedem Commit `npm run lint && npm run typecheck && npm test && npm run build` grün, sichtbare Texte nur in `src/texts.ts`, Bezeichner englisch, keine neuen Abhängigkeiten.
- Commits nur mit ausdrücklichen Pfaden: neue Dateien vorher `git add`, dann `git commit -F - -- <pfade>`. Nachricht `feat:`/`fix:`/`ci:`/`docs:` auf Englisch, **ohne** `Co-Authored-By`-Zeile (Entscheidung des Users). Autor `github@teitzel.de` steht in der lokalen Repo-Konfiguration.
- Arbeitszweig `tour-und-wiki` im Repo `C:\Dev\ImpfPass`, angelegt von `main` (48076e8 oder neuer). Nach `main` und zu GitHub geht er erst nach dem Ja des Users. Push, Tag und Release nur nach seinem ausdrücklichen Ja.
- `src/import/` importiert nichts aus `src/app/`, `src/app/` nichts aus `src/import/` (`src/core/boundaries.test.ts`). Gemeinsames liegt in `src/components/`.
- Tour und Wiki nennen weder GTD noch `/mein/`. Die Build-Prüfung `vite/editionCheck.ts` muss grün bleiben.
- Texte der Karten wörtlich aus der Spec, Abschnitt „Tour → Texte“. Bedienelemente wörtlich: „Überspringen“, „Zurück“, „Weiter“, „Los geht’s“ (typografischer Apostroph), „Beim Start nicht mehr zeigen“, Fortschritt „1 von 5“, Link „Tour ansehen“, Link „Ausführliche Anleitung im Wiki“.
- Wiki-Adresse: `https://github.com/impfpass/impfpass.github.io/wiki` (Startseite `Home`). Alle Links aus App, PC-App und README zeigen dorthin.
- Schlüssel der PC-App in `localStorage`: `impfpass-import-tour-dismissed`, Wert `"1"` für abgeschaltet, sonst kein Eintrag.
- Knöpfe und Links mindestens 44 px hoch (`min-h-11`).
- Deutsche Texte nach den Schreibregeln des Users (sachlich, keine Werbesprache, sparsame Gedankenstriche).

## Review Focus

1. Wer in der Start-Tour „Beim Start nicht mehr zeigen“ ankreuzt, sieht die Tour weiter, bis er sie schließt (das gespeicherte Feld darf sie nicht sofort ausblenden). Test in Task 3.
2. Speichern scheitert (Handy: `saveSettings` wirft; PC: `localStorage` wirft beim Lesen oder Schreiben): Die Tour erscheint trotzdem, zeigt beim Ankreuzen „Speichern hat nicht geklappt. …“ und lässt sich schließen. Tests in Task 3 und Task 4.
3. In der eigenen Fassung (`BASE_URL` `/mein/`) nennt die vierte Karte `impfpass.github.io/mein/import/`. Test in Task 3.
4. Die aus „Tour ansehen“ geöffnete Tour beginnt bei Karte 1, und nach dem Schließen steht der Fokus wieder auf „Tour ansehen“. Test in Task 3.
5. Nach dem Schließen der Tour vor der Einrichtung lässt sich die Einrichtung bedienen (kein `pointer-events: none` oder `aria-hidden` bleibt zurück). Test in Task 3.

---

### Task 1: Tour-Einstellung in Einstellungen und Sicherung

**Files:**
- Modify: `src/core/model.ts` (`interface Settings`, um Zeile 120)
- Modify: `src/core/formats/schemas.ts` (`settingsSchema`, um Zeile 82)
- Modify: `src/app/data/AppData.tsx` (`restore`, um Zeile 436)
- Test: `src/core/formats/backup.test.ts`, `src/app/data/AppData.test.tsx`

**Interfaces:**
- Produces: `Settings.tourDismissed?: boolean` (fehlt oder `false`: Tour beim Start zeigen; `true`: nicht zeigen).

- [ ] **Step 1: Arbeitszweig anlegen**

Run: `git switch -c tour-und-wiki`
Expected: `Switched to a new branch 'tour-und-wiki'`

- [ ] **Step 2: Tests schreiben**

`backup.test.ts`:

```ts
it("eine Sicherung behält die Tour-Einstellung", () => {
  const b = createBackup(
    { persons: [], vaccinations: [], decisions: [],
      settings: { ...DEFAULT_SETTINGS, tourDismissed: true } },
    new Date("2026-12-06T10:00:00Z"),
  );
  expect(parseBackup(serializeBackup(b)).settings.tourDismissed).toBe(true);
});
```

`AppData.test.tsx`, neuer Block `describe("Tour-Einstellung beim Wiederherstellen", …)`. Hilfsfunktion im Block: `fileWith(settings: Settings)` = `parseBackup(serializeBackup(createBackup({ persons: [testPerson()], vaccinations: [], decisions: [], settings }, new Date("2026-12-06T10:00:00Z"))))`, damit der Weg über die Datei mitgeprüft wird.

```ts
it("übernimmt die Tour-Einstellung aus der Sicherung", async () => {
  await seed({ settings: { ...DEFAULT_SETTINGS, tourDismissed: false } });
  const { data } = await renderWithData(null);
  await act(() => data().actions.restore(fileWith({ ...DEFAULT_SETTINGS, tourDismissed: true })));
  expect(data().settings.tourDismissed).toBe(true);
  expect((await (await openRepository()).getSettings()).tourDismissed).toBe(true);
});

it("auch „zeigen“ aus der Sicherung gilt", async () => {
  await seed({ settings: { ...DEFAULT_SETTINGS, tourDismissed: true } });
  const { data } = await renderWithData(null);
  await act(() => data().actions.restore(fileWith({ ...DEFAULT_SETTINGS, tourDismissed: false })));
  expect(data().settings.tourDismissed).toBe(false);
});

it("fehlt das Feld in der Sicherung, bleibt der Wert des Geräts", async () => {
  await seed({ settings: { ...DEFAULT_SETTINGS, tourDismissed: true } });
  const { data } = await renderWithData(null);
  await act(() => data().actions.restore(fileWith(DEFAULT_SETTINGS)));
  expect(data().settings.tourDismissed).toBe(true);
});
```

- [ ] **Step 3: Tests laufen lassen**

Run: `npx vitest run src/core/formats/backup.test.ts src/app/data/AppData.test.tsx`
Expected: FAIL. Der Backup-Test und „übernimmt …“ scheitern, weil Zod das unbekannte Feld verwirft; „fehlt das Feld …“ scheitert, weil `restore` den Gerätewert nicht einsetzt.

- [ ] **Step 4: Umsetzen**

`model.ts`: `tourDismissed?: boolean;` in `Settings`, mit Kommentar „Tour beim Start abgeschaltet. Kommt mit in die Sicherung, anders als installHintDismissed.“ `schemas.ts`: `tourDismissed: z.boolean().optional()`. `AppData.tsx`, `restore`: nach dem Block für `installHintDismissed` den Gerätewert nur einsetzen, wenn `settings.tourDismissed === undefined` und `device.tourDismissed !== undefined`; Kommentar ergänzen (Tour-Einstellung kommt aus der Sicherung, bei Sicherungen vor 1.1.0 bleibt die des Geräts).

- [ ] **Step 5: Tests laufen lassen**

Run: `npx vitest run src/core/formats/backup.test.ts src/app/data/AppData.test.tsx`
Expected: PASS

- [ ] **Step 6: Gate und Commit**

Run: `npm run lint && npm run typecheck && npm test && npm run build`
Expected: alles grün.

```sh
git commit -F - -- src/core/model.ts src/core/formats/schemas.ts src/app/data/AppData.tsx src/core/formats/backup.test.ts src/app/data/AppData.test.tsx <<'EOF'
feat: keep the tour setting in settings and backups
EOF
```

---

### Task 2: Texte und gemeinsamer Baustein `Tour`

**Files:**
- Modify: `src/texts.ts` (neuer Abschnitt `tour` nach `installHint`; in `common` zwei Einträge)
- Create: `src/components/Tour.tsx`
- Test: `src/components/Tour.test.tsx`

**Interfaces:**
- Produces:
  - `T.tour = { progress(n: number, total: number): string; skip; back; next; done; dontShow; open: "Tour ansehen"; phone(pcAddress: string): { title: string; text: string }[]; pc: { title: string; text: string }[] }`. `phone` liefert die fünf Karten der Handy-App, Karte 4 mit `pcAddress` an der Stelle von `<Adresse der PC-App>`; `pc` die fünf der PC-App.
  - `T.common.wikiLink = "Ausführliche Anleitung im Wiki"`, `T.common.wikiUrl = "https://github.com/impfpass/impfpass.github.io/wiki"`.
  - `interface TourCard { icon: LucideIcon; title: string; text: string }` und
    `function Tour(props: { open: boolean; cards: TourCard[]; dismissed: boolean; onDismissedChange(dismissed: boolean): void; onClose(): void; error?: string }): JSX.Element` aus `src/components/Tour.tsx`.

- [ ] **Step 1: Tests schreiben**

`Tour.test.tsx` rendert `Tour` mit drei Test-Karten (Icons beliebig aus lucide-react, Titel „Eins“, „Zwei“, „Drei“) und `vi.fn()` für die Rückrufe. Tests:

```ts
it("zeigt die erste Karte als Dialog mit Fortschritt", …)
// getByRole("dialog", { name: "Eins" }); getByText("1 von 3"); Text der Karte sichtbar;
// „Zurück“ ist unsichtbar: queryByRole("button", { name: "Zurück" }) === null

it("„Weiter“ und „Zurück“ blättern, auf der letzten Karte heißt „Weiter“ „Los geht’s“", …)
// zwei Klicks auf „Weiter“ → Dialog „Drei“, „3 von 3“, Knopf „Los geht’s“, kein „Weiter“;
// „Zurück“ → „Zwei“

it("schließt mit „Überspringen“, „Los geht’s“ und Escape", …)
// je ein eigener render: onClose genau einmal aufgerufen

it("das Kästchen meldet Änderungen und zeigt den übergebenen Zustand", …)
// dismissed={false}: getByRole("checkbox", { name: "Beim Start nicht mehr zeigen" }) nicht angekreuzt;
// Klick → onDismissedChange(true); rerender mit dismissed={true} → angekreuzt

it("zeigt eine Fehlermeldung unter dem Kästchen", …)
// error="Speichern hat nicht geklappt. Bitte versuche es noch einmal." → getByRole("alert") mit diesem Text

it("der Fokus steht beim Öffnen auf der Überschrift der Karte", …)
// document.activeElement === getByRole("heading", { name: "Eins" })

it("öffnet wieder bei der ersten Karte", …)
// blättern auf „Zwei“, rerender open={false}, dann open={true} → Dialog „Eins“
```

- [ ] **Step 2: Tests laufen lassen**

Run: `npx vitest run src/components/Tour.test.tsx`
Expected: FAIL, Modul `./Tour` fehlt.

- [ ] **Step 3: Texte und Baustein umsetzen**

Texte in `src/texts.ts` wie in den Interfaces, Kartentexte wörtlich aus der Spec. `progress: (n, total) => \`${n} von ${total}\``. Die Namen in den Karten (Reiter, Schritte, Knöpfe) mit `src/texts.ts` abgleichen; weicht einer ab, gilt die App, der Kartentext wird angepasst und das als Ruling im Ledger vermerkt (Spec: „Weicht etwas ab, gilt die App“).

`Tour.tsx`: `Dialog` mit `open` und `onOpenChange={(o) => { if (!o) onClose(); }}` (Escape läuft darüber), `DialogContent` mit `showCloseButton={false}`. Die Kartennummer liegt als Zustand in einer inneren Komponente innerhalb von `DialogContent`, damit sie bei jedem Öffnen bei 0 beginnt. Aufbau von oben: Zeile mit `T.tour.progress` und Knopf „Überspringen“ (`variant="ghost"`); Symbol (`aria-hidden`, `size-12`); `DialogTitle` mit `tabIndex={-1}` als Überschrift; `DialogDescription` mit dem Text; Fortschrittspunkte (`aria-hidden`); Zeile mit „Zurück“ (auf Karte 1 mit `invisible`, damit die Zeile nicht springt) und „Weiter“ bzw. „Los geht’s“ (ruft `onClose`); darunter `Checkbox` mit `Label` „Beim Start nicht mehr zeigen“ in einer Zeile mit `min-h-11`, die ganze Zeile anklickbar, und bei `error` ein `ErrorAlert`. Fokus beim Öffnen: `onOpenAutoFocus` am `DialogContent` verhindert den Standard und fokussiert die Überschrift. Den Fokus beim Schließen gibt Radix an das vorher fokussierte Element zurück. Farben, Schriftgrößen und Knöpfe aus den vorhandenen Bausteinen (`Button`, `Checkbox`, `Label`, `ErrorAlert`). Kein Wischen (Spec: erlaubt, nicht nötig).

- [ ] **Step 4: Tests laufen lassen**

Run: `npx vitest run src/components/Tour.test.tsx`
Expected: PASS

- [ ] **Step 5: Gate und Commit**

Run: `npm run lint && npm run typecheck && npm test && npm run build`
Expected: alles grün.

```sh
git add src/components/Tour.tsx src/components/Tour.test.tsx
git commit -F - -- src/texts.ts src/components/Tour.tsx src/components/Tour.test.tsx <<'EOF'
feat: add a swipe-through tour component and its texts
EOF
```

---

### Task 3: Tour der Handy-App

**Files:**
- Create: `src/app/tour/PhoneTour.tsx` (`PhoneTour`, `StartTour`)
- Test: `src/app/tour/PhoneTour.test.tsx`
- Modify: `src/app/App.tsx` (Prop `tourOnStart`, `StartTour` in `Screens`)
- Modify: `src/app/settings/InfoScreen.tsx`, Test `src/app/settings/InfoScreen.test.tsx`
- Modify (nur `tourOnStart={false}` ergänzen): `src/app/App.test.tsx` (20 Stellen), `src/app/publicEdition.test.tsx`, `src/app/setup/SetupScreen.test.tsx`

**Interfaces:**
- Consumes: `Settings.tourDismissed` (Task 1), `Tour`, `TourCard`, `T.tour`, `T.common.wiki*` (Task 2), `importPageAddress(base: string): string` aus `src/app/importAddress.ts`.
- Produces:
  - `function PhoneTour(props: { open: boolean; onClose(): void }): JSX.Element`: Karten `T.tour.phone(importPageAddress(import.meta.env.BASE_URL))` mit den Symbolen `Smartphone`, `Plus`, `House`, `Monitor`, `Save`; Kästchen = `settings.tourDismissed === true`; Ändern speichert `actions.saveSettings({ ...settings, tourDismissed })`, scheitert das, `error={T.common.saveFailed}`.
  - `function StartTour(props: { enabled: boolean }): JSX.Element | null`: öffnet `PhoneTour` einmal pro Laden der Seite.
  - `App({ open?, tourOnStart = true })`.

Entscheidung zu den Tests (Spec, Abschnitt „Tests“): Die bestehenden Tests rendern `App` mit `tourOnStart={false}`; nur die neuen Tests nutzen den Standard. Das folgt dem Muster der übrigen Props „für Tests“ (`open`, `rulebook`, `today`).

- [ ] **Step 1: Tests schreiben**

`PhoneTour.test.tsx` rendert `<App />` (Standard, also mit Tour) gegen die fake-IndexedDB:

```ts
it("neue Nutzer sehen die Tour vor der Einrichtung, danach geht die Einrichtung", …)
// ohne seed: findByRole("dialog", { name: "Dein Impfpass auf dem Handy" });
// Klick „Überspringen“ → kein Dialog; user.type(findByLabelText("Name"), "Christa") → Feld hat den Wert   (Review Focus 5)

it("vor der Einrichtung wird das Ankreuzen trotzdem gespeichert", …)
// ohne seed: Kästchen anklicken → waitFor: getSettings().tourDismissed === true; getPersons() ist leer

it("bestehende Nutzer sehen die Tour über der Übersicht", …)
// seed({}) → Dialog sichtbar; nach „Überspringen“ Überschrift „Übersicht“ sichtbar

it("abgeschaltet erscheint sie beim Start nicht", …)
// seed({ settings: { ...DEFAULT_SETTINGS, tourDismissed: true } }) → nach findByRole("heading", { name: "Übersicht" }) kein Dialog

it("ankreuzen speichert, die Tour bleibt bis zum Schließen offen", …)   // Review Focus 1
// seed({}); Kästchen anklicken → Dialog weiter da, Kästchen angekreuzt;
// await waitFor: (await (await openRepository()).getSettings()).tourDismissed === true

it("nach dem Schließen kommt sie bis zum nächsten Laden nicht wieder", …)
// seed({}); „Überspringen“; Reiter „Impfungen“, dann „Übersicht“ anklicken → kein Dialog

it("scheitert das Speichern, erscheint eine Meldung und die Tour schließt trotzdem", …)   // Review Focus 2
// <App open={async () => ({ ...(await openRepository()), saveSettings: () => Promise.reject(new Error("x")) })} />
// mit vorher seed({}); Kästchen anklicken → getByRole("alert") „Speichern hat nicht geklappt. Bitte versuche es noch einmal.“;
// Escape → kein Dialog

it("die vierte Karte nennt die PC-App der laufenden Fassung", …)   // Review Focus 3
// vi.stubEnv("BASE_URL", "/mein/"), afterEach vi.unstubAllEnvs(); seed({}); dreimal „Weiter“ →
// getByText(/impfpass\.github\.io\/mein\/import\//); ohne Stub: /impfpass\.github\.io\/import\//
```

`InfoScreen.test.tsx`:

```ts
it("„Tour ansehen“ öffnet die Tour bei Karte 1 mit dem gespeicherten Zustand", …)   // Review Focus 4
// seed({ settings: { ...DEFAULT_SETTINGS, tourDismissed: true } }); renderWithData(<InfoScreen />);
// Klick „Tour ansehen“ → Dialog „Dein Impfpass auf dem Handy“, Kästchen angekreuzt;
// „Weiter“, Escape, wieder „Tour ansehen“ → wieder Karte 1;
// nach Escape: document.activeElement ist der Knopf „Tour ansehen“

it("abwählen schaltet die Tour beim Start wieder ein", …)
// wie oben, Kästchen anklicken → waitFor: getSettings().tourDismissed === false

it("verweist auf die ausführliche Anleitung im Wiki", …)
// getByRole("link", { name: "Ausführliche Anleitung im Wiki" }): href T.common.wikiUrl, target "_blank", rel "noreferrer"
```

- [ ] **Step 2: Tests laufen lassen**

Run: `npx vitest run src/app/tour/PhoneTour.test.tsx src/app/settings/InfoScreen.test.tsx`
Expected: FAIL (`./PhoneTour` fehlt, kein Dialog, kein Knopf „Tour ansehen“).

- [ ] **Step 3: Umsetzen**

`StartTour`: Zustand `phase: "pending" | "open" | "closed"`, Start `enabled ? "pending" : "closed"`. Während des Renderns (Muster wie in `ImportApp`): ist `status === "ready"` und `phase === "pending"`, auf `settings.tourDismissed === true ? "closed" : "open"` setzen. Danach entscheidet nur noch `phase`, nicht mehr das Feld (Review Focus 1). `onClose` setzt `"closed"`.

`App.tsx`: `App` nimmt `tourOnStart?: boolean` (Standard `true`) und reicht es an `Screens`; `Screens` rendert `<StartTour enabled={tourOnStart} />` neben jedem Inhalt im Zustand `ready`, also neben `SetupScreen` und neben `Shell`, nicht bei `loading` und `unavailable`.

`InfoScreen.tsx`: direkt unter `<h1>` ein Block mit einem Knopf „Tour ansehen“ (`<button type="button">`, Klassen wie die Links der Seite: `inline-flex min-h-11 items-center self-start underline`) und dem Link „Ausführliche Anleitung im Wiki“ (`target="_blank" rel="noreferrer"`, gleiche Klassen). Der Knopf öffnet `<PhoneTour open={…} onClose={…} />` mit eigenem Zustand.

Bestehende Tests: in den drei genannten Dateien jedes `<App` um `tourOnStart={false}` ergänzen.

- [ ] **Step 4: Tests laufen lassen**

Run: `npx vitest run src/app`
Expected: PASS

- [ ] **Step 5: Gate und Commit**

Run: `npm run lint && npm run typecheck && npm test && npm run build`
Expected: alles grün.

```sh
git add src/app/tour/PhoneTour.tsx src/app/tour/PhoneTour.test.tsx
git commit -F - -- src/app/tour/PhoneTour.tsx src/app/tour/PhoneTour.test.tsx src/app/App.tsx src/app/settings/InfoScreen.tsx src/app/settings/InfoScreen.test.tsx src/app/App.test.tsx src/app/publicEdition.test.tsx src/app/setup/SetupScreen.test.tsx <<'EOF'
feat: show the tour in the phone app until it is switched off
EOF
```

---

### Task 4: Tour der PC-App

**Files:**
- Create: `src/import/tourSetting.ts`, Test `src/import/tourSetting.test.ts`
- Create: `src/import/PcTour.tsx`, Test `src/import/PcTour.test.tsx`
- Modify: `src/import/ImportApp.tsx` (Prop `tourOnStart`, Start-Tour, Fuß), Test `src/import/ImportApp.test.tsx` (alle 16 `<ImportApp` um `tourOnStart={false}` ergänzen)
- Modify: `src/test/setup.ts` (vor jedem Test `localStorage.clear()`)

**Interfaces:**
- Consumes: `Tour`, `TourCard`, `T.tour.pc`, `T.common.*` (Task 2).
- Produces:
  - `const PC_TOUR_KEY = "impfpass-import-tour-dismissed"`, `function readTourDismissed(): boolean` (wirft `localStorage` oder fehlt es: `false`), `function writeTourDismissed(dismissed: boolean): boolean` (`true` → `setItem(KEY, "1")`, `false` → `removeItem(KEY)`; Rückgabe `false`, wenn `localStorage` wirft).
  - `function PcTour(props: { open: boolean; onClose(): void }): JSX.Element`: Symbole `BookOpen`, `Camera`, `Table`, `QrCode`, `Trash2`; Zustand des Kästchens beim Öffnen aus `readTourDismissed()`; Ändern ruft `writeTourDismissed`, bei `false` `error={T.common.saveFailed}` und das Kästchen bleibt, wie es war.
  - `ImportApp({ openStore?, tourOnStart = true })`.

- [ ] **Step 1: Tests schreiben**

`tourSetting.test.ts`:

```ts
it("ohne Eintrag ist die Tour an", () => expect(readTourDismissed()).toBe(false));
it("schreibt und löscht den Eintrag", () => {
  expect(writeTourDismissed(true)).toBe(true);
  expect(localStorage.getItem("impfpass-import-tour-dismissed")).toBe("1");
  expect(readTourDismissed()).toBe(true);
  expect(writeTourDismissed(false)).toBe(true);
  expect(localStorage.getItem("impfpass-import-tour-dismissed")).toBeNull();
});
it("wirft localStorage, gilt die Tour als an und Schreiben meldet false", () => {
  // vi.spyOn(Storage.prototype, "getItem" / "setItem").mockImplementation(() => { throw new Error("x"); })
  expect(readTourDismissed()).toBe(false);
  expect(writeTourDismissed(true)).toBe(false);
});
it("der Schlüssel passt auf kein Muster der Build-Prüfung", () =>
  expect(PC_TOUR_KEY).not.toMatch(/-personal/));
```

`PcTour.test.tsx` rendert `<ImportApp />` (Standard) mit dem echten Entwurfsspeicher:

```ts
it("zeigt die Tour beim Start", …)                 // findByRole("dialog", { name: "Alte Impfungen übernehmen" })
it("abgeschaltet erscheint sie nicht", …)          // localStorage.setItem(KEY, "1") vorher → findByText("1 Anleitung"), kein Dialog
it("ankreuzen speichert, die Tour bleibt offen", …) // Kästchen → Dialog da, localStorage KEY === "1"
it("„Entwurf löschen“ lässt die Einstellung stehen", …)
// KEY setzen, Entwurf über den Knopf „Entwurf löschen“ in Schritt 1 löschen (Rückfrage bestätigen), KEY bleibt "1"
it("scheitert localStorage, erscheint die Tour und meldet das Speichern", …)   // Review Focus 2
// getItem und setItem werfen; Dialog da; Kästchen → alert „Speichern hat nicht geklappt. …“; „Überspringen“ → kein Dialog
it("„Tour ansehen“ im Fuß öffnet sie mit dem gespeicherten Zustand", …)
// KEY "1", render <ImportApp />, Klick „Tour ansehen“ → Dialog, Kästchen angekreuzt; abwählen → KEY null
it("der Fuß verweist aufs Wiki", …)
// link „Ausführliche Anleitung im Wiki“: href T.common.wikiUrl, target "_blank", rel "noreferrer"
```

- [ ] **Step 2: Tests laufen lassen**

Run: `npx vitest run src/import`
Expected: FAIL (Module fehlen, kein Dialog).

- [ ] **Step 3: Umsetzen**

`tourSetting.ts` und `PcTour.tsx` wie in den Interfaces. `ImportApp`: `const [tourOpen, setTourOpen] = useState(() => tourOnStart && !readTourDismissed())`, `<PcTour open={tourOpen} onClose={() => setTourOpen(false)} />`. Im Fuß nach dem Absatz mit den Lizenztexten ein Absatz `flex flex-wrap gap-x-6` mit dem Knopf „Tour ansehen“ (öffnet dieselbe `PcTour`) und dem Wiki-Link, Klassen wie der Lizenz-Link. `src/test/setup.ts`: im `beforeEach` innerhalb der vorhandenen Prüfung `typeof window !== "undefined"` zusätzlich `window.localStorage.clear()` (Tests mit `@vitest-environment node` haben kein `window`), Kommentar „und ohne gespeicherte Einstellungen der PC-App“. In `ImportApp.test.tsx` jedes `<ImportApp` um `tourOnStart={false}` ergänzen.

- [ ] **Step 4: Tests laufen lassen**

Run: `npx vitest run src/import src/core/boundaries.test.ts`
Expected: PASS

- [ ] **Step 5: Gate und Commit**

Run: `npm run lint && npm run typecheck && npm test && npm run build`
Expected: alles grün.

```sh
git add src/import/tourSetting.ts src/import/tourSetting.test.ts src/import/PcTour.tsx src/import/PcTour.test.tsx
git commit -F - -- src/import/tourSetting.ts src/import/tourSetting.test.ts src/import/PcTour.tsx src/import/PcTour.test.tsx src/import/ImportApp.tsx src/import/ImportApp.test.tsx src/test/setup.ts <<'EOF'
feat: show the tour in the PC app until it is switched off
EOF
```

---

### Task 5: Wiki-Seiten, Prüfung und README

**Files:**
- Create: `scripts/wiki/checkWiki.ts`, Test `scripts/wiki/checkWiki.test.ts`
- Create: `docs/wiki/Home.md`, `docs/wiki/_Sidebar.md`, `docs/wiki/Zweck.md`, `docs/wiki/Bedienung.md`, `docs/wiki/So-funktioniert-ImpfPass.md`, `docs/wiki/Purpose.md`, `docs/wiki/Using-ImpfPass.md`, `docs/wiki/How-ImpfPass-works.md`
- Modify: `README.md`

**Interfaces:**
- Produces:
  - `const WIKI_PAIRS: readonly [de: string, en: string][]` = `[["Zweck", "Purpose"], ["Bedienung", "Using-ImpfPass"], ["So-funktioniert-ImpfPass", "How-ImpfPass-works"]]`.
  - `function findWikiProblems(pages: Map<string, string>, assets: Set<string>): string[]`. `pages`: Seitenname ohne `.md` → Inhalt; `assets`: Pfade der übrigen Dateien relativ zu `docs/wiki/` (etwa `images/handy-uebersicht.png`). Leere Liste heißt in Ordnung.
  - Task 6 legt Bilder unter `docs/wiki/images/` ab und verlinkt sie als `![…](images/<name>.png)`.

- [ ] **Step 1: Tests schreiben**

`checkWiki.test.ts` (`// @vitest-environment node`), mit kleinen Maps:

```ts
it("vollständiges Wiki ohne Befund", …)   // alle sechs Seiten + Home + _Sidebar, Links untereinander → []
it("meldet eine Seite ohne Gegenstück und eine fehlende", …)
// "Zweck" ohne "Purpose" → enthält "Fehlende Seite: Purpose"; zusätzliche "Extra" → "Seite ohne Gegenstück: Extra"
it("meldet Links ins Leere, auch auf Bilder", …)
// "[x](Bedinung)" → "Link ins Leere in Zweck: Bedinung"; "![b](images/fehlt.png)" → "Link ins Leere in Zweck: images/fehlt.png";
// "[x](Bedienung#einrichtung)" ohne Befund; "https://…", "#anker", "mailto:" werden nicht geprüft
it("meldet GTD und die eigene Fassung", …)
// Inhalt mit "GTD" → "Zweck nennt GTD"; mit "/mein/" → "Zweck nennt /mein/"
it("das Wiki im Repo hat keine Befunde", …)
// liest docs/wiki/ (node:fs, rekursiv), *.md → pages, alles andere → assets; expect(findWikiProblems(...)).toEqual([])
```

- [ ] **Step 2: Tests laufen lassen**

Run: `npx vitest run scripts/wiki`
Expected: FAIL, Modul fehlt.

- [ ] **Step 3: `findWikiProblems` umsetzen**

Regeln: (1) Jede Seite außer `Home`, `_Sidebar` und `_Footer` steht in genau einem Paar von `WIKI_PAIRS`, beide Seiten jedes Paars existieren. (2) Links und Bilder per `/!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g`; geprüft werden nur relative Ziele (kein `schema:`, nicht mit `#` oder `/` beginnend); `#…` abschneiden; Ziel mit Dateiendung muss in `assets` liegen, sonst muss es eine Seite sein. (3) `/\bGTD\b/` und `/mein/` sind in keiner Seite erlaubt. Meldungen wörtlich wie in den Tests.

- [ ] **Step 4: Seiten schreiben**

Inhalt nach der Spec, Abschnitt „Wiki → Inhalt“; Deutsch und Englisch mit demselben Inhalt, Links als `[Text](Seitenname)`.

- `Home`: je Sprache zwei, drei Sätze, was ImpfPass ist, Links auf die drei Seiten der Sprache, Adressen der Handy-App (`https://impfpass.github.io/`) und der PC-App (`https://impfpass.github.io/import/`). Ersetzt den Platzhalter.
- `_Sidebar`: „Deutsch“ und „English“ mit je den drei Seiten und `Home`.
- `Zweck` / `Purpose`: wofür, für wen (Empfehlungen ab 18 Jahren), keine ärztliche Beratung, Datenschutz (alles im Browser, kein Server, Daten verlassen das Gerät nur auf eigenen Wunsch), unterstützte Geräte.
- `Bedienung` / `Using-ImpfPass`: Einrichtung, Eintragen, Liste und Sortierung, Übersicht mit „Jetzt fällig“, „Bald fällig“, „Geschützt“, „Später“, Empfehlung im Einzelnen, Einstellungen, Sicherung, Tour wieder ansehen, Installation auf dem Home-Bildschirm, PC-App mit den drei Schritten, Hinweis zum Chatbot, „Entwurf löschen“. Namen von Knöpfen und Seiten wörtlich aus `src/texts.ts`; auf Englisch der deutsche Name in Anführungszeichen mit kurzer Übersetzung, weil die App deutsch ist. Platz für die Bilder aus Task 6 lassen.
- `So-funktioniert-ImpfPass` / `How-ImpfPass-works`: Technik (Web-App ohne Server, Speicher im Browser, offline über den Service Worker, Übertragung per QR-Code, Datei oder Text), Regeln (Regelwerk aus den STIKO-Empfehlungen, je Empfehlung die Fundstelle, STIKO-Stand und Regelwerk-Version auf der Info-Seite, CC BY 4.0), Auslesen der STIKO (`.github/workflows/stiko-watch.yml` prüft monatlich die Seiten des RKI, eine Änderung öffnet ein Issue, Prüfung und Anpassung von Hand, dann eine Release), Releases und Versionen, Lizenz und Quellcode.

Jede Angabe gegen den Code prüfen, nicht aus dem Gedächtnis: `README.md`, `CLAUDE.md`, `src/texts.ts`, `src/core/rules/rulebook.ts`, `.github/workflows/stiko-watch.yml`, `scripts/stiko-watch/`. Keine Angabe zu GTD, zu `/mein/` oder zu Funktionen, die es nicht gibt.

- [ ] **Step 5: README ergänzen**

Unter dem Absatz zur PC-App: „Eine ausführliche Anleitung auf Deutsch und Englisch steht im [Wiki](https://github.com/impfpass/impfpass.github.io/wiki).“ Danach ein Abschnitt `## English` mit einem kurzen Absatz (was ImpfPass ist, alles bleibt auf dem Gerät, die App ist deutsch, PC-App, Link aufs Wiki), vor `## Entwicklung`.

- [ ] **Step 6: Tests laufen lassen**

Run: `npx vitest run scripts/wiki`
Expected: PASS, auch „das Wiki im Repo hat keine Befunde“.

- [ ] **Step 7: Gate und Commit**

Run: `npm run lint && npm run typecheck && npm test && npm run build`
Expected: alles grün.

```sh
git add scripts/wiki docs/wiki
git commit -F - -- scripts/wiki docs/wiki README.md <<'EOF'
docs: add the wiki pages in German and English and check their links
EOF
```

---

### Task 6: Bilder fürs Wiki

**Files:**
- Create: `docs/wiki/images/handy-tour.png`, `handy-uebersicht.png`, `handy-impfungen.png`, `pc-tabelle.png`, `pc-uebertragen.png`
- Modify: `docs/wiki/Bedienung.md`, `docs/wiki/Using-ImpfPass.md`

**Interfaces:**
- Consumes: Seiten aus Task 5, `findWikiProblems` prüft die Bildlinks.

- [ ] **Step 1: Öffentliche Fassung lokal starten**

Run: `npm run build:public`, dann im Hintergrund `npm run preview -- --port 4173 --strictPort`
Expected: Vorschau unter `http://localhost:4173/`.

- [ ] **Step 2: Bilder aufnehmen**

Ein Skript im Scratchpad (nicht im Repo) steuert das installierte Chrome (`C:\Program Files\Google\Chrome\Application\chrome.exe`, `--headless=new`, eigenes `--user-data-dir` im Scratchpad) über das DevTools-Protokoll mit dem eingebauten `WebSocket` von Node 24. Handy-Bilder 390×844 mit `deviceScaleFactor` 2, PC-Bilder 1440×900. Testdaten: nur die Person „Christa“ (wie `testPerson` in `src/test/helpers.tsx`) und die Impfungen aus `src/test/fixtures/chatbot-answer.txt`, eingespielt über die Oberfläche (PC-App: Antwort einfügen; Handy-App: Sicherung mit `tourDismissed: true` über die Wiederherstellung laden). Für `handy-tour.png` ein frisches Profil, damit die Tour erscheint. Keine echten Daten.

Klappt der Weg nach zwei Korrekturen nicht: Wiki ohne Bilder, Ruling im Ledger, dem User beim Vorlegen sagen. Dann entfallen Step 3 bis 5.

- [ ] **Step 3: Bilder ansehen und einbinden**

Jedes Bild mit dem Read-Werkzeug ansehen (keine echten Daten, keine Fehlermeldung, Tour nur auf `handy-tour.png`). In `Bedienung` und `Using-ImpfPass` an den passenden Stellen `![Beschreibung](images/<name>.png)` mit sprechendem Alt-Text in der Sprache der Seite.

- [ ] **Step 4: Prüfen**

Run: `npx vitest run scripts/wiki`
Expected: PASS

- [ ] **Step 5: Gate und Commit**

Run: `npm run lint && npm run typecheck && npm test && npm run build`
Expected: alles grün.

```sh
git add docs/wiki/images
git commit -F - -- docs/wiki/images docs/wiki/Bedienung.md docs/wiki/Using-ImpfPass.md <<'EOF'
docs: add screenshots with test data to the wiki
EOF
```

---

### Task 7: Wiki bei jeder Release aktualisieren

**Files:**
- Modify: `.github/workflows/pages.yml`
- Modify: `CLAUDE.md` (Abschnitte „Ordner“, „Veröffentlichen“, „Release machen“, Verweise oben)

**Interfaces:**
- Consumes: `docs/wiki/` aus Task 5 und 6.
- Produces: Job `wiki` in `pages.yml`; Job `test` gibt `outputs.tag` weiter.

- [ ] **Step 1: Workflow ändern**

Job `test`: `outputs: { tag: ${{ steps.release.outputs.tag }} }`. Neuer Job:

```yaml
  # Schiebt die Wiki-Texte der neuesten Release ins Wiki, erst nach dem Deploy.
  # Fehlt docs/wiki im Tag (bis 1.1.0), bleibt das Wiki, wie es ist.
  wiki:
    needs: [test, deploy]
    runs-on: ubuntu-latest
    permissions:
      contents: write
    env:
      TAG: ${{ needs.test.outputs.tag }}
    steps:
      - name: Wiki-Texte der Release holen
        uses: actions/checkout@v7
        with:
          ref: ${{ needs.test.outputs.tag }}
          path: release
          sparse-checkout: docs/wiki
      - name: Gibt es Wiki-Texte?
        id: texts
        run: |
          if [ -d release/docs/wiki ]; then
            echo "present=true" >> "$GITHUB_OUTPUT"
          else
            echo "Der Tag $TAG hat noch kein docs/wiki, das Wiki bleibt unverändert."
          fi
      - name: Wiki holen
        if: steps.texts.outputs.present == 'true'
        uses: actions/checkout@v7
        with:
          repository: ${{ github.repository }}.wiki
          path: wiki
      - name: Wiki aktualisieren
        if: steps.texts.outputs.present == 'true'
        working-directory: wiki
        run: |
          find . -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
          cp -r ../release/docs/wiki/. .
          git add -A
          if git diff --cached --quiet; then
            echo "Das Wiki hat schon den Stand von $TAG."
            exit 0
          fi
          git -c user.name="github-actions[bot]" \
              -c user.email="41898282+github-actions[bot]@users.noreply.github.com" \
              commit -m "Wiki aus $TAG"
          git push origin HEAD:master
```

- [ ] **Step 2: Prüfen**

Run: `node -e "const s=require('fs').readFileSync('.github/workflows/pages.yml','utf8'); for (const k of ['outputs:','  wiki:','needs: [test, deploy]','contents: write','.wiki','HEAD:master']) if(!s.includes(k)) throw new Error(k); console.log('ok')"`
Expected: `ok`. Der echte Lauf folgt nach dem Push (Sprung auf „übersprungen“ bis 1.1.0) und mit der Release 1.1.0.

- [ ] **Step 3: `CLAUDE.md` nachziehen**

Oben bei den Verweisen: Spec und Plan „First Tour und Wiki“. „Ordner“: `src/components/Tour.tsx` (gemeinsame Tour), `src/app/tour/`, `src/import/PcTour.tsx` und `tourSetting.ts`, `docs/wiki/` (Wiki-Quelle, geht per Job `wiki` ins Wiki, dort nicht von Hand bearbeiten) und `scripts/wiki/` (Prüfung im Gate). Regel zu den Einstellungen: `tourDismissed` kommt aus der Sicherung, `installHintDismissed` bleibt beim Gerät; Tests von `App` und `ImportApp` rendern mit `tourOnStart={false}`, außer sie testen die Tour. „Veröffentlichen“: ein Absatz zum Job `wiki` (läuft nach `deploy`, Inhalt aus dem Tag der neuesten Release, ersetzt das Wiki, `contents: write`, bei Ablehnung des Tokens legt der User ein Secret an und startet den Lauf neu). „Release machen“, Schritt 5: zusätzlich prüfen, dass der Job `wiki` grün ist und das Wiki den neuen Stand zeigt. Neuer Punkt in Schritt 2 oder 3: Ändern sich Tour- oder Wiki-Texte, legt Claude sie dem User vor der Release vor.

- [ ] **Step 4: Gate und Commit**

Run: `npm run lint && npm run typecheck && npm test && npm run build`
Expected: alles grün.

```sh
git commit -F - -- .github/workflows/pages.yml CLAUDE.md <<'EOF'
ci: sync the wiki from the latest release after each deploy
EOF
```

---

### Task 8: Dev-Log und Vorlage für den User

**Files:**
- Create: `docs/dev-log/2026-12-06-first-tour-und-wiki.md`

- [ ] **Step 1: Dev-Log schreiben**

Was gebaut ist, die Entscheidungen aus Spec und Ledger (alle `Ruling:`-Zeilen), was offen ist: erster echter Wiki-Push mit 1.1.0, Seitenleiste der Contributors morgen ansehen, die Release 1.1.0 selbst.

- [ ] **Step 2: Gate und Commit**

Run: `npm run lint && npm run typecheck && npm test && npm run build`
Expected: alles grün.

```sh
git add docs/dev-log/2026-12-06-first-tour-und-wiki.md
git commit -F - -- docs/dev-log/2026-12-06-first-tour-und-wiki.md <<'EOF'
docs: dev log for the first tour and the wiki
EOF
```

- [ ] **Step 3: Dem User vorlegen und anhalten**

Nach dem abschließenden Review: Tour in beiden Apps im Browser-Fenster zeigen (`.claude/launch.json`, Konfiguration „impfpass-dev“; Handy-Ansicht 375×812), die zehn Kartentexte und die Wiki-Seiten zum Lesen nennen. Erst nach seiner Freigabe: Zweig nach `main` (Fast-Forward), Push, Lauf von `pages.yml` abwarten (Job `wiki` meldet „Der Tag v1.0.0 hat noch kein docs/wiki …“), danach „Release machen“ mit 1.1.0 nach `CLAUDE.md`, ebenfalls nur mit seinem Ja.
