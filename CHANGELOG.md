# Änderungen

## 26. Dezember 2026

Ergebnis einer erneuten Durchsicht aller Werkzeuge; zu jedem Punkt gibt es jetzt einen Test.

- Vokabeltrainer 1.7.0:
  - **Zwei offene Tabs überschreiben sich nicht mehr.** Bisher ging eine per Link übernommene Liste verloren, sobald im alten Tab weitergeübt wurde. Jetzt führt der Trainer beide Stände zusammen – bis zur einzelnen Vokabel und Abfragerichtung.
  - Ein falscher Artikel („la chien“ statt „le chien“) zählt als falsch, mit dem Hinweis „Der Artikel stimmt nicht.“ Bisher galt er als möglicher Tippfehler.
  - Mehrere Bedeutungen dürfen in beliebiger Reihenfolge genannt werden („Hund, Tier“ für „Tier, Hund“).
  - „Fällig“ zählt nur eingestellte und schon geübte Richtungen, „gelernt“ und die Fachpunkte nur geübte. Wer nur eine Richtung übt, sieht seinen Fortschritt und kann 100 % erreichen; Übersicht und Rundenende widersprechen sich nicht mehr.
  - „Als Datei speichern“ öffnet auch auf neueren iPads das Teilen-Menü.
- Zufall & Gruppen 1.3.14 und Sitzplan 1.5.1:
  - Kommt zu „Anna, Anna (2)“ eine dritte Anna dazu, heißt sie „Anna (3)“. Bisher gab es „Anna (2)“ doppelt, und im Sitzplan fehlte unbemerkt ein Platz. Schon gespeicherte Doppelte werden beim Laden unterschieden.
  - CSV-Dateien mit den Spalten „Name;Vorname“: Der Nachname geht nicht mehr verloren.
  - Umbenennen auf einen vorhandenen Namen: Die Rückfrage sagt jetzt, dass die andere Lerngruppe samt Sitzplänen gelöscht wird.
- Zufall & Gruppen 1.3.14: In der Anwesenheit bleibt der Tastaturfokus auf dem Namen (bisher zog die nächste Leertaste jemanden). Ein Listenwechsel bricht ein laufendes Ziehen ab.
- Tafel 1.5.7: Lange Aufgaben werden nicht mehr abgeschnitten; die Schrift wird bis auf 60 % kleiner, was dann noch übersteht, lässt sich scrollen. Die Leertaste drückt einen Knopf, der den Fokus hat. Die Lärmampel zeigt wieder die Lautstärke, wenn das Mikrofon erst beim zweiten Versuch klappt. Ein Bild erscheint auch dann, wenn die Tafel gestartet wurde, bevor es fertig berechnet war.
- Struktogramm-Editor 1.3.11: `mod` und `div` werden im Java-Code zu `%` und `/`.

Barrierefreiheit: Alle Werkzeuge werden jetzt bei jedem Testlauf mit axe-core gemessen, in hell und dunkel, auch mit offenen Dialogen und Editoren. Behoben wurde dabei:

- Sitzplan 1.5.2: „Drehen“ und „Entfernen“ am Tisch lassen sich auch mit dem Finger treffen; die Knöpfe reichen dafür unsichtbar über den Tisch hinaus (nur wo direkt darüber ein anderer Tisch steht, bleiben sie klein). Verschiebegriff und Knöpfe sind für Screenreader getrennt.
- Sitzplan 1.5.3: Beim Überfahren mit der Maus wird nur der sichtbare Teil der Tischknöpfe abgedunkelt, nicht die ganze Tippfläche.
- Vokabeltrainer 1.7.1, Zufall & Gruppen 1.3.15 und alle Diagramm-Werkzeuge: Eingabe- und Linkfelder ohne Beschriftung haben eine, vorgelesene und sichtbare Knopftexte stimmen überein.
- Diagramm-Werkzeuge (Automaten 1.3.11, ER 1.4.1, Graphen 1.0.8, Schaltungen 1.4.11, Struktogramme 1.3.12, UML 1.4.1): Codefelder sind mit der Tabulatortaste erreichbar und lassen sich dann mit den Pfeiltasten scrollen.
- Passwort-Generator 1.3.12: Kleine Beschriftungen in den Bausteinen haben genug Kontrast.
- Maustrainer 1.3.13: Die Menü-Übung meldet Screenreadern keine Tastaturbedienung mehr, die es dort nicht gibt.

## 9. Dezember 2026

- Sitzplan 1.5.0: Lerngruppen lassen sich jetzt auch im Sitzplan anlegen, bearbeiten, umbenennen und löschen – mit Namen zum Eintippen oder aus einer CSV-Datei, etwa der Teilnehmerliste aus Moodle (mit Namensformat und Moodle-Gruppe wie in „Zufall & Gruppen“). Neues Feld „Wer soll nicht zusammensitzen?“; Konflikte werden beim Tippen sofort rot markiert. Listen und diese Angaben teilen sich Sitzplan und „Zufall & Gruppen“ weiterhin. Bisher ging im Sitzplan nur die allererste Liste, „nicht zusammen“ ließ sich nur in „Zufall & Gruppen“ eintragen – wer nur den Sitzplan hatte oder ihn als eigene App auf dem iPad nutzt, kam nicht weiter. Umbenennen behält Pläne und „nicht zusammen“; wer aus der Liste gestrichen wird, verliert seinen Platz.
- Zufall & Gruppen 1.3.13: Die Funktionen zum Einlesen von Namen sind als Block markiert, der im Sitzplan wortgleich steht; am Verhalten ändert sich nichts.
- Anleitung für Lehrkräfte: Lerngruppen anlegen im Sitzplan ergänzt.

## 3. Dezember 2026

- UML-Editor 1.4.0: Das Java-Gerüst übersetzt jetzt auch bei Vererbung. Hat die Oberklasse nur Konstruktoren mit Parametern, ruft der Konstruktor der Unterklasse sie mit `super(…)` auf (gleichnamige Parameter werden durchgereicht, sonst Standardwerte); bisher meldete Java beim Beispiel „Vererbung“ einen Fehler. Konstanten in Interfaces bekommen einen passenden Startwert statt `null`.
- ER-Editor 1.4.0: Das SQL-Gerüst läuft jetzt auch in MySQL/MariaDB (z. B. XAMPP), wenn Namen Leerzeichen enthalten: Aus „gibt auf“ wird `gibt_auf` statt `"gibt auf"` – doppelte Anführungszeichen stehen in MySQL für Text, nicht für Namen. Umlaute bleiben. Namen, die in SQL reservierte Wörter sind (etwa „Order“ oder „Group“), bekommen ein `_` angehängt und werden unter dem Schema gemeldet.
- Struktogramm-Editor 1.3.10: Gibt eine Methode einen Wert zurück, weist das Java-Gerüst darauf hin, dass statt `void` der Rückgabetyp einzutragen ist.
- Automaten-Editor 1.3.10, Graphen und Bäume 1.0.7, Schaltungs-Editor 1.4.10: Kommentare im Code; am Verhalten ändert sich nichts. Neuer Test übersetzt die Java-Gerüste aus UML- und Struktogramm-Editor mit javac und führt das SQL des ER-Editors in SQLite aus.

## 2. Dezember 2026

- Tafel 1.5.6: Kommentare im Code (Aufbau, Uhr, Lärmampel, Bilder). Die QR-Kodierung der Tafel (`qr-kodierung.js`) ist jetzt wörtlich dieselbe wie im QR-Code-Generator, samt Kommentaren. Am Verhalten ändert sich nichts.
- Gutachten-Generator 2.1.9: Kommentare im Code. Eine Löschfrist über 365 Tage oder eine Sperre über 240 Minuten wird jetzt auf diese Grenzen gesetzt; bisher wurde ein zu großer Wert gespeichert und beim nächsten Öffnen stillschweigend verworfen, die Löschfrist war dann aus. Eine präparierte Sicherung mit unsinnig vielen Schlüsselrunden wird sofort abgelehnt, statt den Rechner stundenlang rechnen zu lassen.
- QR-Code-Generator 1.3.10: Kommentare im Code, darunter die Schritte der QR-Kodierung. Neuer Test vergleicht jeden erzeugten Code Modul für Modul mit einem unabhängigen Encoder (alle 40 Versionen, alle vier Stufen) und liest Codes mit Logo mit einem unabhängigen Decoder – alle stimmten. Unbrauchbare gespeicherte Einstellungen werden jetzt verworfen: Bisher konnte eine ungültige Anordnung des Druckbogens die Seite einfrieren und eine ungültige Fehlerkorrektur jeden Code als „zu lang“ melden.
- Passwort-Generator 1.3.11: Kommentare im Code. Der Prüfer bewertet wiederholte Wörter jetzt als Wort („hundhundhund“ ist sehr schwach statt schwach). Ungültige gespeicherte Auswahlwerte (Anzahl, Trenner) fallen auf den Standard zurück, statt die Liste leer zu lassen.
- Zufall & Gruppen 1.3.12: Kommentare im Code. Screenreader hören nur noch das Ergebnis, nicht mehr jeden Namen und jede Zahl der kurzen Animation. Listen namens „constructor“ oder „__proto__“ werden abgelehnt (sie verschwanden bisher nach dem Neuladen). Ungültige gespeicherte Würfelzahl fällt auf einen Würfel zurück.
- Sitzplan 1.4.10: Kommentare im Code; Listennamen „constructor“ und „__proto__“ werden auch hier abgelehnt.
- Maus- und Tastaturtrainer 1.3.12: Kommentare im Code (Aufbau des Skripts, Schnittstelle zwischen Übung und Rahmen, jede längere Funktion). Steht im Speicher des Browsers etwas Unbrauchbares statt eines Fortschritts (etwa nach einem Fehler einer Browser-Erweiterung), starten die Trainer jetzt mit leerem Fortschritt; bisher ließ sich dann kein Ergebnis mehr speichern. Die Karte „Geschafft!“ gibt sich Screenreadern nicht mehr als modales Fenster aus, weil der Rest der Seite bedienbar bleibt. Ungenutzter Code entfernt.
- Kommentare im Code, Schritt 1: Der Diagrammkern (1.6.2, in allen sechs Diagramm-Werkzeugen) ist durchgehend auf Deutsch kommentiert – Aufbau, verwendete Techniken (localStorage, Pointer Events, Koordinaten der Zeichenfläche, Teilen per Link) und vor jeder längeren Funktion, was sie tut. Im Vokabeltrainer fehlende Funktionskommentare ergänzt. Am Verhalten ändert sich nichts. Versionen der Diagramm-Werkzeuge und des Vokabeltrainers um eine Stelle angehoben.
- Vokabeltrainer 1.6.0 – Norwegisch (Bokmål): eigene Sprache mit Sonderzeichen æ ø å, Artikel en/ei/et gehören zur Antwort (wie im Französischen), „(å) spise“ zählt mit und ohne „å“, Vorlesen mit norwegischer Gerätestimme (auch wenn das System sie als „no“ meldet), Erkennung der Spalte „Norwegisch“ beim Einlesen von Tabellen.
- Vokabeltrainer 1.6.0 – Sonderbuchstaben: Wer statt ø, æ oder œ einfach o, ae oder oe tippt, bekommt wie bei fehlenden Akzenten „Fast – auf Akzente und Sonderzeichen achten“ statt „falsch“ (z. B. „l'oeuf“ für „l'œuf“). Listen in einer Sprache, die der Trainer nicht kennt (etwa aus einer neueren Version), erscheinen als „andere Sprache“ statt als Englisch.

## 1. Dezember 2026

- Alle Werkzeuge – nur die eigenen Skripte laufen: Jede Seite bringt jetzt eine Content-Security-Policy mit den Prüfsummen (sha256) ihrer Skripte mit. Der Browser führt nichts anderes aus; eingeschleuster Code bliebe wirkungslos, auch wenn eine Prüfung einmal versagen sollte und auch auf Webspaces ohne eigene Sicherheits-Kopfzeilen. Alle Versionen um eine Stelle angehoben.
- Quellen veröffentlicht: Die Diagramm-Werkzeuge und der Vokabeltrainer werden aus Teilen gebaut; diese Teile stehen jetzt im neuen Ordner `quellen/`, zusammen mit `quellen/bauen.py`, das sie zu je einer `index.html` zusammenfügt und die Prüfsummen setzt (siehe `quellen/README.md`). In den Diagramm-Werkzeugen stehen Kern und Werkzeug-Code dabei in einem gemeinsamen Skriptblock.
- Vokabeltrainer 1.5.0 – Bildersuche (freiwillig, braucht eine Einrichtung auf dem Server, siehe README Schritt 6): Im Dialog „Bild und Ton“ schlägt der Trainer Piktogramme von ARASAAC (CC BY-NC-SA) und Fotos von Pixabay vor. Das Suchfeld ist mit der deutschen Bedeutung vorbelegt, ein anderes Wort lässt sich eintippen; gesucht wird erst auf Knopfdruck. Die Geräte fragen nur den eigenen Server, der die Anfragen ohne Cookies, Browserkennung und IP-Adresse weiterreicht. Das gewählte Bild wird geprüft und verkleinert wie ein eigenes Foto; seine Herkunft (Urheber, Anbieter, Lizenz) steht im Dialog und unter dem Bild in der Abfrage und geht mit „Als Datei speichern“ mit. Ohne Einrichtung erscheint die Suche nicht.
- Alle Werkzeuge als Web-App (Web-App-Generator 2.4.4): Der Service Worker speichert nur noch Dateien aus dem Ordner seines Werkzeugs. Bisher landete jede Antwort derselben Website im Offline-Speicher, etwa auch Suchergebnisse. Alle Versionen um eine Stelle angehoben.

## 30. November 2026

- Vokabeltrainer 1.4.0 – eine einzige Datei: Der Trainer besteht wie die übrigen Werkzeuge nur noch aus `index.html` (plus den Web-App-Dateien); die bisherigen `vokabeln.js`, `vokabeln.css`, `medien.js`, `symbole.js` und `symbole-lizenzen.txt` entfallen, die Lizenztexte der Symbol-Daten stehen jetzt als Kommentar in der Seite. Der Code ist in Abschnitte mit je einer Aufgabe gegliedert (Prüfung der Antworten, Karteikasten, Daten, Weitergabe, Tabellen, Stimme, Bilder, Medien, Aufnahme, Symbole, Übersicht, Bearbeiten, Bild und Ton, Einlesen, Teilen, Einstellungen, Abfrage), jeder mit einer kurzen Beschreibung am Anfang.
- Vokabeltrainer 1.4.0 – Bilder sicherer: Breite und Höhe eines Bildes werden aus dem Dateikopf gelesen, bevor der Browser es auspackt. Eine kleine, präparierte Datei, die ein riesiges Bild behauptet, wird so abgelehnt, statt den Speicher des Geräts zu sprengen (höchstens 50 Megapixel und 30 MB). Angenommen werden JPG, PNG, GIF und WebP; anderes, beschädigte Dateien und Dateien mit falscher Endung führen zu einer verständlichen Meldung, das bisherige Bild bleibt. Das Auspacken hat ein Zeitlimit. Auch Bilder und Aufnahmen aus einer weitergegebenen Datei laufen durch diese Prüfung und werden neu berechnet; was nicht taugt, fehlt, und der Trainer sagt, wie viele es waren. Aufnahmen werden an ihren ersten Bytes als Tondatei erkannt.
- Alle Werkzeuge als Web-App (pwa.js 2.4.3): iPadOS legt in installierten Web-Apps über die obersten gut 20 Punkte einen Unschärfe-Verlauf. In der installierten App auf iPad und iPhone bekommt die Kopfzeile deshalb oben 24 Punkte zusätzlichen Raum in ihrer eigenen Farbe, Titel und Knöpfe bleiben scharf. Im Browser-Fenster und auf anderen Geräten ändert sich nichts. Alle Versionen um eine Stelle angehoben.
- Vokabeltrainer 1.3.4 – Vorlesen in Firefox unter Linux: Firefox meldet die Stimmen von speech-dispatcher als „nicht lokal“, obwohl sie auf dem Rechner laufen; der Trainer verwarf sie deshalb. Firefox und Safari bieten nur Stimmen des Systems an, dort zählen jetzt alle. In Chrome und Edge bleiben Online-Stimmen ausgeschlossen.
- Alle Werkzeuge als Web-App (pwa.js 2.4.2): Die Farbe der Statusleiste (theme-color) folgt jetzt der Kopfzeile des Werkzeugs, auch beim Umschalten zwischen Hell und Dunkel. Bisher richtete sie sich nach dem System und passte bei eigenem Hell/Dunkel nicht zur Kopfzeile, was den oberen Rand auf iPadOS verschwommen wirken ließ. Alle Versionen um eine Stelle angehoben.
- Alle Werkzeuge als Web-App (Web-App-Generator 2.4.1): Die Meta-Angaben „apple-mobile-web-app-capable“ und „apple-mobile-web-app-status-bar-style“ entfallen. Mit ihnen lief die installierte App auf iPadOS im alten Modus, die Seite rutschte oben unter die Statusleiste und wirkte dort unscharf. Das Manifest genügt. Bereits installierte Apps übernehmen das erst nach Entfernen und erneutem Hinzufügen zum Home-Bildschirm. Alle Versionen um eine Stelle angehoben (Vokabeltrainer 1.3.2, Tafel 1.5.1, Graphen und Bäume 1.0.1, Maus- und Tastaturtrainer 1.3.7 usw.).
- Vokabeltrainer 1.3.1 – Vorlesen auf iPad und iPhone: Safari meldet die Stimmen oft spät oder gar nicht und führt stumme Spaß- und nicht geladene Stimmen mit auf. Der Trainer gibt dort nur noch die Sprache an, sodass das Gerät seine Standardstimme nimmt, und spricht auch, wenn keine Stimmen gemeldet werden. Abgebrochen wird nur noch, wenn wirklich etwas läuft (Safari verschluckte sonst das folgende Wort). Der Dialog „Bild und Ton“ aktualisiert sich, sobald die Stimmen geladen sind.
- Vokabeltrainer 1.3.0 – Tabellen einlesen: „Liste öffnen …“ nimmt auch CSV-, TSV- und Textdateien (Excel, Numbers, LibreOffice, andere Vokabeltrainer; Trennzeichen Semikolon, Komma, Tabulator oder „=“; UTF-8, UTF-16 und Windows-1252), mit Vorschau, erkannter Überschrift und Sprache sowie „Spalten tauschen“. Während einer Wiedergabe werden die Lautsprecher-Knöpfe zu pulsierenden Stopp-Knöpfen (■), ein Tippen hält an. Fehlt eine Gerätestimme, nennt der Trainer den Grund (keine Stimmen, nur Online-Stimmen, keine installiert). Die Empfehlung, den Trainer als App zu installieren, erscheint jetzt gleich beim ersten Öffnen, mit dem Hinweis auf den eigenen Speicher der App auf iPad und iPhone; beim Üben und Bearbeiten sind die Hinweise ausgeblendet. „Als Datei speichern“ zeigt „Wird vorbereitet …“, solange Fotos zusammengestellt werden.
- Vokabeltrainer 1.2.0 – Übersicht nach Sprache gruppiert (Überschriften ab zwei Sprachen), darin nach Namen sortiert („Unit 2“ vor „Unit 10“). Mehrere angekreuzte Listen lassen sich mit „Als Datei speichern“ in einer Datei weitergeben, samt Fotos und Aufnahmen (jedes Medium nur einmal); beim Öffnen kommen alle als neue Listen dazu, vorhandene bleiben unverändert.
- Vokabeltrainer 1.1.0 – Bild und Ton: Zu jeder Vokabel lässt sich über „Bild/Ton“ ein eigenes Foto (wird auf höchstens 800 Pixel verkleinert und neu berechnet) oder ein Symbol speichern; passende Symbole schlägt der Trainer aus den deutschen Wörtern vor, weitere lassen sich suchen (rund 1.400 Emoji mit deutschen Stichwörtern, mitgeliefert, die Bilder liefert die Schrift des Geräts). Dazu eine eigene Aufnahme der Aussprache (höchstens 8 Sekunden); ohne Aufnahme liest weiterhin die Gerätestimme vor. Neue Abfragearten „Bild → Fremdsprache“ und „Hören → Fremdsprache (Diktat)“ mit eigenem Lernstand; die Abfragearten sind jetzt frei kombinierbar (statt „gemischt“), auf Wunsch erscheint das Bild auch bei den anderen Arten. Fotos und Aufnahmen liegen in IndexedDB, gehen mit „Als Datei speichern“ und „Daten sichern“ mit (im Link nur die Symbole) und werden beim Start entfernt, wenn keine Vokabel sie mehr benutzt. Das Mikrofon braucht auf dem Server die Freigabe für den Vokabeltrainer (siehe README, Server-Einstellungen).
- Neues Werkzeug **Vokabeltrainer** (1.0.0) für Lernende: eigene Listen anlegen (auch viele Vokabeln auf einmal aus einer Tabelle einfügen), Sonderzeichen-Knöpfe für Französisch, Spanisch und Latein. Abfrage Fremdsprache → Deutsch, umgekehrt oder gemischt; Antwort eintippen (mit Nachsicht bei Groß-/Kleinschreibung, Klammern, mehreren Bedeutungen, deutschem Artikel; Rückfrage bei Tippfehlern und Akzenten) oder Karte umdrehen und selbst bewerten. Karteikasten mit fünf Fächern (1, 2, 4, 8, 16 Tage), falsch beantwortete Vokabeln kommen am Ende der Runde noch einmal. Vorlesen mit der Sprachausgabe des Geräts. Listen als Link oder Datei weitergeben (ohne Lernstand). Hinweise, den Trainer als App zu installieren und regelmäßig zu sichern.
- pwa.js 2.4.0: Tools können „Daten sichern“ und „Als App installieren“ selbst aufrufen (`window.browserwerkzeuge`) und erfahren, wann gesichert wurde (Ereignis „browserwerkzeuge-gesichert“).

## 20. November 2026

- Neues Werkzeug **Graphen und Bäume** (1.0.0): Graphen frei zeichnen – gerichtet oder ungerichtet, mit oder ohne Kantengewichte – und Binärbäume aufbauen, die das Werkzeug selbst anordnet (Kinder per ＋ oder mit den Tasten L und R, auf Wunsch mit leeren Teilbäumen). Werte lassen sich wie mit `BinarySearchTree.insert` in einen Suchbaum einfügen. Zugeklappt unter der Zeichnung: Adjazenzmatrix und -liste, Pre-, In-, Post- und Levelorder, ob der Baum ein Suchbaum ist, und Java-Code, der die Zeichnung mit den Klassen `Graph`, `Vertex`, `Edge` bzw. `BinaryTree` der Abiturvorgaben aufbaut. Export als SVG und PNG, Drucken, Speichern, Link teilen.

## 18. November 2026

- Tafel 1.5.0: Das Murmelglas lässt sich an der Tafel groß zeigen – mit G, dem Knopf „Glas groß“ oder durch Antippen; dort gibt es große Knöpfe „+ 1 Murmel“ und „− 1“, Ablauf, Zeit und Lärmampel laufen weiter. Neu in der Planung: „Nur das Glas zeigen“ – nur das Glas, ohne Ablauf, Zeit und Lärmampel, für Lehrkräfte, die Murmeln von Hand vergeben.
- Daten sichern und laden (pwa.js 2.3.2): Bei Tafel, Sitzplan, Zufall & Gruppen, Maus- und Tastaturtrainer sind die Namen der gespeicherten Einträge jetzt fest hinterlegt. Bisher erkannte pwa.js sie erst, während das Werkzeug lief; wenn das in einem Browser nicht gelang, fehlten in der Sicherung z. B. die Murmelgläser der Tafel, oder die Sicherung ließ sich in der installierten App nicht laden.
- Versionen: Tafel 1.5.0; Sitzplan 1.4.4; Zufall & Gruppen 1.3.6; Maus- und Tastaturtrainer 1.3.6; pwa.js 2.3.2.

## 16. November 2026

- Lesbarkeit des Codes, ohne Änderung des Verhaltens: sehr lange Zeilen in den Diagramm-Werkzeugen umbrochen, große Sammelfunktionen in benannte Teile zerlegt (Tafel, Gutachten, Sitzplan, Zufall & Gruppen, Schaltung), Inhaltsübersicht am Anfang von `tafel.js` und `lehrergutachten.js`.
- Maus- und Tastaturtrainer 1.3.5: Bezeichner im Code auf Deutsch umgestellt (wie in den übrigen Werkzeugen), lange Zeilen umbrochen. Gespeicherter Fortschritt bleibt erhalten.
- Versionen: Schaltungs-Editor 1.4.3; ER-, UML-, Automaten-, Struktogramm-Editor 1.3.3; Sitzplan 1.4.3; Passwort-Generator, Zufall & Gruppen 1.3.5; Tafel 1.4.1; Gutachten-Generator 2.1.3; pwa.js 2.3.1; Diagrammkern 1.6.1.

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
