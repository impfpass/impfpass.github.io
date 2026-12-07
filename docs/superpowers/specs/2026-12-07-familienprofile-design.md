# Familienprofile (Entwurf, 7.12.2026)

## Anlass und Ziel

ImpfPass zeigt auf einem Handy genau eine Person, die zuerst angelegte. Der
User möchte, dass eine App mehrere erwachsene Familienmitglieder führt, jedes
mit eigenen Impfungen, Angaben, Empfehlungen und Erinnerungen. Wem das Handy
gehört, der kümmert sich um alle Profile darauf.

Profile sollen außerdem von Handy zu Handy gehen. Zwei Fälle müssen gehen:

1. Jeder legt auf seinem Handy sein eigenes Profil mit seinen Impfungen an und
   übernimmt danach das Profil des Partners von dessen Handy.
2. Einer legt auf seinem Handy beide Profile mit Impfungen an und gibt beide
   an das Handy des Partners weiter.

Erfolg heißt: Ein Paar hat nach ein paar Minuten auf beiden Handys beide
Profile, und eine später nachgetragene Impfung kommt mit einem erneuten
Weitergeben aufs andere Handy, ohne dass dort etwas verloren geht.

Das Datenmodell ist dafür schon ausgelegt (Spec vom 26.11., Abschnitte 2 und
10): Alles, was zu einer Person gehört, trägt ihre `personId`, die Stores
`ruleStates` und `gtdStates` haben `personId` als Schlüssel, die Sicherung
enthält alle Personen. Die Oberfläche lädt bisher nur die erste
(`loadAll` in `src/app/data/AppData.tsx`).

## Entscheidungen des Users (7.12.2026)

- Erster Schritt nur für Erwachsene. Der Impfkalender für Kinder bleibt
  „Später“ (Spec vom 26.11., Abschnitt 15).
- Der Handy-Besitzer kümmert sich um alle Profile auf seinem Handy.
- Profile lassen sich von einem Handy auf ein anderes übernehmen, einzeln oder
  mehrere auf einmal, in beide Richtungen (die zwei Fälle oben).
- Ein erneuter Import eines Profils, das es auf dem Handy schon gibt, führt
  zusammen und ersetzt nicht. Vorher zeigt eine Vorschau, was sich ändert.
  Hingenommen: Ein auf einem Handy gelöschter Eintrag kommt beim nächsten
  Import vom anderen Handy zurück.
- Profile gehen als Datei von Handy zu Handy, über das Teilen-Menü (AirDrop,
  Nachrichten, Mail und so weiter). Keine QR-Codes zwischen Handys.
- Gewechselt wird über den Namen im Kopf der App (Variante A der Skizze vom
  7.12.): Antippen öffnet die Liste der Profile. Verwaltet werden die Profile
  in den Einstellungen.
- Erinnerungen an sein GTD übergibt nur sein iPhone, kein zweites Gerät.

Die übrigen Punkte dieses Entwurfs, ausdrücklich die mit *(Festlegung
Claude)*, hat Claude ergänzt. Der User hat sie im Gespräch gesehen und nicht
widersprochen, freigegeben sind sie erst mit diesem Entwurf.

## Ziele, Nicht-Ziele, Anti-Ziele

Ziele:

- mehrere Profile auf einem Handy, Wechsel von jeder Seite aus,
- Profile anlegen, bearbeiten, löschen,
- Profile als Datei weitergeben und übernehmen, mit Zusammenführen und
  Vorschau,
- Übernehmen von Profilen auch schon bei der Einrichtung,
- in der eigenen Fassung: GTD-Erinnerungen für alle Profile, mit dem Namen im
  Titel,
- beide Fassungen, Wiki auf Deutsch und Englisch ergänzt.

Nicht-Ziele:

- Impfkalender und Empfehlungen für Kinder. Ein Profil unter 18 Jahren bleibt
  möglich und zeigt wie heute „ImpfPass berechnet Empfehlungen ab 18 Jahren.“
- automatischer Abgleich zwischen Handys, Server (Nicht-Ziel der Spec vom
  26.11.),
- QR-Codes von Handy zu Handy,
- Weitergeben von Löschungen: Ein gelöschter Eintrag oder eine
  zurückgenommene Entscheidung wird beim Zusammenführen nicht gelöscht,
- Zusammenführen einzelner Felder: Bei Person, Impfung und Entscheidung gilt
  jeweils der ganze neuere Datensatz,
- eigene Einstellungen je Profil: Vorlauf, Saison-Tag, Sortierung und
  GTD-Adresse gelten für das ganze Handy,
- Schutz einzelner Profile vor anderen Nutzern des Handys (PIN und Ähnliches),
- Hinweise in der Profilliste, dass bei einem anderen Profil etwas fällig ist
  *(Festlegung Claude: später, falls gewünscht)*,
- Änderungen an der PC-App und an der GTD-Übernahmeseite.

Anti-Ziele, also was trotz funktionierender Technik ein Fehlschlag wäre:

- Eine bestehende Installation verliert nach dem Update Daten oder zeigt eine
  andere Person als vorher.
- Die `ref` einer GTD-Erinnerung ändert sich. Dann entstehen im GTD doppelte
  Aktionen (`CLAUDE.md`). Der Name kommt nur in den Titel, nie in die `ref`.
- Ein Import verliert stillschweigend einen Eintrag, der nur auf dem
  empfangenden Handy steht.
- Impfungen, Angaben oder Entscheidungen landen beim falschen Profil, etwa
  beim Import vom PC oder beim Zusammenführen.
- Einstellungen des Handys, vor allem die GTD-Adresse, verlassen das Handy in
  einer Profil-Datei.
- Die öffentliche Fassung erwähnt GTD.

## Wege (erwogen und gewählt)

Weitergabe zwischen Handys:

- **Datei über das Teilen-Menü (gewählt).** Nutzt Speichern und Einlesen der
  Sicherung, deckt beide Fälle ab, auch über Entfernung. Mit AirDrop geht die
  Datei direkt von Handy zu Handy, bei Nachrichten und WhatsApp durchgehend
  verschlüsselt, bei Mail nicht. Auf dem iPhone landet die empfangene Datei
  zuerst in „Dateien“.
- QR-Codes von Handy zu Handy. Nichts verlässt die beiden Handys, aber beide
  müssen beieinander sein. Ein Profil mit 40 Impfungen bräuchte geschätzt fünf
  bis zehn Codes, das Übertragungsformat müsste um Profil, Kennungen und
  Entscheidungen wachsen, und Codes anzeigen kann bisher nur die PC-App.
- Beides: doppelte Arbeit und doppelte Tests für dieselbe Aufgabe.

Erneuter Import:

- **Zusammenführen (gewählt).** Nichts geht verloren. Gelöschtes kommt
  zurück, fällt aber auf und ist schnell wieder gelöscht.
- Ersetzen. Einfach, aber was nur auf dem empfangenden Handy steht, geht
  verloren. Eine verlorene Impfung merkt man vielleicht erst beim Arzt.

Wechsel zwischen Profilen:

- **Name im Kopf, Antippen öffnet die Liste (Variante A, gewählt).** Wechsel
  von jeder Seite aus, der Name zeigt immer, wessen Impfpass man sieht.
- Wechsel nur in den Einstellungen (Variante B). Bei häufigem Wechsel jedes
  Mal der Umweg über die Einstellungen.

## Profile in der App

### Welches Profil angezeigt wird

Die App zeigt immer genau ein Profil. Welches, merkt sie sich in den
Einstellungen als `activePersonId` *(Festlegung Claude)*. Fehlt die Angabe
oder gibt es das Profil nicht mehr, zeigt sie das zuerst angelegte. Eine
bestehende Installation zeigt nach dem Update also dieselbe Person wie vorher.

Übersicht, Impfliste, „Neue Impfung“, Empfehlungen, Entscheidungen, die
„Neu“-Hinweise der Regeln und das Profil in den Einstellungen beziehen sich
auf das angezeigte Profil. Die „Neu“-Hinweise entstehen wie heute pro Person
und erscheinen, wenn man das Profil anzeigt.

Die Anrede mit „du“ bleibt überall *(Festlegung Claude)*. Sie meint die
Person, deren Impfpass gerade angezeigt wird. Der Name im Kopf macht das
klar.

### Kopf und Wechsel

Der Kopf zeigt „ImpfPass“ und den Namen des angezeigten Profils mit einem
Pfeil nach unten, auch wenn es nur ein Profil gibt *(Festlegung Claude: So
findet man das Hinzufügen)*. Antippen öffnet eine Liste („Wessen
Impfpass?“):

```
Wessen Impfpass?
  Anna                ✓
  Ben
  + Profil hinzufügen
  ⚙ Profile verwalten
```

- Antippen eines Namens wechselt das Profil, schließt die Liste und führt zur
  Übersicht *(Festlegung Claude: Detailseiten einer Impfung gehören zum
  vorigen Profil)*.
- „Profil hinzufügen“ öffnet das Anlegen (unten).
- „Profile verwalten“ führt zum Abschnitt „Profile“ in den Einstellungen.
- Die Liste ist ein Dialog mit Fokusführung wie die übrigen Dialoge der App.
  Der Knopf im Kopf hat einen Namen für Screenreader, der das angezeigte
  Profil nennt.

### Einstellungen

Oben steht ein neuer Abschnitt „Profile“:

- alle Profile, das angezeigte markiert, die anderen mit „Anzeigen“,
- „Profil hinzufügen“, „Profile weitergeben“, „Profile übernehmen“,
- pro Profil „Löschen“, solange es mehr als ein Profil gibt *(Festlegung
  Claude: Ohne Profil gäbe es nur den Weg zurück in die Einrichtung)*.

Die Abschnitte für Name, Geburtsdatum, Blutgruppe und für die Angaben (Fragen
zu Erkrankungen, FSME, Beruf) nennen den Namen des angezeigten Profils in der
Überschrift. Vorlauf, GTD-Übergabe, Übertragung vom PC und Sicherung gelten
für das ganze Handy und bleiben, wie sie sind. Die Übertragung vom PC nennt
das Profil, zu dem die Impfungen kommen.

### Profil anlegen

Das Anlegen fragt wie die Einrichtung Name und Geburtsdatum, danach die
Angaben. Danach zeigt die App das neue Profil mit leerer Übersicht. Impfungen
kommen wie gewohnt dazu: von Hand, vom PC oder per „Profile übernehmen“.

### Profil löschen

Löschen geht nur nach einer Rückfrage. Sie nennt den Namen, die Zahl der
Impfungen und dass sich das nur mit einer Sicherung rückgängig machen lässt.
Gelöscht werden Profil, Impfungen, Entscheidungen und Regel-Stand. War das
gelöschte Profil angezeigt, zeigt die App danach das zuerst angelegte der
übrigen.

In der eigenen Fassung kommt hinzu: Die Rückfrage sagt, dass die
Erinnerungen dieses Profils bei der nächsten GTD-Übergabe zurückgezogen
werden. Der GTD-Stand des Profils bleibt dafür erhalten, bis diese Übergabe
gelaufen ist (siehe „GTD-Übergabe“).

### Einrichtung

Die Einrichtung bleibt, wie sie ist (Name, Geburtsdatum, Angaben, Wie
möchtest du anfangen?). Unten, neben „Du hast schon eine Sicherung von
ImpfPass?“, kommt „Profile übernehmen“ dazu. Wer dort Profile übernimmt,
überspringt die Einrichtung. Im Fall 2 startet das Handy des Partners so
gleich mit beiden Profilen, ohne dass er sein eigenes doppelt anlegt.

## Profile weitergeben und übernehmen

### Weitergeben

„Profile weitergeben“ zeigt alle Profile zum Ankreuzen, das angezeigte
vorausgewählt, und erzeugt eine Datei. Sie geht wie die Sicherung über das
Teilen-Menü hinaus, sonst als Download (`saveFile` in `src/lib`).

Die Datei enthält für die gewählten Profile die Person, ihre Impfungen und
ihre Entscheidungen. Sie enthält keine Einstellungen, keinen Regel-Stand und
keinen GTD-Stand. Sie hat ein eigenes Format, etwa `impfpass-profiles` mit
eigener Version, damit sie sich von einer Sicherung unterscheiden lässt
*(Festlegung Claude)*. Dateiname mit „Profile“ und dem Datum, ohne Namen der
Personen *(Festlegung Claude)*.

### Übernehmen

„Profile übernehmen“ lässt eine Datei auswählen. Gelesen werden
Profil-Dateien und vollständige Sicherungen. Aus einer Sicherung kommen nur
Profile, Impfungen und Entscheidungen, nie ihre Einstellungen. Die Prüfungen
der Sicherung gelten auch hier: Größe, Format, Version, unbekannte
Krankheiten aus einer neueren App.

Danach zeigt die Vorschau jedes Profil der Datei zum Ankreuzen, alle
vorausgewählt:

```
Anna        2 neue Impfungen, 1 geänderte, Angaben geändert
            1 Impfung doppelt eingetragen: 03.10.2026 Influvac Tetra
              [x] zusammenlegen
Ben (neu)   23 Impfungen
Clara       nichts Neues
```

„Übernehmen“ führt die angekreuzten Profile zusammen und meldet, was
passiert ist. Abbrechen ändert nichts.

Gibt es auf dem Handy schon ein Profil mit demselben Namen und
Geburtsdatum, aber anderer Kennung, weist die Vorschau darauf hin. Das kommt
vor, wenn jemand das Profil eines anderen vorher von Hand angelegt hat. Das
gelieferte Profil kommt trotzdem als eigenes dazu, und man kann eines der
beiden löschen *(Festlegung Claude)*.

Wählt jemand unter „Sicherung wiederherstellen“ eine Profil-Datei, erklärt
die Fehlermeldung, dass das keine Sicherung ist, und verweist auf „Profile
übernehmen“. Das Wiederherstellen einer Sicherung ersetzt weiterhin alles.

### Regeln des Zusammenführens

- Ein Profil erkennt die App an seiner Kennung (`Person.id`). Ohne Treffer
  kommt es neu dazu, mit derselben Kennung wie auf dem anderen Handy. So
  erkennt auch ein späterer Import es wieder.
- Impfungen: Treffer über `Vaccination.id`. Gibt es sie nur in der Datei,
  kommt sie dazu. Gibt es sie auf beiden Seiten, gilt die mit dem neueren
  `updatedAt`, bei Gleichstand die vorhandene. Impfungen, die nur auf dem
  Handy stehen, bleiben.
- Person (Name, Geburtsdatum, Blutgruppe, Rhesus, Angaben): Es gilt der
  ganze Datensatz mit dem neueren Änderungszeitpunkt. Dafür bekommt `Person`
  ein neues Feld `updatedAt`, das jedes Speichern des Profils setzt. Fehlt es
  (ältere Daten), zählt `createdAt`.
- Entscheidungen: Treffer über Person und Empfehlung. Es gilt die mit dem
  neueren `at`. Entscheidungen, die nur auf dem Handy stehen, bleiben.
- Doppelt eingetragene Impfungen *(Festlegung Claude)*: Tragen beide
  Partner dieselbe Impfung auf ihrem Handy ein, entstehen zwei Einträge mit
  verschiedener Kennung. Ohne Erkennung kämen beide bei jedem Austausch auf
  beide Handys, und weil Löschungen nicht weitergehen, würde man sie nie
  los. Deshalb gilt: Eine Impfung aus der Datei ohne Treffer über die
  Kennung, die nach der Regel des PC-Imports möglicherweise dieselbe ist wie
  eine Impfung des Profils auf dem Handy ohne Treffer in der Datei
  (`isPossibleDuplicate` in `src/core/import/duplicates.ts`: gleiches Datum
  in der gröberen Genauigkeit, mindestens eine gemeinsame Krankheit), gilt
  als doppelt eingetragen. Die Vorschau zeigt solche Paare mit Datum und
  Bezeichnung, vorausgewählt zum Zusammenlegen, abwählbar („beide
  behalten“). Zusammengelegt bleibt ein Eintrag: Inhalt des Eintrags mit dem
  neueren `updatedAt`, Kennung die kleinere der beiden. So landen beide
  Handys bei derselben Kennung, egal in welcher Reihenfolge sie importieren.
  Nur eindeutige Paare werden so behandelt; passt eine Impfung zu mehreren,
  kommt sie wie bisher dazu, und die Vorschau weist darauf hin.
- Eine Impfung oder Entscheidung gehört nach dem Zusammenführen immer zu dem
  Profil, dessen Kennung sie in der Datei trägt.
- Was unverändert bleibt, zählt die Vorschau nicht.

Ältere Fassungen der App müssen Sicherungen der neuen weiterhin lesen können.
Die Schemas lassen unbekannte Felder heute schon weg, `updatedAt` stört also
nicht. Die neue Fassung liest alle bisherigen Sicherungen.

## GTD-Übergabe (nur eigene Fassung)

- Die Erinnerungen entstehen für alle Profile, nicht nur für das angezeigte.
  Der Hinweis „n Erinnerungen noch nicht im GTD“ zählt alle zusammen, und eine
  Übergabe nimmt alle mit, in einem Link oder Text. Das Format der Übergabe
  und die Übernahmeseite im GTD bleiben, wie sie sind: Sie kennen nur `ref`s.
- Der GTD-Stand bleibt pro Person (`gtdStates`, Schlüssel `personId`). Eine
  Übergabe schreibt den Stand jeder beteiligten Person fort.
- Der Titel jeder Erinnerung beginnt mit dem Namen der Person, auch wenn es
  nur ein Profil gibt *(Festlegung Claude: Ein zweites Profil kann jederzeit
  per Import dazukommen, dann sollen die Titel nicht noch einmal wechseln)*.
  Den genauen Wortlaut legt der Plan fest, der User sieht ihn vor dem Bauen.
  Beschreibung und Checkliste bleiben.
- Weil sich die Titel ändern, gelten nach dem Update alle bisher übergebenen
  Erinnerungen einmal als geändert und gehen bei der nächsten Übergabe als
  Aktualisierung hinaus. Die GTD-App erkennt sie an der `ref`, legt nichts
  doppelt an und lässt erledigte oder gelöschte Aktionen in Ruhe.
- Die `ref` bleibt unverändert (`refOf` in `src/core/gtd/reminders.ts`).
- Ein gelöschtes Profil hat keine Erinnerungen mehr. Alles, was für es schon
  übergeben war, geht bei der nächsten Übergabe als Rückzug hinaus. Danach
  verschwindet sein GTD-Stand.
- Ein übernommenes Profil ist für dieses Handy neu. Seine Erinnerungen gehen
  ins GTD dieses Handys.
- Wiederherstellen einer Sicherung *(Festlegung Claude)*: Der GTD-Stand
  beschreibt, was im GTD steht, nicht die Daten der App. Ein Wiederherstellen
  lässt ihn deshalb stehen, statt ihn wie bisher zu leeren. Für Profile, die
  in der Sicherung stehen, vergleicht die nächste Übergabe wie gewohnt. Für
  Profile, die die Sicherung nicht kennt, zieht sie alles zurück, wie bei
  einem gelöschten Profil. Sonst blieben deren Erinnerungen für immer im GTD,
  etwa nach dem Wiederherstellen einer Sicherung von vor dem Anlegen des
  Partners. Auf einem neuen Gerät gibt es wie bisher keinen GTD-Stand.
- Ins selbe GTD übergibt nur ein Gerät, beim User nur sein iPhone (vom User
  am 7.12. bestätigt). Deshalb braucht es keine Regel, welches Gerät für
  welches Profil übergibt. Zum Hintergrund: Die `ref`s eines Profils
  sind auf allen Geräten gleich, weil ein übernommenes Profil seine Kennung
  behält. Jedes Gerät vergleicht aber nur mit seinem eigenen GTD-Stand.
  Übergäben zwei Geräte dieselben Profile ins selbe GTD, könnte ein Gerät
  eine Aktion zurückziehen, die das andere noch für gültig hält, oder eine
  zurückgezogene wieder öffnen.

Texte der eigenen Fassung stehen in `TG` (GTD) oder `TP`, alle übrigen in
`T` (`src/texts.ts`).

## Wiki, Tour, Release

- Wiki: „Bedienung“ und „Using ImpfPass“ bekommen einen Abschnitt zu
  Profilen (wechseln, anlegen, löschen, weitergeben, übernehmen, was beim
  Zusammenführen passiert). „So funktioniert ImpfPass“ und „How ImpfPass
  works“ nennen die Profil-Datei neben der Sicherung. Kein GTD, kein
  `/mein/` (`scripts/wiki/checkWiki.ts`). Bilder nur, wo sie helfen, mit
  Testdaten.
- Tour: bleibt, wie sie ist *(Festlegung Claude)*.
- README: ein Satz zu Familienprofilen in der Liste der Funktionen.
- Release 1.2.0 nach dem Merge, Notizen auf Deutsch und Englisch, vom User
  freigegeben (`CLAUDE.md`, „Release machen“).
- Dev-Log unter `docs/dev-log/`.

## Rahmen aus dem Projekt

- Alle sichtbaren Texte in `src/texts.ts`.
- Gate vor jedem Commit: `npm run lint && npm run typecheck && npm test &&
  npm run build`.
- Tests zuerst. Besonders abzusichern: die Regeln des Zusammenführens, dass
  sich keine `ref` ändert, dass eine bestehende Installation dieselbe Person
  zeigt, dass ein Import vom PC beim angezeigten Profil landet, dass keine
  Einstellung in die Profil-Datei gerät.
- Keine Änderung am Schema der IndexedDB nötig: `activePersonId` ist ein
  neues optionales Feld der Einstellungen, `updatedAt` ein neues optionales
  Feld der Person.

## Was dem Bauenden überlassen bleibt

Aufteilung in Komponenten und Dateien; wie `AppData` die Daten aller Profile
lädt und hält; genaue Gestalt von Vorschau, Liste und Rückfragen im Rahmen
der Skizzen; Name und Aufbau des Formats der Profil-Datei im Rahmen von
„Weitergeben“; ob Sicherung und Profil-Datei Code für Prüfung und Einlesen
teilen; Auswahl weiterer Testfälle.
