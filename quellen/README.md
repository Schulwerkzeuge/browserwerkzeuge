# Quellen der zusammengebauten Werkzeuge

Ausgeliefert wird jedes Werkzeug als **eine** Datei `werkzeuge/<werkzeug>/index.html`. Einige Werkzeuge sind zu groß oder teilen sich zu viel Code, um sie direkt in dieser einen Datei zu pflegen. Ihre Quellen stehen hier; `bauen.py` fügt sie zusammen.

```
quellen/
  bauen.py             baut die Werkzeuge und setzt in allen Seiten die Skript-Prüfsummen (CSP)
  diagramme/           Struktogramm, Automat, UML, ER, Schaltung, Graph
    <werkzeug>.html    Vorlage der Seite (HTML mit Platzhaltern)
    <werkzeug>.js      Code des Werkzeugs
    diagramm-kern.js   gemeinsamer Kern aller Diagramm-Werkzeuge (Zeichenfläche, Speichern, Export …)
    basis.css          gemeinsames Grundlayout
  vokabeln/            Vokabeltrainer
    index.html         Vorlage der Seite
    grundlagen.js      Konstanten, Hilfsfunktionen – im Kopf eine Übersicht, welcher Teil wofür zuständig ist
    …                  je Aufgabe ein Teil: pruefung.js, kasten.js, daten.js, medien.js, abfrage.js …
    symbole-daten.js   Emoji-Namen und Stichwörter (erzeugt aus emojibase-data und Unicode CLDR, Lizenzen im Kopf)
```

## Bauen

```bash
python3 quellen/bauen.py             # bauen und Prüfsummen setzen
python3 quellen/bauen.py --csp       # nur Prüfsummen (nach Änderungen direkt in werkzeuge/…/index.html)
python3 quellen/bauen.py --pruefen   # nichts schreiben; meldet, welche Seite nicht aktuell ist
```

Nötig ist nur Python 3.9 oder neuer. Ist Node.js installiert, prüft `bauen.py` zusätzlich die Syntax jedes Skripts.

## Platzhalter in den Vorlagen

- `/*@CSS name.css@*/` innerhalb von `<style>` – wird durch die Datei ersetzt.
- `<!--@JS name.js@-->` – wird zu einem Skriptblock. Stehen mehrere direkt untereinander, entsteht **ein** `<script>`, jeder Teil beginnt mit `/* ==== name.js ==== */`. Die Reihenfolge ist die Ladereihenfolge.

`bauen.py` bricht ab, wenn ein Teil fehlt, ein Platzhalter falsch geschrieben ist, eine Datei im Ordner nirgends eingebunden ist oder ein Teil `</script>` bzw. `<!--` enthält.

## Skript-Prüfsummen (Content-Security-Policy)

Jede Seite trägt direkt hinter `<meta charset>` eine Regel wie

```html
<!-- csp --><meta http-equiv="Content-Security-Policy" content="script-src 'self' 'sha256-…'; object-src 'none'; base-uri 'self'"><!-- /csp -->
```

Der Browser führt dann nur Skripte vom eigenen Server und genau die eingebetteten Skriptblöcke mit diesen Prüfsummen aus. Eingeschleuster Code – etwa ein `<img onerror="…">` in einem Namen aus einer weitergegebenen Datei – läuft nicht, selbst wenn eine Prüfung im Werkzeug versagen sollte.

Daraus folgt für Änderungen:

- Nach jeder Änderung an einem Skript `bauen.py` laufen lassen, sonst blockiert der Browser das geänderte Skript (in der Konsole steht dann „violates the following Content Security Policy directive“).
- Keine Inline-Handler (`onclick="…"`, auch nicht in per JavaScript erzeugtem HTML), kein `javascript:`, kein `eval` oder `new Function`, keine zur Laufzeit erzeugten `<script>`-Elemente. Ereignisse mit `addEventListener` verbinden.
- Änderungen am HTML außerhalb der Skripte (Texte, Impressum-Platzhalter, `<meta name="bildersuche">`) ändern die Prüfsummen nicht.

## Kommentare

Kommentare sind auf Deutsch und für Lehrkräfte wie für Schülerinnen und Schüler gedacht: Jede Datei beginnt mit einem Kopfkommentar (wofür, Aufbau, verwendete Technik), vor Funktionen, deren Name nicht alles sagt, steht eine Zeile, und wo etwas überrascht, steht die Begründung. Wer Code ändert, ändert die Kommentare mit.

## Web-App-Dateien

`manifest.webmanifest`, `sw.js`, `pwa.js` und `icons/` in den Werkzeug-Ordnern entstehen beim Veröffentlichen. Die zugehörigen Zeilen im `<head>` (zwischen `<!-- pwa -->` und `<!-- /pwa -->`) übernimmt `bauen.py` aus der bisherigen Seite, sie gehen beim Neubau also nicht verloren. Nach einer Änderung kann der Offline-Speicher bis zum nächsten offiziellen Stand noch die vorige Fassung ausliefern – zum Ausprobieren daher das Werkzeug im Browser hart neu laden (Strg+Umschalt+R) oder in einem privaten Fenster öffnen.
