# First Tour und Wiki (6.12.2026)

Spec: `docs/superpowers/specs/2026-12-06-first-tour-und-wiki-design.md`,
Plan: `docs/superpowers/plans/2026-12-06-first-tour-und-wiki.md`.

## Anlass

Wer ImpfPass zum ersten Mal öffnete, landete direkt in der Einrichtung. Was
die App kann und wo was liegt, stand nirgends in der App, und das README gab
nur auf Deutsch einen groben Überblick. Der User wollte für beide Apps eine
kurze Tour, die man abschalten kann, und eine ausführliche Erklärung im Wiki
auf Deutsch und Englisch.

## Entscheidungen des Users

- Je eine Tour für Handy-App und PC-App, als Karten zum Durchblättern vorab,
  je fünf Karten. Die klickbaren Entwürfe vom 6.12. hat er gesehen und
  gebilligt.
- Die Tour erscheint bei jedem Start, bis man „Beim Start nicht mehr zeigen“
  ankreuzt.
- Wiki in zwei Sprachen mit drei Teilen: wofür ImpfPass gut ist, wie man es
  bedient, wie es funktioniert.
- Die Wiki-Texte liegen im Repo und gehen bei jeder Release automatisch ins
  Wiki.
- Ausführung des Plans durch Claude in dieser Sitzung, ein frischer Prüfer am
  Ende.

## Aufbau

- Einstellung und Sicherung (b30d32a): `Settings.tourDismissed` kommt mit in
  die Sicherung. Fehlt das Feld beim Wiederherstellen, etwa in einer
  Sicherung von 1.0.0, bleibt der Wert des Geräts.
- Gemeinsame Tour (27f914f): `src/components/Tour.tsx` zeigt die Karten in
  einem Dialog mit Fortschritt, Punkten, „Zurück“, „Weiter“, „Überspringen“
  und dem Kästchen. Jedes Öffnen beginnt bei Karte 1. Die Texte stehen in
  `T.tour`.
- Handy-App (a7ad150): `StartTour` entscheidet einmal pro Laden der Seite,
  sobald die Daten da sind. Das Kästchen schließt die Tour also nicht, und
  nach der Einrichtung kommt sie nicht noch einmal. Unter Einstellungen, Info
  stehen „Tour ansehen“ und der Link ins Wiki. Karte 4 nennt die Adresse der
  PC-App der eigenen Fassung, unter `/mein/` also `/mein/import/`.
- PC-App (1123ad3): Die Tour merkt sich das Abschalten in `localStorage`
  (`impfpass-import-tour-dismissed`). Im Fuß stehen „Tour ansehen“ und der
  Link ins Wiki. Lässt der Browser das Speichern nicht zu, erscheint eine
  Fehlermeldung, und das Kästchen bleibt, wie es war.
- Wiki-Seiten (8e3722b): `docs/wiki/` mit Startseite, Seitenleiste und drei
  Seitenpaaren (Zweck/Purpose, Bedienung/Using-ImpfPass,
  So-funktioniert-ImpfPass/How-ImpfPass-works). `scripts/wiki/checkWiki.ts`
  prüft im Gate, dass jede deutsche Seite ihr Gegenstück hat, dass Links und
  Bilder auf vorhandene Dateien zeigen und dass weder GTD noch `/mein/`
  vorkommt. Das README verweist aufs Wiki und hat einen kurzen englischen
  Abschnitt.
- Bilder (a17cf03): fünf Aufnahmen in `docs/wiki/images/`, nur mit
  Testdaten, im hellen Modus.
- Wiki-Job (7b36efd): Der Job `wiki` in `pages.yml` läuft nach `deploy`,
  holt `docs/wiki/` aus dem Tag der neuesten Release und ersetzt damit den
  Inhalt des Wikis. Er committet als `github-actions[bot]` und nur, wenn sich
  etwas geändert hat. Fehlt `docs/wiki/` im Tag, wie bei v1.0.0, lässt er das
  Wiki in Ruhe.

## Entscheidungen beim Bauen

- Auf Karte 1 steht statt eines unsichtbaren „Zurück“ ein leerer Platzhalter.
  jsdom kennt Tailwinds `invisible` nicht, und so gibt es keinen versteckten
  Knopf, den die Tastatur erreicht. Die Zeile springt trotzdem nicht.
- Die Tour gibt den Fokus beim Schließen selbst zurück. Radix tut das nur für
  einen `DialogTrigger`, und den hat die Tour nicht. Gefunden hat das der
  Test zum Wiederöffnen unter Info.
- Ein zusätzlicher Test hält fest, dass die Tour nach der Einrichtung nicht
  noch einmal erscheint. Er lief ohne Änderung am Code grün, weil beide Zweige
  von `Screens` ein Fragment liefern, und schützt die Regel bei einem späteren
  Umbau.
- Die Änderung an `Tour.tsx` für den Fokus ging mit dem Commit der Handy-App
  hinaus, obwohl der Plan die Datei dort nicht nennt. Sie gehört zur
  gemeinsamen Komponente.
- Die Wiki-Seiten sagen zwei Dinge mehr als die Gliederung der Spec: dass
  ImpfPass kein amtlicher Nachweis ist und dass Safari und die App auf dem
  Home-Bildschirm des iPhones getrennte Speicher haben.
- Die Bilder sind im hellen Modus aufgenommen, passend zum üblichen Aussehen
  des Wikis, und als `<img width>` eingebunden, damit Handy-Aufnahmen nicht
  seitenhoch werden. Die Prüfung des Wikis kennt deshalb auch `<img src>`.
- Die Testdaten kamen über die App selbst aufs Handy: Tabelle der PC-App,
  Übertragungstext, „Text einfügen“. Das prüft nebenbei den echten Weg und
  erspart eine von Hand gebaute Sicherung.

## Nach der Prüfung

Ein frischer Prüfer hat den ganzen Zweig gelesen: nichts Kritisches, zwei
wichtige Punkte.

- Bei quer gehaltenem Handy oder starker Vergrößerung war die Karte höher als
  der Bildschirm, „Überspringen“ und das Kästchen lagen außerhalb, und
  rollen ließ sich nichts. Die Karte hat jetzt eine Höchsthöhe und rollt
  (Test „die Karte passt in den Bildschirm und rollt, wenn sie zu hoch
  wird“). Im Browser nachgemessen bei 667×330 und 250×440: Die Karte bleibt
  im Bild, „Überspringen“ ist sichtbar, der Rest kommt durch Rollen.
- Der Ausweg mit einem eigenen Zugangsschlüssel hätte nicht gewirkt, weil der
  Job kein Secret las. „Wiki holen“ nimmt jetzt `secrets.WIKI_TOKEN`, wenn es
  das gibt, sonst das Token des Workflows (Test in
  `scripts/wiki/workflow.test.ts`).

Ob relative Links und Bilder im Wiki richtig aufgelöst werden, zeigt erst der
erste Lauf. Schritt 5 von „Release machen“ prüft das jetzt ausdrücklich.

Auf Wunsch des Users sind auch die kleineren Punkte erledigt, jeder mit
eigenem Test:

- Blättert man mit „Zurück“ auf die erste Karte, geht der Fokus auf
  „Weiter“. Vorher verschwand er mit dem Knopf „Zurück“.
- Überschrift und Text der Karte stehen in einem Bereich mit
  `aria-live="polite"`. Ein Screenreader sagt die neue Karte an, der Fokus
  bleibt auf dem Knopf, und man kann weiterblättern.
- Der Test zur Einrichtung nach der Tour prüft jetzt auch, dass kein
  `aria-hidden` zurückbleibt.
- Im Job `wiki` behält der Checkout des Tags kein Token
  (`persist-credentials: false`), und der Push geht in den Zweig, den
  checkout geholt hat, statt fest nach `master`.
- Das README verweist schon vor 1.1.0 aufs Wiki. Der Platzhalter dort sagt,
  dass die Anleitung entsteht, und verweist aufs README; die Release folgt
  direkt auf den Push. Geändert ist hier nichts.

## Erledigt nach dem Bauen

- Release 1.1.0 am 6.12.2026. Der erste Wiki-Push lief mit dem normalen
  Token des Workflows durch, das Secret `WIKI_TOKEN` ist nicht nötig. Auch
  die Läufe zu 1.1.1 und 1.2.0 haben das Wiki geschrieben.

## Zurückgestellt

- Die Seitenleiste „Contributors“ des Repos zeigt am 9.12.2026 weiter zwei
  Einträge, obwohl die API nur CTeitzel kennt. Das ist ein Zwischenspeicher
  bei GitHub, den nur der GitHub-Support bereinigen kann; am Code ist dafür
  nichts zu tun. Der User hat den Punkt am 10.12.2026 zurückgestellt.
