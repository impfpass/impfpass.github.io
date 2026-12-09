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
- Release 1.2.0 (9ea5968) am 9.12.2026.
- Nachzügler nach der Release (13cf5f2): Der User wollte auch die
  zurückgestellten Kleinigkeiten erledigt haben und hielt fest, dass eine
  Release erst kommt, wenn alles sauber ist. Die Vorschau nennt neuere
  Entscheidungen jetzt eigens („1 geänderte Entscheidung“), „Angaben
  geändert“ steht nur noch für die Person selbst. „n Profile übernommen“
  zählt nur Profile, an denen sich etwas geändert hat; ändert sich nichts,
  heißt es „schon auf dem neuesten Stand“. Klappt das Schreiben und scheitert
  erst das Neuladen, sagen Übernahme und Wiederherstellung, dass gespeichert
  ist, statt „unverändert“ (`ReloadFailedError`); die Wiederherstellung hatte
  denselben Fehler schon vor den Profilen. Der GTD-Hinweis der Löschfrage
  gehört zur Beschreibung des Dialogs. Die öffentliche Fassung wertet nur das
  angezeigte Profil aus, und der Abschnitt Profile zählt die Impfungen aus
  dem Zustand der App (`vaccinationCounts`) statt bei jeder Änderung die
  Datenbank zu lesen. Die GTD-Sammelaktion für Arztfragen spricht nicht mehr
  in der Ich-Form; sie nennt die Person beim Namen.
- Durchsicht der Nachzügler durch einen frischen Prüfer, nichts Kritisches
  oder Wichtiges; seine Kleinigkeiten sind gleich erledigt. Scheitert nach
  Übernahme oder Wiederherstellung erst das Neuladen, geht die App in den
  Zustand `stale` und zeigt nur noch „ImpfPass neu öffnen“. Sonst könnte
  man mit dem alten Stand weiterarbeiten und dabei die gerade gespeicherten
  Daten überschreiben. Neue und geänderte Entscheidungen zählt die Vorschau
  getrennt, wie bei den Impfungen. Eine Person, die nur erneut gespeichert
  wurde, ohne dass sich ihre Angaben geändert haben, gilt beim Übernehmen
  nicht als geändert.
- Auffindbarkeit (10.12.2026): Der User fand die Familienprofile in Wiki und
  README nicht, denn das Wort kam dort nicht vor, und der Abschnitt hieß nur
  „Profile“. Jetzt nennen die Startseite des Wikis und die Seiten Zweck und
  Purpose die Familienprofile, der Abschnitt in der Bedienung heißt
  „Familienprofile“ (englisch „Family profiles“), und die README hat einen
  eigenen Absatz dazu.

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
- Nach einer Übernahme aus der Einrichtung geht es direkt zur Übersicht.
- Die Tour bleibt, wie sie ist.

## Offen

- Release 1.2.1 mit den Nachzüglern auf „Release machen“ des Users. Der neue
  Wortlaut der GTD-Sammelaktion ist mit seinem Ja zum Push seit dem
  9.12.2026 in der eigenen Fassung.
- Nach der Release 1.2.1, wenn das Wiki die neuen Überschriften hat: in den
  Notizen der Release 1.2.0 auf GitHub die Links `Bedienung#profile` und
  `Using-ImpfPass#profiles` auf `#familienprofile` und `#family-profiles`
  umstellen (vom User am 10.12.2026 freigegeben).
