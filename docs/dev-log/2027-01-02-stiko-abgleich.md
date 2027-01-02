# STIKO-Wächter: erste Meldung abgeglichen

Stand 02.01.2027. An der App und den Impfregeln ändert sich nichts.

## Meldung

Der Lauf vom 01.01.2027 (53146509442) meldete in Issue 1 eine Änderung auf der
Seite des RKI mit den Begründungen der STIKO-Empfehlungen.

## Abgleich

Das RKI hat sieben vorhandene Einträge umformuliert oder neu verlinkt:
Gürtelrose, Grippe, Meningokokken, Pneumokokken und Lieferengpässe, Beiträge von
2003 bis 2025. Kein Eintrag ist neu, keiner fällt weg. Eine Release ist deshalb
nicht nötig.

Ein zweiter Lauf von Hand (`npm run stiko:check`) kam zum selben Stand. Neu dazu
gekommen ist nur das noch leere Archiv des Epidemiologischen Bulletins für 2027.

## Erledigt

Der neue Stand liegt in `scripts/stiko-watch/state.json` (9cc6d37), Issue 1 ist
mit einem Kommentar geschlossen. Dieselbe Änderung meldet der Wächter nicht noch
einmal. Der Lauf nach dem Push (53261907886) ist grün, 3948 Tests.
