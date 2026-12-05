# Releases ohne GTD

Entwurf vom 2026-12-05, mit dem User besprochen und von einem frischen Prüfer gegengelesen. Vom User freigegeben am 2026-12-05 („Ja, freigeben“).

## Worum es geht

ImpfPass hat bisher keine Releases. Jeder Push auf `main` geht sofort für alle live, die Version steht seit Beginn auf 0.1.0. Außerdem enthält die App die Übergabe von Erinnerungen an die GTD-App des Users (Plan 4). Außer dem User hat niemand diese GTD-App, für alle anderen ist die Funktion nutzlos.

Der User möchte deshalb eine Release ohne GTD für andere. Er selbst will GTD weiter nutzen. Der Code darf öffentlich bleiben (Entscheidung des Users: „Nutzlos für andere“, nicht „GTD nicht öffentlich“).

## Ziele

- Unter https://impfpass.github.io/ läuft die öffentliche Fassung. Sie enthält keinen GTD-Teil, auch nicht unsichtbar im ausgelieferten Code.
- Die öffentliche Fassung ändert sich nur durch eine Release, die der User auslöst. Jede Release hat eine Versionsnummer und Notizen auf GitHub.
- Die eigene Fassung des Users mit GTD läuft unter https://impfpass.github.io/mein/ und bekommt jeden Push auf `main` sofort. Neues probiert der User dort aus, bevor er eine Release macht.
- Beide Fassungen haben ihre PC-App: `/import/` gehört zur öffentlichen, `/mein/import/` zur eigenen.
- Eine Verbesserung wird einmal geschrieben und landet in beiden Fassungen, in der eigenen sofort, in der öffentlichen mit der nächsten Release.

## Nicht Teil dieser Änderung

- Kein zweites Repo, kein privates Repo, kein Neuschreiben der Historie.
- Keine Änderung an den Formaten für Sicherung, Übertragung und GTD-Übergabe.
- Keine Änderung an der GTD-App in `C:\Dev\GettingThingsDone`. Sie nennt impfpass.github.io nur in Kommentaren und Doku und verlinkt nicht zurück.
- Fix-Releases von einem älteren Stand, während `main` schon weiter ist. Die Regel lautet stattdessen: `main` bleibt jederzeit releasefähig.
- Die Landing-Page. Sie ist das nächste Thema und gehört dann zur öffentlichen Fassung.

## Anti-Ziele

- Kein versteckter Schalter, keine Geste und kein geheimer Link, um GTD freizuschalten. Der User hat das abgelehnt.
- Keine zweite Code-Linie, in die Verbesserungen von Hand übertragen werden müssen.
- Die öffentliche Fassung darf nie GTD-Texte zeigen, auch nicht auf der Info-Seite oder im README.

## Rahmen

- Es gelten alle Regeln aus `CLAUDE.md`: TDD; Lint, Typen, Tests und Build vor jedem Commit grün; sichtbare Texte nur in `src/texts.ts`; Bezeichner auf Englisch; die GTD-Adresse des Users nie im Code.
- Für GitHub Pages gibt es eine einzige Veröffentlichung (ein Artefakt). Beide Fassungen müssen also bei jedem Lauf zusammen in dieses eine Artefakt.
- Die Umgebung `github-pages` erlaubt Veröffentlichungen nur von `main` (geprüft am 2026-12-05). Ein Lauf, den eine Release auslöst, läuft auf dem Tag und würde abgewiesen. Die Einstellung bleibt, wie sie ist.
- Beide Fassungen liegen auf demselben Ursprung `https://impfpass.github.io`. Browser trennen Speicher nach Ursprung, nicht nach Pfad.
- Auf dem iPhone hat eine App auf dem Home-Bildschirm einen anderen Speicher als Safari. Ein Link öffnet sich in Safari, nicht in der App.

## Wege

1. **Eine Fassung, GTD hinter einem versteckten Schalter** (fünfmal auf die Versionsnummer tippen). Vom User abgelehnt.
2. **Den Stand vor GTD (dd11c03 vom 28.11.) einfrieren und daraus releasen.** Verworfen: Unter einer Adresse bekommen alle dieselbe App, auch der User. Jede spätere Verbesserung müsste in eine zweite Linie übertragen werden, und die Lizenzhinweise von heute fehlen dort.
3. **GTD aus dem öffentlichen Repo nehmen, eigene Fassung im privaten Repo.** Verworfen: Der Code darf öffentlich bleiben. Pages aus einem privaten Repo bräuchte einen bezahlten Plan, die Historie müsste neu geschrieben werden.
4. **Eine Fassung, GTD erscheint nur bei gespeicherter Adresse.** Ohne Umzug und mit wenig Aufwand. Der GTD-Code würde aber an alle ausgeliefert, und eine Release wäre nur eine Markierung ohne Teststufe.
5. **Zwei Fassungen aus einem Repo.** Öffentlich ohne GTD unter `/`, nur bei einer Release. Eigen mit GTD unter `/mein/`, bei jedem Push. **Vom User gewählt** („Weg 1 klingt besser“), mit eigener PC-App unter `/mein/import/` („Ja, eigene PC-App“).

## Aufbau

### Zwei Fassungen aus einem Code

- Ein Schalter beim Build wählt die Fassung: `public` oder `personal`. Ohne Angabe gilt `personal`, damit `npm run dev` wie bisher alles zeigt.
- `public` baut mit Basis `/`, `personal` mit Basis `/mein/`.
- In `public` fehlt alles, was zu GTD gehört: die Route `/gtd`, der Hinweis `GtdBanner` auf Übersicht und Eingabe, der Abschnitt „GTD-Übergabe“ in den Einstellungen und der Code unter `src/core/gtd/`. Der Schalter muss zur Build-Zeit konstant sein, damit der Bundler den GTD-Code ganz weglässt.
- Der Datenschutz-Satz auf der Info-Seite bekommt eine zweite Fassung ohne GTD: „Deine Daten bleiben auf diesem Gerät. ImpfPass schickt nichts ins Internet. Daten verlassen das Gerät nur, wenn du es selbst auslöst, zum Beispiel beim Speichern einer Sicherung.“
- Gespeicherte Daten bleiben in beiden Fassungen gleich aufgebaut. `settings.gtdUrl` bleibt im Schema, damit eine Sicherung aus der eigenen Fassung auch in der öffentlichen lesbar ist. Die öffentliche Fassung liest das Feld nur nicht.

### Pfade

Alles, was heute fest mit `/` beginnt, richtet sich nach der Basis der Fassung:

- Manifest der Handy-App (`id`, `start_url`, `scope`, Symbole) und Manifest der PC-App (`/import/manifest.webmanifest`, das Entfernen des Manifest-Links in `vite/importPage.ts`),
- Service Worker und sein Bereich, die Ausnahme für die PC-App in `navigateFallbackDenylist`,
- die Links auf `third-party-licenses.txt` und `third-party-licenses.json`,
- die Hinweise auf die PC-App in `src/texts.ts` (`setup.startImportHelp` und der Text mit „Öffne am PC impfpass.github.io/import/“). In der eigenen Fassung nennen sie `impfpass.github.io/mein/import/`.

Der Service Worker der öffentlichen Fassung (Bereich `/`) darf Seiten unter `/mein/` nicht bedienen. Seine `navigateFallbackDenylist` bekommt deshalb auch `/^\/mein\//`. Die eigene Fassung registriert ihren Service Worker mit Bereich `/mein/`.

Der Service Worker an der Wurzel darf den Cache der eigenen Fassung nicht löschen. Workbox räumt mit `cleanupOutdatedCaches` alle Precache-Caches ab, deren Name den eigenen Bereich enthält. `https://impfpass.github.io/` steckt auch in `https://impfpass.github.io/mein/`. Ohne Gegenmaßnahme würde die öffentliche Fassung also den Offline-Cache der eigenen löschen. Wie das verhindert wird, entscheidet der Bauende. Ein Test oder eine Prüfung im Build muss es absichern.

### Getrennter Speicher

Weil beide Fassungen auf demselben Ursprung liegen, bekommt die eigene Fassung eigene Datenbanknamen:

- Handy-App: `impfpass-personal` statt `impfpass` (`DB_NAME` in `src/core/storage/db.ts`),
- PC-App: `impfpass-import-personal` statt `impfpass-import` (`DRAFT_DB_NAME` in `src/core/storage/draftStore.ts`).

Die öffentliche Fassung behält die bisherigen Namen. Wer ImpfPass heute nutzt, behält so seine Daten.

### Version

- Die Version kommt weiter aus `package.json`. Die erste Release ist **1.0.0**. Neue Funktionen erhöhen die zweite Stelle, reine Fehlerbehebungen die dritte.
- Die öffentliche Fassung zeigt auf der Info-Seite „Version 1.0.0“.
- Die eigene Fassung zeigt zusätzlich den Commit, etwa „Version 1.0.0, Stand 957c2e3“. So sieht der User, welcher Stand auf seinem iPhone läuft.

### Workflow `.github/workflows/pages.yml`

- Auslöser: Push auf `main` und von Hand (`workflow_dispatch`).
- Eine veröffentlichte Release startet einen kleinen zweiten Workflow (`release: published`). Er startet `pages.yml` per `workflow_dispatch` auf `main` und braucht dafür `actions: write`. So läuft jede Veröffentlichung auf `main`, auch wenn der User eine Release einmal selbst auf github.com anlegt.
- Auf dem Stand von `main` laufen wie bisher Lint, Typen und Tests.
- Die eigene Fassung wird aus `main` gebaut.
- Die öffentliche Fassung wird aus dem Tag der neuesten Release gebaut, in einem eigenen Verzeichnis mit eigenem `npm ci`. Gibt es noch keine Release, wird sie aus `main` gebaut. Das gilt nur für den Übergang bis 1.0.0.
- Beide Ergebnisse kommen in ein Artefakt: die öffentliche Fassung an die Wurzel, die eigene nach `mein/`. Danach wird veröffentlicht wie bisher.
- Der Workflow kommt immer von `main`, gebaut wird aber Code aus einem älteren Tag. Die Schnittstelle zum Bauen (Name des Schalters, Befehl, Ausgabeverzeichnis) darf sich deshalb nur mit Rücksicht auf ältere Tags ändern.

### Lokal

- `npm run build` baut beide Fassungen aus dem Arbeitsstand nach `dist/` (Wurzel und `dist/mein/`). So prüft das Gate vor jedem Commit beide.
- Eine Prüfung im Build stellt sicher, dass der öffentliche Teil keinen GTD-Text enthält. Geprüft wird das großgeschriebene Wort „GTD“ in den JavaScript- und HTML-Dateien der öffentlichen Fassung. Kommt es vor, bricht der Build ab. Bezeichner wie `gtdUrl` oder der Speicherbereich `gtdStates` bleiben absichtlich im öffentlichen Code, weil das Datenschema für beide Fassungen gleich ist.

### Release machen

1. Der User sagt „Release machen“.
2. Claude zählt die Version in `package.json` und `package-lock.json` hoch und committet (`chore: release 1.1.0`).
3. Claude schreibt die Notizen aus den feat- und fix-Commits seit der letzten Release, in Alltagssprache, auf Deutsch und auf Englisch (Wunsch des Users). In einer Release stehen beide untereinander: zuerst der Abschnitt „Deutsch“, dann „English“, mit demselben Inhalt. Der Titel der Release ist sprachneutral, etwa „ImpfPass 1.1.0“. Änderungen, die nur GTD betreffen, fehlen in den Notizen, weil die öffentliche Fassung kein GTD hat.
4. Der User sieht beide Fassungen der Notizen und gibt sie frei. Erst dann folgen Push, Tag `v1.1.0` und `gh release create`.
5. Die Release startet über den zweiten Workflow einen Lauf von `pages.yml` auf `main`, der die neue öffentliche Fassung veröffentlicht. Claude wartet den Lauf ab und prüft die ausgelieferte Version.

Ein `CHANGELOG.md` gibt es nicht, die Release-Notizen auf GitHub reichen.

### Änderungen an den STIKO-Regeln

Eine Anpassung der Regeln geht sofort als Release hinaus (Entscheidung des Users: „Ja, sofort releasen“). Andere sollen keine veralteten Empfehlungen sehen, nur weil gerade keine andere Release ansteht. Der Ablauf „Regeln aktualisieren“ in `CLAUDE.md` endet deshalb nicht mehr mit „Push startet den Deploy“, sondern mit einer Release nach den Schritten oben. Die Notizen nennen auf Deutsch und Englisch, welche Empfehlung sich geändert hat und ab wann sie gilt.

Liegt auf `main` gerade Halbfertiges, gilt die Regel „`main` bleibt releasefähig“: Die Regeländerung wird erst veröffentlicht, wenn `main` wieder in einem Zustand ist, den andere bekommen dürfen.

### Umzug des Users (einmalig)

1. **Vor dem Push** speichert der User in der heutigen App eine Sicherung. Sie enthält die Einstellungen mit der GTD-Adresse.
2. Push, danach die Release 1.0.0. Die App unter `/` wird zur öffentlichen Fassung ohne GTD. Die Daten des Users bleiben dort erhalten.
3. Der User öffnet in Safari zuerst einmal `impfpass.github.io`. Hat Safari den heutigen Service Worker noch, holt es sich so den neuen, der `/mein/` ausschließt. Sonst könnte Safari unter `/mein/` die alte App zeigen.
4. Dann öffnet er in Safari `impfpass.github.io/mein/` und prüft auf der Info-Seite, dass die Version mit Commit angezeigt wird, etwa „Version 1.0.0, Stand …“. Erst dann legt er die Seite auf den Home-Bildschirm, startet sie von dort und lädt die Sicherung.
5. Die Sicherung enthält nicht den Stand der GTD-Übergabe. Die eigene Fassung bietet deshalb alle Erinnerungen neu an. Die GTD-App legt dabei keine doppelten Aktionen an, weil sie Aktionen an ihrer `ref` erkennt.
6. Die alte App auf dem Home-Bildschirm kann der User danach löschen.

## Prüfen

- Tests für die öffentliche Fassung: kein GTD-Abschnitt in den Einstellungen, kein `GtdBanner`, keine Route `/gtd`, Datenschutz-Satz ohne GTD.
- Tests für die eigene Fassung: alles wie heute, Pfade unter `/mein/`, eigene Datenbanknamen, Version mit Commit.
- Tests für `vite/pwa.ts` und `vite/importPage.ts` je Fassung.
- Build: beide Fassungen entstehen, der öffentliche Teil enthält kein „GTD“, der Service Worker an der Wurzel schließt `/mein/` aus und löscht den Cache der eigenen Fassung nicht. Der Precache der öffentlichen Fassung hat weiter 26 Einträge, solange sich sonst nichts ändert.
- Von Hand nach dem Push: der Umzug wie oben auf dem iPhone, eine Übertragung von `/mein/import/` in die eigene Fassung, eine GTD-Übergabe aus der eigenen Fassung, die öffentliche Fassung zeigt kein GTD.

## Doku

- README: Die öffentliche Fassung wird ohne GTD beschrieben. Neuer Abschnitt zu Releases und Versionen. Die eigene Fassung wird nur kurz erwähnt.
- `CLAUDE.md`: die zwei Fassungen, der Schalter, die Regel „`main` bleibt releasefähig“, der Ablauf einer Release, der Ablauf „Regeln aktualisieren“ mit Release am Ende.
- Dev-Log zum Umbau.

## Festlegungen *(Claude)*

- Der Pfad heißt `/mein/`. Der User kann einen anderen Namen wählen.
- Die Werte des Schalters heißen `public` und `personal`, ohne Angabe gilt `personal`.
- Die erste Release heißt 1.0.0, weil alle Pläne umgesetzt und auf dem iPhone geprüft sind.
- Eine Release mit geänderten STIKO-Regeln erhöht die zweite Stelle der Version, weil sich ändert, was die App empfiehlt.
- Die Release-Notizen stehen auf Deutsch und Englisch in einer Release, Deutsch zuerst. Der User gibt sie vor dem Veröffentlichen frei.
- Releases gehen über einen zweiten Workflow, der `pages.yml` auf `main` startet. Die Umgebung `github-pages` bekommt keine zusätzliche Regel für Tags.
- Das Manifest der eigenen Fassung heißt „ImpfPass (eigene Fassung)“, der Kurzname bleibt „ImpfPass“.

## Was dem Bauenden bleibt

- Wie der Schalter technisch umgesetzt wird (Umgebungsvariable, Vite-Modus oder `define`), solange er zur Build-Zeit konstant ist.
- Wie die GTD-Teile aus der öffentlichen Fassung herausfallen (bedingte Routen und Imports, eigene Einstiegsdatei).
- Die Aufteilung des Workflows in Jobs und Schritte.
- Wie der Service Worker der eigenen Fassung seinen Bereich bekommt.
