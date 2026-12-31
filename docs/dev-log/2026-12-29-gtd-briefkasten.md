# Erinnerungen gehen von selbst ins GTD

Stand 29.12.2026, seit diesem Tag auf `main`. Nur die eigene Fassung unter
`/mein/`, die öffentliche bleibt ohne Übergabe.

## Was gebaut ist

Einmal verbinden, mit einem Code aus der GTD-App. Danach schickt ImpfPass neue,
geänderte und weggefallene Erinnerungen verschlüsselt dorthin, solange es offen
ist. Link und Text bleiben.

- `src/core/gtd/letter.ts` und `connection.ts`: Brief und Verbindungscode, mit
  einem Testfall, der bytegleich auch im Repo der GTD-App liegt.
- `src/core/gtd/handover.ts`: jede geschickte Kennung zählt mit, damit nach
  einem Brief ohne Antwort nichts doppelt entsteht und kein Rückzug verloren
  geht.
- Datenbank Version 3 mit `gtdSent` und `gtdConnection`.
- `src/app/gtd/`: Sender, Abschnitt „Mit dem GTD verbinden“, Hinweis nach einem
  gescheiterten Versuch.
- Die CSP der eigenen Fassung erlaubt https-Adressen, die der öffentlichen ist
  unverändert.

Regeln und bekannte Grenzen stehen in `CLAUDE.md`.

## Was noch niemand gesehen hat

Auf einem iPhone ist nichts geprüft. Die gebaute eigene Fassung mit ihrer CSP hat
noch nie eine echte GTD-Adresse erreicht, der Lauf unten ging über den Dev-Server,
und der hat keine CSP.

## Lauf beider Apps zusammen

Am 29.12.2026 auf dem eigenen Rechner, beide mit ihrem Dev-Server, im eingebauten
Browser, mit dem erfundenen Profil „Erika Muster“ und einem Testkonto. Alles lief
wie vorgesehen, am Code war danach nichts zu ändern.

- Verbinden: „Prüfe die Verbindung mit …“, dann ging der erste Brief hinaus, 13
  Erinnerungen kamen an.
- Impfung eingetragen und wieder gelöscht: Neue und weggefallene Erinnerungen
  gingen von selbst hinaus und kamen richtig an.
- „Alles noch einmal schicken“ ergab nichts doppelt, ein in der GTD-App
  verschobener Termin blieb.
- Server aus: Die Übersicht nannte die offenen Erinnerungen und „Dein GTD war
  nicht erreichbar.“, „Noch einmal versuchen“ schickte sie, der Fokus ging zur
  Überschrift.
- In der GTD-App getrennt: „Der Verbindungscode gilt nicht mehr“ mit dem Weg zu
  den Einstellungen. Ein neuer Code verband wieder.
- „Trennen“: Der Fokus steht auf „Abbrechen“, nach Escape wieder auf dem Knopf,
  nach dem Trennen auf der Überschrift des Abschnitts.
- Die GTD-App lehnt mit gültigem Code falsche Briefe (400) und zu lange (413) ab.

## Sätze zum Datenschutz und drei Kleinigkeiten

Verbunden stimmten manche Sätze nicht mehr ganz, denn Namen und Gründe gehen mit
den Erinnerungen hinaus, verschlüsselt. Der User hat die neuen Sätze am 29.12.
freigegeben.

- Einrichtung, neues Profil und „Angaben für Empfehlungen“: Verbunden „liegen“ die
  Angaben auf diesem Gerät, dazu „An dein GTD gehen nur die Erinnerungen,
  verschlüsselt, mit Name und Grund.“ Ohne Verbindung bleibt alles, wie es war.
- Erste Karte der Tour: In der eigenen Fassung „Verbindest du dein GTD, gehen
  Erinnerungen verschlüsselt dorthin.“, die öffentliche sagt weiter, dass es
  keinen Server gibt.
- Letzte Karte der Tour und Frage nach der Sicherung, in beiden Fassungen: „Dein
  Impfpass liegt nur auf diesem Gerät.“ Das stimmt auch verbunden.
- Übergabe von Hand: „Gerade ist nichts zu übergeben.“ ImpfPass weiß nicht, was
  im GTD angekommen ist.
- Ließ sich eine Änderung nicht vormerken und wurde sie dann zurückgenommen, geht
  dieselbe Änderung danach gleich hinaus und nicht erst beim nächsten Anlass.
- Nach dem Schicken wechselt der Text im selben Element, damit ein Screenreader
  ihn ansagt. Mit einem Screenreader ausprobiert ist es nicht.
- Eine bekannte Grenze in `CLAUDE.md` ist genauer beschrieben.

## Offen

- Test auf dem iPhone: Am 29.12. hat der User verbunden, den Namen im Profil
  geändert und zurückgesetzt, beides kam von selbst im GTD an. Offen sind eine
  neue Impfung und eine weggefallene Erinnerung, auf localhost lief beides.
- Kleinigkeiten aus den Prüfungen:
  - Eine Prüfung, die direkt nach dem Ja zu „Trennen“ beginnt, fällt ohne
    Meldung weg.
  - Hat ein anderer Tab getrennt und dieser noch nicht neu geladen, kann eine
    laufende Prüfung trotzdem verbinden.
  - Läuft gerade eine Wiederherstellung, wenn ein Brief bestätigt werden soll,
    meldet ImpfPass „Speichern hat nicht geklappt“, obwohl er angekommen ist.
    Die Erinnerungen gehen dann noch einmal hinaus, verloren geht nichts.
  - Die Wortprüfung des öffentlichen Builds liest nur JavaScript, HTML und das
    Manifest.
