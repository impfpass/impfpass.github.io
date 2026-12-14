# ImpfPass

Impfpass als Web-App für das Handy. Man trägt Impfungen ein, sieht sie nach Datum, Impfstoff oder Krankheit sortiert und sichert sie als Datei. Eine Übersicht zeigt, was nach den STIKO-Empfehlungen ansteht. Ältere Einträge kommen über eine PC-App aus dem Papierpass. Erinnerungen gehen als Kalenderdatei (.ics) in den Kalender des Handys oder, nur in der eigenen Fassung, an die GTD-App des Betreuers. Alles läuft im Browser, es gibt keinen Server.

Das Repo baut zwei Fassungen: die öffentliche ohne GTD unter `/`, die sich nur durch eine Release ändert, und die eigene des Users mit GTD unter `/mein/`, gebaut aus jedem Push (siehe „Veröffentlichen“ und „Release machen“).

- Design (verbindlich): `docs/superpowers/specs/2026-11-26-impfpass-design.md`
- Umsetzungspläne: `docs/superpowers/plans/`. Alle sind umgesetzt und live: Plan 1 bis 4 und die Zusatzpläne (Blutgruppe, weitere Impfungen, Lizenzen in der App, Lizenzen kurz erklärt). Plan 5, die Übernahmeseite der GTD-Übergabe, liegt im Repo `C:\Dev\GettingThingsDone` und ist ebenfalls live.
- Zwei Fassungen und Releases: `docs/superpowers/specs/2026-12-05-releases-ohne-gtd-design.md`, Plan `docs/superpowers/plans/2026-12-05-releases-ohne-gtd.md`.
- First Tour und Wiki: `docs/superpowers/specs/2026-12-06-first-tour-und-wiki-design.md`, Plan `docs/superpowers/plans/2026-12-06-first-tour-und-wiki.md`.
- Familienprofile (mehrere Erwachsene auf einem Handy): `docs/superpowers/specs/2026-12-07-familienprofile-design.md`, Plan `docs/superpowers/plans/2026-12-07-familienprofile.md`.
- Recherchen zu den STIKO-Regeln liegen in `docs/stiko/`, Testberichte und Wartungsnotizen in `docs/dev-log/`.

## Befehle

```sh
npm run dev             # Entwicklungsserver
npm run lint            # ESLint 10 mit --max-warnings=0
npm run typecheck       # tsc -b
npm test                # vitest run (jsdom, Zeitzone Europe/Berlin)
npm run build           # beide Fassungen: öffentliche nach dist/, eigene nach dist/mein/
npm run build:public    # nur die öffentliche Fassung (--mode public)
npm run build:personal  # nur die eigene Fassung (--mode personal)
npm run preview         # Build lokal ansehen
npm run format          # Prettier
npm run icons           # App-Symbole aus public/icon.svg erzeugen (pwa-assets.config.ts)
npm run stiko:check     # STIKO-Wächter von Hand, braucht Netz, etwa 2 Minuten
npm run stiko:accept    # neuen Stand der RKI-Seiten übernehmen (siehe „Regeln aktualisieren“)
```

Vor jedem Commit müssen Lint, Typprüfung, Tests und Build grün sein.

## Ordner

- `src/core/`: reine, getestete Funktionen ohne Oberfläche (Datenmodell, Datumshilfen, Impfstoffliste, Speicher, Sicherungsformat). Kein React hier.
- `src/app/`: die Oberfläche. Sie liest und schreibt nur über den Kern.
- `src/import/`: die PC-App, eine zweite Seite (`import/index.html`, erreichbar unter `/import/`, in der eigenen Fassung unter `/mein/import/`). Ihr Manifest erzeugt `vite/importPage.ts` beim Build, in `public/import/` liegt keins mehr. Sie importiert nichts aus `src/app/`, die Handy-App nichts aus `src/import/`, das prüft `src/core/boundaries.test.ts`.
- `src/core/import/`: die Logik des PC-Imports ohne Oberfläche: Chatbot-Antwort lesen, Impfdaten aus dem Pass, Entwurf und Prüfungen, Dublettenregel, Zusammenführen. Das Übertragungsformat und die QR-Aufteilung liegen in `src/core/formats/` (`transfer.ts` und Nachbardateien).
- `src/app/transfer/`: die Handy-Seite „Impfungen übernehmen“ (Codes scannen, Datei oder Text einfügen, Vorschau, Übernahme).
- `src/core/profiles/`: Familienprofile ohne Oberfläche: welches Profil angezeigt wird (`active.ts`) und das Zusammenführen einer Profil-Datei oder Sicherung mit den vorhandenen Daten (`merge.ts`). Das Format der Profil-Datei liegt in `src/core/formats/`.
- `src/app/profiles/`: der Wechsel über den Namen oben („Wessen Impfpass?“), „Profil hinzufügen“, „Profile weitergeben“, „Profile übernehmen“ und der Abschnitt Profile der Einstellungen (`ProfilesSection.tsx`).
- `src/core/reminders/`: Erinnerungen aus der Auswertung, für beide Ziele (`reminders.ts`; die Texte bekommt die Funktion übergeben), und die Regel, wohin Erinnerungen gehen (`target.ts`: gespeichertes `Settings.reminderTarget`, sonst „GTD“ bei eingetragener Adresse, sonst nichts gewählt; „GTD“ zählt in der öffentlichen Fassung als nicht gewählt).
- `src/core/calendar/`: Kalendertermine aus den Erinnerungen, der Vergleich mit dem, was schon im Kalender steht (`events.ts`), und die Kalenderdatei (`ics.ts`).
- `src/app/calendar/`: die Handy-Seite „In den Kalender übernehmen“ (`#/kalender`, in beiden Fassungen), der Hinweis auf Änderungen für den Kalender und `ReminderBanner`, der in Übersicht und Formular den Hinweis zum gewählten Ziel zeigt. Die Wahl des Ziels steht in `src/app/settings/RemindersSection.tsx`.
- `src/core/gtd/`: Erinnerungen für die GTD-App (`reminders.ts`, reicht die GTD-Texte an `src/core/reminders/reminders.ts` weiter) und der Vergleich mit dem, was schon übergeben ist (`handover.ts`). Das Übergabeformat liegt in `src/core/formats/gtd.ts`.
- `src/app/gtd/`: die Handy-Seite „Ins GTD übernehmen“, der Hinweis auf noch nicht übergebene Erinnerungen und das Adressformular im Abschnitt „Erinnerungen“ der Einstellungen. Alles außerhalb von `src/app/gtd/` bindet GTD nur über den Bezeichner `@/app/gtd/feature` ein (`feature.ts`, Typen in `featureTypes.ts`), auch `AppData.tsx`. Im öffentlichen Build ersetzt ein Alias genau diesen Bezeichner durch den Stummel `feature.public.ts`; ein relativer Import wie `../gtd/feature` würde den Alias umgehen. Das prüft `src/core/boundaries.test.ts`, und `vite/editionCheck.ts` bricht den öffentlichen Build ab, sobald darin „GTD“, ein Datenbankname oder die Versionszeile der eigenen Fassung steht.
- Welche Fassung läuft, sagt `import.meta.env.VITE_EDITION`: `"public"` für die öffentliche, alles andere oder keine Angabe für die eigene. Code, der danach verzweigt, prüft den Wert direkt (`import.meta.env.VITE_EDITION === "public"`), ohne Hilfsfunktion dazwischen. Nur dann erkennt der öffentliche Build den Zweig der eigenen Fassung als tot und lässt ihn weg (so in `src/core/storage/db.ts`, `draftStore.ts` und `src/app/settings/version.ts`). `vite/edition.ts`: Fassung aus dem Vite-Modus, Basis, Ausgabeverzeichnis und der Alias auf den Stummel.
- `src/core/rules/`: das Regelwerk der STIKO-Empfehlungen (`rulebook.ts`), je Empfehlung eine Datei in `recommendations/` mit Fundstelle, die Auswertung in `evaluate.ts`.
- `src/app/data/AppData.tsx`: der gemeinsame Zustand der Handy-App (Personen, Impfungen, Einstellungen, Auswertung). Nur hier wird `RULEBOOK` importiert, die Seiten bekommen das Regelwerk über den Kontext.
- `src/components/QrCode.tsx`, `src/lib/saveFile.ts` und `src/lib/copyText.ts`: gemeinsame Bausteine von Handy- und PC-App.
- `src/components/ChoiceGroup.tsx` (Auswahl aus zwei bis vier Möglichkeiten als Tipp-Flächen) und `src/components/ErrorAlert.tsx` (Fehlermeldung als Alert): eigene Bausteine für beide Apps. Neue Auswahlgruppen und Fehlermeldungen nehmen diese statt `ToggleGroup` und `<p role="alert">` direkt.
- `src/components/Tour.tsx`: die Tour aus Karten für beide Apps. Die Handy-App bindet sie über `src/app/tour/PhoneTour.tsx` ein (`StartTour` einmal pro Laden der Seite, `PhoneTour` auch unter Einstellungen, Info), die PC-App über `src/import/PcTour.tsx` mit dem Speicher in `src/import/tourSetting.ts`.
- `src/texts.ts`: alle sichtbaren Texte, für Oberfläche und Kern (etwa Fehlermeldungen der Sicherung). Der Kern importiert nichts aus `src/app/`, `src/import/`, `src/components/`, `react` und `react-dom`, das prüft `src/core/boundaries.test.ts`.
- `src/components/ui/`: shadcn/ui-Bausteine (`npx shadcn@latest add <name>`). Nach dem Hinzufügen prüfen: Die CLI schreibt manchmal `import { cn } from "cn"` statt `"@/lib/utils"`, und die Standardhöhen (h-8, h-9) sind bei 18 px Grundschrift unter 44 px. Button und Input sind auf h-11 angepasst. `textarea.tsx` ist von Hand nach dem Muster von `input.tsx` geschrieben; mehrzeilige Felder nehmen `Textarea` statt `<textarea>`.
- `src/lib/`: kleine Hilfen für die Oberfläche (`cn` aus dem Paket `cn`, das clsx und tailwind-merge ersetzt).
- `src/test/`: Test-Setup (fake-indexeddb, cleanup).
- `scripts/stiko-watch/`: der STIKO-Wächter (siehe „Regeln aktualisieren“). Läuft mit `node --experimental-strip-types`, ist nicht mit Prettier formatiert.
- `scripts/wiki/`: Prüfung der Wiki-Quelle, läuft als Test im Gate (jede deutsche Seite hat ihr englisches Gegenstück in `WIKI_PAIRS`, Links und Bilder zeigen auf vorhandene Dateien, kein GTD, kein `/mein/`).
- `docs/`: Design, Pläne, Entwicklungsnotizen (`docs/dev-log/`) und die Quelle des Wikis (`docs/wiki/`, siehe „Veröffentlichen“). Das Wiki auf GitHub nicht von Hand bearbeiten, der nächste Lauf überschreibt es. Bilder dort nur mit Testdaten.

## Veröffentlichen

- Repo `impfpass/impfpass.github.io` (Organisation `impfpass`), Adresse `https://impfpass.github.io/`.
- Zwei Fassungen aus einem Code, gewählt über den Vite-Modus: `npm run build:public` (öffentlich ohne GTD, Basis `/`, Ausgabe `dist/`) und `npm run build:personal` (eigene Fassung mit GTD, Basis `/mein/`, Ausgabe `dist/mein/`, Manifest-Name „ImpfPass (eigene Fassung)“). `npm run build` baut beide, die öffentliche zuerst, weil sie `dist/` leert. Ohne Modus, also im Dev-Server und in Vitest, gilt die eigene Fassung. Tests der öffentlichen Fassung ersetzen `@/app/gtd/feature` per `vi.mock` durch den Stummel (`src/app/publicEdition.test.tsx`).
- Jeder Push auf `main` startet `.github/workflows/pages.yml` (Node 22): `npm ci`, Lint, Typprüfung, Tests, `npm run build`. Danach sucht er die neueste Release, checkt ihren Tag nach `release/` aus und baut dort mit eigenem `npm ci` die öffentliche Fassung. In `site/` kommt an die Wurzel die öffentliche Fassung der Release, unter `mein/` die eigene aus `main`. Findet er keine Release oder meldet `gh` einen Fehler, bricht der Lauf ab, und die Seite bleibt, wie sie ist. Nur wenn alles grün ist, veröffentlicht der Job `deploy` auf GitHub Pages. Manuell startbar über „Run workflow“ (`workflow_dispatch`).
- Der Workflow kommt immer von `main`, baut die öffentliche Fassung aber aus einem älteren Tag. `npm run build:public` mit Ausgabe `dist/` deshalb nur mit Rücksicht auf ältere Tags ändern. Baut der Tag der neuesten Release nicht mehr (etwa weil eine Abhängigkeit aus npm verschwunden ist), scheitert jeder Lauf, und auch `/mein/` bekommt keinen neuen Stand. Dann den Build auf `main` reparieren und eine neue Release machen.
- `.github/workflows/release.yml`: Eine veröffentlichte Release startet `pages.yml` per `workflow_dispatch` auf `main` (braucht `actions: write`). Die Umgebung `github-pages` erlaubt nur `main`, ihre Einstellungen werden nicht geändert.
- Job `wiki` in `pages.yml`: läuft nach `deploy`, holt `docs/wiki/` aus dem Tag der neuesten Release und ersetzt damit den Inhalt des Wikis (`impfpass.github.io.wiki.git`, Zweig `master`). Commit als `github-actions[bot]` nur bei Änderungen; das Recht `contents: write` hat nur dieser Job. Fehlt `docs/wiki/` im Tag, überspringt er. Lehnt GitHub das Token ab, legt der User einen Zugangsschlüssel mit Schreibrecht für das Wiki als Secret `WIKI_TOKEN` an (Claude legt keinen an und trägt keinen ein) und startet den Lauf neu; der Job nimmt das Secret, sobald es da ist. Korrekturen am Wiki gehen mit der nächsten Release hinaus, bei Eile mit einer Patch-Release.
- In den Repo-Einstellungen steht Pages auf „GitHub Actions“ (`build_type=workflow`).
- Verlauf ansehen: `gh run list`, `gh run watch`.
- Die Adressen nie ändern, weder `/` noch `/mein/`: Der Browser-Speicher hängt an der Domain, unter einer neuen Adresse öffnet jede installierte App leer.

## Release machen

Der User startet eine Release mit „Release machen“. Regel: `main` bleibt releasefähig. Halbfertiges kommt nicht auf `main`, sonst kann keine Release, auch keine dringende Regeländerung, hinaus, bevor es fertig ist.

1. Vorher die Abschnitte „Offen“ der Entwicklungsnotizen in `docs/dev-log/` durchgehen, auch die Kleinigkeiten aus Prüfungen. Eine Release gibt es erst, wenn dort nichts mehr steht außer der Release selbst, oder wenn der User einen Punkt ausdrücklich zurückgestellt hat; ein solcher Punkt wandert in einen Abschnitt „Zurückgestellt“ derselben Notiz (Entscheidung des Users vom 2026-12-09: „Ein Release sollte erst erstellt werden, wenn alles sauber ist“). Offene Punkte nennt Claude dem User vor der Release und schlägt vor, sie zuerst zu erledigen.
2. Version bestimmen: neue Funktionen und geänderte Regeln erhöhen die zweite Stelle, reine Fehlerbehebungen die dritte. `npm version X.Y.Z --no-git-tag-version` (ändert `package.json` und `package-lock.json`), Gate, Commit `chore: release X.Y.Z`.
3. Notizen aus den `feat:`- und `fix:`-Commits seit der letzten Release schreiben (`git log vA.B.C..HEAD --oneline`), in Alltagssprache. Erst ein Abschnitt „Deutsch“, darunter „English“ mit demselben Inhalt. Was nur GTD betrifft, fehlt, denn die öffentliche Fassung hat kein GTD. Die Notizen kommen in eine Datei außerhalb des Repos, ein `CHANGELOG.md` gibt es nicht.
4. Dem User beide Fassungen der Notizen zeigen. Haben sich Texte der Tour oder des Wikis geändert, ihm auch diese vorlegen. Erst nach seiner Freigabe weiter.
5. `git push`, dann `git tag vX.Y.Z`, `git push origin vX.Y.Z` und `gh release create vX.Y.Z --verify-tag --title "ImpfPass X.Y.Z" --notes-file <datei>`.
6. Die Release startet über `release.yml` einen Lauf von `pages.yml` auf `main`. Ihn mit `gh run list --workflow pages.yml` und `gh run watch` abwarten. Danach prüfen, dass die Info-Seite unter `/` „Version X.Y.Z“ zeigt und die unter `/mein/` „Version X.Y.Z, Stand <Commit>“. Außerdem prüfen, dass der Job `wiki` grün ist und das Wiki unter `https://github.com/impfpass/impfpass.github.io/wiki` den neuen Stand zeigt, mit Bildern und funktionierenden Links zwischen den Seiten.

## Regeln

- Zur Laufzeit keine Anfragen an Dritte, keine externen Schriften, keine Analyse-Dienste. Alle Bibliotheken werden mitgeliefert.
- Alle Daten bleiben im Browser (IndexedDB). Sie verlassen das Gerät nur, wenn der Anwender es ausdrücklich auslöst.
- Oberfläche nur Deutsch. Jeder sichtbare Text steht in `src/texts.ts`.
- Handy-App an der Wurzel von `https://impfpass.github.io/`, die eigene Fassung unter `/mein/`, Repo `impfpass/impfpass.github.io`, Lizenz MIT. Beide Adressen dürfen sich nicht mehr ändern, weil der Browser-Speicher an der Domain hängt.
- Voreinstellungen: Vorlauf 6 Monate, Saison-Tag `09-01`.
- Tailwind durchsucht `docs/` und die md-Dateien im Hauptordner nicht nach Klassennamen (`@source not` in `src/index.css`). Sonst landen Klassen, die nur in der Doku erwähnt sind, im ausgelieferten CSS.
- Gut lesbar auch für Ältere: Grundschrift 18 px (`html { font-size: 112.5% }`), Bedienflächen mindestens 44 × 44 px, helles und dunkles Design nach Systemeinstellung.
- zod läuft mit `jitless: true` (in `src/core/formats/schemas.ts`), sonst meldet die CSP einen eval-Verstoß.
- Mindestens iOS 16.4 (Build-Ziel von Vite 8, Radix nutzt `toSorted`). `vite/bootFallback.ts` setzt eine Startmeldung in `#root`, die React ersetzt; bleibt sie stehen, erscheint nach 10 s der Hinweis auf den zu alten Browser.
- Service Worker mit `skipWaiting` und `clientsClaim` (`vite/pwa.ts`), damit neue Versionen ohne Schließen aller Fenster ankommen. Der Service Worker an der Wurzel lässt `/import/` und `/mein/` ans Netz (`navigateFallbackDenylist`) und läuft mit `cleanupOutdatedCaches: false`: Workbox löscht sonst alle Precache-Caches, deren Name den eigenen Bereich enthält, und `https://impfpass.github.io/` steckt auch im Namen des Caches unter `/mein/`.
- Tour: `Settings.tourDismissed` kommt mit in die Sicherung und beim Wiederherstellen aus ihr; fehlt das Feld (Sicherungen vor 1.1.0), bleibt der Wert des Geräts. `installHintDismissed` bleibt dagegen immer beim Gerät. Die PC-App merkt sich das Abschalten in `localStorage` unter `impfpass-import-tour-dismissed`. Tests von `App` und `ImportApp` rendern mit `tourOnStart={false}`, außer sie prüfen die Tour.
- Keine nativen Dialoge (`confirm`, `alert`, `prompt`). Bestätigungen laufen über shadcn `AlertDialog`.
- Katalog-IDs nie umbenennen oder neu vergeben (Impfstoffe in `src/core/catalog/products.ts`, Krankheiten in `src/core/catalog/diseases.ts`). Sie stehen in gespeicherten Impfungen, in Sicherungen und in Übertragungen vom PC. Ein Impfstoff, der nicht mehr im Handel ist, bekommt `historic: true`; ein neuer Name kommt als Alias dazu. Dasselbe gilt für die Empfehlungs-IDs (`RecommendationId`): Sie stehen in Entscheidungen, Regel-Ständen und Sicherungen.
- Übertragungsformat (`src/core/formats/transfer.ts`): Teilzeilen `IP:<Version>:<n>/<gesamt>:<Id>:<Base45>:<CRC>`. Die Bedeutung von Version 1 ändert sich nie. Neue oder geänderte Felder brauchen Version 2; die Handy-App antwortet auf unbekannte Versionen mit „tooNew“.
- GTD-Übergabeformat (`src/core/formats/gtd.ts`): Die Bedeutung von Version 1 ändert sich nie. Die Bildung der `ref` in `src/core/reminders/reminders.ts` bleibt, wie sie ist, sonst entstehen im GTD doppelte Aktionen und im Kalender doppelte Termine. Geänderte Texte sind erlaubt, sie führen nur zu einem erneuten `upsert`. Erinnerungen berechnet und übergibt nur die Handy-App; `src/import/` nutzt weder `src/core/reminders/` noch `src/core/calendar/`, das prüft `src/core/boundaries.test.ts`.
- Kalendertermine: Die `UID` entsteht aus `ref` und Erinnerungstag (`calendarUid` in `src/core/calendar/events.ts`) und ändert sich nie, sonst gelten alle Termine im Kalender als weggefallen. Der iPhone-Kalender ändert einen Termin mit bekannter `UID` nicht (Test vom 13.12.2026); eine Erinnerung mit neuem Tag ist deshalb ein neuer Termin, den alten nennt die App zum Löschen. Ein geänderter Titel oder Text ändert die `UID` nicht. Die Datei geht als Download hinaus (`saveFile` mit `preferShare: false`), nur so öffnet das iPhone die Vorschau des Kalenders.
- Erinnerungen rechnet `AppData.tsx` nur für das gewählte Ziel; das Gedächtnis des anderen Ziels ruht und wird nicht gegen eine leere Liste verglichen. Bei „Aus“ wertet die App nur das angezeigte Profil aus. Die Kalender-Stände (`calendarStates`) kommen wie die GTD-Stände nicht in die Sicherung und bleiben beim Wiederherstellen stehen. `Settings.reminderTarget` kommt in die Sicherung; fehlt es dort, bleibt der Wert des Geräts.
- Texte der Erinnerungen: Was beide Ziele gleich sagen, steht einmal in `REMINDER_ITEMS` und `REMINDER_QUESTIONS` in `src/texts.ts`. `TG.gtd.items` und `T.calendar.reminders.items` ergänzen nur Quelle und Checkliste. Die GTD-Texte bleiben Zeichen für Zeichen, wie sie sind.
- `T.pc.prompt` (die Anweisung an den Chatbot) und `parseChatbotAnswer` werden immer zusammen geändert. Der Test in `src/core/import/chatbot.test.ts` prüft, dass das JSON-Beispiel im Prompt gelesen werden kann.
- IndexedDB-Datenbanken: öffentliche Fassung `impfpass` (Handy-App) und `impfpass-import` (Entwurf der PC-App), eigene Fassung `impfpass-personal` und `impfpass-import-personal` (`dbNameFor` in `src/core/storage/db.ts`, `draftDbNameFor` in `src/core/storage/draftStore.ts`). Die Datenbank der Handy-App hat Version 2 (seit 1.3 mit dem Speicher `calendarStates`); ein neuer Speicher braucht eine neue Version und einen eigenen Block im `upgrade`. Die Namen der öffentlichen Fassung nie ändern, sonst öffnet die App für alle bisherigen Nutzer leer. Die PC-App berührt die Datenbank der Handy-App nicht.
- Texte der GTD-Übergabe stehen im eigenen Export `TG` in `src/texts.ts`, nicht in `T`. Nur `src/app/gtd/` und `src/core/gtd/` lesen `TG`, das prüft `src/core/boundaries.test.ts`. So fehlen sie im öffentlichen Bundle. Ein neuer Text mit „GTD“ in `T` lässt den öffentlichen Build scheitern. Texte, die nur die eigene Fassung zeigt (die Versionszeile mit Commit), stehen im Export `TP` und werden nur in einem Zweig gelesen, der direkt am festen Wert aus Vite hängt.
- Familienprofile: `Settings.activePersonId` (das angezeigte Profil) gehört in die Sicherung, nicht in die Profil-Datei; die Profil-Datei enthält keine Einstellungen. `Person.updatedAt` wird bei jedem Speichern eines Profils gesetzt, das Zusammenführen vergleicht danach. Die Bedeutung von Version 1 der Profil-Datei ändert sich nie; neue oder geänderte Felder brauchen Version 2. Der GTD-Stand einer Person bleibt beim Wiederherstellen und beim Löschen ihres Profils erhalten, bis die Rückzüge ihrer Erinnerungen übergeben sind.
- Kalenderdaten sind Strings `YYYY-MM-DD`. Mit `Date` wird nur in `todayISO` gerechnet, denn `new Date().toISOString()` liefert UTC und damit nachts in Deutschland den Vortag.
- Bezeichner im Code englisch, Texte der Oberfläche deutsch.
- CI mit Node 22. Die Tests laufen vor jedem Deploy, bei Fehlern wird nicht veröffentlicht.
- `overrides.glob` in `package.json`: workbox-build (über vite-plugin-pwa) verlangt glob 11, das veraltet ist und Sicherheitslücken hat. Der Override hebt es auf glob 14. Entfernen, sobald workbox-build selbst eine neuere Fassung verlangt; danach `npm run build` und prüfen, dass der Service Worker dieselben 26 Dateien vorab lädt.
- Arbeitsweise TDD: erst der fehlschlagende Test, dann der Code.
- Commit-Nachrichten im Stil `feat: …`, `fix: …`, `chore: …`, ohne `Co-Authored-By`-Zeile. Das hat der User am 2026-12-05 entschieden, weil GitHub Claude sonst als Contributor des Repos führt. Am selben Tag wurde die Historie neu geschrieben: Die alten Co-Autor-Zeilen sind entfernt, und Autor aller Commits ist `github@teitzel.de`. Die Adresse steht in der `.git/config` des Repos, die globale Git-Einstellung des Rechners nennt eine andere.

## Regeln aktualisieren

Der Workflow `.github/workflows/stiko-watch.yml` prüft monatlich vier RKI-Seiten (Empfehlungen, Begründungen, Mitteilungen, Jahresarchiv des Epidemiologischen Bulletins) gegen `scripts/stiko-watch/state.json` und legt bei einer Änderung ein Issue „STIKO-Seiten geändert (…)“ an. Im Januar prüft er zusätzlich das Archiv des Vorjahres, damit Beiträge aus dem Dezember nicht entgehen. Er committet nichts. Bricht ein Abruf ab oder antwortet die Seite mit einem Status ab 500, versucht er es nach 30 s ein zweites Mal; scheitert auch das, nennt das Protokoll des Laufs die Ursache (etwa Namensauflösung oder Zeitüberschreitung), und der Lauf endet rot. Hat GitHub den Workflow nach 60 Tagen ohne Aktivität im Repo abgeschaltet, unter Actions, „STIKO-Wächter“, wieder einschalten. Ablauf:

1. Das Issue lesen und die genannten Stellen im Epidemiologischen Bulletin nachlesen.
2. Fällt eine Regel weg, ändert sie sich oder kommt eine dazu: erst die Tests in `src/core/rules/recommendations/*.test.ts` für den neuen Stand schreiben, mit Fundstelle im Testnamen, und rot sehen.
3. Regel und `source` anpassen. Empfehlungs-IDs nie umbenennen; eine weggefallene Empfehlung wird aus `RULEBOOK.rules` entfernt, ihr Name bleibt in `T.rec.names`.
4. In `src/core/rules/rulebook.ts` `version` hochzählen (Datum des Updates und laufende Nummer, etwa `2027-02-03.1`) und einen Eintrag in `changes` anlegen (`ids`, `validSince` = Veröffentlichung im Epid. Bull., `text` für den Hinweis, ein Satz, der nach „Neu:“, „Geändert:“ oder „Entfällt:“ steht). Bei einer neuen Gesamtausgabe der STIKO-Empfehlungen außerdem einen neuen Quellen-Helfer wie `src/core/rules/recommendations/eb4.ts` anlegen, die Seitenzahlen aller Regeln an der neuen Ausgabe prüfen und auf den neuen Helfer umstellen, `edition` und `sources` im Regelwerk anpassen.
5. `npm run stiko:accept`, damit der Wächter den neuen Stand kennt (braucht Netz, dauert wegen der 30 s Pause je Abruf etwa 2 Minuten, im Januar etwas länger).
6. Lint, Typprüfung, Tests, Build; Commit `feat(rules): …`; danach „Release machen“ mit einem Sprung an der zweiten Stelle der Version. Die Notizen nennen auf Deutsch und Englisch, welche Empfehlung sich ändert und ab wann sie gilt. Erst mit der Release sehen andere die neuen Regeln (Entscheidung des Users: sofort releasen). Das Issue mit Verweis auf die Release schließen.

Ändert sich nur das Layout der RKI-Seite oder etwas ohne Bezug zu den Regeln: nur Schritt 5, dann Gate, Commit `chore: …` und Push. Eine Release braucht es dafür nicht, der Stand des Wächters gehört nicht zur App.
