# Familienprofile (7.12.2026)

Spec: `docs/superpowers/specs/2026-12-07-familienprofile-design.md`,
Plan: `docs/superpowers/plans/2026-12-07-familienprofile.md`.

## Anlass

Der User fragte, ob ImpfPass auf einem Handy mehrere Familienmitglieder
abbilden kann. Das ging nicht: Datenmodell und Speicher kannten schon
`personId`, die App zeigte aber genau eine Person, und die Einrichtung
ersetzte sie. Der User wollte Familienprofile, im ersten Schritt nur für
Erwachsene.

## Entscheidungen des Users

- Nur Erwachsene. Kinder mit eigenem Impfkalender sind ein späterer
  Schritt.
- Der Besitzer des Handys kümmert sich um alle Profile darauf.
- Profile gehen in beide Richtungen von Handy zu Handy, eins oder mehrere
  auf einmal. Jeder kann sein eigenes Profil anlegen und das des Partners
  übernehmen, oder einer legt beide an und gibt sie weiter.
- Ein erneutes Übernehmen führt mit Vorschau zusammen. Löschungen werden
  nicht übertragen.
- Der Weg ist eine Datei über das Teilen-Menü (AirDrop, Nachricht).
- Wechsel nach Variante A: Der Name oben öffnet „Wessen Impfpass?“, die
  Verwaltung liegt in den Einstellungen.
- Nur das iPhone übergibt Erinnerungen an das GTD, für alle Profile. Die
  Titel beginnen mit dem Namen der Person.
- Spec freigegeben, Ausführung durch Claude in dieser Sitzung, ein frischer
  Prüfer am Ende.

## Aufbau

- Plan (aec3455).
- Speicher (74f98bb): Personen löschen, Profile schreiben, alle GTD-Stände
  lesen und gemeinsam aktualisieren. `replaceAll` beim Wiederherstellen
  behält den GTD-Stand, damit die nächste Übergabe Erinnerungen fehlender
  Profile zurückziehen kann.
- Profil-Datei (0aba95a, 35b0732): eigenes Format mit Version 1, nur die
  gewählten Profile mit Impfungen und Entscheidungen, keine Einstellungen.
  Eine Sicherung lässt sich ebenfalls als Quelle lesen. Die Wiederherstellung
  erkennt eine Profil-Datei und verweist auf „Profile übernehmen“.
- Zusammenführen (08c5f26): `src/core/profiles/merge.ts`. Impfungen
  gleichen sich über ihre Kennung ab, die neuere Änderung gilt. Mögliche
  Dubletten, die jemand auf beiden Handys getrennt eingetragen hat, kann man
  in der Vorschau zusammenlegen. Gelöscht wird nichts.
- GTD (2cb4a91): Erinnerungen tragen die `personId`, der Titel nennt den
  Namen, die `ref` bleibt unverändert. Der Vergleich mit dem Übergebenen
  läuft über die Stände aller Personen.
- Zustand (4e0fefe): `AppData` hält alle Profile und zeigt eines,
  gemerkt in `Settings.activePersonId`. Ohne diese Angabe zeigt die App das
  zuerst angelegte Profil, eine bestehende Installation also dieselbe Person
  wie vorher.
- Wechseln und Anlegen (55b1efb): Schaltfläche am Namen im Kopf, Dialog
  „Wessen Impfpass?“, Seite „Profil hinzufügen“ in zwei Schritten.
- Verwalten und Weitergeben (eb097a1): Abschnitt Profile in den
  Einstellungen mit Anzeigen und Löschen, Seite „Profile weitergeben“ mit
  Auswahl und Teilen-Menü.
- Übernehmen (1bffac6): Seite „Profile übernehmen“ mit Vorschau je Profil,
  auch schon aus der Einrichtung heraus.
- Darstellung (829554b): Lange Namen in der Liste der Einstellungen
  behalten ihre Zeile, die Schaltflächen rutschen darunter.
- Wiki, README, CLAUDE.md und diese Notiz (a25c49a).
- Abschlussprüfung durch einen frischen Prüfer (74a3ff9): Die Seite
  „Profile übernehmen“ hat in der Einrichtung jetzt „Zurück zur
  Einrichtung“. Nach einer Einrichtung per Übernahme erscheint die Tour nicht
  noch einmal; vorher legte React sie neu an. Ein falscher Satz im Wiki zur
  Profilliste ist korrigiert.
- Kleinigkeiten aus der Prüfung (letzter Commit des Zweigs): Ein Paar, das
  das Handy schon zusammengelegt hat, erscheint in der Vorschau nicht mehr als
  doppelt. Ändert nur ein Zusammenlegen etwas, nennt die Zusammenfassung
  „1 doppelte Impfung“. Nach der Wahl der Datei springt der Fokus zur
  Vorschau. Der Hinweis bei einer Profil-Datei unter „Sicherung
  wiederherstellen“ nennt keine Einstellungen mehr, die es in der Einrichtung
  noch nicht gibt. Die Löschfrage sagt bei einem Profil ohne Impfungen „Das
  Profil von … wird von diesem Gerät gelöscht“.

## Entscheidungen beim Bauen

- Haben zwei Dubletten denselben Zeitpunkt der letzten Änderung, gilt der
  Inhalt des Eintrags mit der kleineren Kennung, nicht der lokale. Sonst
  behielten zwei Handys nach gegenseitigem Übernehmen verschiedene Inhalte.
- Ein Dublettenpaar, dessen Zusammenlegen nichts schreibt, erscheint in der
  Vorschau nicht, denn das Handy hat den zusammengelegten Eintrag schon.
  Sonst stünde eine unveränderte Datei des Partners jedes Mal als geändert
  da. „Beide behalten“ gibt es für so ein Paar auf diesem Handy nicht.
- Anlegen und Löschen merken sich das angezeigte Profil nur nach Kräften.
  Ein gescheitertes Speichern der Einstellung nach dem Anlegen würde sonst
  zum zweiten Versuch und damit zu einem doppelten Profil verleiten.
- `PROFILES_FORMAT` steht in `backup.ts` und wird aus `profiles.ts`
  weitergereicht, um einen Kreis zwischen den beiden Dateien zu vermeiden.
- Die Vorschau zeigt „Angaben geändert“ auch, wenn nur Entscheidungen neuer
  sind. Nach einer Übernahme aus der Einrichtung geht es direkt zur
  Übersicht.
- Die Tour bleibt, wie sie ist.

## Offen

- Release 1.2.0, sobald der User die Notizen auf Deutsch und Englisch und
  die Wiki-Texte freigegeben hat.
- Kleinigkeiten aus der Abschlussprüfung, die noch warten:
  - „Angaben geändert“ steht auch, wenn nur Entscheidungen neuer sind.
    Sonst meint „Angaben“ die Fragen zu Erkrankung, FSME und Beruf.
  - „2 Profile übernommen“ zählt unveränderte Profile mit.
  - Klappt das Schreiben und scheitert erst das Neuladen, meldet die
    Übernahme, die Daten seien unverändert.
  - Der GTD-Hinweis in der Löschfrage steht außerhalb der Beschreibung des
    Dialogs, Screenreader lesen ihn beim Öffnen nicht vor.
  - Die Empfehlungen aller Profile werden auch in der öffentlichen Fassung
    ausgewertet, und der Abschnitt Profile liest bei jeder Änderung neu aus
    der Datenbank.
  - Die GTD-Sammelaktion spricht in der Ich-Form („meiner Erkrankung“,
    „für dich“), auch bei anderen Profilen.
