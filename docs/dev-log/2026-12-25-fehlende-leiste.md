# Die Leiste wanderte auf einem iPhone beim Scrollen mit

Stand 25.12.2026, aufgetreten mit Version 1.4.0, behoben auf dem Zweig
`feste-leiste` für 1.4.1.

## Was gemeldet war

- iPhone 12 Pro Max, ImpfPass in Safari geöffnet und als Web-App auf den
  Home-Bildschirm gelegt.
- Zuerst hieß es, die Leiste unten fehle auf jeder Seite. Tatsächlich stand sie
  nur ganz oben auf einer Seite am unteren Rand und rollte beim Scrollen mit
  weg. In den Einstellungen klebte sie zwischen „Blutgruppe“ und „positiv /
  negativ“, genau dort, wo in Chrome der untere Rand liegt, wenn die Seite ganz
  oben steht (812 bis 879 von 879).
- Auch das Ende langer Seiten war nicht erreichbar, etwa „24 Impfungen
  übernehmen“ in der Vorschau. Das erklärt die wandernde Leiste nicht, die
  Ursache dafür ist offen.
- Schließen der App und Drehen halfen nicht. Der Anzeigezoom stand nicht auf
  „Größerer Text“.

## Was die Messung ergab

- Eine Messseite unter `/mein/` zeigte Fenster und Leiste richtig an. Auf dem
  Foto davon meldete Safari 27.3.1, genannt waren vorher 27.2.1.
- Danach stand die Leiste auch in ImpfPass wieder fest, und auf der Messseite
  funktionierten beim Scrollen die alte Bauart (`position: fixed`) und die neue.
  Ob das Update auf 27.3.1 oder der Neustart dabei half, ist offen.
- In Chrome ließ sich der Fehler nicht nachstellen. Kein Element um die Leiste
  hat eine Eigenschaft, an der `position: fixed` hängen bliebe.

## Was dafür spricht, dass iOS schuld war

- [alphonsekoh/door-to-door, Issue 384](https://github.com/alphonsekoh/door-to-door/issues/384),
  20.12.2026: In einer anderen Web-App löst sich mit iOS 27.3 die untere Leiste
  beim Scrollen.
- [WebKit 297779](https://bugs.webkit.org/show_bug.cgi?id=297779): verwandte
  Fälle seit iOS 26, mehrmals als behoben gemeldet und wieder aufgetreten.

## Was geändert ist

Kopf und Leiste stehen fest, nur der Inhalt dazwischen rollt. Das Fenster rollt
nie, also kann iOS die Leiste nicht mehr mitziehen.

- `src/app/Shell.tsx`: Rahmen über den ganzen Bildschirm, die Leiste liegt nicht
  mehr über dem Inhalt, sondern darunter.
- `src/app/pageScroll.ts`: Stelle lesen, setzen und beobachten, für Seiten mit
  und ohne Rahmen. Alles, was bisher das Fenster rollte, geht darüber.
- Schiebt das iPhone für die Tastatur das Fenster hoch, kommt es danach zurück
  (`keepWindowInPlace`). Das ist Vorsorge, auf einem Gerät gesehen haben wir es
  nicht.
- Gedruckt wird ohne Rahmen, sonst käme nur die erste Seite aufs Papier.

Die Messseite ist wieder entfernt.

## Folgen

- In Safari selbst, also ohne Web-App, wird die Adressleiste beim Scrollen nicht
  mehr kleiner.
- Kopf und Leiste nehmen auch im Querformat Platz weg. Mit sehr großer Schrift
  bleibt dort für den Inhalt etwa die halbe Höhe.

## Offen

- Test auf dem iPhone unter `/mein/`: Leiste, „Zurück“ an die alte Stelle,
  Eingabe mit Tastatur, Tippen auf die Uhrzeit oben.
- Danach Release 1.4.1.
