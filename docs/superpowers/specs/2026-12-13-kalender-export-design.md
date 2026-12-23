# Erinnerungen im Kalender (Entwurf, 13.12.2026)

## Anlass und Ziel

Erinnerungen „Termin beim Arzt ausmachen“ berechnet bisher nur die eigene
Fassung unter `/mein/`, und sie gehen nur an die GTD-App des Users. Wer die
öffentliche Fassung nutzt, bekommt keine Erinnerung. Er muss selbst in die App
schauen, ob etwas gelb oder rot ist.

Release 1.3 soll das ändern: Die Erinnerungen lassen sich als Kalenderdatei
(.ics) speichern und in den Kalender des Handys übernehmen. Der Kalender
erinnert dann mit einem Alarm. Die Spec vom 26.11. hat das als „Phase 2“
vorgesehen (Abschnitte 4.2 und 15).

Erfolg heißt: Jemand ohne GTD-App schaltet in den Einstellungen „Kalender“
ein, tippt auf einen Knopf und hat danach alle bekannten Erinnerungen im
Kalender. Trägt er später eine Impfung ein, sagt ihm ImpfPass, welche Termine
neu sind und welche er im Kalender löschen kann. Nach einem Jahr stehen keine
veralteten oder doppelten Termine im Kalender.

## Entscheidungen des Users (10. bis 13.12.2026)

- Der Export kommt in die öffentliche Fassung und ist für andere Nutzer
  gedacht.
- „Mit Gedächtnis“: ImpfPass merkt sich, was schon im Kalender ist, zeigt
  Neues und nennt Weggefallenes zum Löschen von Hand.
- In den Einstellungen gibt es einen Abschnitt „Erinnerungen“ mit der Wahl
  Aus, Kalender oder GTD (GTD nur unter `/mein/`). Es gibt ein Ziel, nicht
  beide zugleich. Die Skizze dazu steht unten.
- Übersicht und Eingabeformular zeigen den Hinweis passend zum gewählten Ziel,
  bei „Aus“ nichts.
- Solange nichts gewählt ist, zeigt die Übersicht eine unauffällige Zeile „An
  Impfungen erinnern lassen?“. Nach „Aus“ erscheint sie nie wieder.
- Wer heute eine GTD-Adresse eingetragen hat, gilt ohne weiteres Zutun als
  „GTD“.
- Beim Wechsel des Ziels bleiben beide Gedächtnisse erhalten.
- Aufbau: gemeinsamer Kern, getrennte Gedächtnisse (siehe „Wege“).
- Kein Test auf Android. Die Testseite ist entfernt.

Die übrigen Punkte, ausdrücklich die mit *(Festlegung Claude)*, hat Claude
ergänzt. Freigegeben sind sie erst mit diesem Entwurf.

## Was der Test auf dem iPhone gezeigt hat (10. bis 13.12.2026)

Eine Wegwerf-Seite hat eine .ics-Datei mit zwei Terminen auf vier Arten
ausgegeben, in Safari und als App vom Home-Bildschirm:

| Weg | Ergebnis |
|---|---|
| Teilen-Menü (`navigator.share` mit Datei) | nur das Teilen-Menü |
| Download (`a.download` mit Blob) | Kalender-Vorschau mit „Alle hinzufügen“ und Wahl des Kalenders |
| Blob-Adresse direkt öffnen | wie Download |
| `data:`-Adresse | nichts |

Der Download funktioniert in Safari und in der App vom Home-Bildschirm
gleich. Im Kalender kamen an: ganztägige Termine, Hinweis um 9 Uhr, Notizen
mit Umlauten und Zeilenumbrüchen.

Ein zweiter Import derselben Termine (gleiche `UID`, höhere `SEQUENCE`,
anderer Titel) hat nichts geändert: keine doppelten Termine, aber auch kein
neuer Titel. Der iPhone-Kalender erkennt einen Termin an der `UID` wieder und
ignoriert ihn dann.

Für andere Kalender gibt es nur Berichte aus dem Netz, und die widersprechen
sich: Google beschreibt den Import nur für die Webseite am PC. Ob die
Kalender-Apps auf Android eine .ics-Datei öffnen, hängt von Gerät und App ab.
Dort können beim erneuten Import auch doppelte Termine entstehen.

## Ziele, Nicht-Ziele, Anti-Ziele

Ziele:

- Erinnerungen in beiden Fassungen berechnen,
- Wahl des Ziels in den Einstellungen,
- Seite „In den Kalender übernehmen“ mit Liste, Knopf und Gedächtnis,
- Hinweis in Übersicht und Eingabeformular,
- alle Profile in einer Datei,
- Wiki auf Deutsch und Englisch, README und Info-Seite ergänzt.

Nicht-Ziele:

- andere Formate als .ics (.vcs ist veraltet, CSV braucht Handarbeit),
- Links wie „In Google Kalender eintragen“, weil sie die Daten an den Anbieter
  schicken,
- ein Kalender-Abo, das sich selbst auffrischt (bräuchte einen Server),
- Termine im Kalender ändern oder löschen, ohne dass der Nutzer es selbst tut,
- eine Rückmeldung des Kalenders: Als übernommen gilt, was gespeichert wurde,
- der eigentliche Impftermin beim Arzt. Die Datei enthält nur die Erinnerung,
  einen Termin auszumachen,
- noch einmal erinnern, wenn ein Kalendertermin verstrichen ist. Die Übersicht
  zeigt weiter Gelb und Rot,
- beide Ziele zugleich,
- Änderungen an der GTD-Übergabe selbst, an der PC-App und an der Tour,
- Test auf Android. Das Wiki sagt, dass der Weg mit dem iPhone-Kalender
  geprüft ist.

Anti-Ziele, also was trotz funktionierender Technik ein Fehlschlag wäre:

- Die `ref` einer Erinnerung oder ihr Text für die GTD-App ändert sich. Dann
  entstehen im GTD doppelte Aktionen, oder alle Aktionen gehen noch einmal
  hinüber.
- Die Bildung der `UID` ändert sich später. Dann gelten alle Termine im
  Kalender als weggefallen und alle Erinnerungen als neu.
- Ein Update der STIKO-Regeln oder ein anderer Text in der Beschreibung macht
  aus allen Terminen „geändert“, und der Nutzer soll alles löschen und neu
  importieren.
- Die öffentliche Fassung erwähnt GTD oder enthält dessen Texte.
- Jemand, der keine Erinnerungen will, wird in der App dauernd dazu gedrängt.
- Die Datei verlässt das Gerät, ohne dass der Nutzer es ausgelöst hat.

## Wege (erwogen und gewählt)

Umgang mit Änderungen:

- Einfacher Export: Jeder Export enthält alle Erinnerungen. Wenig Arbeit, aber
  erledigte Termine bleiben stehen, und außerhalb des iPhones drohen doppelte.
- **Mit Gedächtnis (gewählt vom User).** ImpfPass merkt sich je Termin, was
  exportiert ist, und zeigt nur den Unterschied.

Aufbau im Code:

- Kalender eigenständig daneben, mit eigener Kopie von Berechnung und
  Vergleich. Jede Korrektur an den Erinnerungen fiele doppelt an.
- **Gemeinsamer Kern, getrennte Gedächtnisse (gewählt).** Die Berechnung der
  Erinnerungen wandert aus `src/core/gtd` in einen neutralen Teil, den beide
  Ziele nutzen. Der Kalender bekommt einen eigenen Speicher. Der GTD-Stand
  bleibt, wie er ist, nichts wird umgewandelt.
- Ein Gedächtnis für beide Ziele. Aufgeräumter, aber die Datenbank müsste
  umgebaut und der vorhandene GTD-Stand umgewandelt werden.

Ausgabe der Datei:

- **Download (gewählt nach dem Test).** `saveFile(file, { preferShare: false })`
  aus `src/lib/saveFile.ts` geht denselben Weg. Ein Unterschied: Die
  Testseite hat die Blob-Adresse erst nach 60 Sekunden freigegeben,
  `saveFile` tut es nach 10. Ob die Kalender-Vorschau die Adresse so lange
  braucht, ist nicht geprüft. Der Kalender-Export hält sie deshalb 60 Sekunden
  wie im Test *(Festlegung Claude)*. Sicherung und PC-App behalten ihr
  Verhalten.
- Teilen-Menü: auf dem iPhone ein Umweg, der Kalender taucht dort nicht
  verlässlich auf.

## Ziel der Erinnerungen

`Settings` bekommt ein Feld `reminderTarget?: "off" | "calendar" | "gtd"`.
Fehlt es, ist nichts gewählt. Das Feld gehört zu den Einstellungen und kommt
mit in die Sicherung.

Welches Ziel gilt *(Festlegung Claude)*:

- Eigene Fassung: Der gespeicherte Wert gilt. Fehlt er und ist eine
  GTD-Adresse eingetragen, gilt „GTD“. Fehlt beides, ist nichts gewählt. So
  ändert sich für den User nach dem Update nichts, und es wird nichts
  umgeschrieben.
- Öffentliche Fassung: „Aus“ und „Kalender“ gelten wie gespeichert. Der Wert
  „gtd“, etwa aus einer Sicherung der eigenen Fassung, zählt als nicht
  gewählt.

Die Entscheidung steht an einer Stelle im Kern und ist getestet. Alle
Oberflächen fragen dort.

### Einstellungen

Der Abschnitt „Erinnerungen“ sieht so aus:

```
Erinnerungen

Wohin sollen Erinnerungen gehen?
[ Aus ]  [ Kalender ]  [ GTD ]        ← GTD nur unter /mein/

Vorlauf                               [ 6 Monate      ▾ ]
Saison-Tag                            [ 1. September  ▾ ]

Bei „Kalender“:
  Die Erinnerungen kommen als Kalenderdatei (.ics) in den
  Kalender deines Handys. ImpfPass merkt sich, was schon
  drin ist.
  > In den Kalender übernehmen

Bei „GTD“:
  Adresse der Übernahmeseite  [ https://…              ]
  > Ins GTD übernehmen
```

- Die Wahl nutzt `ChoiceGroup` und speichert sofort, wie Vorlauf und
  Saison-Tag heute.
- Vorlauf und Saison-Tag bleiben bei jeder Wahl sichtbar. Sie steuern auch die
  Farben der Übersicht.
- Der heutige eigene Abschnitt „GTD-Übergabe“ entfällt. Adressfeld und Link
  stehen unter der Wahl, sobald „GTD“ gewählt ist. Die Bezeichnung „GTD“ der
  Wahl und alles darunter kommen aus `TG` über `@/app/gtd/feature`.
- Ist „GTD“ gewählt und keine Adresse eingetragen, verhält sich die Übergabe
  wie heute ohne Adresse.
- Solange nichts gewählt ist, ist keine der Möglichkeiten markiert.

### Übersicht und Eingabeformular

- Ziel „Kalender“: Hinweis „2 Änderungen für deinen Kalender“ mit Knopf „In
  den Kalender übernehmen“, sobald es Neues oder zu Löschendes gibt. Gezählt
  wird beides zusammen.
- Ziel „GTD“: der heutige Hinweis, unverändert.
- „Aus“: nichts.
- Nichts gewählt: In der Übersicht steht die Zeile „An Impfungen erinnern
  lassen?“ als Link auf den Abschnitt in den Einstellungen, ohne Rahmen und
  Knopf. Sie erscheint nur, wenn es für eines der Profile mindestens eine
  Erinnerung gäbe *(Festlegung Claude)*. Im Eingabeformular steht sie nicht.

## Erinnerungen für den Kalender

Es sind dieselben Erinnerungen wie fürs GTD (Spec vom 26.11., Abschnitt 9.1):
je anstehender Impfung eine, für Saison-Impfungen drei Saisons, dazu die
Sammel-Erinnerung „Beim nächsten Arztbesuch nach Impfungen fragen“
*(Festlegung Claude: auch die Sammel-Erinnerung; sie landet als Termin am
nächsten Tag)*. Vorlauf und Saison-Tag gelten wie eingestellt. Alle Profile
kommen in eine Datei, der Name steht vorn im Titel.

Die Texte unterscheiden sich an zwei Stellen von denen fürs GTD *(Festlegung
Claude)*:

- Die Checkliste nennt keine „Kalender-Aktion“. Vorschlag: „Termin beim Arzt
  ausmachen“, „Impfpass zum Termin mitnehmen“, „Nach der Impfung in ImpfPass
  eintragen“.
- Der Hinweis auf die Quelle darf nicht „, Stand “ enthalten, weil die Prüfung
  der öffentlichen Fassung daran die eigene erkennt (`vite/editionCheck.ts`).
  Vorschlag: „… (STIKO-Empfehlungen 2026).“

Deshalb bekommt die Berechnung ihre Texte übergeben. Die Kalender-Texte stehen
in `T`, die GTD-Texte bleiben in `TG`. Mit den GTD-Texten liefert die
Berechnung Zeichen für Zeichen dasselbe wie heute. Die vorhandenen Tests in
`src/core/gtd/reminders.test.ts` sichern das und laufen ohne inhaltliche
Änderung weiter.

Berechnet und verglichen wird nur für das geltende Ziel: bei „Kalender“ mit
den Kalender-Texten, bei „GTD“ mit den GTD-Texten, sonst gar nicht. Ausnahme
ist die Frage, ob die Zeile „An Impfungen erinnern lassen?“ erscheint.

Das andere Gedächtnis ruht dabei. Es wird nicht gegen eine leere Liste
verglichen, denn `pendingChangesAll([], …)` würde daraus Rückzüge für alles
machen. Für ein Ziel, das nicht gilt, gibt es also weder Änderungen noch
Hinweis noch Übergabe:

- Was im Kalender oder im GTD steht, bleibt beim Wechsel dort (Entscheidung
  des Users). Wechselt man zurück, gilt nur als neu oder weggefallen, was sich
  inzwischen geändert hat.
- Die Seite `#/gtd` zeigt, wenn „GTD“ nicht das Ziel ist, nur einen Hinweis
  mit Link zu den Einstellungen, so wie `#/kalender` im umgekehrten Fall.
- Stehen im Kalender-Gedächtnis noch Termine von heute an und ist „Kalender“
  nicht mehr das Ziel, sagt der Abschnitt in den Einstellungen unter der Wahl:
  „In deinem Kalender stehen noch 5 Termine von ImpfPass. Sie bleiben dort,
  bis du sie löschst.“ *(Festlegung Claude)*. Darunter führt „Termine
  ansehen“ zu `#/kalender`. Dort stehen diese Termine unter „Noch in deinem
  Kalender“ mit dem Knopf „Im Kalender gelöscht“; danach vergisst ImpfPass
  sie, und der Hinweis ist weg. *(Nachtrag 15.12.2026 auf Wunsch des Users:
  Ohne Liste blieb der Hinweis bei Terminen bis 2056 jahrzehntelang stehen,
  auch wenn sie längst gelöscht waren.)*

### Der Termin im Kalender

Jede Erinnerung wird ein ganztägiger Termin:

- Tag: der Erinnerungstag. Ist er heute, vorbei oder „sofort“, landet der
  Termin auf morgen *(Festlegung Claude, anders als im Gespräch: dort hieß es
  „heute“. Bei einem Termin von heute wäre der Alarm um 9 Uhr meist schon
  vorbei)*.
- Titel: wie fürs GTD, etwa „Anna: Impfung gegen Gürtelrose, 1. Dosis, Termin
  beim Arzt ausmachen“.
- Notizen: die Beschreibung, eine Leerzeile, dann die Checkliste, jede Zeile
  mit „- “ davor.
- Alarm am Tag selbst um 9 Uhr.
- Der Termin blockiert keine Zeit.

Die Datei heißt `impfpass-erinnerungen.ics`, Typ `text/calendar`, UTF-8. Ihr
Aufbau entspricht der getesteten Testdatei:

```
BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//ImpfPass//Erinnerungen//DE
CALSCALE:GREGORIAN
METHOD:PUBLISH
BEGIN:VEVENT
UID:<uid>@impfpass.github.io
DTSTAMP:<jetzt in UTC, 20261213T190000Z>
DTSTART;VALUE=DATE:20270901
DTEND;VALUE=DATE:20270902
SUMMARY:<Titel>
DESCRIPTION:<Notizen>
TRANSP:TRANSPARENT
BEGIN:VALARM
ACTION:DISPLAY
DESCRIPTION:<Titel>
TRIGGER:PT9H
END:VALARM
END:VEVENT
END:VCALENDAR
```

Pflicht nach RFC 5545: Zeilenenden CRLF, in Texten `\`, `;`, `,` und
Zeilenumbrüche maskiert, Zeilen nach höchstens 75 Oktetten umbrochen, ohne ein
UTF-8-Zeichen zu zerteilen. `DTEND` ist der Folgetag, auch über Monats- und
Jahresgrenzen. Die Datei entsteht in einer reinen Funktion im Kern, ohne
Bibliothek.

### Kennung und Gedächtnis

Weil der Kalender einen Termin mit bekannter `UID` nicht ändert, bekommt eine
Erinnerung mit anderem Tag eine neue `UID`. Sie entsteht aus `ref` und dem
Erinnerungstag vor dem Verschieben auf morgen:
`sha256Hex(JSON.stringify([ref, day]))`, davon die ersten 24 Zeichen
*(Festlegung Claude)*. Die Bildung darf sich nie ändern; das kommt wie bei der
`ref` in `CLAUDE.md`.

Titel, Beschreibung und Checkliste gehen nicht ein. Ändert sich nur dort
etwas, bleibt der Termin im Kalender, wie er ist. Das gilt für eine neue
Ausgabe der STIKO-Empfehlungen, für später umformulierte Texte und für ein
umbenanntes Profil: Dessen Termine tragen im Kalender weiter den alten Namen.
Das ist hingenommen, weil sonst schon ein korrigierter Tippfehler alle Termine
der Person in beide Listen brächte. Auch ein verstrichener Erinnerungstag
ändert nichts, weil der Tag vor dem Verschieben eingeht.

Ein neuer Store `calendarStates` hält je Person, was im Kalender steht:

```ts
interface CalendarExported {
  uid: string;
  title: string;
  /** Tag, auf dem der Termin im Kalender liegt. */
  date: ISODate;
  at: string;
}
interface CalendarState {
  personId: string;
  exported: CalendarExported[];
}
```

Titel und Tag stehen dabei, weil die App weggefallene Termine beim Namen
nennen muss. Die Datenbank geht dafür in beiden Fassungen auf Version 2; das
Upgrade legt nur den Store an. Wie bei `gtdStates` gibt es ein zod-Schema, und
unlesbare Stände fallen weg.

Das Gedächtnis kommt nicht in die Sicherung, und eine Wiederherstellung auf
demselben Gerät lässt es stehen, genau wie den GTD-Stand *(Festlegung Claude,
anders als im Gespräch: dort hieß es, das Gedächtnis komme in die Sicherung)*.
Grund: Es beschreibt den Kalender, nicht die Daten der App. Eine ältere
Sicherung würde es sonst auf einen falschen Stand zurückdrehen. Auf einem
neuen Handy gilt deshalb einmal alles als neu. Der iPhone-Kalender ignoriert
die schon vorhandenen Termine, andere Kalender legen sie womöglich doppelt an.

Der Vergleich:

- **Neu** ist jede aktuelle Erinnerung, deren `UID` in keinem Stand steht.
- **Nicht mehr nötig** ist jeder Eintrag im Gedächtnis, dessen `UID` keine
  aktuelle Erinnerung mehr hat und dessen Tag heute oder später liegt. Liegt
  der Tag in der Vergangenheit, fällt der Eintrag still weg; einen
  verstrichenen Termin muss niemand löschen *(Festlegung Claude)*.
- Eine Erinnerung mit geändertem Tag steht in beiden Listen: der alte Termin
  zum Löschen, der neue zum Übernehmen.
- Ein gelöschtes Profil: Sein Stand bleibt, bis die Termine als gelöscht
  bestätigt sind, wie beim GTD-Stand. Der Dialog „Profil löschen“ sagt bei
  Ziel „Kalender“ sinngemäß: „Die Kalender-Termine dieses Profils nennt
  ImpfPass danach zum Löschen.“

Stellt jemand den Vorlauf oder den Saison-Tag um, ändern sich viele
Erinnerungstage auf einmal, und entsprechend lang werden beide Listen. Das ist
hingenommen.

## Seite „In den Kalender übernehmen“

Die Seite liegt unter `#/kalender` und gibt es in beiden Fassungen.

```
In den Kalender übernehmen

Neu für deinen Kalender
  Anna: Impfung gegen Gürtelrose, 1. Dosis, Termin …        01.09.2027
  Anna: Impfung gegen Grippe, Saison 2027/28, Termin …      01.09.2027

[ Kalenderdatei speichern ]
Auf dem iPhone öffnet sich der Kalender: Tippe dort auf „Alle
hinzufügen“. Auf anderen Geräten öffnest du die gespeicherte Datei
mit deiner Kalender-App. Klappt das nicht, importiere sie am PC in
deinen Kalender.

Nicht mehr nötig
Diese Termine sind erledigt oder haben einen neuen Tag. Lösche
sie in deinem Kalender.
  Ben: Impfung gegen Tetanus, Auffrischung, Termin …        01.03.2027

[ Im Kalender gelöscht ]
```

- „Kalenderdatei speichern“ gibt eine Datei mit genau den neuen Terminen aus.
  Danach gelten sie als im Kalender, und eine Meldung bestätigt das. Schlägt
  das Merken fehl, erscheint die übliche Fehlermeldung.
- „Im Kalender gelöscht“ nimmt die genannten Termine aus dem Gedächtnis
  *(Festlegung Claude, anders als im Gespräch: dort verschwand die Liste mit
  dem nächsten Speichern. Ein eigener Knopf ist nötig, weil es oft nur
  Wegfallendes gibt und dann nichts zu speichern ist)*.
- Die beiden Abschnitte erscheinen nur, wenn sie etwas enthalten.
- Ist nichts offen: „Für deinen Kalender gibt es keine neuen Termine.“ (bis 1.3
  „Dein Kalender ist auf dem neuesten Stand.“) Darunter
  lassen sich alle aktuellen Erinnerungen noch einmal speichern, für den Fall,
  dass die Übernahme im Kalender abgebrochen wurde. Dazu der Hinweis, dass das
  iPhone vorhandene Termine erkennt und andere Kalender sie doppelt anlegen
  können. Gibt es gar keine Erinnerung, entfällt das.
- Ist „Kalender“ nicht das Ziel, steht dort nur ein Hinweis mit Link zu den
  Einstellungen.
- Listen sind nach Tag sortiert und nennen Titel und Tag. Bei einem neuen
  Termin, der auf morgen rutscht, steht „morgen“ statt des Datums.

Die Info-Seite nennt im Satz zum Datenschutz neben der Sicherung auch die
Kalenderdatei als Beispiel für etwas, das das Gerät nur auf eigenen Wunsch
verlässt.

## Aufbau

- `src/core/reminders/`: Berechnung der Erinnerungen und der Typ dazu, aus
  `src/core/gtd/reminders.ts` verschoben, mit den Texten als Parameter. Dazu
  die Entscheidung, welches Ziel gilt.
- `src/core/calendar/`: Bildung der `UID`, Vergleich mit dem Gedächtnis,
  Stände nach Speichern und nach „gelöscht“, Erzeugen der .ics-Datei. Reine
  Funktionen.
- `src/core/gtd/handover.ts` und `src/core/formats/gtd.ts` bleiben.
- `src/app/calendar/`: Seite und Hinweis.
- `src/app/gtd/`: wie heute, über `@/app/gtd/feature` eingebunden. Die
  Schnittstelle `GtdFeature` gibt ihre Texte für die Erinnerungen und die
  Bezeichnung der Wahl heraus; `remindersFor` muss nicht mehr durch sie
  hindurch.
- `AppData` berechnet Erinnerungen in beiden Fassungen, lädt die
  Kalender-Stände und bietet die zwei Aktionen der Seite.
- Alle sichtbaren Texte stehen in `src/texts.ts`: Kalender in `T`, GTD in
  `TG`.

Die Prüfung der öffentlichen Fassung (`vite/editionCheck.ts`) bleibt, wie sie
ist, und muss weiter bestehen.

## Tests

- Kern: Ziel-Entscheidung in beiden Fassungen; `UID` (stabil, ändert sich mit
  dem Tag, nicht mit Titel oder Beschreibung); Vergleich mit allen Fällen
  oben, auch dass das ruhende Gedächtnis keine Änderungen ergibt;
  .ics-Datei (CRLF, Maskierung, Umbruch bei Umlauten, Folgetag am 31.12.,
  Alarm, „morgen“ für Fälliges).
- Unverändert grün: die Tests der Erinnerungen und der GTD-Übergabe.
- Oberfläche: Einstellungen (Wahl, was darunter erscheint, GTD nur in der
  eigenen Fassung), Seite (Listen, beide Knöpfe, alles aktuell, falsches
  Ziel), Hinweise in Übersicht und Formular für jedes Ziel.
- Speicher: Upgrade von Version 1 auf 2 behält alle Daten; Wiederherstellung
  lässt die Kalender-Stände stehen; Sicherung enthält sie nicht.
- Am echten Gerät, sobald die Seite unter `/mein/` läuft, und noch einmal vor
  der Release: die Datei aus der App auf dem iPhone in den Kalender
  übernehmen, als App vom Home-Bildschirm, und die Vorschau dabei länger als
  eine Minute offen lassen.

## Wiki, README, Release

- Wiki: Abschnitt „Erinnerungen im Kalender“ in `Bedienung`, „Calendar
  reminders“ in `Using-ImpfPass`, je ein Satz auf der Startseite und in
  `Zweck`/`Purpose`. Mit dem Hinweis, dass der Weg mit dem iPhone-Kalender
  geprüft ist, und mit dem Umweg über den PC für andere Geräte.
- README: ein Absatz auf Deutsch und Englisch.
- Release 1.3.0 mit Notizen auf Deutsch und Englisch.

## Rahmen aus dem Projekt

- `ref` und Texte der GTD-Erinnerungen ändern sich nicht (`CLAUDE.md`).
- Die öffentliche Fassung enthält weder „GTD“ noch „, Stand “.
- ImpfPass schickt nichts ins Internet; die Datei entsteht im Browser.
- Gate vor jedem Commit: `npm run lint && npm run typecheck && npm test &&
  npm run build`.
- Release erst, wenn nichts mehr offen ist.

## Was dem Bauenden überlassen bleibt

- Namen von Dateien, Funktionen und Typen, auch ob `GtdReminder` umbenannt
  wird,
- der genaue Zuschnitt von `GtdFeature`,
- die endgültigen Texte, soweit hier nur Vorschläge stehen,
- wann verstrichene Einträge aus dem Gedächtnis entfernt werden,
- Gestaltung im Rahmen der vorhandenen Bausteine.
