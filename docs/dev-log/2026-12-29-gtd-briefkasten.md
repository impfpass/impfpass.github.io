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

Alles ist nur in Tests und im Build gelaufen. Im Browser hat niemand den
Abschnitt oder den Hinweis gesehen, beide Apps sind noch nie zusammen gelaufen,
kein echter Brief ist angekommen, und auf einem iPhone ist nichts geprüft.

## Lauf beider Apps zusammen

Steht aus.

## Offen

- Beide Apps zusammen laufen lassen, mit dem Dev-Server: Die gebaute eigene
  Fassung erreicht kein GTD auf dem eigenen Rechner.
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
  - Eine Prüfung, die direkt nach dem Ja zu „Trennen“ beginnt, fällt ohne
    Meldung weg.
  - Hat ein anderer Tab getrennt und dieser noch nicht neu geladen, kann eine
    laufende Prüfung trotzdem verbinden.
  - Läuft gerade eine Wiederherstellung, wenn ein Brief bestätigt werden soll,
    meldet ImpfPass „Speichern hat nicht geklappt“, obwohl er angekommen ist.
    Die Erinnerungen gehen dann noch einmal hinaus, verloren geht nichts.
  - Die Wortprüfung des öffentlichen Builds liest nur JavaScript, HTML und das
    Manifest.
