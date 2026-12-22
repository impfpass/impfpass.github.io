# Erinnerungen im Kalender (13.12.2026)

Spec: `docs/superpowers/specs/2026-12-13-kalender-export-design.md`,
Plan: `docs/superpowers/plans/2026-12-13-kalender-export.md`.

## Anlass

Bisher gab es Erinnerungen nur in der eigenen Fassung, als Übergabe an die
GTD-App. Der User wollte sie am 10.12.2026 auch als .ics und in anderen
gängigen Kalenderformaten ausgeben, in der öffentlichen Fassung und für
andere Nutzer.

## Entscheidungen des Users

- Der Export kommt in die öffentliche Fassung.
- Mit Gedächtnis: ImpfPass merkt sich, was schon im Kalender ist, und nennt
  nur Neues und Wegfallendes.
- In den Einstellungen wählt man ein Ziel: „Aus“, „Kalender“ oder, nur
  unter `/mein/`, „GTD“. Beide zugleich gibt es nicht.
- Nur .ics. Andere Formate sind veraltet oder gingen über fremde Server.
- Gemeinsamer Kern mit getrennten Gedächtnissen; der GTD-Stand wird nicht
  umgewandelt.
- Spec am 13.12.2026 freigegeben, Ausführung durch Claude in dieser Sitzung,
  ein frischer Prüfer am Ende.

## Test auf dem iPhone (10. bis 13.12.2026)

Eine Wegwerf-Seite unter `/mein/ics-test.html` hat eine Datei mit zwei
Terminen auf vier Arten ausgegeben, in Safari und als App vom
Home-Bildschirm. Die Seite ist wieder entfernt (fcb2c0b).

| Weg | Ergebnis |
|---|---|
| Teilen-Menü (`navigator.share` mit Datei) | nur das Teilen-Menü |
| Download (`a.download` mit Blob) | Kalender-Vorschau mit „Alle hinzufügen“ und Wahl des Kalenders |
| Blob-Adresse direkt öffnen | wie Download |
| `data:`-Adresse | nichts |

Im Kalender kamen an: ganztägige Termine, Hinweis um 9 Uhr, Notizen mit
Umlauten und Zeilenumbrüchen. Ein zweiter Import derselben Termine mit
gleicher `UID` und anderem Titel hat nichts geändert: keine doppelten
Termine, aber auch kein neuer Titel. Daraus folgt die Regel, dass eine
Erinnerung mit neuem Tag eine neue `UID` bekommt und der alte Termin zum
Löschen genannt wird.

Android ist nicht getestet. Die Berichte im Netz widersprechen sich, deshalb
nennen Seite und Wiki den Umweg über den PC.

## Aufbau

Zweig `kalender-export`, von `main` bei 13d3868.

- Erinnerungen neutral (97c3135): Die Berechnung liegt in
  `src/core/reminders/reminders.ts` und bekommt ihre Texte übergeben.
  `src/core/gtd/reminders.ts` reicht nur noch die GTD-Texte durch. Die
  GTD-Texte und die `ref` sind unverändert.
- Ziel (2f93258): `Settings.reminderTarget` und die Regel in
  `src/core/reminders/target.ts`. Eine vorhandene GTD-Adresse gilt ohne
  Zutun als Ziel „GTD“.
- Termine und Vergleich (45741d0): `src/core/calendar/events.ts`. Die `UID`
  ist ein Hash aus `ref` und Erinnerungstag. Was fällig oder vergangen ist,
  liegt auf morgen. Verstrichene Termine im Gedächtnis werden still entfernt
  und nicht zum Löschen genannt.
- Kalenderdatei (be34e57): `src/core/calendar/ics.ts`, ganztägig, Hinweis um
  9 Uhr, Zeilen nach 75 Oktetten gefaltet.
- Speicher (7c7d579): Datenbank Version 2 mit `calendarStates`. Die Stände
  bleiben beim Wiederherstellen stehen und fehlen in der Sicherung.
- Zustand (22341ff): `AppData` rechnet für das gewählte Ziel, das andere
  Gedächtnis ruht. Ohne Wahl rechnet die App die Termine trotzdem aus, damit
  die Übersicht Erinnerungen anbieten kann. Bei „Aus“ wertet sie nur das
  angezeigte Profil aus.
- Seite und Hinweise (9361f8d): `#/kalender` in beiden Fassungen,
  `ReminderBanner` in Übersicht und Formular, die Zeile „An Impfungen
  erinnern lassen?“. Die Datei geht als Download hinaus, ihre Adresse bleibt
  60 Sekunden gültig.
- Einstellungen (5a5e028): Abschnitt „Erinnerungen“ mit der Wahl des Ziels.
  Das Adressformular der GTD-Übergabe steht jetzt dort, der eigene Abschnitt
  „GTD-Übergabe“ entfällt. Der Datenschutz-Satz nennt die Kalenderdatei.
- Wiki, README, CLAUDE.md und diese Notiz.

## Festlegungen des Plans

- Wiederherstellen: Kennt die Sicherung kein Ziel, bleibt das des Geräts.
- Ein unbekanntes Ziel in einer Sicherung zählt als nicht gewählt.
- Die Quelle im Kalender heißt „… laut STIKO (Epid Bull 4/2026).“
- „Alle noch einmal speichern“ schreibt die Termine mit ihrem neuen Tag ins
  Gedächtnis.
- Der GTD-Satz im Dialog „Profil löschen“ erscheint nur bei Ziel „GTD“, bei
  Ziel „Kalender“ steht dort ein eigener Satz.

## Festlegungen beim Bauen

- Eine eingetragene, aber ungültige GTD-Adresse zählt für das Ziel wie eine
  Adresse. Der Kern prüft sie nicht, die Einstellungen zeigen sie zum
  Korrigieren.
- Ohne Adresse und ohne Wahl ist nichts gewählt. Die älteren GTD-Tests
  tragen deshalb jetzt eine Adresse ein.
- Speichert man die GTD-Adresse, steht das Ziel „GTD“ danach ausdrücklich in
  den Einstellungen. Sonst verschwände das Formular, wenn jemand das Feld
  leert.
- `ChoiceGroup` kennt ohne `clearable` den Zustand „noch nichts gewählt“.
- Scheitert die Ausgabe der Datei, zeigt die Seite dieselbe Meldung wie beim
  gescheiterten Merken, und nichts gilt als übernommen.

## Abschlussprüfung (14.12.2026)

Ein frischer Prüfer hat den ganzen Zweig gelesen: nichts Kritisches, ein
wichtiger Befund, sieben Kleinigkeiten.

- Wichtig (1b490c5): Das Wiki sagte, jeder Termin liege um den Vorlauf vor
  der Fälligkeit. Das gilt nur für erste Impfungen und Auffrischungen. Jetzt
  nennt es auch Folgedosen, jährliche Impfungen und den Sammeltermin fürs
  Arztgespräch.
- Gleich miterledigt: zwei ungenaue Wiki-Sätze, ein Test, der in der
  öffentlichen Fassung eine Sicherung mit Ziel „GTD“ wirklich
  wiederherstellt, ein falscher Testname und der erste Absatz der CLAUDE.md.
- Eigener Fehlertext: Geht die Datei hinaus und scheitert nur das Merken,
  sagt die Seite das jetzt und rät, später noch einmal zu speichern.
- Geprüft und gelassen: „Alle noch einmal speichern“ merkt sich für einen
  schon fälligen Termin den neuen Tag. Hatte die erste Übernahme doch
  geklappt, behält das iPhone den alten Tag, und „Nicht mehr nötig“ kann
  einen Tag lang ein Datum nennen, das es im Kalender nicht gibt. Der Knopf
  ist aber für den Fall da, dass die Übernahme nicht geklappt hat. Dann
  stimmt der neue Tag, und mit dem alten würde ein Termin im Kalender nie
  zum Löschen genannt.
- Gelassen: Verstrichene Einträge eines gelöschten Profils bleiben im
  Speicher, bis auf der Kalenderseite das nächste Mal etwas bestätigt wird.
  Sie werden weder gezählt noch gezeigt.
- Auf Wunsch des Users nachgebaut (15.12.2026): Der Hinweis „In deinem
  Kalender stehen noch N Termine“ ließ sich nicht loswerden. Die Termine
  reichen bis 2056, also blieb er nach dem Wechsel auf „Aus“ jahrzehntelang
  stehen, auch wenn sie längst gelöscht waren. Jetzt führt „Termine ansehen“
  zur Kalenderseite, die sie unter „Noch in deinem Kalender“ listet. „Im
  Kalender gelöscht“ vergisst genau diese Termine; verstrichene bleiben
  gemerkt, weil sie nicht in der Liste standen.

## Seitenanfang (15.12.2026)

Beim Prüfen der Liste fiel auf: Ein Seitenwechsel tauscht nur den Inhalt
aus, die Scroll-Position blieb stehen. Wer in den Einstellungen weit unten
auf „Info“ oder „Termine ansehen“ tippte, landete unten auf der neuen Seite.
Das war schon vor 1.3 so und betraf alle Seiten.

- Eine neue Seite beginnt jetzt oben (`src/app/ScrollToTop.tsx`).
- Zurück und Vor im Verlauf bleiben beim Browser, der die alte Stelle selbst
  wiederherstellt. Erkannt wird das an popstate, das wouter beim Öffnen einer
  Seite nicht auslöst. Die Adresse dazu wird gemerkt, damit ein Zurück ohne
  Seitenwechsel die nächste neue Seite nicht falsch einordnet.
- Auf Wunsch des Users: Der schon gewählte Tab unten springt beim erneuten
  Antippen nach oben.

Test am iPhone (18.12.2026): Zurück führte in Safari zu den Einstellungen
ganz oben statt an die alte Stelle. Ob der User den Link „‹ Einstellungen“
oder die Zurück-Taste von Safari genommen hat, ist offen; beides ist jetzt
abgedeckt (`src/app/ScrollPosition.tsx`):

- ImpfPass merkt die Stelle jeder Seite selbst und stellt sie beim Zurück-
  und Vorgehen wieder her, sobald die Seite dasteht
  (`history.scrollRestoration = "manual"`). Jeder Verlaufseintrag bekommt
  dafür eine Kennung im Zustand; ein Eintrag ohne Kennung ist eine neue
  Seite.
- Die Links „‹ …“ oben auf Unterseiten (`src/app/BackLink.tsx`) gehen im
  Verlauf zurück, wenn man von genau dieser Seite kam. Sonst öffnen sie sie
  neu, oben. In der App vom Home-Bildschirm gibt es keine Zurück-Taste, dort
  sind sie der einzige Weg zurück.
- Der schon gewählte Tab legt keinen neuen Verlaufseintrag mehr an, sonst
  führte Zurück auf dieselbe Seite.
- Gemerkt wird die Stelle beim Antippen und bei popstate. Erst lief es über
  Scroll-Ereignisse, die der Browser nur schickt, wenn er zeichnet, dann über
  hashchange, wo React die neue Seite manchmal schon gezeichnet hat. Beides
  hat der Test im Browser gezeigt, nicht die Tests in jsdom.
- Grenze: Die Seite „Verwendete Software“ lädt ihre Liste nach. Kehrt man
  dorthin zurück, kann die Stelle zu weit oben liegen.

Zweiter Test am iPhone (18.12.2026, Stand aef5cf0): Beide Wege führten
weiter nach oben. Belegt ist die Ursache nicht, Safari lässt sich hier nicht
prüfen. Berichte im Netz sprechen dafür, dass Safari auf dem iPhone nach dem
Zurückgehen selbst noch eine Stelle setzt, nach der Seite. Deshalb:

- ImpfPass hält eine wiederhergestellte Stelle eine Sekunde lang fest und
  holt sie zurück, wenn etwas anderes sie ändert. Tippt oder scrollt man
  selbst, hört das sofort auf.
- `history.scrollRestoration = "manual"` steht jetzt bei jedem Eintrag. Die
  Einstellung gehört nach der Spezifikation zum einzelnen Eintrag.

Dritter Test am iPhone (20.12.2026, Stand e530977): Die Zurück-Taste bringt
die Einstellungen wieder an ihre Stelle. Oben landete man über den Link
„Zu den Einstellungen“ auf der Kalenderseite; er öffnete die Einstellungen
neu. Er und die beiden gleichen Links auf der GTD-Seite sind jetzt ein
`ReturnLink` (`src/app/BackLink.tsx`): Kam man von den Einstellungen, geht
er im Verlauf zurück, sonst öffnet er sie oben. `BackLink` ist derselbe
Link mit Pfeil und grauer Schrift.

Vierter Test am iPhone (22.12.2026, Stand 45098c9): „Zu den Einstellungen“
bringt die Einstellungen wieder an ihre Stelle, auch nach „Im Kalender
gelöscht“.

## Test des Kalenders unter `/mein/` (20. bis 22.12.2026)

Der User hat in Safari mit einem leeren Testprofil geprüft:

- Nach dem Eintragen einer Td-Impfung steht der alte Termin unter „Nicht
  mehr nötig“. Neu ist die 2. Dosis mit dem Tag „morgen“ und nicht die
  Auffrischung in zehn Jahren, die der Testplan nannte: Ohne frühere
  Einträge zählt die Impfung als erste von drei. Der Testplan war falsch,
  die App richtig.
- Nach dem Wechsel auf „Aus“ erscheinen der Hinweis und die Liste „Noch in
  deinem Kalender“. Nach „Im Kalender gelöscht“ sind beide weg.
- „Alle hinzufügen“ klappt auch, wenn die Vorschau länger als eine Minute
  offen war, also nachdem ImpfPass die Adresse der Datei freigegeben hat
  (`KEEP_FILE_MS`). Titel, Hinweis um 9 Uhr und Umlaute stimmen.

## Werkzeug-Falle

Das Bash-Werkzeug macht in Befehlen aus zwei Rückstrichen vor einem
Strichpunkt einen. In `ics.ts` fehlte dadurch zuerst die Maskierung des
Strichpunkts, und der Test stimmte mit dem Fehler überein. ESLint hat es
gemeldet. Solche Stellen schreibt ein kleines Node-Skript mit
`String.fromCharCode(92)`.

## Release 1.3.0 (22.12.2026)

Tag `v1.3.0` auf 8f00e03, Notizen und Wiki-Texte vom User freigegeben. Live
geprüft: `/` zeigt 1.3.0 mit der Kalenderseite und ohne das Wort GTD,
`/mein/` zeigt 1.3.0 mit Stand 8f00e03. Das Wiki hat die neuen Abschnitte auf
Deutsch und Englisch, die Links dorthin und alle Bilder funktionieren.

Der eingebaute Browser der Claude-App konnte den Service Worker nicht
registrieren („unknown error occurred when fetching the script“). In einem
Edge mit leerem Profil klappt es in beiden Fassungen, `sw.js` ist in Ordnung.
