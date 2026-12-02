/* Browserwerkzeuge · Diagrammkern · Version 1.6.2 · SPDX-License-Identifier: Apache-2.0 · © 2026 St.-Antonius-Gymnasium Lüdinghausen
 *
 * Gemeinsame Bausteine der Diagramm-Werkzeuge (Struktogramm, Automat, UML, ER, Schaltung, Graph):
 * Design, Meldungen, Rückgängig, Speichern im Browser, Dateien, SVG/PNG-Export, Teilen per Link, Textmessung,
 * Dialoge und die Zeichenfläche (Ziehen, Zoomen, Verbinden – mit Maus, Finger und Tastatur).
 * Alles läuft lokal im Browser – es wird nichts an einen Server geschickt.
 *
 * Aufbau: Der Kern ist eine Funktion, die sofort ausgeführt wird („(() => { … })()“). Alles darin bleibt privat;
 * nur was am Ende in „return { … }“ steht, ist von außen als Kern.xyz erreichbar. So kommen sich Kern und
 * Werkzeug nicht mit gleichen Namen in die Quere.
 *
 * Quelle: quellen/diagramme/diagramm-kern.js. Beim Bauen (quellen/bauen.py) wird der Kern in jedes
 * Diagramm-Werkzeug eingesetzt – Änderungen also nur hier, nicht in einer fertigen index.html.
 */
"use strict";
const Kern = (() => {
  const $ = id => document.getElementById(id);
  const DESIGN = "browserwerkzeuge-theme";                    // gemeinsam mit allen Tools: "dark" / "light"
  // iPads melden sich seit iPadOS 13 als Mac – erkennbar sind sie dann nur am Touchscreen
  const istIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
                 (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  // Text sicher in HTML einsetzen: < > & " ' werden zu Entitäten, eingegebener Text wird nie zu HTML-Code
  const esc = t => String(t).replace(/[&<>"']/g, z => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[z]));

  /* ---------------------------------------------------------------- Design
   * Hell oder dunkel: Ohne eigene Wahl folgt die Seite dem Gerät (prefers-color-scheme). Die Wahl steht im
   * localStorage unter einem Schlüssel, den alle Werkzeuge teilen – einmal umgeschaltet gilt sie überall. */
  function design(knopfId) {
    const setze = d => {
      document.documentElement.dataset.design = d;
      if ($(knopfId)) $(knopfId).textContent = d === "dunkel" ? "Hell" : "Dunkel";
    };
    let gespeichert = null;
    try { gespeichert = localStorage.getItem(DESIGN); } catch (e) { /* ohne Speicher */ }
    const system = matchMedia("(prefers-color-scheme: dark)");
    setze((gespeichert ? gespeichert === "dark" : system.matches) ? "dunkel" : "hell");
    system.addEventListener("change", ev => {                 // Systemdesign folgen, solange nichts gewählt wurde
      let gewaehlt = null; try { gewaehlt = localStorage.getItem(DESIGN); } catch (e) { /* ohne Speicher */ }
      if (!gewaehlt) setze(ev.matches ? "dunkel" : "hell");
    });
    if ($(knopfId)) $(knopfId).addEventListener("click", () => {
      const neu = document.documentElement.dataset.design === "dunkel" ? "hell" : "dunkel";
      setze(neu);
      try { localStorage.setItem(DESIGN, neu === "dunkel" ? "dark" : "light"); } catch (e) { /* ohne Folgen */ }
    });
  }

  /* ---------------------------------------------------------------- Geladene Daten bereinigen
   * Dateien und geteilte Links stammen von außen: Texte bleiben Texte, Zahlen Zahlen, IDs harmlos. */
  const pruefe = {
    text: v => typeof v === "string" ? v.slice(0, 5000) : v == null ? "" : String(v).slice(0, 5000),
    zahl: (v, d = 0, min = -1e6, max = 1e6) => { const n = +v; return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d; },
    id: v => typeof v === "string" && /^[\w-]{1,40}$/.test(v),
    wahl: (v, erlaubt, d) => erlaubt.includes(v) ? v : d,
    liste: v => Array.isArray(v) ? v.filter(x => x && typeof x === "object") : []
  };

  /* ---------------------------------------------------------------- Meldung */
  // Kurze Nachricht am unteren Rand, verschwindet nach 3,5 Sekunden; role="status" lässt Screenreader sie vorlesen
  let meldungTimer = null;
  function meldung(text) {
    let m = $("meldung");
    if (!m) { m = document.createElement("div"); m.id = "meldung"; m.setAttribute("role", "status"); document.body.appendChild(m); }
    m.textContent = text; m.hidden = false;
    clearTimeout(meldungTimer);
    meldungTimer = setTimeout(() => { m.hidden = true; }, 3500);
  }

  // Kurze Ansage für Screenreader (unsichtbar), z. B. welches Element gerade gewählt ist
  let ansageTimer = null;
  function ansage(text) {
    let a = $("k-ansage");
    if (!a) {
      a = document.createElement("div"); a.id = "k-ansage"; a.className = "nur-vorlesen";
      a.setAttribute("aria-live", "polite"); a.setAttribute("aria-atomic", "true"); document.body.appendChild(a);
    }
    clearTimeout(ansageTimer);
    a.textContent = "";                              // gleicher Text zweimal hintereinander wird sonst nicht vorgelesen
    ansageTimer = setTimeout(() => { a.textContent = text; }, 30);
  }

  /* ---------------------------------------------------------------- Rückgängig / Wiederholen
   * Zwei Stapel mit gespeicherten Ständen (z. B. als JSON-Text): „zurueck“ für Rückgängig, „vor“ für Wiederholen.
   * holen() liefert den aktuellen Stand, setzen(stand) stellt einen Stand wieder her – beides gibt das Werkzeug mit.
   * Eine neue Änderung leert „vor“: Nach einer Änderung lässt sich nichts mehr wiederholen. */
  class Verlauf {
    constructor(holen, setzen, max = 200) { this.holen = holen; this.setzen = setzen; this.max = max; this.zurueck = []; this.vor = []; }
    merke() {                                    // VOR einer Änderung aufrufen
      const stand = this.holen();
      if (this.zurueck[this.zurueck.length - 1] === stand) return;
      this.zurueck.push(stand);
      if (this.zurueck.length > this.max) this.zurueck.shift();
      this.vor = [];
    }
    rueckgaengig() { if (!this.zurueck.length) return false; this.vor.push(this.holen()); this.setzen(this.zurueck.pop()); return true; }
    wiederholen() { if (!this.vor.length) return false; this.zurueck.push(this.holen()); this.setzen(this.vor.pop()); return true; }
    leeren() { this.zurueck = []; this.vor = []; }
  }

  /* ---------------------------------------------------------------- Speicher
   * localStorage hält Texte dauerhaft im Browser, getrennt je Website. Gespeichert wird als JSON.
   * Ist er voll oder gesperrt (z. B. privates Fenster), kommt einmal ein Hinweis – dann bleibt nur „Speichern“. */
  let speicherGewarnt = false;                      // Hinweis auf Speicherprobleme nur einmal je Sitzung
  const benutzt = new Set();                         // Einträge, die dieser Tab liest oder schreibt
  // Derselbe Eintrag in einem anderen Tab geändert: Hinweis, statt beim nächsten Speichern stillschweigend zu überschreiben
  window.addEventListener("storage", e => {
    if (e.key && benutzt.has(e.key))
      meldung("Dieses Diagramm wurde in einem anderen Tab geändert. Zum Übernehmen die Seite neu laden – sonst überschreibt dieser Tab den Stand beim nächsten Speichern.");
  });
  const speicher = {
    lies(schluessel) { benutzt.add(schluessel); try { return JSON.parse(localStorage.getItem(schluessel)); } catch (e) { return null; } },
    schreib(schluessel, wert) {
      benutzt.add(schluessel);
      try { localStorage.setItem(schluessel, JSON.stringify(wert)); speicherGewarnt = false; return true; }
      catch (e) {
        if (!speicherGewarnt) {
          speicherGewarnt = true;
          meldung("Achtung: Der Stand kann in diesem Browser nicht gespeichert werden (Speicher voll oder gesperrt). Bitte über „Speichern“ als Datei sichern.");
        }
        return false;
      }
    }
  };

  /* ---------------------------------------------------------------- Dateien */
  // Datei an den Nutzer geben: auf iPad/iPhone über das Teilen-Menü (dort gibt es keine Downloads im
  // üblichen Sinn), sonst über einen unsichtbaren Download-Link, der einmal angeklickt wird
  async function speichereDatei(name, inhalt, typ) {
    const datei = new File([inhalt], name, { type: typ });
    if (istIOS && navigator.canShare && navigator.canShare({ files: [datei] })) {
      try { await navigator.share({ files: [datei], title: name }); return; }
      catch (e) { if (e && e.name === "AbortError") return; }
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(datei); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }

  // Datei auswählen lassen: unsichtbares <input type="file">; liefert { name, text } oder null bei Abbruch
  function oeffneDatei(accept) {
    return new Promise(fertig => {
      const e = document.createElement("input");
      e.type = "file"; e.accept = istIOS ? "" : accept;      // iOS kennt eigene Dateiendungen nicht und graut sie sonst aus
      e.addEventListener("change", async () => {
        const d = e.files && e.files[0];
        fertig(d ? { name: d.name, text: await d.text() } : null);
      });
      e.click();
    });
  }

  // Aus einem Titel einen Dateinamen ohne Umlaute und Sonderzeichen machen, z. B. „Größter Wert“ → Groesster-Wert.txt;
  // ab einer Klammer wird abgeschnitten
  function dateiname(text, endung) {
    const basis = String(text || "").replace(/\(.*$/, "").trim()
      .replace(/[äÄ]/g, "ae").replace(/[öÖ]/g, "oe").replace(/[üÜ]/g, "ue").replace(/ß/g, "ss")
      .replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
    return (basis || "diagramm") + "." + endung;
  }

  /* ---------------------------------------------------------------- Export */
  function exportiereSVG(svgText, name) {
    return speichereDatei(name, '<?xml version="1.0" encoding="UTF-8"?>\n' + svgText, "image/svg+xml");
  }

  // Für den PNG-Export: Das SVG wird als Bild geladen und auf eine Zeichenfläche (Canvas) gemalt – doppelt so
  // groß wie auf dem Bildschirm, damit es auch gedruckt scharf bleibt
  function svgZuCanvas(svgText, breite, hoehe, skala = 2) {
    return new Promise((fertig, fehler) => {
      const bild = new Image();
      bild.onload = () => {
        const c = document.createElement("canvas");
        c.width = Math.ceil(breite * skala); c.height = Math.ceil(hoehe * skala);
        const ctx = c.getContext("2d");
        ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(bild, 0, 0, c.width, c.height);
        fertig(c);
      };
      bild.onerror = () => fehler(new Error("SVG konnte nicht gezeichnet werden"));
      bild.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgText);
    });
  }

  async function exportierePNG(svgText, breite, hoehe, name) {
    const c = await svgZuCanvas(svgText, breite, hoehe, 2);
    const blob = await new Promise(f => c.toBlob(f, "image/png"));
    return speichereDatei(name, blob, "image/png");
  }

  // Text in die Zwischenablage; ältere Browser ohne Clipboard-API über ein unsichtbares Textfeld
  async function kopiere(text) {
    try { await navigator.clipboard.writeText(text); return true; }
    catch (e) {
      const t = document.createElement("textarea");
      t.value = text; t.style.position = "fixed"; t.style.opacity = "0";
      document.body.appendChild(t); t.select();
      let ok = false; try { ok = document.execCommand("copy"); } catch (e2) { ok = false; }
      t.remove(); return ok;
    }
  }

  /* ---------------------------------------------------------------- Teilen per Link
   * Der Inhalt steckt komprimiert im #-Teil der Adresse. Dieser Teil wird vom Browser
   * nie an den Server geschickt – geteilt wird also nur zwischen den Geräten.
   * Ablauf: Objekt → JSON → Bytes → mit „deflate“ verkleinern → Base64url (nur Zeichen, die in Adressen erlaubt
   * sind). Das erste Zeichen sagt, wie zu lesen ist: „z“ = komprimiert, „j“ = unkomprimiertes JSON. */
  const b64url = bytes => {
    let s = "";
    bytes.forEach(b => { s += String.fromCharCode(b); });
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  };
  const vonB64url = text => { const s = atob(text.replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(s, z => z.charCodeAt(0)); };

  // Bytes durch einen Stream schicken, z. B. CompressionStream (Komprimieren ist im Browser eingebaut)
  async function strom(bytes, art) {
    const s = new Blob([bytes]).stream().pipeThrough(art);
    return new Uint8Array(await new Response(s).arrayBuffer());
  }

  async function kodiere(objekt) {
    const roh = new TextEncoder().encode(JSON.stringify(objekt));
    if (typeof CompressionStream === "function") {
      try { return "z" + b64url(await strom(roh, new CompressionStream("deflate-raw"))); } catch (e) { /* unkomprimiert */ }
    }
    return "j" + b64url(roh);
  }

  // Entpacken mit Obergrenze: Ein kurzer Link darf nicht zu Hunderten Megabyte aufgeblasen werden
  const MAX_ENTPACKT = 8 * 1024 * 1024;
  async function entpacke(bytes) {
    const leser = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
    const teile = []; let laenge = 0;
    for (;;) {
      const { done, value } = await leser.read();
      if (done) break;
      laenge += value.length;
      if (laenge > MAX_ENTPACKT) { leser.cancel().catch(() => {}); throw new Error("Link zu groß"); }
      teile.push(value);
    }
    const roh = new Uint8Array(laenge); let pos = 0;
    for (const t of teile) { roh.set(t, pos); pos += t.length; }
    return roh;
  }

  async function dekodiere(text) {
    const art = text[0], daten = vonB64url(text.slice(1));
    const roh = art === "z" ? await entpacke(daten) : daten;
    if (roh.length > MAX_ENTPACKT) throw new Error("Link zu groß");
    return JSON.parse(new TextDecoder().decode(roh));
  }

  /* ---------------------------------------------------------------- Textmessung & Umbruch
   * SVG bricht Text nicht selbst um. Deshalb wird die Breite jedes Wortes auf einer unsichtbaren Canvas gemessen
   * und der Text hier in Zeilen zerlegt, die in die gewünschte Breite passen. */
  const messCanvas = document.createElement("canvas").getContext("2d");
  function textBreite(text, schrift) { messCanvas.font = schrift; return messCanvas.measureText(text).width; }

  // Liefert die Zeilen; Absätze (\n) bleiben erhalten, zu lange Wörter werden hart getrennt
  function umbrechen(text, breite, schrift) {
    const zeilen = [];
    String(text || "").split("\n").forEach(absatz => {
      const woerter = absatz.split(/(\s+)/).filter(w => w.length);
      let zeile = "";
      woerter.forEach(wort => {
        const probe = zeile + wort;
        if (!zeile || textBreite(probe.trimEnd(), schrift) <= breite) { zeile = probe; return; }
        zeilen.push(zeile.trimEnd());
        zeile = /^\s+$/.test(wort) ? "" : wort;
        // sehr lange Wörter hart trennen
        while (textBreite(zeile, schrift) > breite && zeile.length > 1) {
          let n = zeile.length - 1;
          while (n > 1 && textBreite(zeile.slice(0, n), schrift) > breite) n--;
          zeilen.push(zeile.slice(0, n)); zeile = zeile.slice(n);
        }
      });
      zeilen.push(zeile.trimEnd());
    });
    return zeilen.length ? zeilen : [""];
  }

  /* ---------------------------------------------------------------- Dialog */
  // Modales Fenster (<dialog>) mit Knöpfen: aktionen = [{ text, primaer, aktion }]. Jeder Knopf schließt das
  // Fenster und ruft dann seine Aktion auf. Achtung: html wird eingesetzt, wie es ist – Nutzertext vorher mit esc()
  function dialog(titel, html, aktionen) {
    const d = document.createElement("dialog");
    d.className = "k-dialog";
    d.innerHTML = `<h2>${esc(titel)}</h2>${html}<div class="k-knoepfe"></div>`;
    aktionen.forEach(a => {
      const b = document.createElement("button");
      b.type = "button"; b.textContent = a.text;
      if (a.primaer) b.className = "primaer";
      b.addEventListener("click", () => { d.close(); if (a.aktion) a.aktion(d); });
      d.querySelector(".k-knoepfe").appendChild(b);
    });
    d.addEventListener("close", () => d.remove());
    document.body.appendChild(d);
    if (typeof d.showModal === "function") d.showModal(); else d.setAttribute("open", "");
    return d;
  }

  /* ---------------------------------------------------------------- Zeichenfläche (Automat, UML, ER …)
   * <svg> mit <g class="welt">. Elemente mit data-ziel="…" sind antippbar, zusätzlich
   * data-knoten (verbindbar) und data-ziehbar (verschiebbar). Hintergrund ziehen = verschieben,
   * Mausrad oder zwei Finger = zoomen. Verbinden: am Griff (data-griff="Knoten-ID") zum Ziel ziehen
   * oder Griff und dann Ziel antippen; im Modus „verbinden“ geht das auch direkt vom Knoten aus.
   * Tastatur (Fläche fokussiert): Pfeiltasten wählen das nächste Element in dieser Richtung, Bild↑/Bild↓ der Reihe
   * nach (auch Verbindungen), Umschalt+Pfeil verschiebt, Eingabe bearbeitet, V verbindet, N legt neu an,
   * + / − / 0 zoomen bzw. passen ein, Entf löscht (im Tool), Esc bricht ab.
   *
   * Koordinaten: Das Diagramm liegt in „Welt“-Koordinaten in <g class="welt">. Verschieben und Zoomen ändern nur
   * die Verschiebung (tx, ty) und den Maßstab (s) dieser Gruppe: Bildschirm = Welt · s + (tx, ty).
   * Maus, Finger und Stift kommen einheitlich als Pointer Events an; zwei Finger gleichzeitig = Zoomen („Pinch“).
   * Was bei einem Element passiert, entscheidet das Werkzeug: Es gibt in o Rückrufe mit (onKlick, onDoppel,
   * onZiehen, onVerbinde …). Die Fläche meldet nur, was der Nutzer getan hat. */
  class Flaeche {
    // svg: die Zeichenfläche; o: Rückrufe und Einstellungen des Werkzeugs
    constructor(svg, o) {
      this.svg = svg; this.o = o; this.tx = 40; this.ty = 40; this.s = 1;
      this.welt = svg.querySelector(".welt");
      this.band = document.createElementNS("http://www.w3.org/2000/svg", "line");
      this.band.setAttribute("class", "gummiband"); this.band.style.display = "none";
      svg.appendChild(this.band);
      this.zeiger = new Map(); this.aktion = null; this.letzterKlick = null; this.verbindeVon = null;
      svg.addEventListener("pointerdown", e => { this.mitTastatur = false; this.zeigeFokus(); this.runter(e); });
      svg.addEventListener("pointermove", e => this.bewege(e));
      svg.addEventListener("pointerup", e => this.hoch(e));
      svg.addEventListener("pointercancel", e => {
        this.zeiger.delete(e.pointerId);
        if (this.aktion && this.aktion.bewegt && this.aktion.art === "ziehen" && this.o.onZiehEnde) this.o.onZiehEnde(this.aktion.ziel);
        this.aktion = null; this.pinch = null; this.band.style.display = "none";
      });
      // Mausrad/Trackpad: mit Strg (oder Trackpad-Pinch) zoomen, sonst verschieben
      svg.addEventListener("wheel", e => {
        e.preventDefault();
        const faktor = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
        if (e.ctrlKey || e.metaKey) this.zoom(Math.exp(-e.deltaY * faktor * 0.01), e.clientX, e.clientY);
        else { this.tx -= e.deltaX * faktor; this.ty -= e.deltaY * faktor; this.setze(); }
      }, { passive: false });
      this.richteTastaturEin();
      this.setze();
    }
    // Verschiebung und Maßstab auf die Welt anwenden (nach jeder Änderung von tx, ty oder s)
    setze() {
      this.welt.setAttribute("transform", `translate(${this.tx} ${this.ty}) scale(${this.s})`);
      if (this.s !== this.letzteS) { this.letzteS = this.s; if (this.o.onZoom) this.o.onZoom(this.s); }
      this.zeigeFokus();
    }
    inhalt(html) { this.welt.innerHTML = html; this.zeigeFokus(); }
    // Bildschirmpunkt (z. B. Mauszeiger) → Punkt in Welt-Koordinaten
    punkt(cx, cy) { const r = this.svg.getBoundingClientRect(); return { x: (cx - r.left - this.tx) / this.s, y: (cy - r.top - this.ty) / this.s }; }
    // Um den Faktor f zoomen (20 % bis 400 %); der Punkt unter dem Zeiger bleibt dabei an seiner Stelle
    zoom(f, cx, cy) {
      const r = this.svg.getBoundingClientRect();
      if (cx === undefined) { cx = r.left + r.width / 2; cy = r.top + r.height / 2; }
      const neu = Math.min(4, Math.max(0.2, this.s * f)), px = cx - r.left, py = cy - r.top;
      this.tx = px - (px - this.tx) * neu / this.s; this.ty = py - (py - this.ty) * neu / this.s; this.s = neu; this.setze();
    }
    // Maßstab und Lage so wählen, dass das ganze Diagramm sichtbar ist (höchstens 150 %)
    einpassen(rand = 30) {
      const b = this.welt.getBBox(), r = this.svg.getBoundingClientRect();
      if (!b.width || !r.width) { this.tx = 40; this.ty = 40; this.s = 1; return this.setze(); }
      this.s = Math.min(1.5, (r.width - 2 * rand) / b.width, (r.height - 2 * rand) / b.height);
      this.tx = (r.width - b.width * this.s) / 2 - b.x * this.s; this.ty = (r.height - b.height * this.s) / 2 - b.y * this.s; this.setze();
    }
    mitte() { const r = this.svg.getBoundingClientRect(); return this.punkt(r.left + r.width / 2, r.top + r.height / 2); }
    // Zu welchem Element des Diagramms gehört das angeklickte SVG-Element? (über data-ziel)
    ziel(el) {
      const t = el && el.closest && el.closest("[data-ziel]");
      return t ? { id: t.dataset.ziel, knoten: t.hasAttribute("data-knoten"), ziehbar: t.hasAttribute("data-ziehbar"), el: t } : null;
    }
    knotenMitte(z) {
      const el = this.welt.querySelector(`[data-ziel="${CSS.escape(z.id)}"]`) || this.welt.querySelector(`[data-griff="${CSS.escape(z.id)}"]`);
      if (!el) return null; const b = el.getBBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    }
    // Nächstgelegener Verbinden-Griff im Umkreis von max Pixeln – Finger treffen ungenauer als die Maus
    naechsterGriff(cx, cy, max) {
      let best = null;
      this.welt.querySelectorAll("[data-griff]").forEach(el => {
        const b = el.getBoundingClientRect(), d = Math.hypot(b.left + b.width / 2 - cx, b.top + b.height / 2 - cy);
        if (d <= max && (!best || d < best.abstand)) best = { el, abstand: d };
      });
      return best;
    }
    setzeVerbindeVon(z) { this.verbindeVon = z; if (this.o.onVerbindeStart) this.o.onVerbindeStart(z); }
    // Zeiger gedrückt: entscheiden, was die folgende Bewegung bedeutet – verbinden (vom Griff aus),
    // ziehen (ein Element) oder schieben (der Hintergrund). Ein zweiter Finger startet stattdessen das Zoomen.
    runter(e) {
      if (e.button > 0) return;
      this.svg.setPointerCapture(e.pointerId);
      this.zeiger.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.zeiger.size === 2) {
        const [a, b] = [...this.zeiger.values()];
        this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), s: this.s, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, tx: this.tx, ty: this.ty };
        if (this.aktion && this.aktion.bewegt && this.aktion.art === "ziehen" && this.o.onZiehEnde) this.o.onZiehEnde(this.aktion.ziel);
        this.aktion = null; this.band.style.display = "none"; return;
      }
      let griff = e.target.closest && e.target.closest("[data-griff]");
      if (!griff && e.pointerType !== "mouse") {                // Finger: nahe Anschlüsse großzügig treffen
        const nah = this.naechsterGriff(e.clientX, e.clientY, 22);
        if (nah && (!this.ziel(e.target) || nah.abstand <= 12)) griff = nah.el;
      }
      const z = griff ? { id: griff.dataset.griff, knoten: true, ziehbar: false, griff: true } : this.ziel(e.target);
      const modus = this.o.modus ? this.o.modus() : "auswahl";
      const art = griff || (modus === "verbinden" && z && z.knoten) ? "verbinden" : z && z.ziehbar ? "ziehen" : "schieben";
      this.aktion = { art, ziel: z, sx: e.clientX, sy: e.clientY, tx: this.tx, ty: this.ty, bewegt: false, letzte: this.punkt(e.clientX, e.clientY) };
    }
    // Zeiger bewegt: zoomen (zwei Finger), Element ziehen, Fläche schieben oder das Gummiband beim Verbinden
    // zeichnen. Erst ab 5 Pixeln gilt es als Bewegung – sonst wird ein zittriges Antippen zum Ziehen.
    bewege(e) {
      if (!this.zeiger.has(e.pointerId)) return;
      this.zeiger.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pinch && this.zeiger.size === 2) {
        const [a, b] = [...this.zeiger.values()], p = this.pinch, r = this.svg.getBoundingClientRect();
        const neu = Math.min(4, Math.max(0.2, p.s * Math.hypot(a.x - b.x, a.y - b.y) / (p.d || 1)));
        const mx = (a.x + b.x) / 2 - r.left, my = (a.y + b.y) / 2 - r.top, m0x = p.mx - r.left, m0y = p.my - r.top;
        this.tx = mx - (m0x - p.tx) * neu / p.s; this.ty = my - (m0y - p.ty) * neu / p.s; this.s = neu; this.setze(); return;
      }
      const a = this.aktion; if (!a) return;
      if (!a.bewegt && Math.hypot(e.clientX - a.sx, e.clientY - a.sy) < 5) return;
      if (!a.bewegt) { a.bewegt = true; if (a.art === "ziehen" && this.o.onZiehStart) this.o.onZiehStart(a.ziel); }
      if (a.art === "ziehen") {
        const p = this.punkt(e.clientX, e.clientY);
        this.o.onZiehen(a.ziel, p.x - a.letzte.x, p.y - a.letzte.y, p); a.letzte = p;
      } else if (a.art === "schieben") {
        this.tx = a.tx + e.clientX - a.sx; this.ty = a.ty + e.clientY - a.sy; this.setze();
      } else if (a.art === "verbinden") {
        const m = this.knotenMitte(a.ziel), p = this.punkt(e.clientX, e.clientY);
        if (!m) return;
        const t = v => v * this.s;
        this.band.setAttribute("x1", t(m.x) + this.tx); this.band.setAttribute("y1", t(m.y) + this.ty);
        this.band.setAttribute("x2", t(p.x) + this.tx); this.band.setAttribute("y2", t(p.y) + this.ty);
        this.band.style.display = "";
      }
    }
    // Zeiger losgelassen: Ohne Bewegung war es ein Antippen (Auswahl, Doppelklick, Verbinden per Antippen),
    // sonst endet hier das Ziehen bzw. Verbinden – verbunden wird mit dem Knoten oder Griff unter dem Finger.
    hoch(e) {
      this.zeiger.delete(e.pointerId);
      if (this.pinch) { if (!this.zeiger.size) this.pinch = null; this.aktion = null; return; }
      const a = this.aktion; this.aktion = null; if (!a) return;
      const p = this.punkt(e.clientX, e.clientY);
      if (!a.bewegt) {                               // Antippen (mit eigener Doppelklick-Erkennung)
        const jetzt = performance.now(), l = this.letzterKlick;
        const doppel = l && jetzt - l.t < 400 && Math.hypot(e.clientX - l.x, e.clientY - l.y) < 12 && (l.id || "") === (a.ziel ? a.ziel.id : "");
        this.letzterKlick = doppel ? null : { t: jetzt, x: e.clientX, y: e.clientY, id: a.ziel ? a.ziel.id : "" };
        const modus = this.o.modus ? this.o.modus() : "auswahl";
        if (a.ziel && a.ziel.griff) {                                         // Griff antippen
          if (this.verbindeVon && this.verbindeVon.id !== a.ziel.id) {
            const von = this.verbindeVon;
            this.setzeVerbindeVon(null);
            this.o.onVerbinde(von.id, a.ziel.id);
          }
          else this.setzeVerbindeVon(this.verbindeVon ? null : a.ziel);          // erneut antippen = abbrechen
          return;
        }
        if ((modus === "verbinden" || this.verbindeVon) && a.ziel && a.ziel.knoten) {
          if (this.verbindeVon) { const von = this.verbindeVon; this.setzeVerbindeVon(null); this.o.onVerbinde(von.id, a.ziel.id); }
          else this.setzeVerbindeVon(a.ziel);
          return;
        }
        if (this.verbindeVon) { this.setzeVerbindeVon(null); if (!a.ziel) return; }   // abbrechen
        this.fokus = a.ziel ? a.ziel.id : null;
        if (doppel && this.o.onDoppel) this.o.onDoppel(a.ziel, p);
        else if (this.o.onKlick) this.o.onKlick(a.ziel, p);
        return;
      }
      if (a.art === "ziehen" && this.o.onZiehEnde) this.o.onZiehEnde(a.ziel);
      if (a.art === "verbinden") {
        this.band.style.display = "none";
        const el = document.elementFromPoint(e.clientX, e.clientY);
        let g = el && el.closest && el.closest("[data-griff]");
        if (!g && e.pointerType !== "mouse" && !(this.ziel(el) || {}).knoten) {
          const nah = this.naechsterGriff(e.clientX, e.clientY, 22);
          if (nah) g = nah.el;
        }
        const unten = g ? { id: g.dataset.griff, knoten: true } : this.ziel(el);
        if (unten && unten.knoten) { this.setzeVerbindeVon(null); this.o.onVerbinde(a.ziel.id, unten.id); }
      }
    }

    /* ---------- Tastatur
     * Die Zeichenfläche ist selbst fokussierbar (tabindex). „fokus“ ist die ID des Elements, das mit der Tastatur
     * gewählt ist; ein Rahmen (ring) zeigt es an. Beim Verbinden (tVerbinden) sind nur mögliche Ziele erreichbar. */
    // Fläche fokussierbar machen, Kurzhilfe darunter einfügen, Tasten abfangen
    richteTastaturEin() {
      const svg = this.svg;
      this.fokus = null; this.mitTastatur = false; this.tVerbinden = null;
      svg.setAttribute("tabindex", "0");
      svg.setAttribute("role", "application");
      svg.setAttribute("aria-roledescription", "Zeichenfläche");
      // Sichtbare Kurzhilfe unter der Fläche (zugeklappt); Screenreader bekommen den Text als Beschreibung
      const kasten = document.createElement("details"), titel = document.createElement("summary");
      kasten.className = "tastatur-hilfe"; titel.textContent = "Bedienung mit der Tastatur";
      const hilfe = document.createElement("p");
      hilfe.id = (svg.id || "flaeche") + "-tastatur";
      hilfe.textContent = "Pfeiltasten: Element wählen. Bild auf, Bild ab: alle Elemente der Reihe nach. Umschalt und Pfeiltaste: verschieben. " +
        "Eingabetaste: bearbeiten. V: verbinden. N: neues Element. Entfernen: löschen. Plus, Minus, Null: zoomen. " +
        "Escape: abbrechen oder aus den Eigenschaften zurück zur Zeichenfläche.";
      kasten.append(titel, hilfe);
      (svg.closest(".leinwand") || svg).after(kasten);
      svg.setAttribute("aria-describedby", hilfe.id);
      this.ring = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      this.ring.setAttribute("class", "tastatur-fokus"); this.ring.setAttribute("rx", "6"); this.ring.style.display = "none";
      svg.appendChild(this.ring);
      svg.addEventListener("keydown", e => this.taste(e));
      svg.addEventListener("focus", () => { if (this.mitTastatur) this.zeigeFokus(); });
      svg.addEventListener("blur", () => { this.ring.style.display = "none"; });
      // Esc in einem Eingabefeld der Eigenschaften führt zurück auf die Zeichenfläche
      document.addEventListener("keydown", e => {
        if (e.key !== "Escape" || !this.mitTastatur || document.querySelector("dialog[open]")) return;
        const a = document.activeElement;
        if (a && a !== svg && a.closest && a.closest("#eigenschaften")) { e.preventDefault(); e.stopPropagation(); svg.focus(); this.zeigeFokus(); }
      }, true);
    }
    // Was gerade mit der Tastatur erreichbar ist: Elemente – beim Verbinden Knoten und Anschlüsse
    tZiele() {
      const liste = [], gesehen = new Set();
      const dazu = (el, id, knoten, ziehbar, griff) => { if (id && !gesehen.has(id)) { gesehen.add(id); liste.push({ el, id, knoten, ziehbar, griff }); } };
      const v = this.tVerbinden;
      if (v && v.schritt === "von") {
        v.anschluesse.forEach(id => { const el = this.welt.querySelector(`[data-griff="${CSS.escape(id)}"]`); if (el) dazu(el, id, true, false, true); });
        return liste;
      }
      this.welt.querySelectorAll("[data-ziel], [data-griff]").forEach(el => {
        if (el.hasAttribute("data-griff")) { if (v && this.o.anschluesse) dazu(el, el.dataset.griff, true, false, true); return; }
        if (v && !el.hasAttribute("data-knoten")) return;
        dazu(el, el.dataset.ziel, el.hasAttribute("data-knoten"), el.hasAttribute("data-ziehbar"), false);
      });
      return liste;
    }
    tElement(id) {
      if (!id) return null;
      return this.welt.querySelector(`[data-ziel="${CSS.escape(id)}"]`) || this.welt.querySelector(`[data-griff="${CSS.escape(id)}"]`);
    }
    // Rahmen um das gewählte Element zeichnen – nur, wenn gerade mit der Tastatur gearbeitet wird
    zeigeFokus() {
      if (!this.ring) return;
      const el = this.mitTastatur && document.activeElement === this.svg ? this.tElement(this.fokus) : null;
      if (!el) { this.ring.style.display = "none"; return; }
      const r = el.getBoundingClientRect(), f = this.svg.getBoundingClientRect(), rand = 5;
      this.ring.setAttribute("x", r.left - f.left - rand); this.ring.setAttribute("y", r.top - f.top - rand);
      this.ring.setAttribute("width", r.width + 2 * rand); this.ring.setAttribute("height", r.height + 2 * rand);
      this.ring.classList.toggle("verbinden", !!this.tVerbinden);
      this.ring.style.display = "";
    }
    // Text für Screenreader: Beschreibung des Werkzeugs, sonst aria-label oder sichtbarer Text des Elements
    beschreibe(id) {
      const text = this.o.beschreibe ? this.o.beschreibe(id) : "";
      if (text) return text;
      const el = this.tElement(id);
      return (el && (el.getAttribute("aria-label") || el.textContent.replace(/\s+/g, " ").trim())) || "Element";
    }
    // Ausgewähltes Element sichtbar machen, falls es außerhalb liegt
    insBild(el) {
      const r = el.getBoundingClientRect(), f = this.svg.getBoundingClientRect();
      if (r.left >= f.left && r.right <= f.right && r.top >= f.top && r.bottom <= f.bottom) return;
      this.tx += f.left + f.width / 2 - (r.left + r.width / 2); this.ty += f.top + f.height / 2 - (r.top + r.height / 2); this.setze();
    }
    // Element mit der Tastatur wählen: dem Werkzeug melden, ins Bild holen, Rahmen zeigen, ansagen
    tWaehle(z, ansagen = true) {
      this.fokus = z ? z.id : null;
      if (!this.tVerbinden) {
        const waehle = this.o.onWaehle || this.o.onKlick;
        if (waehle) waehle(z ? { id: z.id, knoten: z.knoten, ziehbar: z.ziehbar, el: z.el } : null, this.mitte());
      }
      const el = this.tElement(this.fokus);
      if (el) this.insBild(el);
      this.zeigeFokus();
      if (ansagen && z) ansage((this.tVerbinden ? (this.tVerbinden.schritt === "von" ? "Anschluss: " : "Verbinden mit: ") : "") + this.beschreibe(z.id));
    }
    // Nächstes Element wählen. Bei Pfeiltasten das nächstgelegene in dieser Richtung: Abstand nach vorn zählt
    // einfach, seitliche Abweichung doppelt – so springt „rechts“ eher zum Nachbarn als schräg nach oben.
    tNaechstes(richtung) {                           // richtung: [dx, dy] für Pfeiltasten, +1/−1 für Bild↑/↓
      const ziele = this.tZiele();
      if (!ziele.length) { ansage(this.tVerbinden ? "Kein mögliches Ziel." : "Die Zeichenfläche ist leer. N legt ein neues Element an."); return; }
      const i = ziele.findIndex(z => z.id === this.fokus);
      if (i < 0) { this.tWaehle(ziele[0]); return; }
      if (typeof richtung === "number") { this.tWaehle(ziele[(i + richtung + ziele.length) % ziele.length]); return; }
      const mitte = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
      const [cx, cy] = mitte(ziele[i].el), [dx, dy] = richtung;
      let best = null;
      ziele.forEach((z, j) => {
        if (j === i) return;
        const [x, y] = mitte(z.el), vor = (x - cx) * dx + (y - cy) * dy, quer = Math.abs((x - cx) * dy - (y - cy) * dx);
        if (vor <= 1) return;
        const wert = vor + 2 * quer;
        if (!best || wert < best.wert) best = { z, wert };
      });
      if (best) this.tWaehle(best.z); else ansage("In dieser Richtung liegt kein weiteres Element.");
    }
    // Alle Tasten der Zeichenfläche (Übersicht im Kommentar über der Klasse). Was hier nicht erledigt wird
    // (Entf, Strg+Z …), geht weiter an das Werkzeug.
    taste(e) {
      if (e.target !== this.svg || e.ctrlKey || e.metaKey) return;   // Strg-Kürzel (Rückgängig …) erledigt das Tool
      this.mitTastatur = true;
      const k = e.key, PFEIL = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      const z = this.tZiele().find(x => x.id === this.fokus) || null;
      let fertig = true;
      if (PFEIL[k] && e.shiftKey) {                  // verschieben
        if (z && z.ziehbar && !this.tVerbinden) {
          const schritt = (e.altKey ? 2 : 20) / this.s, [dx, dy] = PFEIL[k];
          if (this.o.onZiehStart) this.o.onZiehStart(z);
          this.o.onZiehen(z, dx * schritt, dy * schritt, null);
          if (this.o.onZiehEnde) this.o.onZiehEnde(z);
          this.zeigeFokus();
        } else ansage(z ? "Dieses Element lässt sich nicht verschieben." : "Kein Element gewählt.");
      } else if (PFEIL[k]) this.tNaechstes(PFEIL[k]);
      else if (k === "PageDown") this.tNaechstes(1);
      else if (k === "PageUp") this.tNaechstes(-1);
      else if (k === "Home" || k === "End") { const l = this.tZiele(); if (l.length) this.tWaehle(l[k === "Home" ? 0 : l.length - 1]); }
      else if (k === "Enter" || k === " ") {
        if (this.tVerbinden) this.tBestaetige(z);
        else if (z && this.o.onDoppel) this.o.onDoppel(z, this.mitte());
        else if (!z) this.tNaechstes(1);
      } else if (k === "F2") { if (z && this.o.onDoppel && !this.tVerbinden) this.o.onDoppel(z, this.mitte()); }
      else if (k.toLowerCase() === "v" && !e.altKey) this.tVerbindeStart(z);
      else if (k.toLowerCase() === "n" && !e.altKey && !this.tVerbinden) {
        if (this.o.onDoppel && this.o.neuMitTastatur !== false) {
          const vorher = new Set(this.tZiele().map(x => x.id));
          this.o.onDoppel(null, this.mitte());
          const neu = this.tZiele().find(x => !vorher.has(x.id));
          if (neu) { this.fokus = neu.id; this.zeigeFokus(); ansage("Neu: " + this.beschreibe(neu.id)); }
        } else ansage("Neue Elemente über die Knöpfe über der Zeichenfläche einfügen.");
      } else if (k === "+" || k === "=") { this.zoom(1.25); ansage(`Zoom ${Math.round(this.s * 100)} Prozent`); }
      else if (k === "-") { this.zoom(0.8); ansage(`Zoom ${Math.round(this.s * 100)} Prozent`); }
      else if (k === "0") { this.einpassen(); ansage("Ganzes Diagramm eingepasst"); }
      else if (k === "Escape") {
        if (this.tVerbinden) { this.tVerbinden = null; this.setzeVerbindeVon(null); ansage("Verbinden abgebrochen"); this.zeigeFokus(); }
        else { this.fokus = null; this.zeigeFokus(); fertig = false; }          // Esc auch an das Tool (Auswahl aufheben)
      } else fertig = false;                                                 // Entf, Rückgängig usw. erledigt das Tool
      if (fertig) { e.preventDefault(); e.stopPropagation(); }
    }
    // Verbinden mit der Tastatur beginnen (Taste V). Hat das Element Anschlüsse (Schaltung), wird zuerst der
    // Anschluss gewählt, sonst gleich das Ziel.
    tVerbindeStart(z) {
      if (this.tVerbinden) return;
      if (!z) { ansage("Erst ein Element wählen, dann V drücken."); return; }
      const anschluesse = this.o.anschluesse ? this.o.anschluesse(z.id) : null;
      if (anschluesse && anschluesse.length) {     // z. B. Schaltung: erst den Anschluss am Element wählen
        this.tVerbinden = { schritt: "von", anschluesse, element: z.id };
        ansage("Verbinden: Anschluss mit den Pfeiltasten wählen, mit der Eingabetaste bestätigen. Escape bricht ab.");
        this.tWaehle(this.tZiele()[0]);
        return;
      }
      if (!z.knoten) { ansage("Dieses Element lässt sich nicht verbinden."); return; }
      this.tVerbinden = { schritt: "nach", von: z.id };
      this.setzeVerbindeVon({ id: z.id, knoten: true });
      ansage(`Verbinden von ${this.beschreibe(z.id)}: Ziel mit den Pfeiltasten wählen, mit der Eingabetaste bestätigen. Escape bricht ab.`);
      this.zeigeFokus();
    }
    // Eingabetaste beim Verbinden: Anschluss übernehmen oder mit dem gewählten Ziel verbinden
    tBestaetige(z) {
      const v = this.tVerbinden;
      if (!z) { ansage("Kein Ziel gewählt."); return; }
      if (v.schritt === "von") {
        this.tVerbinden = { schritt: "nach", von: z.id };
        this.setzeVerbindeVon({ id: z.id, knoten: true, griff: true });
        ansage(`Verbinden von ${this.beschreibe(z.id)}: Ziel wählen und mit der Eingabetaste bestätigen.`);
        this.zeigeFokus();
        return;
      }
      this.tVerbinden = null;
      this.setzeVerbindeVon(null);
      const vorher = new Set(this.tZiele().map(x => x.id));
      this.o.onVerbinde(v.von, z.id);
      const neu = this.tZiele().find(x => !vorher.has(x.id));
      if (neu) { this.fokus = neu.id; ansage("Verbunden: " + this.beschreibe(neu.id)); }
      else ansage("Verbunden.");
      this.zeigeFokus();
    }
  }

  // Export: Inhalt messen und als eigenständiges SVG (weißer Hintergrund) verpacken
  function bildAus(inhalt, rand = 16) {
    const ns = "http://www.w3.org/2000/svg";
    const mess = document.createElementNS(ns, "svg");
    mess.setAttribute("style", "position:absolute;left:-10000px;top:0;width:10px;height:10px;visibility:hidden");
    mess.innerHTML = `<g>${inhalt}</g>`;
    document.body.appendChild(mess);
    const b = mess.firstChild.getBBox(); mess.remove();
    const x = Math.floor(b.x - rand), y = Math.floor(b.y - rand), w = Math.ceil(b.width + 2 * rand), h = Math.ceil(b.height + 2 * rand);
    const sauber = inhalt.replace(/<g data-griff=[\s\S]*?<\/g>/g, "")
      .replace(/<(?:path|rect|circle)\b[^>]*(?:stroke|fill)="transparent"[^>]*\/>/g, "")      // unsichtbare Trefferflächen
      .replace(/ (class|data-[\w-]+)="[^"]*"/g, "").replace(/ data-(knoten|ziehbar)(?=[ >\/])/g, "");
    return { breite: w, hoehe: h,
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${x} ${y} ${w} ${h}">` +
           `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff"/>${sauber}</svg>` };
  }

  // Zwei Formate in die Zwischenablage (z. B. unterstrichene Schlüssel für Word)
  async function kopiereFormatiert(html, text) {
    try {
      await navigator.clipboard.write([new ClipboardItem({
        "text/html": new Blob([html], { type: "text/html" }),
        "text/plain": new Blob([text], { type: "text/plain" })
      })]);
      return true;
    } catch (e) { return kopiere(text); }
  }

  // Blauer Verbinden-Griff; wächst beim Herauszoomen mit, damit er mit dem Finger treffbar bleibt
  function griff(id, x, y, skala = 1) {
    const r = Math.max(12, 13 / skala), t = Math.max(r, 22 / skala), k = r / 12, n = v => (+v).toFixed(1);
    return `<g data-griff="${esc(id)}" class="griff"><circle cx="${n(x)}" cy="${n(y)}" r="${n(t)}" fill="transparent" class="griff-treffer"/>` +
      `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="#1f5f99" class="griff-kreis"/>` +
      `<path d="M${n(x - 5 * k)} ${n(y)}h${n(10 * k)}m${n(-4 * k)} ${n(-4 * k)}l${n(4 * k)} ${n(4 * k)}-${n(4 * k)} ${n(4 * k)}" fill="none" stroke="#fff" stroke-width="${n(2.2 * k)}" stroke-linecap="round" stroke-linejoin="round"/></g>`;
  }

  // Geteilten Link öffnen: Wenn schon etwas gezeichnet ist, vorher fragen
  function linkOeffnen(istLeer, oeffnen, verwerfen) {
    if (istLeer) { oeffnen(); return; }
    dialog("Geteilten Link öffnen?", "<p>Der Link enthält ein Diagramm. Es ersetzt Ihr aktuelles Diagramm in diesem Browser.</p>" +
      "<p class=\"dezent klein\">Tipp: Wenn Sie Ihr aktuelles Diagramm behalten möchten, speichern Sie es vorher als Datei.</p>",
      [{ text: "Nicht öffnen", aktion: verwerfen }, { text: "Öffnen", primaer: true, aktion: oeffnen }]);
  }

  // Was die Werkzeuge vom Kern benutzen dürfen
  return {
    $, esc, istIOS, pruefe, linkOeffnen, griff, design, meldung, ansage, dialog,
    Verlauf, Flaeche, speicher, speichereDatei, oeffneDatei, dateiname,
    bildAus, exportiereSVG, exportierePNG, kopiere, kopiereFormatiert, kodiere, dekodiere, textBreite, umbrechen
  };
})();
