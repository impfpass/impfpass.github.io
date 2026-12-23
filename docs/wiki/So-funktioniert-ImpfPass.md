# So funktioniert ImpfPass

## Technik

ImpfPass ist eine Web-App ohne Server. GitHub Pages liefert nur die Dateien der App aus; alles Weitere passiert im Browser. Die Daten liegen in der Datenbank des Browsers (IndexedDB) auf dem Gerät. Auf dem iPhone haben Safari und die App auf dem Home-Bildschirm getrennte Speicher und damit jeweils eigene Daten.

Nach dem ersten Aufruf funktioniert ImpfPass auch ohne Internet. Ein Service Worker hält alle Dateien der App auf dem Gerät vor und holt neue Versionen selbst.

Die Handy-App und die PC-App teilen sich keinen Speicher. Vom PC aufs Handy kommen die Impfungen auf einem von drei Wegen:

- QR-Codes: Die Daten werden gepackt und auf mehrere QR-Codes verteilt. Jeder Code trägt seine Nummer und eine Prüfsumme, das Handy setzt die Teile in beliebiger Reihenfolge wieder zusammen und merkt, wenn einer fehlt oder falsch gelesen wurde. Die Codes gehen vom Bildschirm direkt in die Kamera, nicht ins Internet.
- Datei: dieselben Daten als Datei, die du selbst aufs Handy bringst.
- Text: dieselben Daten als Text zum Kopieren und Einfügen.

Die Sicherung ist eine JSON-Datei mit allen Angaben: alle Profile mit ihren Impfungen und Entscheidungen zu Empfehlungen sowie die Einstellungen. Beim Wiederherstellen prüft ImpfPass die Datei, bevor es etwas ersetzt.

Die Profil-Datei, die „Profile weitergeben“ erstellt, ist ebenfalls eine JSON-Datei. Sie enthält nur die ausgewählten Profile mit ihren Impfungen und Entscheidungen, keine Einstellungen. Beim Übernehmen ersetzt ImpfPass nichts, sondern führt zusammen: Jede Impfung trägt eine feste Kennung und den Zeitpunkt ihrer letzten Änderung, bei zwei Fassungen derselben Impfung gilt die neuere. Auch die Profil-Datei prüft ImpfPass, bevor es etwas schreibt.

Sicherungen und Profil-Dateien aus älteren Versionen liest ImpfPass weiter. Umgekehrt geht das nicht immer: Enthält eine Datei Angaben, die eine ältere Version noch nicht kennt, etwa eine Frühgeburt oder die Antwort der Praxis zu einer Dosis, bittet die ältere Version darum, die App zu aktualisieren.

## Regeln

Die Empfehlungen beruhen auf einem Regelwerk, das aus den Empfehlungen der Ständigen Impfkommission (STIKO) abgeleitet ist. Die STIKO veröffentlicht ihre Empfehlungen im Epidemiologischen Bulletin des Robert Koch-Instituts (RKI). Für jede Impfung gibt es im Regelwerk eine eigene Regel mit ihrer Fundstelle: Ausgabe, Datum, Abschnitt und, wo es eine gibt, Seite. Bis zum 18. Geburtstag gelten die Regeln für Kinder und Jugendliche, danach die für Erwachsene. Die App zeigt die Fundstelle bei jeder Empfehlung an.

Eine Regel berücksichtigt das Alter, die eingetragenen Impfungen und die Angaben für Empfehlungen, also chronische Erkrankungen, FSME-Risikogebiete, Beruf und Tierkontakt, bei Babys auch eine Frühgeburt. Daraus ergibt sich, ob eine Impfung überfällig, jetzt fällig oder bald fällig ist, ob der Schutz noch reicht oder ob sie erst später dran ist. Jährliche Impfungen wie die gegen Grippe richten sich nach der Saison. Kann eine Regel bei einem Kind nicht entscheiden, ob noch eine Dosis fehlt, rät die App nicht, sondern verweist an die Praxis.

Welchen Stand der STIKO-Empfehlungen die App abbildet und welche Version das Regelwerk hat, steht in der App unter Einstellungen, Info, zusammen mit den verwendeten Quellen. Die STIKO-Empfehlungen erscheinen unter der Lizenz [Creative Commons Namensnennung 4.0 International (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/deed.de).

Die Regeln sind mit Tests abgesichert, ersetzen aber keine ärztliche Beratung. Bei Fragen zu deiner Impfung entscheidet deine Ärztin oder dein Arzt.

## Auslesen der STIKO-Empfehlungen

Ein Wächter im Repo prüft einmal im Monat die Seiten des RKI zu den STIKO-Empfehlungen, ihren Begründungen und Mitteilungen sowie die Liste der Ausgaben des Epidemiologischen Bulletins (Workflow `.github/workflows/stiko-watch.yml`, Skript `scripts/stiko-watch/`). Ändert sich dort etwas, legt er ein Issue an.

Die Regeln passt dann ein Mensch von Hand an: Er liest die neue Empfehlung, ändert die betroffenen Regeln, ergänzt die Tests und veröffentlicht das Ergebnis als neue Release. Erst mit der Release sehen alle die geänderten Regeln.

## Releases und Versionen

Die App unter https://impfpass.github.io/ ändert sich nur durch eine Release. Jede Release hat eine Versionsnummer und Notizen auf Deutsch und Englisch, nachzulesen unter [Releases](https://github.com/impfpass/impfpass.github.io/releases). Neue Funktionen erhöhen die zweite Stelle der Version, reine Fehlerbehebungen die dritte. Geänderte STIKO-Empfehlungen gehen sofort als eigene Release hinaus. Welche Version läuft, steht in der App unter Einstellungen, Info.

Dieses Wiki wird mit jeder Release aus dem Repo aktualisiert und beschreibt immer die veröffentlichte Fassung.

## Lizenz und Quellcode

ImpfPass ist freie Software unter der [MIT-Lizenz](https://github.com/impfpass/impfpass.github.io/blob/main/LICENSE). Der Quellcode liegt unter https://github.com/impfpass/impfpass.github.io. Die Lizenztexte der enthaltenen Software von Dritten stehen unter https://impfpass.github.io/third-party-licenses.txt; die Handy-App zeigt sie außerdem unter Einstellungen, Info, Verwendete Software, mit einer kurzen Erklärung jeder Lizenz.

Weiter: [Zweck](Zweck) · [Bedienung](Bedienung) · [Startseite](Home)
