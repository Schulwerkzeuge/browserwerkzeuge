# Browserwerkzeuge

Freie Werkzeuge für den Unterricht, die **vollständig im Browser** laufen – ohne Anmeldung, ohne Konto, ohne Werbung und ohne dass Daten an einen Server gehen. Jedes Werkzeug lässt sich als Web-App installieren und funktioniert dann auch offline.

Es sind nur HTML-, JavaScript- und Bilddateien. Sie brauchen einen aktuellen Browser (Chrome, Edge, Firefox, Safari); auf iPad und iPhone mindestens iPadOS bzw. iOS 15.4. Zum Einsetzen braucht es keinen Server mit Programmiersprache, keine Datenbank und keine Installation – ein Webspace genügt.

Entwickelt am St.-Antonius-Gymnasium Lüdinghausen für den eigenen Unterricht und frei für alle Schulen. Erstellt mit KI-Unterstützung.

## Die Werkzeuge

Alle Werkzeuge liegen nebeneinander im Ordner `werkzeuge/`. Jedes ist ein eigenständiger Ordner und funktioniert unter jeder Adresse – Sie können die Ordner beliebig anordnen, umbenennen oder nur einzelne verwenden.

| Ordner | Werkzeug | gedacht für | Worum es geht |
|---|---|---|---|
| `maustrainer` | Maustraining | Schülerinnen und Schüler | Zwölf kurze Übungen: bewegen, klicken, ziehen, scrollen, markieren, Pop-ups lesen – mit Urkunde |
| `tastaturtrainer` | Tastaturtrainer | Schülerinnen und Schüler | Großbuchstaben, Umlaute, Satzzeichen, @, E-Mail-Adressen, Tastenkürzel – für Windows und Mac/iPad |
| `passwort` | Passwort-Generator | alle | Sichere Passwörter und Wortketten erzeugen, typische Muster prüfen |
| `qr` | QR-Code-Generator | alle | Einzeln, als Druckbogen oder mehrfach auf einer Seite – ohne Tracking, ohne Umleitung |
| `struktogramm` | Struktogramm-Editor | Informatikunterricht | Struktogramme angelehnt an DIN 66261, Export als Grafik sowie Java- oder Pseudocode-Gerüst |
| `automat` | Automaten-Editor | Informatikunterricht | Endliche Automaten zeichnen, Wörter prüfen, Übergangstabelle, Grammatik, NEA → DEA |
| `graph` | Graphen und Bäume | Informatikunterricht | Graphen frei zeichnen (gerichtet, gewichtet), Binärbäume automatisch angeordnet, Suchbaum aus Werten, Adjazenzmatrix, Traversierungen, Java-Code mit den NRW-Abiturklassen |
| `uml` | UML-Editor | Informatikunterricht | Entwurfs- und Implementationsdiagramme, NRW-Abiturklassen als Vorlagen, Java-Gerüst |
| `schaltung` | Schaltungs-Editor | Informatikunterricht | Logische Schaltungen simulieren, Schaltzeichen ANSI/IEEE oder DIN EN 60617, Wahrheitstabelle, Schaltterme |
| `er` | ER-Editor | Informatikunterricht | ER-Modelle in Chen-Notation, Überführung ins relationale Schema mit SQL-Gerüst |
| `gruppen` | Zufall & Gruppen | Lehrkräfte | Fair drannehmen, Gruppen bilden (auch mit „nicht zusammen“ und Rollen), Zufallszahlen, Würfel |
| `tafel` | Tafel | Lehrkräfte | Arbeitsphasen am Beamer: Restzeit (groß, klein oder ausgeblendet), Aufgabe, Bild, Sozialform, Material als QR-Code, Lärmampel |
| `vokabeln` | Vokabeltrainer | Lernende | Eigene Vokabellisten (Englisch, Französisch, Latein, Norwegisch, Spanisch, andere), Abfrage in beiden Richtungen, nach Bild oder als Diktat, mit Tippen oder Karteikarte, Karteikasten mit wachsenden Abständen, eigene Fotos, Symbole und Aufnahmen, auf Wunsch Piktogramme und Fotos aus dem Netz (Bildersuche, Server-Einrichtung nötig), Vorlesen, Weitergabe als Link oder Datei (auch mehrere Listen), Tabellen (CSV) einlesen |
| `sitzplan` | Sitzplan | Lehrkräfte | Tische anordnen, Namen setzen oder verteilen (auch mit „nicht zusammen“), mehrere Pläne je Klasse, Druck aus Lehrkraftsicht |
| `gutachten` | Gutachten-Generator | Ausbildungslehrkräfte | Textentwürfe für Gutachten zu Lehramtsanwärterinnen und -anwärtern, ODT-Export |
| `anleitung` | Anleitung für Lehrkräfte | Lehrkräfte | Anleitung zu Zufall & Gruppen, Tafel, Sitzplan, QR-Codes, Passwort- und Gutachten-Generator, zum Lesen oder Ausdrucken |

Zufall & Gruppen und Sitzplan teilen sich die Klassenlisten; beide können sie anlegen und als CSV einlesen, etwa aus Moodle.

## Grundsätze

- **Alles läuft lokal.** Es werden keine externen Schriften, Skripte oder Dienste geladen. Eingaben bleiben im Browser des jeweiligen Benutzerkontos.
- **Jedes kleine Werkzeug ist genau eine `index.html`.** Dazu kommen nur die Dateien für die Web-App (`manifest.webmanifest`, `sw.js`, `pwa.js`, `icons/`). Größere Werkzeuge (Tafel, Gutachten) bestehen aus mehreren Dateien.
- **Daten von außen werden streng geprüft.** Dateien, geteilte Links und gespeicherte Daten laufen durch eine Prüfung mit fester Liste erlaubter Felder, bevor sie angezeigt werden.
- **Nur die eigenen Skripte laufen.** Jede Seite bringt eine Content-Security-Policy mit den Prüfsummen (sha256) ihrer Skripte mit. Der Browser führt nichts anderes aus – eingeschleuster Code bliebe also auch dann wirkungslos, wenn eine Prüfung einmal versagen sollte. Das gilt auch auf Webspaces, die selbst keine Sicherheits-Kopfzeilen senden.
- **Daten mitnehmen und löschen:** Werkzeuge, die etwas speichern, haben unten „Daten sichern“, „Daten laden“ und „Daten löschen“, etwa für den Wechsel zwischen Browser und installierter App auf dem iPad. Der Gutachten-Generator hat eine eigene Sicherung.
- **Safari auf iPad und iPhone** löscht gespeicherte Daten einer Website, wenn sie 7 Tage lang nicht geöffnet wurde. Als App auf dem Home-Bildschirm installierte Werkzeuge sind davon nicht betroffen. Wer Daten länger braucht, installiert das Werkzeug als App oder sichert regelmäßig.
- **Bedienbar mit Maus, Finger und Tastatur.** Auch die Zeichenflächen der Diagramm-Werkzeuge und der Sitzplan lassen sich vollständig mit der Tastatur bedienen; die Tasten stehen jeweils unter „Bedienung mit der Tastatur“. Screenreader erhalten Ansagen zum gewählten Element.
- **Nichts wird automatisch gelöscht.** Der Gutachten-Generator kann auf Wunsch nach einer Frist ohne Bearbeitung an das Löschen erinnern – er bietet dann eine Sicherung an und löscht erst nach Bestätigung. Bitte die Werkzeuge nur unter der eigenen Anmeldung nutzen.

## An der eigenen Schule einsetzen

### 1. Hochladen

Den Ordner `werkzeuge/` (oder nur die gewünschten Unterordner) in den Webspace kopieren, zum Beispiel nach `https://ihre-schule.de/werkzeuge/`. Fertig – die Werkzeuge laufen sofort, etwa unter `https://ihre-schule.de/werkzeuge/qr/`.

Damit sich die Werkzeuge als App installieren lassen und offline funktionieren, muss die Website über **HTTPS** erreichbar sein. Das ist bei praktisch allen Webspaces der Fall.

### 2. Impressum und Datenschutz eintragen

In jeder Fußzeile steht ein leerer Platzhalter:

```html
<!-- rechtliches --><!-- /rechtliches -->
```

Ersetzen Sie ihn in allen `index.html`-Dateien durch Ihre Links. Am einfachsten geht das mit „Suchen und Ersetzen in allen Dateien“ Ihres Editors (z. B. in VS Code: Strg+Umschalt+H). Gesucht wird der Platzhalter oben, ersetzt durch:

```html
<!-- rechtliches --> · <a href="https://ihre-schule.de/impressum">Impressum</a> · <a href="https://ihre-schule.de/datenschutz">Datenschutz</a><!-- /rechtliches -->
```

Unter Linux oder macOS geht es auch mit einem Befehl im Ordner `werkzeuge/`:

```bash
grep -rlZ --include=index.html "<!-- rechtliches --><!-- /rechtliches -->" . | xargs -0 sed -i \
  's#<!-- rechtliches --><!-- /rechtliches -->#<!-- rechtliches --> · <a href="https://ihre-schule.de/impressum">Impressum</a> · <a href="https://ihre-schule.de/datenschutz">Datenschutz</a><!-- /rechtliches -->#'
```

(Unter macOS `sed -i ''` statt `sed -i`.)

**Wichtig:** Nach jedem Update, also nach jedem erneuten Hochladen der Dateien, ist der Platzhalter wieder leer. Den Schritt dann bitte wiederholen.

### 3. Übersichtsseite (freiwillig)

Eine Übersichtsseite gehört nicht dazu – Sie können Ihre eigene gestalten oder die Werkzeuge direkt verlinken (etwa aus Moodle oder per QR-Code).

Damit die Werkzeuge oben einen Rücklink zu Ihrer Übersicht zeigen, braucht die Übersichtsseite **eine Zeile im `<head>`**. Ein vollständiges Minimalbeispiel, abgelegt als `werkzeuge/index.html`:

```html
<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<title>Werkzeuge</title>
<script>try{localStorage.setItem("browserwerkzeuge-uebersicht:"+location.pathname.replace(/index\.html?$/,""),"Werkzeuge")}catch(e){}</script>
</head>
<body>
<h1>Werkzeuge</h1>
<ul>
  <li><a href="maustrainer/">Maustraining</a></li>
  <li><a href="struktogramm/">Struktogramm-Editor</a></li>
  <li><a href="qr/">QR-Code-Generator</a></li>
</ul>
</body>
</html>
```

Der Name am Ende der Zeile („Werkzeuge“) erscheint in den Werkzeugen als „← Werkzeuge“. Es gilt:

- Gezeigt wird die Übersicht, von der man gerade kommt. Öffnet man ein Werkzeug direkt (Lesezeichen, QR-Code), führt der Link zu der Übersicht, die über dem Ordner des Werkzeugs liegt.
- Ohne Übersicht und in der installierten Web-App erscheint kein Rücklink. Wer keine Übersicht möchte, muss also nichts tun.
- Mehrere Übersichten sind möglich (z. B. eine für Schülerinnen und Schüler, eine für Lehrkräfte), auch an anderer Stelle der Website, jede mit ihrer eigenen Zeile. Links von dort führen dann mit vollständigem Pfad zu den Werkzeugen, etwa `<a href="/werkzeuge/tafel/">`.

### 4. Schullogo im QR-Code (freiwillig)

Legen Sie Ihr Logo als `logo.svg` (oder `logo.png`) in den Ordner des QR-Generators und rufen Sie ihn mit `?logo=schule` auf, also z. B. `…/qr/?logo=schule`. Das Logo steht dann in der Mitte jedes Codes.

### 5. Server-Einstellungen (empfohlen)

Wenn Ihr Webserver es erlaubt, sollte er für die Werkzeuge diese Kopfzeilen senden:

- `Content-Security-Policy`: nur eigene Quellen (siehe unten)
- `Permissions-Policy`: Kamera, Mikrofon und Standort aus – das Mikrofon nur für die Tafel (Lärmampel) und den Vokabeltrainer (eigene Aufnahmen)
- `Cache-Control: no-cache`, damit neue Versionen sofort ankommen (offline hilft der Service Worker)
- `X-Content-Type-Options: nosniff` und `Referrer-Policy: same-origin`
- Endung `.webmanifest` als `application/manifest+json`

Beispiel für nginx (getestet mit nginx 1.24):

```nginx
# im http-Bereich, außerhalb von server { … }:
map $uri $bw_permissions {
    default         "camera=(), microphone=(), geolocation=(), payment=(), usb=()";
    ~/tafel/        "camera=(), microphone=(self), geolocation=(), payment=(), usb=()";
    ~/vokabeln/     "camera=(), microphone=(self), geolocation=(), payment=(), usb=()";
}

# im server-Block:
location ^~ /werkzeuge/ {
    index index.html;
    add_header Content-Security-Policy "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' data: blob:; connect-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'" always;
    add_header Permissions-Policy $bw_permissions always;
    add_header Cache-Control "no-cache" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "same-origin" always;
    location ~ \.webmanifest$ { default_type application/manifest+json; }
}
```

Achtung: Sobald ein `location`-Block eigene `add_header` setzt, übernimmt nginx die `add_header` des `server`-Blocks nicht mehr – weitere Kopfzeilen (etwa HSTS) dort dann wiederholen.

Das `'unsafe-inline'` bei `script-src` muss bleiben: Jede Seite bringt zusätzlich ihre eigene, strengere Regel mit den Prüfsummen ihrer Skripte mit, und der Browser hält sich an beide. Die Regel des Servers darf die eingebetteten Skripte deshalb nicht verbieten – welche davon laufen dürfen, entscheidet die Regel der Seite.

### 6. Bildersuche im Vokabeltrainer (freiwillig)

Im Dialog „Bild und Ton“ kann der Vokabeltrainer Piktogramme von [ARASAAC](https://arasaac.org/) (CC BY-NC-SA) und Fotos von [Pixabay](https://pixabay.com/) (Pixabay-Inhaltslizenz) vorschlagen. Das Suchfeld ist mit der deutschen Bedeutung vorbelegt; gesucht wird erst auf Knopfdruck. Das gewählte Bild wird wie ein eigenes Foto geprüft, verkleinert und auf dem Gerät gespeichert; seine Herkunft steht beim Bild und geht beim Weitergeben als Datei mit.

Die Geräte fragen dabei **nur Ihren eigenen Server**. Er reicht die Anfragen weiter – ohne Cookies, Browserkennung oder IP-Adresse der Geräte; bei ARASAAC und Pixabay kommen nur das Suchwort und die Adresse Ihres Servers an. Ohne diese Einrichtung erscheint die Bildersuche nicht, alles andere funktioniert wie gewohnt.

So richten Sie sie ein (nginx, getestet mit 1.24):

1. Bei Pixabay ein kostenloses Konto anlegen; der API-Schlüssel steht dann unter pixabay.com/api/docs/.
2. Die drei Dateien unten anlegen und den Schlüssel in eine eigene Datei schreiben, die nur root lesen kann:
   ```bash
   sudo install -m 600 /dev/null /etc/nginx/pixabay-schluessel.conf
   sudo nano /etc/nginx/pixabay-schluessel.conf   # Inhalt: map $host $pixabay_schluessel { default "IHR-SCHLÜSSEL"; }
   sudo mkdir -p /var/cache/nginx/bildersuche && sudo chown www-data: /var/cache/nginx/bildersuche
   ```
3. Im `server`-Block `include snippets/bildersuche.conf;` ergänzen, dann `sudo nginx -t && sudo systemctl reload nginx`.
4. Im Vokabeltrainer den Platzhalter im Kopf der `index.html` füllen (wie in Schritt 2, auch nach jedem Update):
   ```html
   <!-- bildersuche --><meta name="bildersuche" content="/bildersuche/"><!-- /bildersuche -->
   ```
5. Prüfen: `curl -s 'https://ihre-schule.de/bildersuche/arasaac/Hund' | head -c 200` und
   `curl -s 'https://ihre-schule.de/bildersuche/pixabay?q=Hund' | head -c 200` liefern beide JSON.

Grenzen: Pixabay erlaubt 100 Suchanfragen pro Minute und Schlüssel und verlangt, Ergebnisse 24 Stunden zwischenzuspeichern – das übernimmt nginx. Pixabay bittet außerdem darum, bei Suchergebnissen die Herkunft zu nennen; das tut der Vokabeltrainer. Der Jugendschutzfilter von Pixabay ist eingeschaltet, eine Garantie ist er nicht.

<details><summary><code>/etc/nginx/conf.d/bildersuche.conf</code> (http-Bereich)</summary>

```nginx
# Bildersuche des Vokabeltrainers – http-Teil. Ziel: /etc/nginx/conf.d/bildersuche.conf
# Der server-Teil steht in /etc/nginx/snippets/bildersuche.conf.

# DNS erst bei der Anfrage auflösen: So startet nginx auch dann, wenn ARASAAC oder Pixabay gerade nicht erreichbar sind.
# 127.0.0.53 ist der lokale Resolver von Ubuntu (systemd-resolved); prüfen mit: grep nameserver /etc/resolv.conf
resolver 127.0.0.53 valid=300s ipv6=off;
resolver_timeout 5s;

# Zwischenspeicher: Suchergebnisse 24 Stunden (verlangt Pixabay), Bilder 7 Tage, höchstens 2 GB
proxy_cache_path /var/cache/nginx/bildersuche levels=1:2 keys_zone=bildersuche:10m max_size=2g inactive=7d
                 use_temp_path=off;

# Obergrenzen für Suchanfragen insgesamt (nicht je Gerät: in der Schule teilen sich viele Geräte eine Adresse).
# Pixabay erlaubt 100 Anfragen pro Minute und Schlüssel; Treffer aus dem Zwischenspeicher zählen hier mit.
limit_req_zone $server_name zone=bildersuche_pixabay:1m rate=90r/m;
limit_req_zone $server_name zone=bildersuche_arasaac:1m rate=120r/m;
limit_req_status 429;

# Pixabay-Schlüssel: steht in einer eigenen Datei, die nur root lesen kann
include /etc/nginx/pixabay-schluessel.conf;
```
</details>

<details><summary><code>/etc/nginx/snippets/bildersuche-gemeinsam.conf</code></summary>

```nginx
# Bildersuche – gemeinsame Einstellungen für alle Weiterleitungen. Ziel: /etc/nginx/snippets/bildersuche-gemeinsam.conf

# Von der Anfrage des Geräts geht nichts mit: keine Cookies, keine Browserkennung, keine Sprache, keine IP-Adresse
proxy_pass_request_headers off;
proxy_pass_request_body off;
proxy_set_header Accept "*/*";
proxy_set_header User-Agent "Vokabeltrainer-Bildersuche/1.0 (https://ihre-schule.de/werkzeuge/vokabeln/; it@ihre-schule.de)";
proxy_http_version 1.1;
proxy_set_header Connection "";

# Verschlüsselt und mit geprüftem Zertifikat
proxy_ssl_server_name on;
proxy_ssl_verify on;
proxy_ssl_verify_depth 3;
proxy_ssl_trusted_certificate /etc/ssl/certs/ca-certificates.crt;

# Von der Antwort kommt nichts mit, was das Gerät verfolgen könnte
proxy_hide_header Set-Cookie;
proxy_ignore_headers Set-Cookie Cache-Control Expires Vary;

proxy_cache bildersuche;
proxy_cache_lock on;
proxy_cache_use_stale error timeout updating http_429 http_500 http_502 http_503 http_504;
proxy_connect_timeout 5s;
proxy_read_timeout 10s;
```
</details>

<details><summary><code>/etc/nginx/snippets/bildersuche.conf</code> (server-Bereich)</summary>

```nginx
# Bildersuche des Vokabeltrainers – server-Teil. Ziel: /etc/nginx/snippets/bildersuche.conf
# Im server-Block Ihrer Website einbinden:   include snippets/bildersuche.conf;
#
# Der Vokabeltrainer fragt nur diese Adressen; nginx reicht sie an ARASAAC und Pixabay weiter.
#   /bildersuche/arasaac/<wort>                  Piktogramme suchen
#   /bildersuche/arasaac-bild/<id>/<id>_300.png  Piktogramm laden
#   /bildersuche/pixabay?q=<wort>                Fotos suchen (Schlüssel, Jugendschutz, Sprache setzt der Server)
#   /bildersuche/pixabay-cdn/…, /pixabay-get/…   Vorschau bzw. Foto laden
# Alles andere unter /bildersuche/ gibt es nicht.

location ^~ /bildersuche/ {
    location ~ "^/bildersuche/arasaac/[^/]{1,100}$" {
        limit_req zone=bildersuche_arasaac burst=40 nodelay;
        set $bs_ziel "api.arasaac.org";
        rewrite ^/bildersuche/arasaac/(.+)$ /v1/pictograms/de/search/$1 break;
        proxy_pass https://$bs_ziel;
        include snippets/bildersuche-gemeinsam.conf;
        proxy_cache_valid 200 24h;
        proxy_cache_valid 404 1h;                 # ARASAAC meldet „nichts gefunden“ mit 404
    }

    location ~ "^/bildersuche/arasaac-bild/\d{1,7}/\d{1,7}_300\.png$" {
        set $bs_ziel "static.arasaac.org";
        rewrite ^/bildersuche/arasaac-bild/(.+)$ /pictograms/$1 break;
        proxy_pass https://$bs_ziel;
        include snippets/bildersuche-gemeinsam.conf;
        proxy_cache_valid 200 7d;
    }

    location = /bildersuche/pixabay {
        limit_req zone=bildersuche_pixabay burst=40 nodelay;
        if ($arg_q = "") { return 400; }
        set $bs_ziel "pixabay.com";
        # Nur diese Angaben gehen an Pixabay; was das Gerät sonst noch anhängt, fällt weg
        set $args "key=$pixabay_schluessel&q=$arg_q&lang=de&safesearch=true&image_type=all&per_page=20";
        rewrite ^ /api/ break;
        proxy_pass https://$bs_ziel;
        include snippets/bildersuche-gemeinsam.conf;
        proxy_cache_key "pixabay $arg_q";       # ohne Schlüssel, damit er nirgends im Zwischenspeicher steht
        proxy_cache_valid 200 24h;
    }

    location ~ "^/bildersuche/pixabay-cdn/photo/[\w/.-]{1,200}\.(jpg|png)$" {
        set $bs_ziel "cdn.pixabay.com";
        rewrite ^/bildersuche/pixabay-cdn/(.+)$ /$1 break;
        proxy_pass https://$bs_ziel;
        include snippets/bildersuche-gemeinsam.conf;
        proxy_cache_valid 200 7d;
    }

    location ~ "^/bildersuche/pixabay-get/[\w.-]{1,200}\.(jpg|png)$" {
        set $bs_ziel "pixabay.com";
        rewrite ^/bildersuche/pixabay-get/(.+)$ /get/$1 break;
        proxy_pass https://$bs_ziel;
        include snippets/bildersuche-gemeinsam.conf;
        proxy_cache_valid 200 7d;
    }

    return 404;
}
```
</details>

### 7. Datenschutzerklärung (Textbaustein)

Die Werkzeuge senden keine Eingaben an den Server. Für die Datenschutzerklärung Ihrer Website können Sie den folgenden Baustein anpassen – bitte mit Ihrer bzw. Ihrem Datenschutzbeauftragten abstimmen (keine Rechtsberatung):

> **Browserwerkzeuge (Unterrichtswerkzeuge unter …/werkzeuge/)**
> Die Werkzeuge laufen vollständig im Browser des genutzten Geräts. Eingaben wie Klassenlisten, Sitzpläne, Diagramme oder Gutachtentexte werden ausschließlich im Speicher dieses Browsers (localStorage; Bilder der Tafel sowie Fotos und Aufnahmen des Vokabeltrainers in IndexedDB) abgelegt und nicht an unseren Server oder an Dritte übertragen. Es werden keine Cookies gesetzt, keine Analyse- oder Trackingdienste und keine externen Schriften oder Skripte verwendet. Damit die Werkzeuge offline funktionieren, speichert der Browser zusätzlich die Programmdateien. Gespeicherte Daten lassen sich jederzeit mit „Daten löschen“ im jeweiligen Werkzeug oder über die Einstellungen des Browsers entfernen. Beim Aufruf der Seiten verarbeitet unser Webserver die technisch notwendigen Zugriffsdaten (z. B. IP-Adresse, Zeitpunkt, aufgerufene Datei) wie bei jeder anderen Seite dieser Website.

Den letzten Satz bitte an Ihren Webspace anpassen (Protokolldauer, Anbieter).

Falls Sie die Bildersuche des Vokabeltrainers eingerichtet haben (Schritt 6), zusätzlich:

> **Bildersuche im Vokabeltrainer**
> Wer im Vokabeltrainer ausdrücklich „Suchen“ wählt, schickt das eingegebene Suchwort an unseren Server. Dieser leitet nur das Suchwort an die Bilddienste ARASAAC (Regierung von Aragón, Spanien) und Pixabay (Canva Germany GmbH) weiter und lädt von dort Vorschaubilder und das gewählte Bild. Die IP-Adresse, Cookies und Browserangaben des Geräts werden dabei nicht weitergegeben. Suchergebnisse und Bilder speichert unser Server bis zu sieben Tage zwischen.

### Updates

Neue Version herunterladen, den Ordner `werkzeuge/` erneut hochladen (vorhandene Dateien überschreiben), dann **Schritt 2 wiederholen** (und bei eingerichteter Bildersuche Schritt 6.4).

Gespeicherte Daten gehen dabei nicht verloren: Sie liegen im Browser und hängen an der Domain, nicht an den Dateien. Aus demselben Grund dürfen Sie Ordner auch später verschieben. Installierte Apps, Lesezeichen und gedruckte QR-Codes zeigen aber auf die alte Adresse – die Adressen daher nach der Einführung möglichst nicht mehr ändern.

## Versionen

Was sich geändert hat, steht in [CHANGELOG.md](CHANGELOG.md). Jedes Werkzeug zeigt seine Versionsnummer in der Fußzeile.

## Mitmachen

Fehler und Ideen gern als [Issue](https://github.com/Schulwerkzeuge/browserwerkzeuge/issues). Bitte keine personenbezogenen Daten in Issues oder Beispieldateien.

Die Dateien hier sind lesbarer Quellcode und dürfen frei angepasst werden. Wo was steht:

- **Die meisten Werkzeuge** werden direkt in `werkzeuge/<werkzeug>/index.html` gepflegt.
- **Die Diagramm-Werkzeuge und der Vokabeltrainer** entstehen aus Teilen in [`quellen/`](quellen/): Die Diagramm-Werkzeuge teilen sich einen gemeinsamen Kern, der Vokabeltrainer ist in Abschnitte mit je einer Aufgabe gegliedert. Bitte dort ändern und mit `python3 quellen/bauen.py` neu bauen – eine Änderung direkt in der fertigen `index.html` ginge beim nächsten Bau verloren.
- **Nach jeder Änderung an einem Skript** `python3 quellen/bauen.py` laufen lassen (bei Werkzeugen außerhalb von `quellen/`: `python3 quellen/bauen.py --csp`). Es setzt die Prüfsummen neu; sonst führt der Browser das geänderte Skript nicht aus. Inline-Handler wie `onclick="…"` und `eval` sind aus demselben Grund nicht möglich.

Einzelheiten stehen in [quellen/README.md](quellen/README.md).

## Lizenz

Apache License 2.0 – siehe [LICENSE](LICENSE) und [NOTICE](NOTICE).
© 2025–2026 St.-Antonius-Gymnasium Lüdinghausen.
