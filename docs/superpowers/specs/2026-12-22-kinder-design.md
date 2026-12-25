# Empfehlungen für Kinder (freigegeben am 22.12.2026)

## Anlass und Ziel

ImpfPass berechnet Empfehlungen bisher nur ab 18 Jahren. Ein Profil für ein
Kind lässt sich anlegen, und Impfungen lassen sich dort eintragen. In der
Übersicht steht aber nur „ImpfPass berechnet Empfehlungen ab 18 Jahren.“

Release 1.4 soll das ändern: Eltern legen ihre Kinder als Personen an, tragen
deren Impfungen ein und sehen, was nach den STIKO-Empfehlungen ansteht, was
fehlt und was erledigt ist. Dazu kommen Erinnerungen, die zu den kurzen
Abständen bei Babys passen.

Erfolg heißt: Eltern übertragen den Impfpass ihres Kindes und bekommen dieselbe
Auskunft, die sie in der Kinderarztpraxis nach dem Impfkalender der STIKO
bekämen. Wo der Impfpass keine eindeutige Antwort hergibt, sagt die App das und
rät nicht.

Schlecht wäre: Die App nennt für ein Baby einen falschen Termin, Eltern
verlassen sich darauf, und ein Zeitfenster verstreicht.

## Entscheidungen des Users (22.12.2026)

1. Empfehlungen gibt es für alle Kinder von 0 bis 17 Jahren. Gebaut wird
   schrittweise auf einem Zweig, veröffentlicht erst, wenn alles fertig ist.
2. Das Nachholen wird berechnet: welche Dosis als Nächstes dran ist und ab
   wann. Unklare Fälle zeigen „Mit der Kinderarztpraxis klären“.
3. Unter 1 Jahr fragt die App nach einer Frühgeburt.
4. Chronische Erkrankungen laufen wie bei Erwachsenen: eine Angabe, dann Karten
   zum Besprechen, Termine erst nach ärztlicher Empfehlung.
5. Die FSME-Frage erscheint ab 1 Jahr, der Tierkontakt bei allen Kindern, die
   Berufsfragen ab 15 Jahren.
6. Der RSV-Schutz für Babys ist dabei und heißt „RSV-Schutz (Antikörper)“. Ein
   Hinweis nennt die Impfung der Mutter, eine eigene Frage gibt es nicht.
7. Die Sechsfach-Impfung ist bei Kindern unter 5 Jahren eine Karte, solange
   alle Bestandteile gleich weit sind.
8. Für alles, was vor dem 2. Geburtstag fällig wird, gilt ein fester Vorlauf
   von 4 Wochen. Danach gilt der eingestellte Vorlauf.
9. Unter 2 Jahren gibt es eine gemeinsame Erinnerung pro Arzttermin, danach
   eine pro Impfung.
10. Die Meningokokken-Impfung ACWY wird von 12 bis 24 Jahren empfohlen, also
    auch jungen Erwachsenen.
11. Impfungen mit abgelaufenem Zeitfenster stehen unten zugeklappt mit Grund,
    ohne Farbe und ohne Erinnerung. Mit 18 verschwindet der Bereich.
12. In Profilen unter 18 sprechen die Texte die Eltern an. Ab 15 heißt es
    „Arztpraxis“ statt „Kinderarztpraxis“.
13. Bei „Masern, Mumps, Röteln“ steht ein kurzer Hinweis zur Nachweispflicht.
    Nach der Kita fragt die App nicht.
14. Eine Fachperson sieht die Regeln nicht durch. Geprüft wird mit Tests, einem
    unabhängigen Gegenprüfer und dem Test des Users unter `/mein/`.
15. Rot heißt „Überfällig“, Orange „Jetzt fällig“, Gelb „Bald fällig“, Grün
    „Geschützt“, Grau „Später“. Jede Gruppe hat ein eigenes Symbol.
16. Die neuen Farben gelten in allen Profilen, auch bei Erwachsenen.
17. Die Profilliste zeigt je Profil die dringendste Gruppe mit Farbe, Symbol
    und Anzahl, auch Gelb. Der Punkt neben dem Namen im Kopf zeigt das
    Dringendste aus allen Profilen; in den Einstellungen lässt er sich auf das
    angezeigte beschränken (so entschieden am 25.12.2026, vorher zeigte er nur
    die anderen Profile und kein Gelb).

Alles mit *(Festlegung Claude)* hat Claude ergänzt. Der User hat den Entwurf
damit am 22.12.2026 freigegeben, auch die Erweiterungen bei Polio, HPV und der
Frage nach der Frühgeburt.

## Nicht-Ziele und Anti-Ziele

Nicht dabei sind Reiseimpfungen, Schwangerschaft, eine Übersicht der
U-Untersuchungen und der Sonderplan für Neugeborene, deren Mutter Hepatitis B
hat.

Das darf nicht passieren:

- Die App zeigt eine eigene Auslegung als Empfehlung der STIKO.
- Bei Erwachsenen ändert sich mehr als die Farben und das, was unter
  „Änderungen bei Erwachsenen“ steht.
- Erinnerungen von Erwachsenen bekommen neue Kennungen. Sonst stünden sie im
  Kalender und im GTD doppelt.
- Eine ältere App liest eine neue Datei und lässt dabei still etwas weg.

## Quellen

Grundlage sind die STIKO-Empfehlungen 2026 (Epid. Bull. 4/2026). Seitenzahlen
in diesem Entwurf meinen dieses Heft, sofern nichts anderes dabeisteht.

| Thema | Fundstelle |
|---|---|
| Impfkalender unter 5 Jahren, ab 5 Jahren | S. 8, Tab. 1A und 1B |
| Was „im Alter von“ heißt, so früh wie möglich impfen | S. 7 |
| Nachholen unter 12 Monaten | S. 64, Tab. 11A |
| Nachholen 12 Monate bis unter 5 Jahre | S. 65, Tab. 11B |
| Nachholen 5 bis unter 11 Jahre | S. 66, Tab. 11C |
| Nachholen 11 bis unter 18 Jahre | S. 67, Tab. 11D |
| Grundsätze des Nachholens, Abstände | S. 61, 62 und 40 |
| Masern, Mumps, Röteln, Masernschutzgesetz | S. 16 und 27 |
| HPV | S. 25 und 26 |
| Meningokokken | S. 28 und 29 |
| Pneumokokken | S. 31 und 32, Tab. 4 |
| Rotaviren | S. 34 |
| Grippe, Hib bei Milzverlust, FSME | S. 14 und 15, 12, 22 |
| Zulassungsalter der Impfstoffe | S. 69 und 70, Tab. 12 |
| RSV-Schutz | Epid. Bull. 37/2026, S. 3 bis 5 |
| COVID-19 | Epid. Bull. 28/2026 |

Vor dem Bau am deutschen Text zu prüfen sind drei Fachinformationen: Gardasil 9
(3-Dosen-Schema), FSME-IMMUN Junior und Encepur Kinder. Vor der Release wird
geprüft, ob es seit Epid. Bull. 48/2026 Änderungen gibt.

## Wege

- **Eigene Kinderregeln neben den Regeln für Erwachsene** (gewählt,
  *Festlegung Claude*). Unter 18 läuft eine zweite Regelliste. Eine Impfung hat
  in beiden Listen dieselbe Kennung, damit Entscheidungen den 18. Geburtstag
  überstehen. Die Regeln für Erwachsene bleiben bis auf die genannten
  Änderungen unberührt, ihre Tests auch.
  Der Preis: Zu Tetanus, Polio und anderen gibt es je zwei Regeln.
- **Die vorhandenen Regeln um Altersstufen erweitern.** Es gäbe je Impfung nur
  eine Regel. Jede Änderung für Kinder könnte aber Erwachsene treffen, und die
  Regeln würden unübersichtlich.
- **Den Impfkalender als Tabelle hinterlegen und allgemein auswerten.** Das
  passt für die ersten 15 Monate. Beim Nachholen hat fast jede Impfung eine
  Ausnahme, die Tabelle würde zur eigenen Programmiersprache.

Gemeinsame Rechenschritte wie die Grundimmunisierung stehen in Hilfsfunktionen,
die mehrere Kinderregeln nutzen.

## Regeln für Kinder

### Gemeinsame Begriffe

**Alter.** Ab dem 18. Geburtstag gelten die Regeln für Erwachsene, davor die
für Kinder. Einträge und Entscheidungen bleiben beim Wechsel erhalten.

**Fällig und überfällig.** „Jetzt fällig“ (orange) ist eine Impfung ab dem
Beginn des empfohlenen Zeitraums, „überfällig“ (rot) ab seinem Ende.
*(Festlegungen Claude, die STIKO nennt keine Grenzen für „überfällig“:)*

- „Im Alter von 2 Monaten“ meint den ganzen Monat, wie bei den Jahren auf S. 7.
  Fällig ist die Dosis ab dem Tag, an dem das Kind 2 Monate alt wird,
  überfällig einen Monat später.
- Verschiebt sich eine Dosis durch eine späte Vordosis, gilt: Liegt der Termin
  vor dem 2. Geburtstag, ist sie einen Monat danach überfällig, sonst drei
  Monate danach.
- Nennt die STIKO oder die Fachinformation einen spätesten Abstand, gilt
  dieser.

**Bald fällig.** Liegt der Termin vor dem 2. Geburtstag, beginnt „Bald fällig“
28 Tage vorher, sonst gilt der eingestellte Vorlauf in Monaten.

**Welche Dosen zählen, welche abschließen.** Das sind zwei Fragen:

- *Zählen:* Die App geht die Dosen der Reihe nach durch. Eine Dosis, die zu früh
  nach der letzten zählenden kam, zählt nicht mit (S. 61). Hier gelten nur die
  kurzen Abstände von 4 oder 8 Wochen, sie stehen bei jeder Impfung. Die
  Detailseite nennt Dosen, die nicht zählen. „1 Monat“ und „2 Monate“ gelten ab 4
  und 8 Wochen als eingehalten *(Festlegung Claude)*.
- *Abschließen:* Die letzte Dosis einer Serie braucht einen langen Abstand, meist
  6 Monate, zur unmittelbar vorigen eingetragenen Dosis, auch wenn diese nicht
  zählt (S. 40 spricht von „vorletzter und letzter Impfung“).
- *Planen:* Der nächste Termin rechnet immer von der letzten eingetragenen Dosis,
  ob sie zählt oder nicht *(Festlegung Claude, vorsichtige Seite)*.
- *Unklar* ist eine Serie, wenn genug Dosen zählen, aber keine sie abschließt.
  Dann entscheidet die Praxis.
- Ist eine Serie einmal vollständig, ändern spätere Dosen daran nichts (S. 62).
- Bei Impfungen gegen mehrere Krankheiten (Tetanus/Diphtherie,
  Masern/Mumps/Röteln) entscheidet die Krankheit mit den wenigsten Dosen (S. 16).

**Ungenaues Datum** *(Festlegung Claude)*. „2024“ steht für jeden Tag des
Jahres, frühestens den Tag der Geburt und spätestens den Tag, an dem jemand die
Impfung eingetragen hat. Bei Rotaviren beginnt der Zeitraum erst mit 6 Wochen,
vorher wird nicht geimpft (S. 34). Abstände und Altersgrenzen gelten als
eingehalten, wenn sie es sein können. Drei Einträge „2024“ sind drei Dosen, jede
an ihrem eigenen Tag. Lässt ein ungenaues Datum mehrere Reihenfolgen zu,
probiert die App sie durch: Vollständig ist die Serie, wenn sie es in einer
davon ist, geplant wird aus der mit den meisten zählenden Dosen. Trägt eine
Dosis die Antwort „Noch eine Dosis nötig“, steht die Reihenfolge der Dosen fest,
die es bei der Antwort schon gab. Eine später eingetragene kam danach, wenn ihr
Zeitraum das zulässt. Stehen zwei Einträge auf demselben Datum, kam der
taggenaue zuerst, dann der mit Monat, dann der mit Jahr. Von zwei Einträgen
desselben Monats oder Jahres gilt der mit „Noch eine Dosis nötig“ als der spätere.
Passen die Antworten zu keiner Reihenfolge, probiert die App alle durch. Eine
Impfung gegen mehrere Krankheiten hat einen Tag: Vollständig ist die Serie nur,
wenn er für alle passt, geprüft bis 60 Möglichkeiten.
Der nächste Termin rechnet wie bei Erwachsenen vom frühesten möglichen Tag, und
die Detailseite sagt, dass er ungefähr ist.

**Fester Termin.** Kinderregeln nennen ein Fälligkeitsdatum, auch bei
überfälligen Impfungen. Die gemeinsame Erinnerung braucht es. Ausnahmen sind
Impfungen ohne festes Alter, etwa FSME nach einem Ja: Sie sind sofort fällig,
ohne Datum, und werden nicht rot.

**Reihenfolge.** Treffen mehrere Aussagen zu, gilt die erste:

1. vollständig,
2. Zeitfenster abgelaufen,
3. unklar, solange keine Antwort der Praxis eingetragen ist,
4. nächste Dosis nach Rechnung.

Eine Antwort der Praxis gilt für alle Einträge desselben Tages. Sind es zwei
verschiedene, gilt „Noch eine Dosis nötig“.

Läge die nächste Dosis erst nach dem Ende des Zeitfensters, gilt es schon jetzt
als abgelaufen. „Möchte ich nicht“ und „Nicht nötig“ gehen allem vor.

### Grundimmunisierung: Tetanus/Diphtherie, Keuchhusten, Polio, Hepatitis B

Welche Zeile gilt, entscheidet das Alter bei der 1. Dosis. Fehlt sie noch, zählt
das heutige Alter. Die STIKO spricht vom „Alter zu Beginn der Nachholimpfserie“
(S. 61) und von der Tabelle „für das aktuelle Alter“ (S. 63). Für eine
unterbrochene Serie lässt das Spielraum, die App führt sie nach ihrem Beginn
weiter *(Festlegung Claude)*.

| Beginn | 2. Dosis | 3. Dosis |
|---|---|---|
| unter 12 Monaten | mit 4 Monaten, mindestens 2 Monate nach der 1. | mit 11 Monaten, mindestens 6 Monate nach der 2. |
| 12 Monate bis 4 Jahre | 2 Monate nach der 1.; sie zählt ab 4 Wochen | 6 Monate nach der 2. |
| ab 5 Jahren | 1 Monat nach der 1. | 6 Monate nach der 2.; sie schließt ab 5 Monaten ab |

Die 1. Dosis ist immer mit 2 Monaten fällig. Ein älteres Kind ohne Impfung sieht
sie also als überfällig.

Zur letzten Zeile: Der Kopf der Tabellen 11C und 11D nennt 6 Monate zur vorigen
Dosis, der Text darunter das Schema „0-1-6 Monate“, also 5. Die App plant mit 6
und erkennt eine Dosis ab 5 Monaten an *(Festlegung Claude)*. Sonst wäre die
Serie eines richtig geimpften Jugendlichen unklar.

*Vollständig* ist die Serie, wenn mindestens die dritte zählende Dosis den
langen Abstand zur vorigen einhält (Beginn ab 5 Jahren: 5 Monate). Zählen kann
eine Dosis ab 8 Wochen Abstand, bei Beginn ab 12 Monaten ab 4 Wochen.

*Unklar* ist sie ab drei zählenden Dosen ohne Abschluss. Beispiel: Dosen mit 2, 4
und 6 Monaten. Käme eine weitere mit 11 Monaten, wären es nur 5 Monate zur
vorigen, der Fall bliebe unklar.

*Älteres Schema:* Früher waren für alle Babys vier Dosen vorgesehen (2, 3, 4 und
11 Monate, bis zur Änderung in Epid. Bull. 26/2020). Das geht ohne Sonderregel
auf: Die Dosis mit 3 Monaten zählt nicht, die mit 2, 4 und 11 Monaten zählen.

*Frühgeborene* bekommen vier Dosen, mit 2, 3, 4 und 11 Monaten. Hier zählt eine
Dosis ab 4 Wochen Abstand.

- Vor dem Alter von 11 Monaten schließt erst die vierte zählende Dosis ab, danach
  schon die dritte *(Festlegung Claude, weil die Nachholtabellen ab 12 Monaten
  für alle drei Dosen nennen)*.
- Sind drei Dosen gegeben, ist der Abschluss mit 11 Monaten und mindestens
  6 Monate nach der letzten fällig. Drei Dosen ohne Abschluss sind hier also
  nicht unklar, erst vier.
- Die gespeicherte Angabe wirkt auch nach dem 1. Geburtstag weiter.

*Hepatitis B mit Dosis in der ersten Lebenswoche:* Für solche Kinder gibt es zwei
eigene Pläne, 0-1-6 oder 0-1-2-12 Monate, Frühgeborene bekommen immer den zweiten
(S. 24). Hier zählt eine Dosis ab 4 Wochen Abstand. Vollständig ist die Serie mit
drei Dosen, bei Frühgeborenen mit vier, wenn vor der letzten mindestens 5 Monate
lagen. Bis dahin ist sie unklar, denn den Plan kennt nur die Praxis.

*Keuchhusten:* Ab dem 11. Geburtstag schließt eine einzige Dosis die
Grundimmunisierung ab (Tab. 11D).

*Hepatitis B* hat keine Auffrischung. Bei chronischer Erkrankung erscheint nach
der vollständigen Serie wie bei Erwachsenen eine Karte zum Besprechen, weil die
STIKO bei manchen Erkrankungen Kontrollen vorsieht (S. 13). Arbeitet ein
Jugendlicher mit Patienten oder Blut, steht auf der Detailseite ein Satz, dass
eine weitere Dosis mit Blutkontrolle nötig sein kann (S. 13).

### Auffrischungen

**Tetanus/Diphtherie und Keuchhusten**

| Serie vollständig | 1. Auffrischung | 2. Auffrischung |
|---|---|---|
| vor dem 5. Geburtstag | fällig ab 5 Jahren, frühestens 2 Jahre nach Abschluss; überfällig ab 7 Jahren, frühestens 1 Jahr nach dem Fälligkeitstag | fällig ab 9 Jahren, frühestens 5 Jahre nach der 1.; überfällig ab 17 Jahren |
| ab dem 5. Geburtstag | fällig 5 Jahre, überfällig 10 Jahre nach Abschluss | ebenso nach der 1. |

- Obere Zeile: Als Auffrischung zählt eine Dosis ab dem 4. Geburtstag und
  mindestens 2 Jahre nach dem Abschluss. Den 4. Geburtstag hat Claude nach der
  Zulassung von Boostrix gewählt (S. 70). Eine Fußnote zu Tab. 11B nennt 5 bis
  10 Jahre Abstand, der Text darunter 2 Jahre; die App folgt dem Text
  *(Festlegungen Claude)*.
- Obere Zeile: Fehlt die 1. Auffrischung, bleibt sie nach dem 9. Geburtstag
  überfällig. Eine Dosis ab dem 9. Geburtstag gilt dann als 2. Auffrischung, die
  1. wird nicht mehr verlangt *(so liest Claude Tab. 1B)*.
- Als 2. Auffrischung zählt eine Dosis ab dem 9. Geburtstag, wenn sie mindestens
  2 Jahre nach der 1. kam, etwa nach einer Verletzung *(Festlegung Claude)*.
- Untere Zeile: Als Auffrischung zählt eine Dosis mindestens 5 Jahre nach der
  vorigen.
- Nach der 2. Auffrischung geht es alle 10 Jahre weiter.

**Polio** hat eine Auffrischung: fällig ab 9 Jahren und frühestens 5 Jahre nach
dem Abschluss, überfällig ab 17 Jahren, bei spätem Abschluss 10 Jahre danach.
Als Auffrischung zählt jede Dosis ab dem 4. Geburtstag und mindestens 2 Jahre
nach dem Abschluss, auch vor dem 9. Geburtstag. Die STIKO verlangt dafür
Grundimmunisierung und eine „1-malige Auffrischimpfung“, ohne Alter (S. 18).

### Hib

Gerechnet wird wie bei der Grundimmunisierung, mit zwei Ausnahmen: Jede Dosis ab
dem 1. Geburtstag schließt die Impfung ab, und ab dem 5. Geburtstag ist eine
unvollständige Impfung nicht mehr vorgesehen. Durch die gemeinsame Rechnung hat
Hib bis zur nächsten Dosis dieselben Termine wie die anderen Bestandteile der
Sechsfach-Impfung.

### Pneumokokken

- Mit 2, 4 und 11 Monaten, zwischen 1. und 2. Dosis mindestens 8 Wochen, vor der
  letzten mindestens 6 Monate. Frühgeborene zusätzlich mit 3 Monaten.
- Beginn ab 12 Monaten: zwei Dosen im Abstand von mindestens 8 Wochen.
- Vollständig ist die Serie wie bei der Grundimmunisierung oder mit zwei Dosen
  ab dem 1. Geburtstag im Abstand von mindestens 8 Wochen. War die letzte Dosis
  schon nach dem 1. Geburtstag, ist die nächste deshalb nach 8 Wochen fällig.
  Unklar ist die Serie nur, wenn alle Dosen vor dem 1. Geburtstag lagen und keine
  sie abschließt.
- Ab dem 2. Geburtstag ist eine unvollständige Serie nicht mehr vorgesehen.
- Ab 2 Jahren mit chronischer Erkrankung: Karte zum Besprechen. Nach ärztlicher
  Empfehlung eine Dosis PCV20, frühestens 1 Jahr nach einem
  Konjugat-Impfstoff (PCV10, PCV13, PCV15) und frühestens 6 Jahre nach PPSV23
  (S. 17). Sind beide eingetragen, gilt der spätere der beiden Tage, vor dem
  2. Geburtstag liegt der Termin nie. Eine Dosis PCV20 schließt das ab, wenn sie
  ab dem 2. Geburtstag gegeben wurde oder zu einer vollständigen Serie gehört.
- Eine Dosis ohne Impfstoff vor dem 2. Geburtstag zählt als
  Konjugat-Impfstoff. PPSV23 gehört nie zur Serie, es ist erst ab 2 Jahren
  zugelassen (S. 70).

### Meningokokken B

- Mit 2, 4 und 12 Monaten. Mindestens 2 Monate zwischen 1. und 2., mindestens
  6 Monate zwischen 2. und 3. Dosis. Für Frühgeborene gilt dasselbe.
- Beginn mit 12 bis 23 Monaten: 2. Dosis nach 2 Monaten, 3. Dosis fällig
  12 Monate nach der 2., überfällig nach 24 Monaten.
- Beginn ab 2 Jahren: zwei Dosen im Abstand von mindestens 1 Monat.
- Drei zählende Dosen ohne den langen Abstand vor der letzten (6 Monate, bei
  Beginn mit 12 bis 23 Monaten 12 Monate) sind unklar.
- Wer im 1. Lebensjahr begonnen hat, macht auch nach dem 2. Geburtstag mit
  diesem Schema weiter. Nach Tab. 11B könnten dann zwei Dosen reichen, die App
  nimmt die vorsichtige Seite, und die Detailseite sagt es *(Festlegung
  Claude)*.
- Ab dem 5. Geburtstag ist eine fehlende oder unvollständige Impfung nicht mehr
  vorgesehen. Bei chronischer Erkrankung gibt es dann eine Karte zum
  Besprechen.

### Meningokokken ACWY

- Fällig ab 12 Jahren, überfällig ab 15, nachzuholen bis zum 25. Geburtstag.
- Nur eine Dosis ab dem 12. Geburtstag zählt. Frühere Impfungen gegen
  Meningokokken C oder ACWY ändern daran nichts (S. 29). Ist eine solche
  eingetragen, sagt die Detailseite das.
- Erwachsene von 18 bis 24 ohne passende Dosis: orange, mit dem Zusatz
  „spätestens“ und dem Tag vor dem 25. Geburtstag. Ab 25 trifft die Empfehlung
  nicht mehr zu.
- Unter 12 mit chronischer Erkrankung: Karte zum Besprechen. Ohne eine solche
  Angabe sagt die Detailseite, dass die Impfung bei manchen Erkrankungen früher
  empfohlen ist (S. 16 und 29).

**Nach „Praxis empfiehlt sie“** bei Meningokokken B ab 5 und ACWY unter 12: Die
Impfung ist sofort fällig. Nach der ersten Dosis, die danach eingetragen wird,
gilt Meningokokken B als geschützt, bei ACWY folgt der normale Plan für den
12. Geburtstag. Dazu steht der Satz, dass die Praxis über weitere Dosen
entscheidet. Die Zahl hängt von der Erkrankung ab.

### Masern/Mumps/Röteln und Windpocken

Beide Regeln rechnen gleich *(für Windpocken mit frühem Beginn Festlegung
Claude)*:

- 1. Dosis mit 11 Monaten. 2. Dosis mit 15 Monaten, frühestens 4 Wochen nach der
  1.; überfällig mit 16 Monaten, frühestens 6 Wochen nach der 1. Das deckt auch
  den späten Beginn ab.
- 1. Dosis schon mit 9 oder 10 Monaten: 2. Dosis ab dem 1. Geburtstag,
  überfällig einen Monat später. Eine 2. Dosis vor dem 1. Geburtstag zählt dann
  nicht (S. 27: „zu Beginn des 2. Lebensjahres“).
- Eine Impfung gegen Masern oder Windpocken vor dem Alter von 9 Monaten zählt
  nicht mit, danach folgen zwei weitere (S. 27, Windpocken S. 15 Tab. 2).
- Beide Impfungen werden am selben Tag gegeben oder mit mindestens 4 Wochen
  Abstand (S. 35). Ist eine gegeben, verschiebt sich der Termin der anderen
  entsprechend. Lagen sie näher beieinander, zählen beide, und die Detailseite
  der späteren rät, in der Praxis nachzufragen *(Festlegung Claude, die STIKO
  sagt nicht, ob die spätere zählt)*.

Nach durchgemachten Windpocken ist keine Impfung nötig (S. 61). Dafür gibt es
schon „Nicht nötig“ mit dem Grund „Erkrankung durchgemacht“.

### Rotaviren

- 1. Dosis fällig ab 6 Wochen, spätestens mit 12 Wochen.
- Weitere Dosen im Abstand von 4 Wochen, zwei Wochen später überfällig
  *(Festlegung Claude)*. Die STIKO möchte die Serie mit 16 (Rotarix) oder 20 bis
  22 Wochen (RotaTeq) beendet sehen.
- Rotarix: zwei Dosen, abgeschlossen bis zum Alter von 24 Wochen. RotaTeq: drei
  Dosen, abgeschlossen bis zum Alter von 32 Wochen. Die 2. Dosis RotaTeq hat
  28 Wochen als spätesten Termin, damit die 3. noch passt.
- Der letzte Tag ist der, an dem das Kind genau 24 oder 32 Wochen alt ist.
- Noch keine Dosis nach 12 Wochen: unklar bis 24 Wochen. Die STIKO empfiehlt
  dringend, bis 12 Wochen zu beginnen (S. 34). Danach passen drei Dosen nicht
  mehr, die Impfung ist nicht mehr vorgesehen.
- Fehlt bei einer Dosis der Impfstoff: Nach der 1. Dosis gilt vorsichtig
  24 Wochen als spätester Termin. Passt die 2. bis dahin nicht mehr, ist der Fall
  unklar, bis das Kind 28 Wochen alt ist, denn danach ginge es auch mit RotaTeq
  nicht mehr. Zwei zählende Dosen sind unklar, weil sie nur bei Rotarix reichen,
  und zwar bis 32 Wochen. Drei sind vollständig.
- Verschiedene Impfstoffe gemischt: unklar.

Es zählt das Alter seit der Geburt, auch bei Frühgeborenen.

### RSV-Schutz (Antikörper)

Eine Dosis. Mittel sind Beyfortus (Nirsevimab) und Enflonsia (Clesrovimab).

| Geboren | fällig | überfällig | Ende |
|---|---|---|---|
| April bis September | 1. September, frühestens ab Geburt | 1. Oktober, frühestens 1 Monat nach der Geburt | 31. März |
| Oktober bis März | ab Geburt | ab dem 11. Lebenstag | nächster 31. März |

- 1. September und 31. März sind Festlegungen von Claude. Die STIKO schreibt
  „im Herbst vor Beginn“ und nennt die Saison „meist zwischen Oktober und März“,
  sie kann länger dauern. Der 10. Lebenstag ist das Ende des Zeitraums für die
  U2.
- Nach dem 31. März steht der RSV-Schutz unter „Nicht mehr vorgesehen“, aber
  nur bis zum 2. Geburtstag. Ältere Kinder konnten ihn oft gar nicht bekommen,
  weil es die Empfehlung erst seit 2024 gibt *(Festlegung Claude)*.
- Mit Dosis steht er bis zum 31. März unter „Geschützt“, danach unter „Weitere
  Impfungen“. Die Statuszeile verspricht keine Dauer, weil die Antikörper nur
  einige Monate wirken.
- Als Grund für „Nicht nötig“ gibt es hier „Mutter in der Schwangerschaft
  geimpft“ statt „Erkrankung durchgemacht“. Nach einer RSV-Infektion entscheidet
  laut STIKO die Praxis im Einzelfall.

### HPV

- Fällig ab 9 Jahren, überfällig ab 15, nachzuholen bis zum 18. Geburtstag.
- Beginn mit 9 bis 14 Jahren: 2. Dosis nach 5 Monaten, überfällig 13 Monate nach
  der 1. (Fachinformation). Eine 2. Dosis nach 4 Wochen bis unter 5 Monaten zählt
  mit, dann folgt aber eine 3. (S. 8, Anmerkung g).
- Beginn ab 15 Jahren: drei Dosen. Die 2. nach 2 Monaten (sie zählt ab
  1 Monat), die 3. nach 6 Monaten.
- Eine 3. Dosis ist frühestens 6 Monate nach der 1. und 3 Monate nach der 2.
  fällig (Fachinformation, auf die Tab. 11D verweist).
- Eine begonnene Serie läuft nach dem 18. Geburtstag weiter, siehe „Änderungen
  bei Erwachsenen“.

### FSME, Hepatitis A, Grippe, COVID-19

- **FSME:** ab dem 1. Geburtstag dieselbe Regel wie bei Erwachsenen, wenn die
  Frage mit Ja beantwortet ist.
- **Hepatitis A:** nur begonnene Serien, wie bei Erwachsenen.
- **Grippe:** ab 6 Monaten bei Tierkontakt, ab 15 Jahren bei Arbeit mit
  Patienten, sonst nach ärztlicher Empfehlung. Den Anlass nennt die Detailseite,
  bei COVID-19 ebenso. Bei chronischer Erkrankung vorher eine Karte. Wer noch
  nie gegen Grippe geimpft wurde und unter 10 Jahre alt ist, bekommt in der
  ersten Saison zwei Dosen im Abstand von 4 Wochen (S. 14).
- **COVID-19:** ab 6 Monaten bei chronischer Erkrankung eine Karte, ab 15
  Jahren auch bei Arbeit mit Patienten. Wie viele Dosen ein Kind braucht, legt
  die Praxis fest; die App rechnet mit einer pro Saison.

Berufsangaben zählen unter 15 Jahren nicht, auch wenn sie gespeichert sind. Von
15 bis 17 wirkt „Patienten“ auf Grippe und COVID-19, dazu mit „Blut“ auf den Satz
bei Hepatitis B. Die Impfungen zur Gemeinschaftseinrichtung stehen für
Jugendliche ohnehin im Kalender. Mit 18 wirken alle drei wie bei Erwachsenen.
Gürtelrose und die RSV-Impfung für Ältere treffen auf Kinder nicht zu und
stehen auch nicht unter „Später“.

### Beispiel

Anna, reif geboren am 14.01.2027, noch nichts eingetragen:

| Impfung | fällig ab | überfällig ab | spätestens |
|---|---|---|---|
| RSV-Schutz | 14.01.2027 | 24.01.2027 | 31.03.2027 |
| Rotaviren, 1. Dosis | 25.02.2027 | | 08.04.2027 |
| Sechsfach, Pneumokokken, Meningokokken B, 1. Dosis | 14.03.2027 | 14.04.2027 | |
| Masern/Mumps/Röteln, Windpocken, 1. Dosis | 14.12.2027 | 14.01.2028 | |
| Meningokokken ACWY | 14.01.2039 | 14.01.2042 | |

## Änderungen bei Erwachsenen

Drei Dinge ändern sich für Erwachsene. Die beiden letzten gehen über die
Entscheidungen oben hinaus *(Vorschläge Claude)*:

1. **Meningokokken ACWY** bis zum 25. Geburtstag (entschieden).
2. **Begonnene HPV-Serie.** Wer vor dem 18. Geburtstag angefangen hat und noch
   nicht fertig ist, bekommt die fehlende Dosis weiter angezeigt. Die STIKO
   schreibt: „Eine unvollständige HPV-Impfserie soll hingegen auch nach dem
   18. Geburtstag komplettiert werden (Kostenübernahme klären)“ (S. 61). Wer
   keine HPV-Impfung eingetragen hat, sieht nichts davon.
3. **Polio-Auffrischung.** Die heutige Regel hält vier Dosen immer für
   vollständig. Nach dem älteren Schema bekamen Babys aber vier Dosen im
   1. Lebensjahr, und das ist nur die Grundimmunisierung. Wer die Auffrischung
   nie bekommen hat, sieht heute zu Unrecht „geschützt“. Künftig zählt als
   Auffrischung nur eine Dosis ab dem 4. Geburtstag und mindestens 2 Jahre nach
   dem Abschluss, wie bei Kindern. Fehlt sie, ist sie 10 Jahre nach der letzten
   Dosis überfällig. Ohne diese Änderung würde aus „überfällig“ mit 17 ein
   „geschützt“ mit 18. Eine späte vierte Dosis zählt nicht als Auffrischung, wenn
   vor der dritten Dosis IPV der lange Abstand fehlt: Dann hat erst sie die
   Grundimmunisierung abgeschlossen. Der Abstand ist derselbe wie bei Kindern,
   6 Monate, bei Beginn ab dem 5. Geburtstag 5. Schluckimpfung und Einträge ohne
   Impfstoff bleiben vollständig, weil sich der Abstand dort nicht beurteilen
   lässt. Welche Dosis bei ungenauem Datum abschließt und ab welchem Tag, bestimmt
   dieselbe Berechnung wie bei Kindern. Zwei Unterschiede: Bei Erwachsenen zählt
   auch eine 2. Dosis, die weniger als 8 Wochen nach der 1. kam, und eine
   Frühgeburt spielt keine Rolle.

## Unklare Fälle

Die App rechnet nicht weiter und zeigt eine Karte unter „In der
Kinderarztpraxis besprechen“. Sie nennt den Grund und fragt nach dem Ergebnis
*(Festlegung Claude)*:

```
Sechsfach-Impfung
Mit der Kinderarztpraxis klären
Zwischen den letzten beiden Dosen lagen weniger als 6 Monate. Damit der
Schutz lange hält, sollen es mindestens 6 sein. Ob noch eine Dosis nötig
ist, entscheidet die Kinderarztpraxis.
[ Keine weitere Dosis nötig ]   [ Noch eine Dosis nötig ]
```

- „Keine weitere Dosis nötig“: Die Serie gilt mit dieser Dosis als vollständig,
  spätere Auffrischungen berechnet die App weiter. „Nicht nötig“ gäbe es zwar
  schon, es würde aber auch die Auffrischungen ausblenden.
- „Noch eine Dosis nötig“: Die Dosis gilt nicht als Abschluss. Die nächste ist
  nach dem vollen Abstand zur letzten fällig und schließt die Serie dann nach
  den normalen Regeln ab. Das gilt auch nach dem 18. Geburtstag: Dann ist noch
  eine Dosis 6 Monate nach der letzten fällig, bei HPV nach 3 Monaten.
- Die Antwort gehört zur eingetragenen Dosis, nicht zur Empfehlung. So bleibt
  sie erhalten, wenn jemand später „Möchte ich nicht“ wählt oder der
  18. Geburtstag kommt, und sie verschwindet mit der Dosis. Ändert jemand Datum
  oder Krankheiten der Impfung, fragt die App neu.
- Die Knöpfe gibt es nur beim zu kurzen Abstand vor der letzten Dosis und bei
  Hepatitis B nach der Geburt ab der dritten Dosis. Bei Rotaviren und bei den ersten beiden
  Hepatitis-B-Dosen nach der Geburt hilft nur, den Impfstoff einzutragen oder
  nachzufragen.
- Betrifft es mehrere Bestandteile gleich, ist es eine Karte, und die Antwort
  gilt für alle.
- Eine beantwortete Karte bleibt stehen, bis man die Übersicht verlässt, mit
  „Gemerkt: …“ und „Rückgängig“. Sonst rückte die nächste Karte unter den
  Finger.
- Die Antwort steht danach auf der Detailseite und lässt sich dort zurücknehmen,
  auch mit 18 und später.
- In der Erinnerung „Beim nächsten Arztbesuch nach Impfungen fragen“ kommt der
  Fall als Frage dazu.

## Übersicht

```
Übersicht                                    Anna ▾ ●

Überfällig                                   (rot)
  ▲ Pneumokokken          2. Dosis überfällig seit 06/2027
Jetzt fällig                                 (orange)
  ! Sechsfach-Impfung     2. Dosis fällig
      Tetanus, Diphtherie, Keuchhusten, Polio, Hib, Hepatitis B
  ! Rotaviren             2. Dosis fällig, spätestens 01.07.2027
Bald fällig                                  (gelb)
Geschützt                                    (grün)
Später                                       (grau)
Nicht mehr vorgesehen (1)                    ▸ zugeklappt
```

### Farben und Symbole

| Gruppe | Farbe | Symbol (lucide) |
|---|---|---|
| Überfällig | Rot | `TriangleAlert` |
| Jetzt fällig | Orange | `CircleAlert` |
| Bald fällig | Gelb | `Clock` |
| Geschützt | Grün | `CircleCheck` |
| Später | Grau | `CircleDashed` |

Die Zuordnung folgt dem Status: `overdue` rot, `due` orange, `soon` gelb.
Jährliche Impfungen bleiben im Herbst gelb. Für Erwachsene heißt das: Nie
eingetragene Impfungen wechseln von Rot nach Orange, überschrittene
Auffrischungen bleiben rot. Orange und Gelb müssen sich im hellen und im dunklen
Modus klar unterscheiden, das wird am Bildschirm geprüft.

### Sechsfach-Impfung

Bestandteile sind fünf Empfehlungen: Tetanus/Diphtherie, Keuchhusten, Polio,
Hib und Hepatitis B. Gerechnet wird weiter pro Empfehlung, zusammengefasst wird
nur für die Anzeige, für die Erinnerungen und für das Zählen.

- Zusammengefasst wird bis zum 5. Geburtstag. „Gleich weit“ heißt: derselbe
  Status, dieselbe Dosis und dieselben Termine. Bei „geschützt“ reicht der
  gleiche Status.
- Alle fünf gleich: eine Karte „Sechsfach-Impfung“.
- Vier gleich, einer anders: eine Karte „Kombinationsimpfung“ mit den vier und
  die einzelne Karte daneben *(Festlegung Claude)*. Das ist häufig, weil Hib ab
  dem 1. Geburtstag nur eine Dosis braucht.
- Sonst einzelne Karten.
- Die Karte öffnet eine eigene Detailseite. Sie nennt den Grund, die Fundstelle,
  die eingetragenen Impfungen und die Bestandteile mit Links auf deren
  Detailseiten. „Möchte ich nicht“ und „Nicht nötig“ gelten dort für alle
  Bestandteile und werden gemeinsam gespeichert oder gar nicht.
- Unter „Ausgeblendet“ fasst die App ebenso zusammen.

### Nicht mehr vorgesehen

Ein zugeklappter Bereich ganz unten, über der Fußzeile. Er zeigt Name und Grund,
ein Tippen öffnet die Detailseite. Er erscheint nur in Profilen unter 18. HPV
steht nie dort, weil das Zeitfenster mit dem 18. Geburtstag endet.

### Profilliste

```
Wessen Impfpass?
  ✓ Christian     nichts fällig
    Anna          ▲ 2 überfällig        (rot)
    Ben           ! 1 jetzt fällig      (orange)
    Carla         ◷ 1 bald fällig       (gelb)
```

Gezählt werden Karten, nicht Krankheiten: Die Sechsfach-Impfung zählt einmal.
Es steht nur die dringendste Farbe da. Jährliche Impfungen zählen als gelb, wie
in der Übersicht, Karten zum Besprechen zählen nicht. Die Titelzeile „Wessen
Impfpass?“ bleibt.

Der Punkt im Kopf hat die Farbe des dringendsten Falls aus allen Profilen, auch
wenn es nur eins gibt. Ab zwei Profilen steht im Abschnitt „Profile“ der
Einstellungen die Wahl „Punkt neben dem Namen“: „Alle Profile“ (gilt ohne Wahl)
oder „Nur dieses Profil“. Sie gilt für die ganze App und kommt mit in die
Sicherung; fehlt sie dort, bleibt die des Geräts. Vorleseprogramme bekommen den
Punkt als Text.

Dafür wertet die App künftig immer alle Profile aus, auch bei Erinnerungen
„Aus“.

## Angaben zum Kind

| Angabe | sichtbar |
|---|---|
| Frühgeburt | unter 1 Jahr, danach nur bei Bedarf |
| Chronische Erkrankung | immer |
| FSME | ab 1 Jahr |
| Tierkontakt | immer |
| Beruf (drei Fragen) | ab 15 Jahren |

Das Formular richtet sich nach dem Geburtsdatum, das im Schritt davor
eingetragen wurde. Ändert jemand später das Geburtsdatum, passen sich die Fragen
an. Verdeckte Angaben bleiben gespeichert, wirken aber nicht. Nur die
Frühgeburt wirkt weiter, weil sie erklärt, warum die ersten Dosen dicht
beieinanderliegen.

Legt jemand das Profil erst nach dem 1. Geburtstag an, fehlt diese Angabe. Dosen
mit 2, 3 und 11 Monaten wären dann unvollständig, obwohl sie für ein
Frühgeborenes reichen. Deshalb erscheint die Frage auch später, solange eine
Serie nur ohne diese Angabe unvollständig oder unklar ist, und die Detailseite
weist darauf hin *(Festlegung Claude, kleine Ausweitung von Entscheidung 3)*.

Wurde das Profil vor dem 1. Geburtstag angelegt, hat niemand die FSME-Frage
beantwortet. Ab dem 1. Geburtstag erscheint sie deshalb einmal als Karte in der
Übersicht, bis sie mit Ja oder Nein beantwortet ist *(Festlegung Claude)*. Auf
die Berufsfragen ab 15 weist keine Karte hin.

## Texte

Texte in Profilen unter 18 gibt es in zwei Fassungen: unter 15 mit
„Kinderarztpraxis“, ab 15 mit „Arztpraxis“. Unten steht die Fassung unter 15.
Was hier nicht steht, bleibt wie bei Erwachsenen.

### Einrichtung

| Stelle | Text |
|---|---|
| Erster Start, neuer Satz am Ende | Richtest du ImpfPass für dein Kind ein, trag Name und Geburtsdatum des Kindes ein. |
| Impfung vor der Geburt, beim Eintragen und beim Übernehmen vom PC (alle Profile) | Das Datum liegt vor dem Geburtsdatum. |

Jeder Schritt der Einrichtung beginnt oben, und die Überschrift bekommt den
Fokus.

### Angaben

| Stelle | Text im Kinderprofil |
|---|---|
| Frühgeburt | Vor der vollendeten 37. Schwangerschaftswoche geboren |
| Hilfe dazu | Frühgeborene bekommen im 1. Lebensjahr eine zusätzliche Dosis mit 3 Monaten. |
| Chronische Erkrankung | Mein Kind hat eine chronische Erkrankung |
| Hilfe dazu | Bei bestimmten Grunderkrankungen empfiehlt die STIKO Kindern weitere Impfungen, zum Beispiel jedes Jahr gegen Grippe. Ob das für dein Kind gilt, entscheidet die Kinderarztpraxis. ImpfPass zeigt dir dafür Karten „In der Kinderarztpraxis besprechen“. |
| FSME | Hält sich dein Kind in FSME-Risikogebieten im Freien auf, zu Hause oder im Urlaub (Garten, Wald, Wandern)? |
| Überschrift unter 15 | Tierkontakt |
| Überschrift ab 15 | Beruf und Tierkontakt |
| Patienten (ab 15) | Mein Kind arbeitet mit Patienten oder Pflegebedürftigen, auch in Ausbildung oder Praktikum. |
| Gemeinschaft (ab 15) | Mein Kind arbeitet in einer Kita, Schule oder anderen Gemeinschaftseinrichtung, auch in Ausbildung oder Praktikum. |
| Blut (ab 15) | Mein Kind hat bei der Arbeit Kontakt mit Blut oder anderen Körperflüssigkeiten. |
| Tiere | Mein Kind hat regelmäßig direkten Kontakt zu Geflügel, Schweinen, Wildvögeln oder ähnlichen Tieren. |

Der Hinweis zu Betriebsarzt und Kosten steht nur ab 15.

### Übersicht

| Stelle | Text |
|---|---|
| Gruppen (alle Profile) | Überfällig · Jetzt fällig · Bald fällig · Geschützt · Später |
| Noch nichts eingetragen, Kind | Für dein Kind sind noch keine Impfungen eingetragen. Bis dahin steht hier vieles unter „Überfällig“ oder „Jetzt fällig“. |
| Neue Regel, Kind | Neu: … Betrifft dein Kind. |
| FSME-Karte ab 1 Jahr | Hält sich dein Kind in FSME-Risikogebieten im Freien auf? Dann empfiehlt die STIKO eine Impfung. |
| Knöpfe dazu | Ja · Nein |
| FSME schon eingetragen, Kind | Für dein Kind sind FSME-Impfungen eingetragen. Soll ImpfPass an die Auffrischungen erinnern? |
| Karten zum Besprechen, Überschrift | In der Kinderarztpraxis besprechen |
| Knöpfe dazu | Praxis empfiehlt sie · Trifft nicht zu |
| Nach der Antwort | Gemerkt: Praxis empfiehlt sie. / Gemerkt: Trifft nicht zu. (Erwachsene: „Gemerkt: Arzt empfiehlt sie mir.“) |
| Unklarer Fall | Mit der Kinderarztpraxis klären |
| Knöpfe dazu | Keine weitere Dosis nötig · Noch eine Dosis nötig |
| Nach der Antwort | Gemerkt: Keine weitere Dosis nötig. / Gemerkt: Noch eine Dosis nötig. |
| Knopf dazu | Rückgängig |
| Ausgeblendet | Möchte ich für mein Kind nicht |
| Abgelaufen, Überschrift | Nicht mehr vorgesehen (1) |
| Fußzeile, neuer Satz bei Kindern | Über den Impfplan deines Kindes entscheidet die Kinderarztpraxis. |

Der Satz „Bis dahin steht hier fast alles unter „Jetzt fällig““ bleibt bei
Erwachsenen richtig. Der Satz „ImpfPass berechnet Empfehlungen ab 18 Jahren.“
entfällt.

### Namen

Hib · Rotaviren · Meningokokken B · Meningokokken ACWY · HPV · RSV-Schutz
(Antikörper) · Sechsfach-Impfung · Kombinationsimpfung

Zeile unter der Sechsfach-Impfung: „Tetanus, Diphtherie, Keuchhusten, Polio,
Hib, Hepatitis B“. Bei der Kombinationsimpfung fehlt der abweichende Teil.

### Statuszeilen

| Fall | Text |
|---|---|
| Dosis einer Serie fällig | 1. Dosis fällig |
| mit spätestem Termin | 1. Dosis fällig, spätestens 08.04.2027 |
| Dosis überfällig | 2. Dosis überfällig seit 06/2027 |
| überfällig, der späteste Termin kommt noch | 2. Dosis überfällig seit 05/2027, spätestens 01.07.2027 |
| langer Zeitraum läuft | 1. Dosis fällig, empfohlen bis zum 15. Geburtstag |
| ohne Dosis (ACWY, Auffrischung) | jetzt fällig, empfohlen bis zum 15. Geburtstag |
| Auffrischung überfällig | überfällig seit 03/2034 |
| RSV-Schutz gegeben | gegeben, keine weitere Dosis vorgesehen |
| nach „Praxis empfiehlt sie“ geimpft, Zahl der Dosen offen | geimpft, weitere Dosen klärt die Praxis |

„Spätestens“ steht bei Kindern und bei Meningokokken ACWY bis 25 auch in der
Übersicht mit Tag. Bei Folgedosen von Erwachsenen ist es nur ein Höchstabstand,
dort bleibt es beim Monat. Auch wenn Rotaviren oder der RSV-Schutz schon
überfällig sind, nennt die Zeile den letzten Tag. Bei FSME steht er dann nicht
mehr da: Überfällig ist die Dosis dort erst, wenn er vorbei ist.

„Empfohlen bis zum … Geburtstag“ steht bei Zeiträumen ab einem Jahr: 1. Dosis
HPV (15.), Meningokokken ACWY (15.), 1. Auffrischung (7.), 2. Auffrischung und
Polio (17.). „Überfällig seit“ nennt bei Kindern das Ende des Zeitraums, nicht
den Beginn.

### Begründungen auf der Detailseite

| Fall | Text |
|---|---|
| Serie nach Kalender | Die STIKO empfiehlt die Impfung im Alter von 2, 4 und 11 Monaten. Eingetragen ist 1 Dosis. |
| Frühgeborene | Die STIKO empfiehlt die Impfung nach einer Frühgeburt im Alter von 2, 3, 4 und 11 Monaten. Eingetragen sind 2 Dosen. |
| Nachholen | Eingetragen ist 1 von 3 Impfungen der Grundimmunisierung. (ab zwei „Eingetragen sind“) Fehlende werden nachgeholt, ohne neu anzufangen. Stehen frühere Impfungen in einem anderen Impfpass, trag sie hier ein, auch wenn nur das Jahr bekannt ist. |
| Nachholen, noch keine Dosis und nur eine nötig | Noch keine Dosis eingetragen. In diesem Alter reicht eine Dosis. |
| Auffrischung nach Alter | Die STIKO empfiehlt diese Auffrischung im Alter von 5 bis 6 Jahren. |
| Auffrischung nach spätem Abschluss | Letzte Impfung am …. Die STIKO empfiehlt die nächste Auffrischung 5 bis 10 Jahre danach. (ohne genaues Datum: „Letzte Impfung 2031.“) |
| Meningokokken ACWY | Die STIKO empfiehlt die Impfung allen im Alter von 12 bis 14 Jahren. Wer sie verpasst hat, holt sie bis zum 25. Geburtstag nach. |
| ACWY, frühere Dosis eingetragen | Eine Meningokokken-Impfung vor dem 12. Geburtstag ersetzt diese nicht. |
| HPV | Die STIKO empfiehlt die Impfung allen im Alter von 9 bis 14 Jahren. Beginnt sie vor dem 15. Geburtstag, reichen 2 Dosen im Abstand von mindestens 5 Monaten, danach sind es 3. Versäumte Impfungen werden bis zum 18. Geburtstag nachgeholt. |
| HPV bei Erwachsenen | Eine begonnene HPV-Serie soll auch nach dem 18. Geburtstag vervollständigt werden. Klär vorher mit deiner Krankenkasse, ob sie die Kosten übernimmt. |
| Rotaviren | Die 1. Dosis ist ab 6 Wochen möglich und soll bis zum Alter von 12 Wochen gegeben werden. |
| RSV-Schutz | Das Baby bekommt einmal fertige Antikörper gespritzt. Sie schützen es in seiner ersten RSV-Saison, meist von Oktober bis März. |
| RSV-Schutz, Mutter geimpft | Wurde die Mutter in dieser Schwangerschaft gegen RSV geimpft, und zwar mindestens 2 Wochen vor der Geburt, brauchen gesunde Babys den Schutz meist nicht. Wähle dann „Nicht nötig“. Frag bei Vorerkrankungen oder nach einer Frühgeburt in der Kinderarztpraxis nach. |
| RSV-Schutz, nach Infektion | Hatte dein Kind schon eine nachgewiesene RSV-Infektion, entscheidet die Kinderarztpraxis, ob es den Schutz noch braucht. |
| RSV-Schutz gegeben | Dein Kind hat den RSV-Schutz bekommen. Er wird nur einmal gegeben. |
| Neuer Grund bei „Nicht nötig“ (nur RSV-Schutz) | Mutter in der Schwangerschaft geimpft |
| Hinweis bei „Nicht nötig“ (nur RSV-Schutz) | Der RSV-Schutz erscheint dann nicht mehr unter den Empfehlungen. Mit „Wieder anzeigen“ holst du ihn zurück. |
| Grippe, 2. Dosis in der ersten Saison | Kinder bis 9 Jahre, die zum ersten Mal gegen Grippe geimpft werden, bekommen 2 Dosen im Abstand von 4 Wochen. |
| Windpocken und MMR | Impfungen gegen Masern, Mumps, Röteln und gegen Windpocken werden am selben Tag gegeben oder mit mindestens 4 Wochen Abstand. |
| Dosis zählt nicht | Eine eingetragene Dosis zählt nicht mit, weil der Abstand zur vorigen zu kurz war. |
| Mehrere zählen nicht | 2 eingetragene Dosen zählen nicht mit, weil der Abstand zur vorigen zu kurz war. |
| Zu früh nach der Geburt | Eine eingetragene Dosis zählt nicht mit, weil dein Kind dafür noch zu jung war. (mehrere: „2 eingetragene Dosen zählen nicht mit, weil …“) |
| Dosis zählt nicht, vielleicht Frühgeburt | Kam dein Kind vor der vollendeten 37. Schwangerschaftswoche zur Welt? Dann trag das bei den Angaben ein, ImpfPass rechnet dann anders. |
| Auffrischung zu früh | Die letzte Impfung zählt nicht als Auffrischung, weil sie zu früh war. Die nächste braucht trotzdem Abstand zu ihr und ist deshalb später dran. |
| Pneumokokken, Hib, Meningokokken B nachholen | Fehlende Dosen werden nur bis zum 2. Geburtstag nachgeholt. (Hib und Meningokokken B: 5. Geburtstag) |
| MMR und Windpocken zu dicht | Zwischen dieser Impfung und der gegen Windpocken lagen weniger als 4 Wochen. Frag in der Kinderarztpraxis nach, ob eine davon wiederholt werden soll. (bei Windpocken: „und der gegen Masern“) |
| Hepatitis B, Arbeit mit Patienten oder Blut (ab 15) | Wegen der Tätigkeit deines Kindes kann eine weitere Dosis mit Blutkontrolle nötig sein. Frag beim Betriebsarzt oder in der Arztpraxis nach. |
| Ungenaues Datum | Ein Datum ist nur ungefähr eingetragen. Deshalb ist auch der nächste Termin ungefähr. |
| Meningokokken B, ab 2 Jahren weitergeführt | Die Impfung wurde im 1. Lebensjahr begonnen. Ab 2 Jahren können weniger Dosen reichen, das entscheidet die Kinderarztpraxis. |
| Praxis empfiehlt | Die Kinderarztpraxis empfiehlt sie für dein Kind. |
| Praxis empfiehlt, Zahl offen | Ob weitere Dosen nötig sind, entscheidet die Kinderarztpraxis. |
| Beruf (ab 15) | Empfohlen wegen der Tätigkeit deines Kindes. |
| Tierkontakt | Empfohlen wegen des Kontakts zu Tieren. |
| FSME | Empfohlen, weil sich dein Kind in FSME-Risikogebieten aufhält. |
| Trifft nicht zu | Die STIKO empfiehlt diese Impfung für dein Kind derzeit nicht. |
| Abgelehnt | Du möchtest diese Impfung für dein Kind nicht. Sie ist ausgeblendet. |
| Überschrift bei „Praxis empfiehlt sie“ und „Trifft nicht zu“ | Antwort der Kinderarztpraxis |
| Überschrift bei der Antwort zu einem unklaren Fall | Antwort der Kinderarztpraxis zu dieser Dosis (mehrere: „zu diesen Dosen“; bei Erwachsenen: „Antwort deiner Ärztin oder deines Arztes zu dieser Dosis“) |

Ein Hinweis steht nur da, wenn er zum Stand passt:

- „Zählt nicht mit“ nur, solange eine Dosis der Serie offen ist. Eine
  vollständige Grundimmunisierung braucht ihn nicht, auch wenn die Auffrischung
  noch aussteht: Vier Dosen mit 2, 3, 4 und 11 Monaten waren bis Juni 2020 der
  normale Plan.
- Der Abstand zwischen Masern und Windpocken nur, solange eine Dosis offen ist.
- „Ungenaues Datum“ nur, wenn es einen nächsten Termin gibt.
- Der Hinweis auf die Impfung der Mutter nur, solange „Nicht nötig“ zur Wahl
  steht.
- Ausgeblendete Impfungen zeigen weder „zählt nicht mit“ noch „Ungenaues
  Datum“ noch den Satz zu den zwei Grippedosen.

Hinweis bei „Masern, Mumps, Röteln“, unter 18:

> Für Kita, Tagespflege und Schule verlangt das Masernschutzgesetz einen
> Nachweis: ab dem 1. Geburtstag über eine Masernimpfung, ab dem 2. Geburtstag
> über zwei. Ein ärztliches Zeugnis über die Immunität gilt auch.
> Mehr auf masernschutz.de

Dazu, solange das Kind unter 11 Monate alt ist und keine Dosis hat:

> Kommt dein Kind schon früher in eine Kita, kann die 1. Impfung ab 9 Monaten
> sinnvoll sein. Besprich das mit der Kinderarztpraxis.

### Gründe für „Nicht mehr vorgesehen“

| Impfung | Text |
|---|---|
| Rotaviren | Die Impfung muss bis zum Alter von 32 Wochen abgeschlossen sein. Das ist jetzt nicht mehr möglich. (Rotarix: 24 Wochen) |
| RSV-Schutz | Der Schutz ist nur für die erste RSV-Saison eines Babys vorgesehen. Ist dein Kind kurz vor deren Ende geboren, frag in der Kinderarztpraxis nach. |
| Pneumokokken | Allen Kindern empfiehlt die STIKO die Impfung nur bis zum 2. Geburtstag. |
| Hib | Die Impfung wird nur bis zum 5. Geburtstag nachgeholt. |
| Meningokokken B | Die Impfung wird nur bis zum 5. Geburtstag nachgeholt. |

Sind Dosen eingetragen, steht davor „Eingetragen ist 1 Dosis.“ oder
„Eingetragen sind 2 Dosen.“ Bei chronischer Erkrankung folgt für Hib: „Fehlt die
Milz oder arbeitet sie nicht richtig, empfiehlt die STIKO eine Dosis auch
später. Frag dann in der Kinderarztpraxis nach.“ (S. 12)

### Gründe für unklare Fälle

| Fall | Text |
|---|---|
| Abstand vor der letzten Dosis | Zwischen den letzten beiden Dosen lagen weniger als 6 Monate. Damit der Schutz lange hält, sollen es mindestens 6 sein. Ob noch eine Dosis nötig ist, entscheidet die Kinderarztpraxis. (Beginn ab 5 Jahren: 5 Monate; Meningokokken B, Beginn mit 12 bis 23 Monaten: 12 Monate) |
| Hepatitis B nach der Geburt | Eine Dosis kurz nach der Geburt gehört meist zu einem eigenen Impfplan. Den kennt die Kinderarztpraxis. |
| Rotaviren, noch keine Dosis | Die 1. Dosis soll bis zum Alter von 12 Wochen gegeben werden. Frag bald in der Kinderarztpraxis nach, ob sie noch möglich ist. |
| Rotaviren, Impfstoff fehlt | Bei Rotarix reichen 2 Dosen, bei RotaTeq sind es 3. Trag bei den Impfungen den Impfstoff ein, dann rechnet ImpfPass weiter. |
| Rotaviren gemischt | Eingetragen sind verschiedene Impfstoffe. Ob noch eine Dosis nötig ist, entscheidet die Kinderarztpraxis. |

### Profilliste und Einstellungen

| Stelle | Text |
|---|---|
| Profil | nichts fällig · 1 bald fällig · 1 jetzt fällig · 2 überfällig |
| Punkt im Kopf, zum Vorlesen | „Profil wechseln, angezeigt: Anna. Alle Profile: 3 überfällig“, bei „Nur dieses Profil“ und bei einem einzigen „Profil wechseln, angezeigt: Anna, 2 überfällig“ |
| Einstellungen, Profile | Punkt neben dem Namen: Alle Profile · Nur dieses Profil |
| bei „Alle Profile“ | Der Punkt zeigt das Dringendste aus allen Profilen. Bei wem es ansteht, siehst du nach einem Tipp auf den Namen. |
| bei „Nur dieses Profil“ | Der Punkt zeigt nur, was beim angezeigten Profil ansteht. Wie es bei den anderen aussieht, siehst du nach einem Tipp auf den Namen. |
| Vorlauf, neuer Satz (sobald es ein Profil unter 18 gibt) | Für alles, was vor dem 2. Geburtstag fällig wird, sind es immer 4 Wochen. |

### Erinnerungen

| Stelle | Text |
|---|---|
| Gemeinsame Erinnerung, Titel | Anna: Impftermin beim Kinderarzt ausmachen (ab 14.03.2027) |
| Beschreibung | Fällig ab 14.03.2027 laut STIKO: |
| je Impfung eine Zeile | - Rotaviren, 1. Dosis (spätestens 08.04.2027) |
| letzte Zeile, nur im Kalender | Bis zum Termin können weitere Impfungen dazukommen. Was aktuell ansteht, zeigt ImpfPass. |
| Meningokokken ACWY von 18 bis 24, Beschreibung | Jetzt fällig, spätestens bis 09.05.2033 laut STIKO (Epid Bull 4/2026). |
| Sechsfach- oder Kombinationsimpfung ab dem 2. Geburtstag, Titel | Anna: Kombinationsimpfung, 3. Dosis, Termin beim Arzt ausmachen |
| Frage bei unklaren Fällen | Pneumokokken: Ist noch eine Dosis nötig? |
| Frage, wenn Rotaviren nach 12 Wochen noch nicht begonnen sind | Rotaviren: Ist die Impfung noch möglich? |
| Beschreibung, nur unklare Fälle | Aus dem Impfpass lässt sich hier nicht ablesen, wie es weitergeht. Das entscheidet die Praxis. |

Gibt es Fragen beider Arten, stehen beide Beschreibungen hintereinander.

## Erinnerungen

**Gemeinsame Erinnerung.** Alle nächsten Dosen mit Termin vor dem 2. Geburtstag
werden nach Datum sortiert. Die früheste eröffnet eine Gruppe, alles, was
höchstens 28 Tage später fällig wird, gehört dazu, dann beginnt die nächste
Gruppe. Der Termin der Gruppe ist der späteste Fälligkeitstag darin, erinnert
wird 28 Tage davor. Er muss für jede Impfung der Gruppe passen. Läge er nach
dem spätesten Termin einer von ihnen oder wäre sie dann schon überfällig,
beginnt die nächste Gruppe früher. So bekommt die 3. Dosis RotaTeq ihre eigene
Erinnerung und wartet nicht auf die Impfungen mit 4 Monaten. Die Einteilung
hängt nur von den Terminen ab, nicht vom heutigen Tag. Sonst gäbe es täglich
neue Erinnerungen.

Der Titel nennt den Termin, sonst wären zwei Einträge desselben Tages nicht zu
unterscheiden.

Die Kennung entsteht aus dem Profil, dem Wort `appointment` und dem Termin der
Gruppe. Bleibt der Termin, bleibt also auch der Eintrag im Kalender, wie er ist:
Eine Dosis, die später dazukommt, meldet ImpfPass dort nicht neu. Darum endet
die Beschreibung im Kalender mit „Bis zum Termin können weitere Impfungen
dazukommen. Was aktuell ansteht, zeigt ImpfPass.“ Das GTD
bekommt die neue Liste, solange die Aktion offen ist. Kennungen und Texte aller
anderen Erinnerungen bleiben Zeichen für Zeichen gleich.

Es zählt der Termin der Dosis, nicht das Alter des Kindes. Sonst bekämen am
2. Geburtstag alle offenen Erinnerungen eine neue Kennung. Ein ungeimpftes
Kind von 6 Jahren bekommt deshalb auch gemeinsame Erinnerungen für alles, was als
Baby fällig war. Die Liste darin nennt dann die einzelnen Impfungen, und ab 15
heißt es im Titel „beim Arzt“. Jährliche Impfungen gegen Grippe und COVID-19
bleiben eigene Erinnerungen, ebenso alles ohne festes Datum.

*Abweichung von dem, was ich in Frage 9 gesagt habe:* Bekommt ein Kind bei einem
Termin nur einen Teil, kann sich der Termin des Rests ändern. Dann gibt es eine
neue Erinnerung, und die alte gilt als erledigt, im Kalender wie im GTD. Bleibt
der Termin gleich, gibt es für den Rest trotzdem genau eine neue, wenn etwas
davon an diesem Impftag schon möglich war. Dafür steht der Tag dieser Impfung als
dritter Teil in der Kennung. Es zählt die erste Impfung ab dem frühesten Termin
dessen, was noch offen ist; Grippe, COVID-19, HPV und Meningokokken ACWY zählen
nicht. Wer nach Plan impft, bekommt dadurch keine Erinnerung mehr. Zwei Grenzen
bleiben: Nach einem zweiten Teiltermin entsteht keine weitere, und wer die
Impfung berichtigt oder löscht, landet wieder bei der alten Kennung.

**Termine ab dem 2. Geburtstag** bekommen eine Erinnerung pro Impfung. Die
Sechsfach- und die Kombinationsimpfung sind dabei eine, wenn eine Dosis offen
ist, die bei allen Bestandteilen denselben Termin hat, und dieser vor dem 5.
Geburtstag liegt. Ist die Sechsfach-Impfung vollständig, hat jeder Bestandteil
seinen eigenen nächsten Termin und damit seine eigene Erinnerung:
Tetanus/Diphtherie und Keuchhusten mit 5, Polio mit 9 Jahren. 1. Dosen und
Auffrischungen folgen dem eingestellten Vorlauf, weitere Dosen kommen wie heute
4 Wochen vorher. Auffrischungen heißen wie bei Erwachsenen „…, Auffrischung“.

**Mit dem 18. Geburtstag** lösen einzelne Erinnerungen die gemeinsamen ab, denn
die Erinnerungen für Erwachsene bleiben, wie sie sind. Wer dann noch offene
Impfungen aus der Babyzeit hat, bekommt sie einmal neu.

„Nicht mehr vorgesehen“ erzeugt keine Erinnerung.

## Daten und Technik

**Regelwerk.** Es bekommt eine zweite Liste für Kinder. Ausgewertet wird nach
dem Alter am Tag. Neue Kennungen für Empfehlungen: `hib`, `rotavirus`,
`meningococcal_b`, `meningococcal_acwy`, `hpv`, `rsv_antibody`. ACWY und HPV
stehen auch in der Liste für Erwachsene.

**Ergebnis einer Regel.** Dazu kommen der Status „nicht mehr vorgesehen“, das
Thema „unklar“ bei Karten, der Tag, ab dem etwas überfällig ist, und das Alter,
bis zu dem die Impfung empfohlen ist. Für Erwachsene bleiben die Felder leer.

**Hinweise auf neue Regeln.** Unter 18 erscheinen sie nur, wenn die Änderung im
Regelwerk eingetragen ist. Sonst meldete jede Regeländerung auch, was sich nur
durch das Alter verschoben hat. Beim ersten Mal nach dem Update und beim Wechsel
mit 18 übernimmt die App den Stand ohne Hinweise. „Neu“ entfällt außerdem, wenn
die Impfung schon als geschützt gilt *(Festlegungen Claude)*. Erwachsene
bekommen gemeldet, was sie betrifft: ACWY, begonnene HPV-Serie, Polio.

**Katalog.** Neue Krankheit `rsv_antibody`, Name „RSV-Schutz (Antikörper)“. Neue
Mittel: Beyfortus, Enflonsia, Pentavac, Infanrix-IPV+Hib, Hiberix, Imovax Polio
und Synflorix. Kinderfassungen wie „Encepur Kinder“ und „HBVAXPRO
5 Mikrogramm“ müssen den vorhandenen Einträgen zugeordnet werden. Der Text für
den Chatbot am PC sagt heute „Lass alles weg, was keine Impfung ist“. Er bekommt
den Zusatz „RSV-Antikörper für Babys (Beyfortus, Enflonsia) gehören dazu.“

**Angaben.** Neues freiwilliges Feld `preterm`. Fehlt es, gilt das Kind als reif
geboren.

**Antwort der Praxis.** Sie steht als freiwillige Angabe bei der eingetragenen
Impfung, je Empfehlung getrennt. Die Entscheidungen behalten ihre vier Arten und
bleiben eine je Empfehlung. Die Regeln für Erwachsene beachten die Antwort
ebenfalls: Eine Dosis mit „Noch eine Dosis nötig“ zählt dort nicht mit. Bei
Hepatitis B verlangt „Keine weitere Dosis nötig“ keine vierte Dosis mehr. Ohne
solche Antworten rechnen sie wie bisher.

**Dateien.** Sicherung und Profil-Datei bekommen Version 2. Geschrieben wird sie
nur, wenn etwas darin steht, das 1.3 nicht versteht: eine Frühgeburt oder eine
Antwort der Praxis. Sonst bleibt es bei Version 1. Gelesen werden beide.
Version 1.3 meldet bei Version 2 „zu neu“ und verliert nichts. Dasselbe passiert
bei einem eingetragenen RSV-Schutz, weil 1.3 die Krankheit nicht kennt. Die Regel
in `CLAUDE.md` zu den Versionen wird ergänzt.

**Datenbank.** Eine neue Version ist nicht nötig, es kommen nur freiwillige
Felder und Werte dazu.

## Was am 18. Geburtstag passiert

- „Nicht mehr vorgesehen“ und die Sätze an die Eltern verschwinden.
- Eine Auffrischung gegen Tetanus und Diphtherie ist dann 10 Jahre nach der
  letzten fällig, nicht mehr nach Alter. Was mit 17 überfällig war, kann mit 18
  als geschützt gelten.
- Hepatitis B und Windpocken werden nicht mehr für alle nachgeholt (Tab. 1B
  nennt 17 Jahre als Ende). Es gelten die Regeln für Erwachsene, eine begonnene
  Hepatitis-B-Serie läuft weiter.
- Berufsangaben zu Gemeinschaftseinrichtungen und Blut wirken ab jetzt voll.
- Die Regeln für Erwachsene prüfen kurze Abstände nur bei Hepatitis B. Ein
  unklarer Fall ohne Antwort der Praxis kann mit 18 deshalb als vollständig
  gelten, ebenso eine Serie mit einer Dosis, die vorher nicht zählte.

## Bekannte Grenzen

- Jugendliche, die ihr Profil selbst führen, lesen „dein Kind“.
- Ob ein eingetragener Impfstoff für das Alter zugelassen war, prüft die App
  nicht.
- Die Grippeimpfung für Kinder, die mit gefährdeten Menschen zusammenleben
  (S. 14), und COVID-19 für enge Kontaktpersonen kennt die App nicht. Bei
  Erwachsenen fehlt das ebenso.
- Hepatitis A wegen Ausbildung oder Praktikum in Pflege oder Kita (S. 13)
  empfiehlt die App nicht, auch bei Erwachsenen nicht. Den Satz zur weiteren
  Hepatitis-B-Dosis bei Arbeit mit Patienten oder Blut gibt es nur bei
  Jugendlichen.
- Bei ungenauem Datum nimmt die App im Zweifel an, dass ein Abstand gepasst hat.
  Die Dosis ist ja dokumentiert, nur der Tag fehlt.
- Mehrere Einträge einer Impfung mit derselben Jahreszahl zählen einzeln, auch
  bei Erwachsenen. Wer eine Dosis versehentlich doppelt nur mit dem Jahr
  einträgt, hat dann eine zu viel.
- RSV-Schutz und Rotaviren sind eilig. Wer die App erst nach Wochen einrichtet,
  sieht sie sofort als überfällig oder abgelaufen.

## Prüfung

- **Tests zuerst.** Jede Zeile der Tabellen 1A, 1B und 11A bis 11D bekommt
  eigene Tests mit der Fundstelle im Namen, dazu jede Grenze am Tag davor und am
  Tag selbst. Jede Regel hier im Entwurf hat mindestens einen Test.
- **Erwachsene.** Die vorhandenen Tests der Regeln und Erinnerungen laufen
  unverändert weiter. Anpassen dürfen sich nur die zu Farben, zum Satz „ab
  18 Jahren“ und zu Polio mit vier Dosen.
- **Gegenprüfung.** Ein unabhängiger Prüfer bekommt den STIKO-Text und etwa 30
  Beispielkinder, aber weder Code noch diesen Entwurf. Er leitet die nächsten
  Termine ab. Jede Abweichung wird am Text geklärt.
- **Lebenslauf.** Ein Test lässt ein Kind vom Tag der Geburt bis zum
  18. Geburtstag laufen, einmal nach Plan geimpft und einmal gar nicht. An
  keinem Tag darf die App abstürzen, eine Empfehlung doppelt zeigen oder von
  „überfällig“ grundlos auf „später“ springen.
- **Browser.** Übersicht, Detailseiten, Angaben und Profilliste in Handygröße,
  hell und dunkel.
- **iPhone.** Der User testet unter `/mein/`, am besten mit einem echten
  Kinder-Impfpass, dazu eine gemeinsame Erinnerung im Kalender und im GTD. Dort
  ist zu prüfen, ob die Zeilenumbrüche ankommen.

## Dokumentation

- **Wiki** (deutsch und englisch): Die App gilt nicht mehr nur „für
  Erwachsene“. Neu sind Abschnitte zu Kindern, Farben und Profilliste, dazu ein
  neues Bild der Übersicht.
- **README:** Zielgruppe anpassen.
- **Tour:** „… welche Impfungen die STIKO für dich und deine Kinder empfiehlt …“
  und „Die Übersicht ordnet die Empfehlungen: überfällig, jetzt fällig, bald
  fällig, geschützt, später.“
- **Release-Notizen:** Kinder, neue Farbe Orange, Meningokokken ACWY bis 24
  Jahre, begonnene HPV-Serien, Polio-Auffrischung.
- `CLAUDE.md`: zweite Regelliste, Versionen der Dateien.

Wiki-Texte, Tour und Release-Notizen legt Claude vor der Release im Wortlaut
vor.

## Beim Bau geändert

Die Stellen oben sind schon berichtigt. Diese Punkte standen bei der Freigabe
anders da oder fehlten:

- **Ungenaues Datum** (Rechenregeln): Die App probiert mögliche Reihenfolgen
  durch, und der Zeitraum endet am Tag der Eingabe. Rotaviren beginnen
  frühestens mit 6 Wochen.
- **Windpocken** vor dem Alter von 9 Monaten zählen so wenig mit wie Masern.
- **Pneumokokken:** Dosen ohne Impfstoff, PPSV23, PCV20 und der früheste Termin
  nach ärztlicher Empfehlung sind genauer geregelt.
- **„Noch eine Dosis nötig“** wirkt über den 18. Geburtstag hinaus. Sonst stünde
  dort „geschützt“, obwohl die Praxis etwas anderes gesagt hat.
- **Grippe und COVID-19** nennen auf der Detailseite ihren Anlass.
- **Punkt neben dem Namen:** Er zeigte zuerst die anderen Profile. Der User hat
  ihn beim Lesen der Release-Notizen für den Stand des angezeigten gehalten.
  Jetzt zählt das angezeigte mit, und in den Einstellungen lässt sich der Punkt
  darauf beschränken. Gelb ist dazugekommen, auch in der Profilliste.
- **Unklare Fälle:** Eine beantwortete Karte bleibt mit „Rückgängig“ stehen.
  Seit den Korrekturen vor der Übernahme gilt das auch für Karten mit „Praxis
  empfiehlt sie“ und „Trifft nicht zu“, in allen Profilen.
- **Einträge mit derselben Jahreszahl** zählen auch bei Erwachsenen einzeln, und
  bei Pneumokokken gilt auch bei ihnen nach PPSV23 der spätere Termin. Der
  Entwurf hatte beides als Grenze genannt.
- **Rotaviren ohne Impfstoff:** Nach nur einer Dosis ist mit 28 statt 32 Wochen
  Schluss.
- **Hepatitis A und B ab 18:** Eine Dosis nur mit dem Jahr macht aus einer
  vollständigen Serie kein Schnellschema mehr, wenn sie die letzte mit 4 Monaten
  Abstand gewesen sein kann und die beiden anderen mindestens 28 Tage
  auseinanderliegen können.
- **„Spätestens“** steht in der Übersicht mit Tag. Der Monat allein verschweigt
  bis zu vier Wochen einer festen Grenze. Der Tag bleibt stehen, wenn Rotaviren
  oder der RSV-Schutz überfällig sind, denn dann ist es am eiligsten. Auch die
  Erinnerung an Meningokokken ACWY von 18 bis 24 nennt ihn.
- **Neue Texte:** zu junges Kind, eine Dosis reicht, zwei Grippedosen, gegebener
  RSV-Schutz, „geimpft, weitere Dosen klärt die Praxis“, Datum vor der Geburt,
  die Überschrift „… zu dieser Dosis“, bei HPV das Nachholen bis 18. Hinweise
  fallen weg, sobald sie nicht mehr zum Stand passen.
- **Einrichtung:** Jeder Schritt beginnt oben.
- **Einstellungen:** Den Satz zu den 4 Wochen sieht nur, wer ein Profil unter 18
  hat.
- **Erinnerungen:** Der Termin steht im Titel, im Kalender endet die gemeinsame
  Erinnerung mit einem Verweis auf ImpfPass, zu spät begonnene Rotaviren haben
  eine eigene Frage, und mit 18 lösen einzelne Erinnerungen die gemeinsamen ab.
  Eine neue Gruppe beginnt auch vor Ablauf der 28 Tage, wenn der Termin für eine
  Impfung darin zu spät wäre. Vorher konnte eine Erinnerung einen Tag nennen, an
  dem Rotaviren schon überfällig oder gar nicht mehr möglich waren.

## Was offen bleibt für den Bau

Dateinamen, Aufteilung der Hilfsfunktionen, die Adresse der Detailseite für die
Sechsfach-Impfung und die genauen Farbtöne entscheidet der Umsetzungsplan.
