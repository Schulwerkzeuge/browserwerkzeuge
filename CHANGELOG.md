# Änderungen

## 15. November 2026

- Tafel 1.4.0: Jede Phase kann ein Bild zeigen (auswählen, hineinziehen oder einfügen). Bilder werden beim Einfügen verkleinert und ohne Metadaten neu berechnet, im Browser in IndexedDB gespeichert und mit den Vorlagen exportiert; „nicht dauerhaft speichern“ hält ein Bild nur bis zum Schließen der Seite. An der Tafel zeigt B (oder Antippen) das Bild bildschirmfüllend.
- Tafel 1.4.0: Neue Einstellung „Zeitanzeige“ je Phase – groß, klein oben oder ausgeblendet (die Zeit läuft dann unsichtbar weiter); an der Tafel mit U umschaltbar.
- pwa.js 2.3.0: „Daten sichern“, „Daten laden“ und „Daten löschen“ erfassen auch Daten, die ein Werkzeug außerhalb des localStorage ablegt (bei der Tafel: die Bilder).

## 5. November 2026

- Jede Fußzeile verweist einheitlich auf den Quellcode bei GitHub (beim Drucken mit Adresse).

## November 2026 – erste Veröffentlichung

Werkzeuge und Versionen:

| Werkzeug | Version |
|---|---|
| Maustraining, Tastaturtrainer | 1.3.4 |
| Passwort-Generator, QR-Code-Generator, Zufall & Gruppen, Tafel | 1.3.4 |
| Struktogramm-, Automaten-, UML- und ER-Editor | 1.3.2 |
| Schaltungs-Editor | 1.4.2 |
| Sitzplan | 1.4.2 |
| Gutachten-Generator | 2.1.2 |
| Anleitung für Lehrkräfte | – |

Stand dieser Fassung:

- Alle Werkzeuge laufen vollständig im Browser, ohne externe Anfragen, und lassen sich (außer Gutachten-Generator und Anleitung) als Web-App installieren und offline nutzen.
- Zeichenflächen der Diagramm-Werkzeuge und der Sitzplan sind vollständig mit der Tastatur bedienbar; Screenreader erhalten Ansagen.
- „Daten sichern“, „Daten laden“ und „Daten löschen“ in allen Werkzeugen, die etwas speichern.
- Daten aus Speicher, Dateien und geteilten Links werden streng geprüft, bevor sie angezeigt werden.
- Rücklink zu einer eigenen Übersichtsseite (siehe README), Platzhalter für Impressum und Datenschutz.
