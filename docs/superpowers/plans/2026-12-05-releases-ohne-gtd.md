# Releases ohne GTD – Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ein Repo baut zwei Fassungen: die öffentliche ohne GTD unter `/`, veröffentlicht nur durch eine Release, und die eigene mit GTD unter `/mein/`, gebaut aus jedem Push.

**Architecture:** Der Vite-Modus (`--mode public` / `--mode personal`) wählt die Fassung, die Basis-URL und das Ausgabeverzeichnis. Alles GTD-Spezifische der Oberfläche läuft über ein Modul `@/app/gtd/feature`. Im öffentlichen Build zeigt ein Alias auf einen Stummel, sodass kein GTD-Code im Bundle landet. Eine Build-Prüfung sichert das ab. Der Pages-Workflow setzt das Artefakt aus der öffentlichen Fassung der neuesten Release und der eigenen Fassung aus `main` zusammen.

**Tech Stack:** Vite 8 (Rolldown), React 19, TypeScript 5.9, vite-plugin-pwa 2 / Workbox 7, Vitest 4, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-05-releases-ohne-gtd-design.md` (freigegeben 2026-12-05)

## Global Constraints

- Alle Regeln aus `CLAUDE.md` gelten: TDD, vor jedem Commit `npm run lint && npm run typecheck && npm test && npm run build` grün, sichtbare Texte nur in `src/texts.ts`, Bezeichner englisch, keine neuen Laufzeit-Bibliotheken, die GTD-Adresse des Users nie im Code.
- Commits nur mit ausdrücklichen Pfaden: `git commit -F - -- <pfade>`, neue Dateien vorher `git add`. Nachricht `feat:`/`fix:`/`chore:`/`docs:`, **ohne** `Co-Authored-By`-Zeile (Entscheidung des Users, siehe `CLAUDE.md`).
- Push, Tag und Release nur nach ausdrücklichem Ja des Users.
- Vor Task 1 bei den anderen ImpfPass-Sitzungen (`local_e2454b39-…`, `local_5faf9d13-…`, `local_f3a290c3-…`) ganz `C:\Dev\ImpfPass` belegen, nach dem letzten Push „frei“ melden.
- Fassungen heißen im Code `"public"` und `"personal"`. Ohne Angabe gilt `"personal"`.
- Basis der eigenen Fassung: `/mein/`. Ausgabe: öffentlich `dist/`, eigen `dist/mein/`.
- Datenbanken: öffentlich `impfpass` und `impfpass-import` (unverändert), eigen `impfpass-personal` und `impfpass-import-personal`.
- Manifest der eigenen Fassung: `name: "ImpfPass (eigene Fassung)"`, `short_name: "ImpfPass"`.
- Versionszeile: öffentlich „Version 1.0.0“, eigen „Version 1.0.0, Stand 957c2e3“ (Commit, 7 Zeichen).
- Datenschutz-Satz ohne GTD, wörtlich: „Deine Daten bleiben auf diesem Gerät. ImpfPass schickt nichts ins Internet. Daten verlassen das Gerät nur, wenn du es selbst auslöst, zum Beispiel beim Speichern einer Sicherung.“
- Die Umgebung `github-pages` erlaubt nur `main`. Ihre Einstellungen werden nicht geändert.
- Release-Notizen auf Deutsch und Englisch in einer Release, „Deutsch“ zuerst, Titel „ImpfPass X.Y.Z“, vom User vor dem Veröffentlichen freigegeben.

## Review Focus

1. Jemand in der öffentlichen Fassung lädt eine Sicherung aus der eigenen Fassung, in der `gtdUrl` steht. Erwartet: keine GTD-Anzeige, kein Fehler. Test in Task 4.
2. Ein Lesezeichen auf `#/gtd` öffnet die öffentliche Fassung. Erwartet: die Übersicht statt einer leeren oder kaputten Seite. Test in Task 4.
3. Der Service Worker an der Wurzel fängt den ersten Aufruf von `/mein/` ab und liefert die öffentliche `index.html`. Erwartet: `/mein/` geht ans Netz. Test in Task 2.
4. Der Service Worker an der Wurzel löscht beim Aktivieren den Precache der eigenen Fassung. Erwartet: Er räumt keine fremden Caches ab. Test in Task 2.
5. Wer ImpfPass heute unter `/` nutzt, findet nach dem Umbau seine Daten nicht mehr. Erwartet: Die öffentliche Fassung öffnet weiter die Datenbank `impfpass`. Test in Task 3.

---

### Task 1: Fassung, Basis und Version im Build

**Files:**
- Create: `src/edition.ts`, `src/edition.test.ts`, `vite/edition.ts`, `vite/edition.test.ts`, `vite/appVersion.test.ts`
- Modify: `vite/appVersion.ts`, `vite.config.ts`, `vitest.config.ts`, `src/vite-env.d.ts`, `package.json` (scripts)

**Interfaces:**
- Produces:
  - `src/edition.ts`: `export type Edition = "public" | "personal"`; `export function currentEdition(): Edition`. Liest `import.meta.env.VITE_EDITION` beim Aufruf, sonst greift `vi.stubEnv` in Tests nicht. `"public"` nur bei genau diesem Wert.
  - `vite/edition.ts`: `export const PERSONAL_BASE = "/mein/"`; `editionFromMode(mode: string): Edition`; `basePath(edition: Edition, command: "build" | "serve"): string`; `outDir(edition: Edition): string`; `editionDefine(edition: Edition): Record<string, string>` (setzt `import.meta.env.VITE_EDITION`). Der Typ `Edition` wird aus `../src/edition.ts` importiert.
  - `vite/appVersion.ts`: `versionDefine(edition: Edition): Record<string, string>` ersetzt `appVersionDefine()`. Setzt `import.meta.env.VITE_APP_VERSION` (aus `package.json`) und `import.meta.env.VITE_APP_COMMIT`: öffentlich `""`, eigen die ersten 7 Zeichen von `process.env.GITHUB_SHA`, sonst `git rev-parse --short=7 HEAD` (`execFileSync`), bei Fehler `""`.
  - npm-Skripte: `build` = `npm run build:public && npm run build:personal` (Reihenfolge Pflicht: Der öffentliche Build leert `dist/`, sein Service Worker darf `dist/mein/` nicht vorfinden), `build:public` = `vite build --mode public`, `build:personal` = `vite build --mode personal`. Diese Schnittstelle nutzt der Workflow für ältere Tags, sie bleibt stabil.

- [ ] **Step 1: Tests schreiben**

```ts
// vite/edition.test.ts
it("nur der Modus public wählt die öffentliche Fassung", () => {
  expect(editionFromMode("public")).toBe("public");
  for (const m of ["personal", "development", "production", ""])
    expect(editionFromMode(m)).toBe("personal");
});
it("nur der Build der eigenen Fassung liegt unter /mein/", () => {
  expect(PERSONAL_BASE).toBe("/mein/");
  expect(basePath("public", "build")).toBe("/");
  expect(basePath("personal", "build")).toBe("/mein/");
  expect(basePath("personal", "serve")).toBe("/");
});
it("die eigene Fassung landet in dist/mein", () => {
  expect(outDir("public")).toBe("dist");
  expect(outDir("personal")).toBe("dist/mein");
});
it("die Fassung steht im Code als import.meta.env.VITE_EDITION", () => {
  expect(editionDefine("public")).toEqual({ "import.meta.env.VITE_EDITION": '"public"' });
});

// vite/appVersion.test.ts
it("die öffentliche Fassung bekommt keinen Commit", () => {
  expect(versionDefine("public")["import.meta.env.VITE_APP_COMMIT"]).toBe('""');
});
it("die eigene Fassung nimmt in der CI die ersten 7 Zeichen von GITHUB_SHA", () => {
  vi.stubEnv("GITHUB_SHA", "0123456789abcdef");
  expect(versionDefine("personal")["import.meta.env.VITE_APP_COMMIT"]).toBe('"0123456"');
});
it("die Version kommt aus package.json", () => {
  const { version } = JSON.parse(readFileSync("package.json", "utf8")) as { version: string };
  expect(versionDefine("public")["import.meta.env.VITE_APP_VERSION"]).toBe(JSON.stringify(version));
});

// src/edition.test.ts
it("ohne Angabe gilt die eigene Fassung", () => {
  expect(currentEdition()).toBe("personal");
});
it("VITE_EDITION=public wählt die öffentliche Fassung", () => {
  vi.stubEnv("VITE_EDITION", "public");
  expect(currentEdition()).toBe("public");
});
```

- [ ] **Step 2: Tests laufen lassen, rot sehen**

Run: `npx vitest run vite/edition.test.ts vite/appVersion.test.ts src/edition.test.ts`
Expected: FAIL, Module bzw. `versionDefine` nicht vorhanden.

- [ ] **Step 3: Umsetzen**

`vite.config.ts` wird `defineConfig(({ command, mode }) => …)`. Es setzt `base`, `build.outDir`, `build.emptyOutDir: true` und `define: { ...versionDefine(edition), ...editionDefine(edition) }`. `vitest.config.ts` nutzt `versionDefine("personal")` und **kein** `editionDefine`. `src/vite-env.d.ts` bekommt `VITE_APP_COMMIT: string` und `VITE_EDITION?: string`. Bisherige Aufrufer von `appVersionDefine` umstellen.

- [ ] **Step 4: Tests und Build**

Run: `npx vitest run vite/edition.test.ts vite/appVersion.test.ts src/edition.test.ts`, dann `npm run build && ls dist/index.html dist/mein/index.html dist/import/index.html dist/mein/import/index.html`
Expected: PASS. Alle vier Dateien sind da, und der Build der öffentlichen Fassung meldet „precache 26 entries“.

- [ ] **Step 5: Gate und Commit** `feat: build a public and a personal edition`

---

### Task 2: Pfade, Manifeste und Service Worker je Fassung

**Files:**
- Modify: `vite/pwa.ts`, `vite/pwa.test.ts`, `vite/importPage.ts`, `vite/importPage.test.ts`, `vite.config.ts`, `import/index.html` (Manifest-Link entfernen), `src/import/ImportApp.tsx` (Lizenzlink)
- Delete: `public/import/manifest.webmanifest`

**Interfaces:**
- Consumes: `Edition`, `basePath`, `PERSONAL_BASE` aus Task 1.
- Produces:
  - `pwaOptions(edition: Edition, base: string): Partial<VitePWAOptions>` statt der Konstante. Manifest `id = base`, `start_url = base + "#/"`, `scope = base`, Name nach Global Constraints.
  - `navigateFallbackDenylist`: öffentlich `[/^\/import\//, /^\/mein\//]`, eigen `[/^\/mein\/import\//]`.
  - `cleanupOutdatedCaches`: öffentlich `false`, eigen `true`.
  - `vite/importPage.ts`: `importManifestPath(base: string): string` (`base + "import/manifest.webmanifest"`), `importManifest(base: string): object` (Inhalt wie bisher, `id`/`start_url`/`scope` = `base + "import/"`, Symbole mit `base` davor), `importPagePlugin(base: string): Plugin`. Das Plugin gibt das Manifest als Asset `import/manifest.webmanifest` aus. Auf der PC-Seite entfernt es den Manifest-Link der Handy-App (jetzt `base + "manifest.webmanifest"`) und setzt genau einen Link auf `importManifestPath(base)`.
  - Lizenzlink der PC-App: `import.meta.env.BASE_URL + LICENSES_TEXT_FILE`.

- [ ] **Step 1: Tests anpassen und ergänzen**

Die bestehenden Tests in `vite/pwa.test.ts` laufen für beide Fassungen (`describe.each`). Der Test, der `public/import/manifest.webmanifest` liest, zieht nach `vite/importPage.test.ts` um und prüft `importManifest`. Neu:

```ts
const pub = pwaOptions("public", "/");
const own = pwaOptions("personal", "/mein/");
const denied = (o: typeof pub) => (p: string) =>
  (o.workbox?.navigateFallbackDenylist ?? []).some((re) => re.test(p));

it("Manifest der eigenen Fassung liegt unter /mein/ und trägt ihren Namen", () => {
  expect(own.manifest).toMatchObject({ id: "/mein/", start_url: "/mein/#/", scope: "/mein/", name: "ImpfPass (eigene Fassung)", short_name: "ImpfPass" });
  expect(pub.manifest).toMatchObject({ id: "/", start_url: "/#/", scope: "/", name: "ImpfPass", short_name: "ImpfPass" });
});
it("der Service Worker an der Wurzel bedient weder /import/ noch /mein/", () => {
  for (const p of ["/import/", "/mein/", "/mein/index.html", "/mein/import/"]) expect(denied(pub)(p)).toBe(true);
  expect(denied(pub)("/")).toBe(false);
});
it("der Service Worker der eigenen Fassung lässt nur ihre PC-App aus", () => {
  expect(denied(own)("/mein/import/")).toBe(true);
  expect(denied(own)("/mein/")).toBe(false);
});
it("die öffentliche Fassung löscht den Precache der eigenen nicht", () => {
  // Workbox löscht mit cleanupOutdatedCaches jeden Precache, dessen Name den
  // eigenen Bereich enthält; https://impfpass.github.io/ steckt in .../mein/.
  expect(pub.workbox?.cleanupOutdatedCaches).toBe(false);
});

// vite/importPage.test.ts
it("das Manifest der PC-App folgt der Basis", () => {
  expect(importManifest("/mein/")).toMatchObject({ id: "/mein/import/", start_url: "/mein/import/", scope: "/mein/import/", name: "ImpfPass am PC" });
  expect(importManifest("/")).toMatchObject({ id: "/import/", scope: "/import/" });
  expect(JSON.stringify(importManifest("/mein/"))).toContain('"/mein/pwa-192x192.png"');
});
it("die PC-Seite verweist genau einmal auf ihr eigenes Manifest", () => { /* transform mit base "/mein/": ein rel="manifest", href "/mein/import/manifest.webmanifest"; die Handy-Seite bleibt unverändert */ });
```

- [ ] **Step 2: Rot sehen**

Run: `npx vitest run vite/pwa.test.ts vite/importPage.test.ts`
Expected: FAIL, `pwaOptions` ist keine Funktion, `importManifest` fehlt.

- [ ] **Step 3: Umsetzen** (Signaturen oben; `vite.config.ts` übergibt `edition` und `base`)

- [ ] **Step 4: Tests, Build, Ausgabe prüfen**

Run: `npx vitest run vite/pwa.test.ts vite/importPage.test.ts src/import/ImportApp.test.tsx && npm run build`
Dann prüfen, jeweils mit Treffer:
- `grep -o '"scope":"/mein/"' dist/mein/manifest.webmanifest`
- `grep -o '"/mein/import/"' dist/mein/import/manifest.webmanifest`
- `grep -o '"/import/"' dist/import/manifest.webmanifest`
- `grep -o 'href="/mein/favicon.ico"' dist/mein/index.html`
- `grep -o '/mein/sw.js' dist/mein/registerSW.js`
- `grep -c 'rel="manifest"' dist/mein/import/index.html` → `1`

Expected: alles da, der öffentliche Build meldet weiter „precache 26 entries“.

- [ ] **Step 5: Gate und Commit** `feat: paths, manifests and service worker per edition`

---

### Task 3: Getrennter Speicher, Versionszeile, Adresse der PC-App

**Files:**
- Create: `src/app/importAddress.ts`, `src/app/importAddress.test.ts`, `src/app/settings/version.ts`, `src/app/settings/version.test.ts`
- Modify: `src/core/storage/db.ts`, `src/core/storage/draftStore.ts` (+ ihre Tests und alle Nutzer von `DB_NAME`/`DRAFT_DB_NAME`), `src/texts.ts`, `src/app/setup/SetupScreen.tsx`, `src/app/transfer/TransferScreen.tsx`, `src/app/settings/InfoScreen.tsx`

**Interfaces:**
- Consumes: `currentEdition()` aus Task 1.
- Produces:
  - `dbNameFor(edition: Edition): string`, `dbName(): string` (= `dbNameFor(currentEdition())`) in `db.ts`.
  - `draftDbNameFor(edition: Edition): string`, `draftDbName(): string` in `draftStore.ts`.
  - Diese ersetzen `DB_NAME` und `DRAFT_DB_NAME`.
  - `versionLine(version: string, commit: string): string` in `src/app/settings/version.ts`, mit den Texten `T.info.version(v)` und neu `T.info.versionWithCommit(v, c)` → `` `Version ${v}, Stand ${c}` ``.
  - `importPageAddress(base: string): string` in `src/app/importAddress.ts` → `` `impfpass.github.io${base}import/` ``.
  - `T.setup.startImportHelp` und `T.transfer.intro` werden Funktionen `(address: string) => string`. Ihr Wortlaut bleibt, nur die Adresse kommt herein. Die Aufrufer übergeben `importPageAddress(import.meta.env.BASE_URL)`.

- [ ] **Step 1: Tests schreiben**

```ts
it("die öffentliche Fassung behält die bisherigen Datenbanken", () => {
  expect(dbNameFor("public")).toBe("impfpass");
  expect(draftDbNameFor("public")).toBe("impfpass-import");
});
it("die eigene Fassung hat eigene Datenbanken", () => {
  expect(dbNameFor("personal")).toBe("impfpass-personal");
  expect(draftDbNameFor("personal")).toBe("impfpass-import-personal");
});
it("Versionszeile mit und ohne Commit", () => {
  expect(versionLine("1.0.0", "957c2e3")).toBe("Version 1.0.0, Stand 957c2e3");
  expect(versionLine("1.0.0", "")).toBe("Version 1.0.0");
});
it("die Adresse der PC-App folgt der Basis", () => {
  expect(importPageAddress("/")).toBe("impfpass.github.io/import/");
  expect(importPageAddress("/mein/")).toBe("impfpass.github.io/mein/import/");
});
```

Die bestehenden Tests in `src/app/App.test.tsx:52` und `src/app/transfer/TransferScreen.test.tsx:122` bleiben unverändert. In Tests ist `BASE_URL` gleich `/`.

- [ ] **Step 2: Rot sehen**

Run: `npx vitest run src/core/storage src/app/importAddress.test.ts src/app/settings/version.test.ts`
Expected: FAIL, Funktionen fehlen.

- [ ] **Step 3: Umsetzen**

Die Info-Seite zeigt `versionLine(import.meta.env.VITE_APP_VERSION, import.meta.env.VITE_APP_COMMIT)`. Tests und Helfer, die eine Datenbank per Name löschen, nehmen `dbName()` und `draftDbName()`.

- [ ] **Step 4: Ganze Suite**

Run: `npm test`
Expected: PASS, auch `App.test.tsx` und `TransferScreen.test.tsx`.

- [ ] **Step 5: Gate und Commit** `feat: own storage, version line and PC app address per edition`

---

### Task 4: GTD hinter einer Grenze, öffentlich ein Stummel

**Files:**
- Create: `src/app/gtd/featureTypes.ts`, `src/app/gtd/feature.ts`, `src/app/gtd/feature.public.ts`, `src/app/gtd/GtdSettingsSection.tsx`, `src/app/settings/Section.tsx`, `src/app/publicEdition.test.tsx`
- Modify: `src/texts.ts`, `src/app/App.tsx`, `src/app/data/AppData.tsx`, `src/app/overview/OverviewScreen.tsx`, `src/app/entry/EntryForm.tsx`, `src/app/settings/SettingsScreen.tsx`, `src/app/settings/InfoScreen.tsx`, `src/app/gtd/GtdBanner.tsx`, `src/app/gtd/GtdScreen.tsx`, `src/core/gtd/reminders.ts`, `src/core/boundaries.test.ts`, `vite.config.ts`, betroffene Tests

**Interfaces:**
- Produces:
  - `featureTypes.ts`:
    ```ts
    export interface GtdFeature {
      Banner: ComponentType;                       // öffentlich: () => null
      Screen: ComponentType | null;                // öffentlich: null
      SettingsSection: ComponentType<{ ready: boolean; resetKey: number }> | null; // samt Überschrift; öffentlich: null
      privacyText: string;                         // öffentlich: T.info.privacy
      remindersFor: typeof import("@/core/gtd/reminders").remindersFor;   // öffentlich: () => []
      pendingChanges: typeof import("@/core/gtd/handover").pendingChanges; // öffentlich: () => ({ upserts: [], cancels: [] })
      applyHandover: typeof import("@/core/gtd/handover").applyHandover;   // öffentlich: wirft Error("handover unavailable")
    }
    ```
    Nur Typen aus `@/core/gtd`, keine Werte.
  - `feature.ts` exportiert `gtdFeature: GtdFeature` mit den echten Teilen, `feature.public.ts` den Stummel. Beide importieren keine anderen Werte als ihre Fassung braucht. Der Stummel enthält kein großgeschriebenes „GTD“.
  - Texte: Alle GTD-Texte ziehen aus `T` in einen eigenen Export `TG` in `src/texts.ts`: `TG.settings` (bisher `T.settings.gtd*`), `TG.gtd` (bisher `T.gtd`), `TG.privacy` (bisheriger Satz mit GTD). `T.info.privacy` bekommt den Satz ohne GTD aus den Global Constraints. Nur Module unter `src/app/gtd/`, `src/core/gtd/` und `feature.ts` nutzen `TG`.
  - `Section` zieht nach `src/app/settings/Section.tsx` (Export `Section`). `GtdSection` aus `SettingsScreen.tsx` wird `GtdSettingsSection({ ready, resetKey })` und rendert `<Section id="settings-gtd-title" title={TG.settings.title}>` und das Formular nur bei `ready`, mit `key={resetKey}`.
  - Nutzer: `App.tsx` rendert die Route `/gtd` nur, wenn `gtdFeature.Screen` gesetzt ist. `OverviewScreen` und `EntryForm` rendern `<gtdFeature.Banner />`. `SettingsScreen` rendert `gtdFeature.SettingsSection` an der bisherigen Stelle. `InfoScreen` zeigt `gtdFeature.privacyText`. `AppData` ruft `gtdFeature.remindersFor`, `.pendingChanges` und `.applyHandover`.
  - `vite.config.ts`: Im öffentlichen Build zeigt ein Alias `{ find: /^@\/app\/gtd\/feature$/, replacement: <abs>/src/app/gtd/feature.public.ts }` vor dem allgemeinen `@`-Alias auf den Stummel.

- [ ] **Step 1: Tests schreiben**

```ts
// src/app/publicEdition.test.tsx
vi.mock("@/app/gtd/feature", async () => await import("@/app/gtd/feature.public"));

it("die öffentliche Fassung zeigt nirgends GTD, auch mit gespeicherter Adresse", async () => {
  await seed({ person: testPerson(), settings: { ...DEFAULT_SETTINGS, gtdUrl: "https://gtd.example/impfpass" } });
  for (const hash of ["#/", "#/einstellungen", "#/einstellungen/info", "#/impfungen/neu"]) {
    window.location.hash = hash;
    await renderApp();                        // vorhandener Helfer oder render(<App />)
    expect(document.body.textContent).not.toMatch(/\bGTD\b/);
    cleanup();
  }
});
it("#/gtd zeigt in der öffentlichen Fassung die Übersicht", async () => { /* Überschrift der Übersicht sichtbar */ });
it("die Info-Seite nennt den Datenschutz-Satz ohne GTD", async () => {
  // wörtlich der Satz aus den Global Constraints
});

// src/core/boundaries.test.ts, neuer Fall
it("außerhalb der GTD-Grenze importiert die Handy-App GTD nur über @/app/gtd/feature", () => {
  // Erlaubt: Dateien unter src/app/gtd/ und src/core/gtd/, src/core/formats/gtd.ts und `import type`.
  // Sonst darf kein Wert-Import auf src/app/gtd/* (außer feature), src/core/gtd/* oder src/core/formats/gtd.ts zeigen.
});
```

Die bestehenden GTD-Tests (`src/app/gtd/*.test.tsx`, `SettingsScreen.test.tsx`, `InfoScreen.test.tsx` „Datenschutz nennt die Übergabe ans GTD“) laufen weiter gegen die echte Fassung. Ihre Texte kommen jetzt aus `TG`.

- [ ] **Step 2: Rot sehen**

Run: `npx vitest run src/app/publicEdition.test.tsx src/core/boundaries.test.ts`
Expected: FAIL, `feature.public` fehlt, die Grenze ist verletzt.

- [ ] **Step 3: Umsetzen** (Signaturen oben)

- [ ] **Step 4: Ganze Suite**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Gate und Commit** `feat: keep GTD behind one module, stub it in the public edition`

---

### Task 5: Build-Prüfung „kein GTD in der öffentlichen Fassung“

**Files:**
- Create: `vite/editionCheck.ts`, `vite/editionCheck.test.ts`
- Modify: `vite.config.ts`

**Interfaces:**
- Consumes: `Edition`.
- Produces:
  - `findGtdMentions(files: { fileName: string; content: string }[]): string[]` liefert die Dateinamen, deren Inhalt `/\bGTD\b/` trifft (groß, Wortgrenze).
  - `editionCheckPlugin(edition: Edition): Plugin`. Nur bei `"public"` aktiv: Am Ende von `generateBundle` (`enforce: "post"`) prüft es alle Chunks (`code`) und alle Assets mit Endung `.html`, `.js` oder `.webmanifest` (`source` als Text). Bei einem Treffer bricht es mit `this.error` ab und nennt die Dateien.

- [ ] **Step 1: Tests schreiben**

```ts
it("meldet sichtbares GTD", () => {
  expect(findGtdMentions([{ fileName: "a.js", content: 'x="Ins GTD übernehmen"' }])).toEqual(["a.js"]);
  expect(findGtdMentions([{ fileName: "b.js", content: '"IMPFPASS-GTD:1:"' }])).toEqual(["b.js"]);
});
it("lässt Bezeichner aus dem Datenschema durch", () => {
  expect(findGtdMentions([{ fileName: "c.js", content: "s.gtdUrl;db.gtdStates;GtdBanner" }])).toEqual([]);
});
it("die eigene Fassung wird nicht geprüft", () => {
  expect(editionCheckPlugin("personal").generateBundle).toBeUndefined();
});
```

- [ ] **Step 2: Rot sehen**

Run: `npx vitest run vite/editionCheck.test.ts`
Expected: FAIL, Modul fehlt.

- [ ] **Step 3: Umsetzen**, Plugin in `vite.config.ts` eintragen.

- [ ] **Step 4: Build und Gegenprobe**

Run: `npm run build`
Expected: PASS. `grep -l "GTD" dist/assets/*.js` findet nichts, `grep -l "GTD" dist/mein/assets/*.js` findet die GTD-Texte.
Gegenprobe ohne Commit: In `feature.public.ts` vorübergehend `privacyText: TG.privacy` setzen, `npm run build:public` muss mit einer Meldung über GTD abbrechen. Danach zurücksetzen und `git diff --stat` leer für diese Datei.

- [ ] **Step 5: Gate und Commit** `feat: fail the public build on any GTD text`

---

### Task 6: Workflows

**Files:**
- Modify: `.github/workflows/pages.yml`
- Create: `.github/workflows/release.yml`

**Interfaces:**
- Consumes: `npm run build`, `npm run build:public` (Task 1), Ausgabe `dist/` und `dist/mein/`.
- Produces: Artefakt `site/` mit der öffentlichen Fassung an der Wurzel und der eigenen unter `site/mein/`.

- [ ] **Step 1: `pages.yml` umbauen**

Auslöser bleiben `push` auf `main` und `workflow_dispatch`. Im Job `test`, nach Lint, Typen, Tests und `npm run build`:

```yaml
      - name: Neueste Release finden
        id: release
        env:
          GH_TOKEN: ${{ github.token }}
        run: echo "tag=$(gh release view --repo ${{ github.repository }} --json tagName --jq .tagName 2>/dev/null || true)" >> "$GITHUB_OUTPUT"
      - name: Öffentliche Fassung der Release holen
        if: steps.release.outputs.tag != ''
        uses: actions/checkout@v7
        with:
          ref: ${{ steps.release.outputs.tag }}
          path: release
      - name: Öffentliche Fassung der Release bauen
        if: steps.release.outputs.tag != ''
        working-directory: release
        run: npm ci && npm run build:public
      - name: Seite zusammensetzen
        run: |
          if [ -n "${{ steps.release.outputs.tag }}" ]; then src=release/dist; else src=dist; fi
          mkdir site
          cp -r "$src"/. site/
          rm -rf site/mein
          cp -r dist/mein site/mein
      - uses: actions/upload-pages-artifact@v5
        with:
          path: site
```

Der Checkout der Release kommt nach dem eigenen Build, damit Tailwind beim Build von `main` den Ordner `release/` nicht durchsucht.

- [ ] **Step 2: `release.yml` anlegen**

```yaml
name: Release veröffentlichen
on:
  release:
    types: [published]
permissions:
  actions: write
jobs:
  pages:
    runs-on: ubuntu-latest
    steps:
      - run: gh workflow run pages.yml --repo ${{ github.repository }} --ref main
        env:
          GH_TOKEN: ${{ github.token }}
```

- [ ] **Step 3: Prüfen**

Run: `npx prettier --check .github/workflows/*.yml && git diff .github/workflows`
Expected: formatiert. Beim Lesen prüfen: kein Schritt nutzt `release/` vor dem Checkout, `site/mein` stammt immer aus `dist/mein`. Echt geprüft werden die Workflows erst nach dem Push (Task 8).

- [ ] **Step 4: Gate und Commit** `feat: publish the public edition from the latest release`

---

### Task 7: Doku

**Files:**
- Modify: `README.md`, `CLAUDE.md`
- Create: `docs/dev-log/2026-12-05-releases.md`

- [ ] **Step 1: README**

Den GTD-Satz im zweiten Absatz streichen. Neuer Abschnitt „Releases“: Die öffentliche Fassung ändert sich nur durch eine Release mit Versionsnummer und Notizen auf Deutsch und Englisch. Eine zweite Fassung unter `/mein/` dient dem Autor zum Testen. „Entwicklung“ nennt `build:public` und `build:personal`.

- [ ] **Step 2: `CLAUDE.md`**

- Abschnitt „Veröffentlichen“: zwei Fassungen, Workflow-Ablauf, `release.yml`, Umgebung nur `main`.
- Neuer Abschnitt „Release machen“ mit den Schritten aus der Spec (Version per `npm version X.Y.Z --no-git-tag-version`, Commit `chore: release X.Y.Z`, Notizen DE/EN freigeben lassen, Push, `gh release create vX.Y.Z --title "ImpfPass X.Y.Z" --notes-file …`, Lauf abwarten, ausgelieferte Version prüfen) und der Regel „`main` bleibt releasefähig“.
- „Regeln aktualisieren“, Schritt 6 endet mit „Release machen“, Versionssprung an der zweiten Stelle.
- „Ordner“: `src/app/gtd/feature*.ts` und die Grenze, `src/edition.ts`, `vite/edition.ts`, `vite/editionCheck.ts`. Die PC-App hat kein Manifest mehr in `public/import/`, `vite/importPage.ts` erzeugt es.
- „Regeln“: Datenbanknamen je Fassung. `TG` für GTD-Texte. „Die Adresse nie ändern“ gilt für `/` und `/mein/`.

- [ ] **Step 3: Dev-Log** mit Anlass, Entscheidungen des Users, Aufbau und offenen Prüfungen auf dem iPhone.

- [ ] **Step 4: Gate und Commit** `docs: two editions and releases`

---

### Task 8: Übergang (mit dem User)

**Files:** `package.json`, `package-lock.json` (Version)

- [ ] **Step 1: Sicherung.** Den User bitten, in der heutigen App auf dem iPhone eine Sicherung zu speichern. Erst nach seiner Bestätigung weiter.
- [ ] **Step 2: Push** nach Ja des Users. `gh run watch` auf den Lauf von `pages.yml`. Erwartet: grün. Noch gibt es keine Release, deshalb kommt die Wurzel aus `main`, ohne GTD.
- [ ] **Step 3: Live prüfen.** `curl -s https://impfpass.github.io/ | grep -o 'assets/[^"]*\.js'`, dann prüfen, dass diese Datei kein „GTD“ enthält. `curl -s https://impfpass.github.io/mein/manifest.webmanifest` zeigt `"scope":"/mein/"`, und `https://impfpass.github.io/mein/import/` liefert die PC-App.
- [ ] **Step 4: Release 1.0.0 vorbereiten.** `npm version 1.0.0 --no-git-tag-version`, Gate, Commit `chore: release 1.0.0`. Notizen auf Deutsch und Englisch entwerfen (erste Release: was ImpfPass kann, ohne GTD) und dem User zeigen.
- [ ] **Step 5: Veröffentlichen** nach Freigabe: Push, `gh release create v1.0.0 --title "ImpfPass 1.0.0" --notes-file <scratchpad>/notes-1.0.0.md`. Den von `release.yml` gestarteten Lauf von `pages.yml` abwarten. Prüfen, dass `https://impfpass.github.io/` jetzt aus `v1.0.0` gebaut ist: Die Info-Seite zeigt „Version 1.0.0“ ohne „Stand“.
- [ ] **Step 6: Umzug** mit dem User nach den Schritten 3 bis 6 der Spec („Umzug des Users“). Danach bei den anderen Sitzungen „frei“ melden und den Gedächtniseintrag zu ImpfPass aktualisieren.
