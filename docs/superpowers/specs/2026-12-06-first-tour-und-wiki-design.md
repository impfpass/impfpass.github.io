# First Tour und Wiki (Entwurf, 6.12.2026)

## Anlass und Ziel

Wer `impfpass.github.io` öffnet, landet sofort in der Einrichtung („Willkommen“,
Name, Geburtsdatum). Was die App kann und wie man sie bedient, steht nirgends in
der App. Das README gibt auf Deutsch einen groben Überblick. Der User möchte:

- für beide Apps, die Handy-App und die PC-App unter `/import/`, je eine kurze
  Tour, die die Bedienung erklärt („First Tour“), und die jeder für sich
  dauerhaft abschalten kann,
- im Wiki des Repos eine ausführliche Erklärung auf Deutsch und Englisch, mit
  drei Teilen: wofür ImpfPass gut ist, wie man es bedient, wie es funktioniert
  (Technik, Regeln, Auslesen der STIKO).

Erfolg heißt: Wer die App zum ersten Mal öffnet, versteht in einer Minute,
wofür sie da ist und wo was liegt. Wer mehr wissen will, findet es im Wiki.

## Entscheidungen des Users

- Je eine Tour für Handy-App und PC-App, als Karten zum Durchblättern vorab
  (nicht als Hinweise an den Knöpfen der App). Gesehen und gebilligt: die
  klickbaren Entwürfe vom 6.12. mit je fünf Karten, Symbol, Überschrift,
  zwei bis drei Sätzen, Fortschrittspunkten, „Weiter“, „Zurück“,
  „Überspringen“ und dem Kästchen „Beim Start nicht mehr zeigen“.
- Die Tour erscheint bei jedem Start, bis man sie abschaltet.
- Wiki auf Deutsch und Englisch mit den drei Teilen oben.
- Die Wiki-Texte liegen im Repo und gehen bei jeder Release automatisch ins
  Wiki („Automatisch bei Release“).
- Das Gesamtbild (Abschnitte „Tour“, „Wiki“, „README“ unten, einschließlich
  der dort als Vorschlag markierten Punkte) hat der User am 6.12. mit „Passt
  so“ bestätigt.
- Die erste Wiki-Seite (`Home`, ein zweisprachiger Platzhalter) hat Claude am
  6.12. mit dem Ja des Users angelegt. Damit gibt es den Speicher
  `impfpass.github.io.wiki.git` (Zweig `master`).

## Ziele, Nicht-Ziele, Anti-Ziele

Ziele: Tour in beiden Apps und beiden Fassungen, abschaltbar und jederzeit
wieder aufrufbar. Wiki in zwei Sprachen, das zur veröffentlichten Fassung
passt. Links aus App, PC-App und README ins Wiki.

Nicht-Ziele:

- keine Infoseite unter `/`, dort bleibt die App (Installationen auf dem
  Home-Bildschirm starten dort),
- keine Hinweise an echten Knöpfen (Coach Marks), keine Screenshots in der
  Tour,
- keine englische Fassung der App selbst,
- kein automatisches Löschen des Entwurfs in der PC-App nach dem Übertragen
  (die Tour rät nur dazu, eine Änderung dazu wäre ein eigenes Thema),
- GTD kommt weder in der Tour noch im Wiki vor.

Anti-Ziele, also was trotz funktionierender Technik ein Fehlschlag wäre:

- die Tour versperrt die App: Sie muss sich immer sofort schließen lassen,
  auch ohne sie durchzublättern,
- eine bestehende Installation verliert Daten oder startet anders als bisher,
  abgesehen davon, dass die Tour einmal erscheint,
- das Wiki beschreibt Funktionen, die in der öffentlichen Fassung noch fehlen,
- GTD-Texte geraten ins öffentliche Bundle.

## Rahmen aus dem Projekt

Es gelten die Regeln der `CLAUDE.md`, besonders: alle sichtbaren Texte in
`src/texts.ts`, Kern ohne React, TDD, Gate vor jedem Commit, Commits ohne
Co-Autor-Zeile, zwei Fassungen (`/` öffentlich, `/mein/` eigene), die
GTD-Grenze und die Build-Prüfung `vite/editionCheck.ts`. Die App hat 18 px
Grundschrift, helles und dunkles Design nach Systemeinstellung und
shadcn-Bausteine. Die Tour muss offline funktionieren, sie liegt also im
Bundle.

## Wege (erwogen und gewählt)

Tour:

- Karten vorab (gewählt): ein eigener Baustein je App, unabhängig von der
  übrigen Oberfläche, gleich auf Handy und PC.
- Hinweise an den Knöpfen: anschaulicher, aber aufwendiger, und sie verrutschen
  bei jeder Änderung des Layouts. Verworfen.
- Symbole statt Screenshots auf den Karten (gewählt, Vorschlag von Claude):
  Screenshots müsste man bei jeder Änderung neu machen, und sie vergrößern
  den Offline-Speicher. Screenshots gehören ins Wiki.

Wiki:

1. Texte im Repo, von Hand bei jeder Release ins Wiki schieben. Einfach, aber
   ein Schritt, den man vergessen kann.
2. Texte im Repo, ein Workflow schiebt sie bei jeder Release automatisch ins
   Wiki (gewählt). Das Wiki passt so immer zur veröffentlichten Fassung.
3. Nur im Wiki schreiben. Am einfachsten, aber die Texte veralten, weil sie bei
   Änderungen an der App niemand mit ansieht. Verworfen.

## Tour

### Verhalten

- Die Tour erscheint bei jedem Start der App, solange „Beim Start nicht mehr
  zeigen“ nicht gesetzt ist. Als Start zählt das Laden der Seite, nicht der
  Wechsel zwischen Seiten der App. Nach dem Schließen bleibt sie bis zum
  nächsten Laden weg. (Vorschlag von Claude, bestätigt.)
- Schließen geht jederzeit: mit „Überspringen“, mit „Los geht’s“ auf der
  letzten Karte und mit der Escape-Taste. Das Kästchen gilt in jedem Fall: Ist
  es angekreuzt, kommt die Tour beim nächsten Start nicht wieder.
- Auch wer ImpfPass schon nutzt, sieht die Tour nach der Release, bis er sie
  abschaltet. (Vorschlag, bestätigt.)
- In der Handy-App kommt die Tour bei neuen Nutzern vor der Einrichtung, damit
  man weiß, wofür die App da ist, bevor man etwas einträgt. Bei bestehenden
  Nutzern liegt sie über dem ersten Bildschirm. (Vorschlag, bestätigt.)
- Wieder aufrufen: Handy-App unter Einstellungen, Info, mit einem Link „Tour
  ansehen“. PC-App über einen Link „Tour ansehen“ im Fuß, neben dem Link zu
  den Lizenztexten (Ort in der PC-App: Entscheidung von Claude). Die so
  geöffnete Tour zeigt das Kästchen im aktuellen Zustand, wer es dort abwählt,
  bekommt die Tour beim Start wieder.
- Beide Fassungen zeigen dieselbe Tour. Die vierte Karte der Handy-App nennt
  die Adresse der PC-App der laufenden Fassung (`importPageAddress` aus
  `src/app/importAddress.ts`, also `/import/` oder `/mein/import/`).
- Die Tour ist auf Deutsch, wie die App.

### Speicher

- Handy-App: ein neues freiwilliges Feld in `Settings` (etwa
  `tourDismissed?: boolean`, im Zod-Schema `settingsSchema` optional, ältere
  Sicherungen bleiben lesbar). Es kommt mit in die Sicherung, nach dem Umzug
  auf ein neues Handy bleibt die Tour also aus. (Vorschlag, bestätigt.) Anders
  als `installHintDismissed`, das beim Wiederherstellen das des Geräts bleibt,
  übernimmt das Wiederherstellen dieses Feld aus der Sicherung. Fehlt es in
  der Sicherung (alle Sicherungen vor 1.1.0), bleibt der Wert des Geräts
  (Entscheidung von Claude). Vor der Einrichtung gibt es noch keine Person;
  das Feld wird trotzdem in den Einstellungen gespeichert.
- PC-App: ein Eintrag in `localStorage` des Browsers, gemeinsam für beide
  Fassungen (Entscheidung von Claude: die PC-App hat keine Einstellungen, und
  nur der Autor nutzt `/mein/import/`). „Entwurf löschen“ lässt ihn stehen.
  Sein Name darf keinem Muster der Build-Prüfung entsprechen (kein
  `-personal`).

### Aussehen und Bedienung

Wie in den Entwürfen: eine Karte über der ganzen Seite, oben „1 von 5“ und
„Überspringen“, darunter Symbol (lucide-react, wie in der App), Überschrift,
Text, Fortschrittspunkte, „Zurück“ (auf der ersten Karte unsichtbar) und
„Weiter“ (auf der letzten „Los geht’s“), darunter das Kästchen. Gestaltung mit
den Farben, Schriftgrößen und Knöpfen der App, nicht mit denen der Entwürfe.
Barrierefrei: Dialog mit Titel, Fokus beim Öffnen auf der Karte, beim
Schließen zurück auf die Seite, Tastatur mit Tab, Enter und Escape, Knöpfe
mindestens 44 px hoch wie in der App. Wischen ist erlaubt, aber nicht nötig.

### Tests

Die bestehenden Tests der Oberfläche starten mit abgeschalteter Tour, damit
sie nicht vor jedem Bildschirm eine Tour schließen müssen; die Tour hat eigene
Tests, die sie ausdrücklich einschalten (Entscheidung von Claude).

### Texte (Entwurf, der User darf sie bei der Freigabe ändern)

Handy-App:

1. „Dein Impfpass auf dem Handy“: ImpfPass zeigt deine Impfungen und sagt dir,
   welche Impfungen die STIKO für dich empfiehlt. Deine Daten bleiben auf
   diesem Gerät, es gibt keinen Server.
2. „Impfungen eintragen“: Trag neue Impfungen mit Datum und Impfstoff ein.
   Unter Impfungen siehst du alle, sortiert nach Datum, Impfstoff oder
   Krankheit.
3. „Die Übersicht“: Die Übersicht ordnet die Empfehlungen: jetzt fällig, bald
   fällig, geschützt, später. Jede Empfehlung nennt ihre Quelle im
   Epidemiologischen Bulletin.
4. „Alte Impfungen vom PC“: Am PC unter `<Adresse der PC-App>` liest ein
   Chatbot die Fotos deines Papier-Impfpasses. Per QR-Code kommen die
   Impfungen dann aufs Handy.
5. „Sicherung speichern“: Deine Daten liegen nur auf diesem Gerät. Speichere
   ab und zu eine Sicherung, unter Einstellungen. Dann sind sie auch bei einem
   neuen Handy noch da.

PC-App:

1. „Alte Impfungen übernehmen“: Mit ImpfPass am PC überträgst du die Einträge
   aus deinem Papier-Impfpass aufs Handy. Alles bleibt in diesem Browser.
2. „Fotos und Chatbot“: Fotografiere die Seiten und gib sie mit der Anleitung
   einem Chatbot. Die Fotos landen dabei beim Anbieter des Chatbots.
3. „Tabelle prüfen“: Füge die Antwort des Chatbots ein. ImpfPass zeigt sie als
   Tabelle, du korrigierst unsichere Felder.
4. „Aufs Handy übertragen“: Öffne auf dem Handy ImpfPass und scanne die
   QR-Codes. Eine Datei oder Text gehen auch.
5. „Entwurf löschen“: Ist alles auf dem Handy, lösch den Entwurf auf diesem PC.
   Sonst bleibt er in diesem Browser gespeichert.

Die Texte müssen zu dem passen, was die Apps beim Bauen tatsächlich zeigen
(Namen der Menüpunkte und Schritte). Weicht etwas ab, gilt die App, und der
Text wird angepasst.

## Wiki

### Inhalt

Je Sprache drei Teile, als eigene Seiten:

- Wofür ImpfPass gut ist: Zweck, für wen, was es nicht ist (keine ärztliche
  Beratung), Datenschutz (alles auf dem Gerät, kein Server).
- Bedienung: Handy-App (Einrichtung, Eintragen, Liste, Übersicht und
  Empfehlungen, Sicherung, Einstellungen, Tour wieder ansehen), PC-App (die
  drei Schritte, Datenschutzhinweis zum Chatbot, Entwurf löschen),
  Installation auf dem Home-Bildschirm, unterstützte Geräte. Hier sind
  Screenshots erwünscht, mit Testdaten, nie mit echten Daten.
- Wie es funktioniert: Technik (Web-App ohne Server, Speicher im Browser,
  offline durch Service Worker, Übertragung per QR-Code), die Regeln
  (Regelwerk aus den STIKO-Empfehlungen, Stand und Version auf der Info-Seite,
  Quellen und Lizenz CC BY 4.0, ersetzt keine Beratung), das Auslesen der
  STIKO (der Wächter `scripts/stiko-watch` mit `stiko-watch.yml` beobachtet
  die Veröffentlichungen des RKI, eine Änderung führt zu einer Prüfung von
  Hand und, wenn sich Regeln ändern, zu einer Release), Releases und
  Versionen, Lizenz und Quellcode.

Dazu eine Startseite `Home` (beide Sprachen, Links auf alle Seiten, ersetzt
den Platzhalter) und eine Seitenleiste `_Sidebar` mit beiden Sprachen.
Deutsch und Englisch haben denselben Inhalt. Das Wiki beschreibt die
öffentliche Fassung; die Fassung unter `/mein/` und GTD kommen nicht vor.
Es gelten die Schreibregeln des Users (sachlich, keine Werbesprache).

### Quelle und Veröffentlichung

- Die Seiten liegen im Repo unter `docs/wiki/` (Markdown, Dateinamen wie im
  Wiki, Bilder in einem Unterordner). Sie werden mit dem Code geändert und
  geprüft.
- Ein eigener Job `wiki` in `pages.yml` läuft nach einem erfolgreichen
  `deploy` und schiebt den Stand von `docs/wiki/` aus dem Tag der neuesten
  Release in den Wiki-Speicher; er ersetzt dessen Inhalt (Entscheidung von
  Claude). Den Tag gibt der Job `test` weiter, der ihn ohnehin ermittelt.
  Gründe: Seite und Wiki kommen so im selben Lauf aus demselben Tag, und
  schlägt die Veröffentlichung fehl, bleibt auch das Wiki, wie es ist.
  `pages.yml` läuft auch bei jedem Push auf `main`; weil der Inhalt aus dem
  Tag der Release kommt, ändert sich das Wiki trotzdem nur mit einer Release.
  Der Job committet nur, wenn sich etwas geändert hat, und bekommt als
  einziger Job `contents: write`. Ein Fehler im Job `wiki` lässt die schon
  veröffentlichte Seite unberührt.
- Seiten, die nur im Wiki stehen, gehen beim nächsten Lauf verloren; das Wiki
  wird nicht von Hand bearbeitet. Die Bearbeitung im Wiki ist im Repo schon
  auf Leute mit Schreibrecht beschränkt (Einstellung „Restrict editing to
  users in teams with push access only“, am 6.12. nachgesehen).
- Eine Korrektur nur am Wiki geht mit der nächsten Release hinaus, bei Eile
  mit einer Patch-Release wie 1.1.1 (Entscheidung von Claude).
- Fehlt `docs/wiki/` im Tag der Release, überspringt der Job die
  Synchronisierung. Das gilt bis 1.1.0, denn der Tag v1.0.0 hat den Ordner
  noch nicht. Der erste echte Push ins Wiki geschieht also mit 1.1.0.
- Das `GITHUB_TOKEN` des Workflows darf in das Wiki des eigenen Repos
  schieben, wenn der Job das Recht `contents: write` hat (so die Doku der
  Aktion Andrew-Chen-Wang/github-wiki-action und der Wiki-Workflow von
  vscode-go). Die Organisation `impfpass` könnte dieses Recht sperren; das
  zeigt erst der erste Lauf mit 1.1.0. Klappt es nicht, muss der User einen
  Zugangsschlüssel mit Schreibrecht anlegen und als Secret hinterlegen; Claude
  legt keinen an und trägt keinen ein. Danach startet der User den Lauf von
  `pages.yml` neu, und das Wiki kommt nach.
- Autor der Wiki-Commits: der Bot des Workflows (Entscheidung von Claude).
  Wiki-Commits zählen nicht zu den Contributors des Repos.
- Ein Test oder eine Prüfung im Gate stellt sicher, dass jede deutsche Seite
  eine englische hat und dass die Links zwischen den Wiki-Seiten auf
  vorhandene Seiten zeigen.
- Weil die nächste Release die erste mit Wiki ist, ersetzt sie den Platzhalter.
- `docs/` wird von Tailwind schon nicht durchsucht (`src/index.css`).

## README und Links

- README: ein kurzer englischer Absatz unter dem deutschen Überblick und ein
  Link aufs Wiki (Vorschlag, bestätigt).
- Handy-App, Einstellungen, Info: ein Link „Ausführliche Anleitung im Wiki“
  neben „Tour ansehen“ (Vorschlag, bestätigt).
- PC-App: derselbe Link im Fuß.
- Alle Links aus App, PC-App und README zeigen auf die Startseite `Home` des
  Wikis, nicht auf einzelne Seiten; so brechen sie nicht, wenn Seiten
  umbenannt werden (Entscheidung von Claude).
- Repo-Beschreibung auf GitHub (About) bleibt unverändert; ein Link zur App
  dort wäre ein eigener kleiner Schritt mit dem Ja des Users.

## Release und Doku

- Die Tour ist eine neue Funktion: die nächste Release wird 1.1.0.
- Vor der Release liest der User die Texte der Tour und des Wikis und gibt sie
  frei (Entscheidung von Claude; Tag und Release ohnehin nur nach seinem Ja).
- `CLAUDE.md`: „Release machen“ bekommt den Schritt „Job `wiki` im Lauf von
  `pages.yml` prüfen und das Wiki ansehen“; der Abschnitt „Veröffentlichen“
  beschreibt die Wiki-Synchronisierung; die Ordnerübersicht nennt
  `docs/wiki/`.
- Dev-Log zum Thema unter `docs/dev-log/`.

## Was dem Bauenden überlassen bleibt

Aufteilung in Bausteine und Dateien, Namen von Feldern und Schlüsseln (im
Rahmen oben), die genaue Prüfung der Wiki-Links, die Wahl der Aktion oder
des Skripts für den Wiki-Push, die Reihenfolge der Arbeiten, die Screenshots
fürs Wiki (mit Testdaten), Feinheiten der Animation beim Blättern.
