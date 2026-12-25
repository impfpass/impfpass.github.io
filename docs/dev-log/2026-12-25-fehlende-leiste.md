# Leiste und unterer Rand fehlen auf einem iPhone 12 Pro Max

Stand 25.12.2026, Version 1.4.0.

## Was gemeldet ist

- iPhone 12 Pro Max, iOS 27.2.1, ImpfPass in Safari geöffnet und als Web-App auf
  den Home-Bildschirm gelegt.
- Die Leiste unten fehlt auf jeder Seite. Auch das Ende langer Seiten ist nicht
  erreichbar, etwa „24 Impfungen übernehmen“ in der Vorschau und „Info“ in den
  Einstellungen.
- Neustart der App und Drehen ändern nichts. Der Anzeigezoom steht nicht auf
  „Größerer Text“.
- Auf dem iPhone, mit dem 1.4 getestet wurde, ist die Leiste da. Dort lief im
  November ebenfalls iOS 27.2.1.

## Was geprüft ist

- In Chrome sind Leiste und Knopf in der Größe des 12 Pro Max da, hochkant und
  quer, mit langen Namen, großer Schrift und 24 Impfungen in der Vorschau.
- Ist die Seite breiter als der Bildschirm, rutscht die Leiste in Chrome unten
  heraus. Ob das auf dem Gerät der Fall ist, ist offen.
- Im Fehlerverzeichnis von WebKit fand sich kein Eintrag, der genau passt.

## Messseite

`public/import/messen.html`, unter `/mein/import/messen.html`. Der Pfad liegt
unter `import/`, weil die Service Worker beider Fassungen ihn ans Netz lassen.
Sie zeigt, womit das Gerät rechnet, und sieben Bauarten der Leiste (A ist die
heutige).

## Offen

- Ursache finden und die Leiste in ImpfPass beheben, danach Release 1.4.1.
- Messseite entfernen (`public/import/messen.html` und
  `public/import/messen.webmanifest`), vor der nächsten Release. Sonst kommt sie
  in die öffentliche Fassung.
