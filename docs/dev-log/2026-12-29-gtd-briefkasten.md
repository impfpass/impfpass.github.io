# Erinnerungen gehen von selbst ins GTD

Stand 29.12.2026, auf dem Zweig `gtd-briefkasten`, nicht gepusht und nicht
veröffentlicht. Nur die eigene Fassung unter `/mein/`.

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

## Offen

- Erst muss die GTD-App mit Route und Datenbank live sein, dann dieser Zweig auf
  `main`. Ein Push stellt `/mein/` sofort um.
- Test auf dem iPhone: verbinden, Impfung eintragen, GTD öffnen.
- Verbunden stimmen manche Sätze der App nicht mehr ganz. Die erste Karte der
  Tour sagt „Deine Daten bleiben auf diesem Gerät, es gibt keinen Server“, die
  Einrichtung und die Fragen nach persönlichen Angaben sagen, die Angaben
  bleiben auf diesem Gerät. Die letzte Karte der Tour (`src/texts.ts:178`) und
  die Frage nach der Sicherung (`src/texts.ts:549`) sagen „Deine Daten liegen
  nur auf diesem Gerät“. Namen und Gründe gehen mit den Erinnerungen hinaus,
  verschlüsselt. Die Texte teilen sich beide Fassungen. Dem User vorlegen.
- Kleinigkeiten aus den Prüfungen:
  - Eine Änderung, ein gescheitertes Vormerken, die Rücknahme und dieselbe
    Änderung noch einmal: Sie geht erst beim nächsten Anlass hinaus.
  - Nach „Alles noch einmal schicken“ sagt ein Screenreader „Gerade ist nichts zu
    schicken“ vielleicht nicht an.
  - Eine Prüfung, die direkt nach dem Ja zu „Trennen“ beginnt, fällt ohne
    Meldung weg.
  - Hat ein anderer Tab getrennt und dieser noch nicht neu geladen, kann eine
    laufende Prüfung trotzdem verbinden.
  - Läuft gerade eine Wiederherstellung, wenn ein Brief bestätigt werden soll,
    meldet ImpfPass „Speichern hat nicht geklappt“, obwohl er angekommen ist.
    Die Erinnerungen gehen dann noch einmal hinaus, verloren geht nichts.
  - Die Wortprüfung des öffentlichen Builds liest nur JavaScript, HTML und das
    Manifest.
