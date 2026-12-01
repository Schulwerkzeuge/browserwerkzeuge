#!/usr/bin/env python3
# Browserwerkzeuge · Werkzeuge aus quellen/ bauen und Skript-Prüfsummen (CSP) setzen
# SPDX-License-Identifier: Apache-2.0 · © 2026 St.-Antonius-Gymnasium Lüdinghausen
"""
Jedes Werkzeug wird als genau eine Datei ausgeliefert: werkzeuge/<werkzeug>/index.html.
Größere Werkzeuge werden hier in Teilen gepflegt und von diesem Skript zusammengefügt:

  quellen/<werkzeug>/index.html      ein Werkzeug in Teilen (z. B. vokabeln)
  quellen/<gruppe>/<werkzeug>.html   mehrere Werkzeuge mit gemeinsamen Teilen (diagramme: automat, uml, …)

In den Vorlagen stehen Platzhalter, die durch den Inhalt der genannten Datei (im selben Ordner) ersetzt werden:
  /*@CSS name.css@*/     innerhalb von <style> … </style>
  <!--@JS name.js@-->    Skript; direkt aufeinanderfolgende Platzhalter werden EIN <script>-Block

Danach bekommt JEDE Seite unter werkzeuge/ eine Content-Security-Policy mit den Prüfsummen (sha256) ihrer
Skriptblöcke. Der Browser führt dann nur genau diese Skripte aus – eingeschleuster Code, etwa über ein
präpariertes Bild oder einen Namen in einer Vokabelliste, läuft nicht, auch wenn der Webserver keine
eigene CSP sendet. Deshalb nach JEDER Änderung an einem Skript dieses Skript laufen lassen:

  python3 quellen/bauen.py             bauen und Prüfsummen setzen
  python3 quellen/bauen.py --csp       nur Prüfsummen setzen (nach Änderungen direkt in werkzeuge/…/index.html)
  python3 quellen/bauen.py --pruefen   nichts schreiben; Rückgabewert 1, wenn eine Seite nicht aktuell ist

Benötigt nur Python 3.9 oder neuer. Ist Node.js installiert, wird die Syntax der Skripte zusätzlich geprüft.
"""
import base64
import hashlib
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile

QUELLEN = pathlib.Path(__file__).resolve().parent
WERKZEUGE = QUELLEN.parent / "werkzeuge"

CSS_PLATZHALTER = re.compile(r"/\*@CSS ([\w.-]+\.css)@\*/")
JS_PLATZHALTER = re.compile(r"<!--@JS ([\w.-]+\.js)@-->")
JS_FOLGE = re.compile(r"(?:<!--@JS [\w.-]+\.js@-->\s*)+")          # mehrere JS-Platzhalter hintereinander
# Diese Zeichenfolgen würden den <script>- bzw. <style>-Block stören („<!--“ verändert im Skript, wie der
# Browser ein späteres „</script>“ liest)
VERBOTEN = {".js": re.compile(r"</script|<!--", re.I), ".css": re.compile(r"</style", re.I)}

# Blöcke, die beim Einrichten als Web-App in die fertige Seite kommen (Manifest, pwa.js). Sie stehen nicht in den
# Vorlagen; beim Neubau werden sie aus der bisherigen Seite übernommen.
WEBAPP_BLOCK = re.compile(r"<!-- pwa -->.*?<!-- /pwa -->\n?", re.S)
WEBAPP_ERSETZT = re.compile(r"<!-- pwa-ersetzt: (.*?) -->")

CSP_BLOCK = re.compile(r"<!-- csp -->.*?<!-- /csp -->\n?", re.S)
ZEICHENSATZ = re.compile(r"<meta charset=[^>]*>\n?", re.I)
SKRIPT = re.compile(r"<script\b([^>]*)>(.*?)</script\s*>", re.S | re.I)
SKRIPT_TYPEN = {"", "text/javascript", "application/javascript", "module"}


class Baufehler(Exception):
    pass


# ---------------------------------------------------------------- Vorlagen finden
def vorlagen():
    """Liefert (Vorlage, Name des Werkzeugs) für alle Vorlagen unter quellen/."""
    for ordner in sorted(d for d in QUELLEN.iterdir() if d.is_dir()):
        if (ordner / "index.html").is_file():
            yield ordner / "index.html", ordner.name
        else:
            for vorlage in sorted(ordner.glob("*.html")):
                yield vorlage, vorlage.stem


# ---------------------------------------------------------------- Zusammenfügen
def lies_teil(ordner, name):
    datei = ordner / name
    if not datei.is_file():
        raise Baufehler(f"{datei.relative_to(QUELLEN)}: Datei fehlt")
    inhalt = datei.read_text(encoding="utf-8").strip()
    stoerend = VERBOTEN[datei.suffix].search(inhalt)
    if stoerend:
        raise Baufehler(f"{datei.relative_to(QUELLEN)}: enthält „{stoerend.group(0)}“, das den Block stören würde")
    return inhalt


def fuege_zusammen(vorlage):
    """Setzt die Teile in die Vorlage ein. Liefert (HTML, Menge der benutzten Dateien)."""
    ordner, text = vorlage.parent, vorlage.read_text(encoding="utf-8")
    rest = JS_PLATZHALTER.sub("", CSS_PLATZHALTER.sub("", text))
    if "@CSS" in rest or "@JS" in rest:
        raise Baufehler(f"{vorlage.relative_to(QUELLEN)}: falsch geschriebener Platzhalter")
    benutzt = set()

    def css(treffer):
        benutzt.add(treffer.group(1))
        return lies_teil(ordner, treffer.group(1))

    def js(folge):
        namen = JS_PLATZHALTER.findall(folge.group(0))
        benutzt.update(namen)
        teile = [f"/* ==== {name} ==== */\n{lies_teil(ordner, name)}" for name in namen]
        return "<script>\n" + "\n\n".join(teile) + "\n</script>\n"

    return JS_FOLGE.sub(js, CSS_PLATZHALTER.sub(css, text)), benutzt


def uebernimm_webapp(neu, bisher):
    """Übernimmt die Web-App-Blöcke der bisherigen Seite: den mit <script> vorn in den <head>, die übrigen ans Ende."""
    for ersetzt in WEBAPP_ERSETZT.findall(bisher):
        neu = neu.replace(ersetzt, f"<!-- pwa-ersetzt: {ersetzt} -->", 1)
    bloecke = WEBAPP_BLOCK.findall(bisher)
    for block in (b for b in bloecke if "<script" not in b):
        neu = neu.replace("</head>", block.rstrip("\n") + "\n</head>", 1)
    for block in (b for b in bloecke if "<script" in b):
        stelle = ZEICHENSATZ.search(neu)
        if not stelle:
            raise Baufehler("<meta charset> fehlt")
        neu = neu[:stelle.end()] + block.rstrip("\n") + "\n" + neu[stelle.end():]
    return neu


def pruefe_syntax(html, werkzeug):
    """Prüft jeden Skriptblock mit node --check (falls Node installiert ist)."""
    if not shutil.which("node"):
        return
    for nr, (attribute, skript) in enumerate(SKRIPT.findall(html), 1):
        if "src=" in attribute:
            continue
        with tempfile.NamedTemporaryFile("w", suffix=".js", encoding="utf-8", delete=False) as datei:
            datei.write(skript)
        try:
            ergebnis = subprocess.run(["node", "--check", datei.name], capture_output=True, text=True)
        finally:
            os.unlink(datei.name)
        if ergebnis.returncode:
            fehler = " | ".join(ergebnis.stderr.strip().splitlines()[:4])
            raise Baufehler(f"{werkzeug}: Syntaxfehler im {nr}. Skriptblock: {fehler}")


# ---------------------------------------------------------------- Content-Security-Policy
def pruefsummen(html):
    """sha256 jedes eingebetteten Skriptblocks – genau so, wie der Browser sie berechnet."""
    summen = []
    for attribute, inhalt in SKRIPT.findall(html):
        if re.search(r"\bsrc\s*=", attribute):
            continue
        typ = re.search(r"\btype\s*=\s*[\"']?([\w/+.-]*)", attribute)
        if typ and typ.group(1).lower() not in SKRIPT_TYPEN:
            continue                                              # z. B. JSON-Daten: werden nicht ausgeführt
        inhalt = inhalt.replace("\r\n", "\n").replace("\r", "\n")  # so liest es auch der Browser
        summe = base64.b64encode(hashlib.sha256(inhalt.encode("utf-8")).digest()).decode()
        summen.append(f"'sha256-{summe}'")
    return summen


def setze_csp(html):
    """Schreibt die Regel direkt hinter <meta charset>, also vor jedes Skript der Seite.
    Gilt zusätzlich zu einer CSP des Webservers; der Browser hält sich an beide."""
    html = CSP_BLOCK.sub("", html)
    stelle = ZEICHENSATZ.search(html)
    if not stelle:
        raise Baufehler("<meta charset> fehlt – die CSP muss davor stehen")
    regel = " ".join(["script-src 'self'"] + pruefsummen(html)) + "; object-src 'none'; base-uri 'self'"
    block = f'<!-- csp --><meta http-equiv="Content-Security-Policy" content="{regel}"><!-- /csp -->\n'
    return html[:stelle.end()] + block + html[stelle.end():]


# ---------------------------------------------------------------- Ablauf
def baue_alle(schreiben):
    """Baut alle Werkzeuge aus quellen/. Liefert die Namen der Seiten, die sich ändern (würden)."""
    geaendert, benutzt_je_ordner = [], {}
    for vorlage, werkzeug in vorlagen():
        html, benutzt = fuege_zusammen(vorlage)
        benutzt_je_ordner.setdefault(vorlage.parent, set()).update(benutzt)
        ziel = WERKZEUGE / werkzeug / "index.html"
        bisher = ziel.read_text(encoding="utf-8") if ziel.is_file() else ""
        html = setze_csp(uebernimm_webapp(html, bisher))
        pruefe_syntax(html, werkzeug)
        if html != bisher:
            geaendert.append(werkzeug)
            if schreiben:
                ziel.parent.mkdir(parents=True, exist_ok=True)
                ziel.write_text(html, encoding="utf-8")       # Web-App-Dateien im Ordner bleiben stehen
    for ordner, benutzt in benutzt_je_ordner.items():
        vergessen = sorted(d.name for d in ordner.iterdir() if d.suffix in VERBOTEN and d.name not in benutzt)
        if vergessen:
            raise Baufehler(f"{ordner.name}/: nicht eingebunden: {', '.join(vergessen)}")
    return geaendert


def setze_csp_alle(schreiben):
    """Prüfsummen in allen Seiten unter werkzeuge/ (auch in denen, die direkt dort gepflegt werden)."""
    geaendert = []
    for seite in sorted(WERKZEUGE.glob("*/index.html")):
        bisher = seite.read_text(encoding="utf-8")
        neu = setze_csp(bisher)
        if neu != bisher:
            geaendert.append(seite.parent.name)
            if schreiben:
                seite.write_text(neu, encoding="utf-8")
    return geaendert


def main(argumente):
    if argumente not in ([], ["--csp"], ["--pruefen"]):
        print(__doc__)
        return 2
    schreiben = argumente != ["--pruefen"]
    try:
        gebaut = [] if argumente == ["--csp"] else baue_alle(schreiben)
        csp = setze_csp_alle(schreiben)
    except Baufehler as fehler:
        print(f"FEHLER: {fehler}")
        return 1
    geaendert = sorted(set(gebaut + csp))
    if argumente == ["--pruefen"]:
        print("Nicht aktuell: " + ", ".join(geaendert) if geaendert else "Alle Seiten sind aktuell.")
        return 1 if geaendert else 0
    print("Geändert: " + ", ".join(geaendert) if geaendert else "Nichts zu ändern.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
