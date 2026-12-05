# ImpfPass

Impfpass als Web-App für das Handy. Man trägt Impfungen ein, sieht sie nach Datum, Impfstoff oder Krankheit sortiert und sichert sie als Datei. Eine Übersicht zeigt, was nach den STIKO-Empfehlungen ansteht. Ältere Einträge kommen über eine PC-App aus dem Papierpass, Erinnerungen gehen an die GTD-App des Betreuers. Alles läuft im Browser, es gibt keinen Server.

- Design (verbindlich): `docs/superpowers/specs/2026-11-26-impfpass-design.md`
- Umsetzungspläne: `docs/superpowers/plans/`. Alle sind umgesetzt und live: Plan 1 bis 4 und die Zusatzpläne (Blutgruppe, weitere Impfungen, Lizenzen in der App, Lizenzen kurz erklärt). Plan 5, die Übernahmeseite der GTD-Übergabe, liegt im Repo `C:\Dev\GettingThingsDone` und ist ebenfalls live.
- Recherchen zu den STIKO-Regeln liegen in `docs/stiko/`, Testberichte und Wartungsnotizen in `docs/dev-log/`.

## Befehle

```sh
npm run dev           # Entwicklungsserver
npm run lint          # ESLint 10 mit --max-warnings=0
npm run typecheck     # tsc -b
npm test              # vitest run (jsdom, Zeitzone Europe/Berlin)
npm run build         # Build nach dist/
npm run preview       # Build lokal ansehen
npm run format        # Prettier
npm run icons         # App-Symbole aus public/icon.svg erzeugen (pwa-assets.config.ts)
npm run stiko:check   # STIKO-Wächter von Hand, braucht Netz, etwa 2 Minuten
npm run stiko:accept  # neuen Stand der RKI-Seiten übernehmen (siehe „Regeln aktualisieren“)
```

Vor jedem Commit müssen Lint, Typprüfung, Tests und Build grün sein.

## Ordner

- `src/core/`: reine, getestete Funktionen ohne Oberfläche (Datenmodell, Datumshilfen, Impfstoffliste, Speicher, Sicherungsformat). Kein React hier.
- `src/app/`: die Oberfläche. Sie liest und schreibt nur über den Kern.
- `src/import/`: die PC-App, eine zweite Seite (`import/index.html`, erreichbar unter `/import/`, eigenes Manifest in `public/import/`). Sie importiert nichts aus `src/app/`, die Handy-App nichts aus `src/import/`, das prüft `src/core/boundaries.test.ts`.
- `src/core/import/`: die Logik des PC-Imports ohne Oberfläche: Chatbot-Antwort lesen, Impfdaten aus dem Pass, Entwurf und Prüfungen, Dublettenregel, Zusammenführen. Das Übertragungsformat und die QR-Aufteilung liegen in `src/core/formats/` (`transfer.ts` und Nachbardateien).
- `src/app/transfer/`: die Handy-Seite „Impfungen übernehmen“ (Codes scannen, Datei oder Text einfügen, Vorschau, Übernahme).
- `src/core/gtd/`: Erinnerungen für die GTD-App aus der Auswertung (`reminders.ts`) und der Vergleich mit dem, was schon übergeben ist (`handover.ts`). Das Übergabeformat liegt in `src/core/formats/gtd.ts`.
- `src/app/gtd/`: die Handy-Seite „Ins GTD übernehmen“ und der Hinweis auf noch nicht übergebene Erinnerungen.
- `src/core/rules/`: das Regelwerk der STIKO-Empfehlungen (`rulebook.ts`), je Empfehlung eine Datei in `recommendations/` mit Fundstelle, die Auswertung in `evaluate.ts`.
- `src/app/data/AppData.tsx`: der gemeinsame Zustand der Handy-App (Personen, Impfungen, Einstellungen, Auswertung). Nur hier wird `RULEBOOK` importiert, die Seiten bekommen das Regelwerk über den Kontext.
- `src/components/QrCode.tsx`, `src/lib/saveFile.ts` und `src/lib/copyText.ts`: gemeinsame Bausteine von Handy- und PC-App.
- `src/components/ChoiceGroup.tsx` (Auswahl aus zwei bis vier Möglichkeiten als Tipp-Flächen) und `src/components/ErrorAlert.tsx` (Fehlermeldung als Alert): eigene Bausteine für beide Apps. Neue Auswahlgruppen und Fehlermeldungen nehmen diese statt `ToggleGroup` und `<p role="alert">` direkt.
- `src/texts.ts`: alle sichtbaren Texte, für Oberfläche und Kern (etwa Fehlermeldungen der Sicherung). Der Kern importiert nichts aus `src/app/`, `src/import/`, `src/components/`, `react` und `react-dom`, das prüft `src/core/boundaries.test.ts`.
- `src/components/ui/`: shadcn/ui-Bausteine (`npx shadcn@latest add <name>`). Nach dem Hinzufügen prüfen: Die CLI schreibt manchmal `import { cn } from "cn"` statt `"@/lib/utils"`, und die Standardhöhen (h-8, h-9) sind bei 18 px Grundschrift unter 44 px. Button und Input sind auf h-11 angepasst. `textarea.tsx` ist von Hand nach dem Muster von `input.tsx` geschrieben; mehrzeilige Felder nehmen `Textarea` statt `<textarea>`.
- `src/lib/`: kleine Hilfen für die Oberfläche (`cn` aus dem Paket `cn`, das clsx und tailwind-merge ersetzt).
- `src/test/`: Test-Setup (fake-indexeddb, cleanup).
- `scripts/stiko-watch/`: der STIKO-Wächter (siehe „Regeln aktualisieren“). Läuft mit `node --experimental-strip-types`, ist nicht mit Prettier formatiert.
- `docs/`: Design, Pläne, Entwicklungsnotizen (`docs/dev-log/`).

## Veröffentlichen

- Repo `impfpass/impfpass.github.io` (Organisation `impfpass`), Adresse `https://impfpass.github.io/`.
- Jeder Push auf `main` startet `.github/workflows/pages.yml` (Node 22): `npm ci`, Lint, Typprüfung, Tests, Build. Nur wenn alles grün ist, veröffentlicht der Job `deploy` auf GitHub Pages. Manuell startbar über „Run workflow“ (`workflow_dispatch`).
- In den Repo-Einstellungen steht Pages auf „GitHub Actions“ (`build_type=workflow`).
- Verlauf ansehen: `gh run list`, `gh run watch`.
- Die Adresse nie ändern: Der Browser-Speicher hängt an der Domain, unter einer neuen Adresse öffnet jede installierte App leer.

## Regeln

- Zur Laufzeit keine Anfragen an Dritte, keine externen Schriften, keine Analyse-Dienste. Alle Bibliotheken werden mitgeliefert.
- Alle Daten bleiben im Browser (IndexedDB). Sie verlassen das Gerät nur, wenn der Anwender es ausdrücklich auslöst.
- Oberfläche nur Deutsch. Jeder sichtbare Text steht in `src/texts.ts`.
- Handy-App an der Wurzel von `https://impfpass.github.io/`, Repo `impfpass/impfpass.github.io`, Lizenz MIT. Die Adresse darf sich nach der ersten echten Nutzung nicht mehr ändern, weil der Browser-Speicher an der Domain hängt.
- Voreinstellungen: Vorlauf 6 Monate, Saison-Tag `09-01`.
- Tailwind durchsucht `docs/` und die md-Dateien im Hauptordner nicht nach Klassennamen (`@source not` in `src/index.css`). Sonst landen Klassen, die nur in der Doku erwähnt sind, im ausgelieferten CSS.
- Gut lesbar auch für Ältere: Grundschrift 18 px (`html { font-size: 112.5% }`), Bedienflächen mindestens 44 × 44 px, helles und dunkles Design nach Systemeinstellung.
- zod läuft mit `jitless: true` (in `src/core/formats/schemas.ts`), sonst meldet die CSP einen eval-Verstoß.
- Mindestens iOS 16.4 (Build-Ziel von Vite 8, Radix nutzt `toSorted`). `vite/bootFallback.ts` setzt eine Startmeldung in `#root`, die React ersetzt; bleibt sie stehen, erscheint nach 10 s der Hinweis auf den zu alten Browser.
- Service Worker mit `skipWaiting` und `clientsClaim` (`vite/pwa.ts`), damit neue Versionen ohne Schließen aller Fenster ankommen.
- Keine nativen Dialoge (`confirm`, `alert`, `prompt`). Bestätigungen laufen über shadcn `AlertDialog`.
- Katalog-IDs nie umbenennen oder neu vergeben (Impfstoffe in `src/core/catalog/products.ts`, Krankheiten in `src/core/catalog/diseases.ts`). Sie stehen in gespeicherten Impfungen, in Sicherungen und in Übertragungen vom PC. Ein Impfstoff, der nicht mehr im Handel ist, bekommt `historic: true`; ein neuer Name kommt als Alias dazu. Dasselbe gilt für die Empfehlungs-IDs (`RecommendationId`): Sie stehen in Entscheidungen, Regel-Ständen und Sicherungen.
- Übertragungsformat (`src/core/formats/transfer.ts`): Teilzeilen `IP:<Version>:<n>/<gesamt>:<Id>:<Base45>:<CRC>`. Die Bedeutung von Version 1 ändert sich nie. Neue oder geänderte Felder brauchen Version 2; die Handy-App antwortet auf unbekannte Versionen mit „tooNew“.
- GTD-Übergabeformat (`src/core/formats/gtd.ts`): Die Bedeutung von Version 1 ändert sich nie. Die Bildung der `ref` in `src/core/gtd/reminders.ts` bleibt, wie sie ist, sonst entstehen im GTD doppelte Aktionen. Geänderte Texte sind erlaubt, sie führen nur zu einem erneuten `upsert`. Erinnerungen berechnet und übergibt nur die Handy-App.
- `T.pc.prompt` (die Anweisung an den Chatbot) und `parseChatbotAnswer` werden immer zusammen geändert. Der Test in `src/core/import/chatbot.test.ts` prüft, dass das JSON-Beispiel im Prompt gelesen werden kann.
- Der Entwurf der PC-App liegt in einer eigenen IndexedDB-Datenbank `impfpass-import`. Die PC-App berührt die Datenbank `impfpass` der Handy-App nicht.
- Kalenderdaten sind Strings `YYYY-MM-DD`. Mit `Date` wird nur in `todayISO` gerechnet, denn `new Date().toISOString()` liefert UTC und damit nachts in Deutschland den Vortag.
- Bezeichner im Code englisch, Texte der Oberfläche deutsch.
- CI mit Node 22. Die Tests laufen vor jedem Deploy, bei Fehlern wird nicht veröffentlicht.
- `overrides.glob` in `package.json`: workbox-build (über vite-plugin-pwa) verlangt glob 11, das veraltet ist und Sicherheitslücken hat. Der Override hebt es auf glob 14. Entfernen, sobald workbox-build selbst eine neuere Fassung verlangt; danach `npm run build` und prüfen, dass der Service Worker dieselben 26 Dateien vorab lädt.
- Arbeitsweise TDD: erst der fehlschlagende Test, dann der Code.
- Commit-Nachrichten im Stil `feat: …`, `fix: …`, `chore: …`, ohne `Co-Authored-By`-Zeile. Das hat der User am 2026-12-05 entschieden, weil GitHub Claude sonst als Contributor des Repos führt.

## Regeln aktualisieren

Der Workflow `.github/workflows/stiko-watch.yml` prüft monatlich vier RKI-Seiten (Empfehlungen, Begründungen, Mitteilungen, Jahresarchiv des Epidemiologischen Bulletins) gegen `scripts/stiko-watch/state.json` und legt bei einer Änderung ein Issue „STIKO-Seiten geändert (…)“ an. Im Januar prüft er zusätzlich das Archiv des Vorjahres, damit Beiträge aus dem Dezember nicht entgehen. Er committet nichts. Bricht ein Abruf ab oder antwortet die Seite mit einem Status ab 500, versucht er es nach 30 s ein zweites Mal; scheitert auch das, nennt das Protokoll des Laufs die Ursache (etwa Namensauflösung oder Zeitüberschreitung), und der Lauf endet rot. Hat GitHub den Workflow nach 60 Tagen ohne Aktivität im Repo abgeschaltet, unter Actions, „STIKO-Wächter“, wieder einschalten. Ablauf:

1. Das Issue lesen und die genannten Stellen im Epidemiologischen Bulletin nachlesen.
2. Fällt eine Regel weg, ändert sie sich oder kommt eine dazu: erst die Tests in `src/core/rules/recommendations/*.test.ts` für den neuen Stand schreiben, mit Fundstelle im Testnamen, und rot sehen.
3. Regel und `source` anpassen. Empfehlungs-IDs nie umbenennen; eine weggefallene Empfehlung wird aus `RULEBOOK.rules` entfernt, ihr Name bleibt in `T.rec.names`.
4. In `src/core/rules/rulebook.ts` `version` hochzählen (Datum des Updates und laufende Nummer, etwa `2027-02-03.1`) und einen Eintrag in `changes` anlegen (`ids`, `validSince` = Veröffentlichung im Epid. Bull., `text` für den Hinweis, ein Satz, der nach „Neu:“, „Geändert:“ oder „Entfällt:“ steht). Bei einer neuen Gesamtausgabe der STIKO-Empfehlungen außerdem einen neuen Quellen-Helfer wie `src/core/rules/recommendations/eb4.ts` anlegen, die Seitenzahlen aller Regeln an der neuen Ausgabe prüfen und auf den neuen Helfer umstellen, `edition` und `sources` im Regelwerk anpassen.
5. `npm run stiko:accept`, damit der Wächter den neuen Stand kennt (braucht Netz, dauert wegen der 30 s Pause je Abruf etwa 2 Minuten, im Januar etwas länger).
6. Lint, Typprüfung, Tests, Build; Commit `feat(rules): …`; Push startet den Deploy; das Issue mit Verweis auf den Commit schließen.

Ändert sich nur das Layout der RKI-Seite oder etwas ohne Bezug zu den Regeln: nur Schritt 5 und 6.
