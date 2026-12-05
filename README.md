# ImpfPass

[![Testen und veröffentlichen](https://github.com/impfpass/impfpass.github.io/actions/workflows/pages.yml/badge.svg)](https://github.com/impfpass/impfpass.github.io/actions/workflows/pages.yml)

ImpfPass ist ein Impfpass für das Handy. Die Web-App zeigt die eigenen Impfungen sortiert nach Datum, Impfstoff oder Krankheit und nimmt neue Einträge auf. Alle Daten bleiben im Browser auf dem Gerät, es gibt keinen Server und keine Anfragen an Dritte.

Eine Übersicht ordnet die Empfehlungen der Ständigen Impfkommission (STIKO) für Erwachsene nach „Jetzt fällig“, „Bald fällig“, „Geschützt“ und „Später“. Die Regeln sind aus den veröffentlichten STIKO-Empfehlungen abgeleitet, jede nennt ihre Fundstelle. Anstehende Impfungen lassen sich als Erinnerungen an eine eigene Aufgaben-App übergeben, per Link oder als kopierter Text. Eine Sicherung als Datei nimmt alle Angaben mit, auch freiwillige wie die Blutgruppe.

ImpfPass ersetzt keine ärztliche Beratung.

ImpfPass läuft auf dem iPhone ab iOS 16.4 und in aktuellen Versionen von Chrome, Edge, Firefox und Safari. Auf älteren Geräten erscheint ein Hinweis statt einer leeren Seite.

Adresse: https://impfpass.github.io/

Für den PC gibt es eine zweite App unter https://impfpass.github.io/import/. Mit ihr lassen sich ältere Impfungen aus dem Papier-Impfpass übernehmen: Ein Chatbot liest die Seiten, das Ergebnis steht in einer Tabelle, die man prüft und korrigiert. Die Impfungen gehen dann per QR-Code, als Datei oder als Text aufs Handy. Auch die PC-App speichert alles nur im Browser.

## Entwicklung

Voraussetzung ist Node.js 22 oder neuer.

```sh
npm install
npm run dev        # Entwicklungsserver
npm run lint       # ESLint, Warnungen gelten als Fehler
npm run typecheck  # TypeScript
npm test           # Vitest
npm run build      # Build nach dist/
npm run preview    # Build lokal ansehen
```

## Veröffentlichen

Jeder Push auf `main` startet den Workflow `.github/workflows/pages.yml`. Er prüft Lint, Typen, Tests und Build und veröffentlicht nur, wenn alles grün ist.

## STIKO-Regeln aktuell halten

Der Workflow `.github/workflows/stiko-watch.yml` prüft einmal im Monat die Seiten des Robert Koch-Instituts zu den STIKO-Empfehlungen und zum Epidemiologischen Bulletin. Ändert sich dort etwas, legt er ein Issue an. Die Regeln selbst werden dann von Hand angepasst und getestet.

## Lizenz

MIT, siehe [LICENSE](LICENSE).

Die Lizenztexte der enthaltenen Software von Dritten werden beim Build in `third-party-licenses.txt` erzeugt und mit der App ausgeliefert.
