# ImpfPass

[![Testen und veröffentlichen](https://github.com/impfpass/impfpass.github.io/actions/workflows/pages.yml/badge.svg)](https://github.com/impfpass/impfpass.github.io/actions/workflows/pages.yml)

ImpfPass ist ein Impfpass für das Handy. Die Web-App zeigt die eigenen Impfungen sortiert nach Datum, Impfstoff oder Krankheit und nimmt neue Einträge auf. Alle Daten bleiben im Browser auf dem Gerät, es gibt keinen Server und keine Anfragen an Dritte.

Eine Übersicht ordnet die Empfehlungen der Ständigen Impfkommission (STIKO) für Erwachsene und Kinder nach „Überfällig“, „Jetzt fällig“, „Bald fällig“, „Geschützt“ und „Später“. Die Regeln sind aus den veröffentlichten STIKO-Empfehlungen abgeleitet, jede nennt ihre Fundstelle. Eine Sicherung als Datei nimmt alle Angaben mit, auch freiwillige wie die Blutgruppe.

Mit Familienprofilen führt ein Handy die Impfpässe der ganzen Familie, auch die der Kinder von der Geburt an. Die Profilliste zeigt, bei wem etwas fällig oder überfällig ist. Profile lassen sich als Datei an ein anderes Handy weitergeben und werden dort mit vorhandenen zusammengeführt.

Auf Wunsch erinnert der Kalender des Handys an fällige Impfungen: ImpfPass gibt die Erinnerungen als Kalenderdatei (.ics) aus und merkt sich, welche Termine schon im Kalender stehen.

ImpfPass ersetzt keine ärztliche Beratung. Über den Impfplan eines Kindes entscheidet die Kinderarztpraxis.

ImpfPass läuft auf dem iPhone ab iOS 16.4 und in aktuellen Versionen von Chrome, Edge, Firefox und Safari. Auf älteren Geräten erscheint ein Hinweis statt einer leeren Seite.

Adresse: https://impfpass.github.io/

Für den PC gibt es eine zweite App unter https://impfpass.github.io/import/. Mit ihr lassen sich ältere Impfungen aus dem Papier-Impfpass übernehmen: Ein Chatbot liest die Seiten, das Ergebnis steht in einer Tabelle, die man prüft und korrigiert. Die Impfungen gehen dann per QR-Code, als Datei oder als Text aufs Handy. Auch die PC-App speichert alles nur im Browser.

Eine ausführliche Anleitung auf Deutsch und Englisch steht im [Wiki](https://github.com/impfpass/impfpass.github.io/wiki).

## English

ImpfPass is a vaccination record for your phone. The web app lists your vaccinations, takes new entries and sorts the recommendations of Germany's Standing Committee on Vaccination (STIKO) for adults and children by what is due. All data stays in the browser on your device; there is no server. A second app for the PC at https://impfpass.github.io/import/ imports older vaccinations from a paper vaccination card with the help of a chatbot. The apps are in German; the [wiki](https://github.com/impfpass/impfpass.github.io/wiki) explains them in English.

With family profiles, one phone keeps the records of the whole family, including children from birth. The profile list shows who has something due or overdue. Profiles can be passed to another phone as a file, where they are merged with existing ones.

If you like, your phone's calendar reminds you of vaccinations that are due: ImpfPass writes the reminders to a calendar file (.ics) and remembers which events are already in the calendar.

ImpfPass does not replace medical advice. The paediatric practice decides about a child's vaccination plan.

## Entwicklung

Voraussetzung ist Node.js 22 oder neuer.

```sh
npm install
npm run dev             # Entwicklungsserver
npm run lint            # ESLint, Warnungen gelten als Fehler
npm run typecheck       # TypeScript
npm test                # Vitest
npm run build           # beide Fassungen bauen, nach dist/ und dist/mein/
npm run build:public    # nur die öffentliche Fassung, nach dist/
npm run build:personal  # nur die Fassung unter /mein/, nach dist/mein/
npm run preview         # Build lokal ansehen
```

## Releases

Die App unter https://impfpass.github.io/ ändert sich nur durch eine Release. Jede Release hat eine Versionsnummer und Notizen auf Deutsch und Englisch, nachzulesen unter [Releases](https://github.com/impfpass/impfpass.github.io/releases). Neue Funktionen erhöhen die zweite Stelle der Version, reine Fehlerbehebungen die dritte. Geänderte STIKO-Empfehlungen gehen sofort als eigene Release hinaus. Welche Version läuft, steht in der App unter Einstellungen, Info.

Unter https://impfpass.github.io/mein/ liegt eine zweite Fassung, mit der der Autor testet. Sie enthält auch noch nicht veröffentlichte Änderungen und speichert ihre Daten getrennt von der Fassung an der Wurzel. Sie kann außerdem Erinnerungen an eine GTD-App übergeben und schickt sie nach einmaligem Verbinden von selbst dorthin, verschlüsselt. Was oben über Daten, Server und Anfragen steht, gilt für die Fassung an der Wurzel.

## Veröffentlichen

Jeder Push auf `main` startet den Workflow `.github/workflows/pages.yml`. Er prüft Lint, Typen, Tests und den Build beider Fassungen und veröffentlicht nur, wenn alles grün ist. Die Fassung an der Wurzel baut er aus der neuesten Release, die unter `/mein/` aus `main`. Eine veröffentlichte Release startet über `.github/workflows/release.yml` denselben Workflow.

## STIKO-Regeln aktuell halten

Der Workflow `.github/workflows/stiko-watch.yml` prüft einmal im Monat die Seiten des Robert Koch-Instituts zu den STIKO-Empfehlungen und zum Epidemiologischen Bulletin. Ändert sich dort etwas, legt er ein Issue an. Die Regeln selbst werden dann von Hand angepasst, getestet und als Release veröffentlicht.

## Lizenz

ImpfPass steht unter der MIT-Lizenz, siehe [LICENSE](LICENSE).

Die Lizenztexte der enthaltenen Software von Dritten werden beim Build in `third-party-licenses.txt` erzeugt und mit der App ausgeliefert, nachzulesen unter https://impfpass.github.io/third-party-licenses.txt. Die Handy-App zeigt sie außerdem unter Einstellungen, Info, Verwendete Software, mit einer kurzen Erklärung jeder Lizenz.

Die Regeln für die Empfehlungen sind selbst aus den STIKO-Empfehlungen abgeleitet. Diese erscheinen im Epidemiologischen Bulletin des Robert Koch-Instituts unter der Lizenz [Creative Commons Namensnennung 4.0 International](https://creativecommons.org/licenses/by/4.0/deed.de). Die verwendeten Ausgaben nennt die App auf der Info-Seite.
