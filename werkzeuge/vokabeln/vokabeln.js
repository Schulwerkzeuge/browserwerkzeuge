/* Vokabeltrainer · SPDX-License-Identifier: Apache-2.0 · © 2026 St.-Antonius-Gymnasium Lüdinghausen
 *
 * Lernende legen eigene Vokabellisten an und üben sie: Richtung wählbar, Antwort eintippen oder Karte umdrehen,
 * Karteikasten mit fünf Fächern und wachsenden Abständen, Vorlesen mit der Sprachausgabe des Geräts.
 * Zu jeder Vokabel lassen sich ein Foto oder Symbol und eine eigene Aufnahme speichern (medien.js);
 * dann gibt es auch die Abfrage „Bild → Fremdsprache“ und das Diktat „Hören → Fremdsprache“.
 * Listen lassen sich als Link oder Datei weitergeben (ohne Lernstand). Alles bleibt im Browser.
 *
 * Inhalt:  Grundlagen · Sprachen · Antwort prüfen · Karteikasten · Daten prüfen · Weitergeben · Vorlesen
 *          · Anwendung (Listen, Liste bearbeiten, Einstellungen, Abfrage, Ende, Hinweise, Allgemeines)
 */
"use strict";

/* ================================================================== Grundlagen */
const SPEICHER = "browserwerkzeuge-vokabeln";
const DESIGN = "browserwerkzeuge-theme";
const FORMAT = "browserwerkzeuge-vokabeln";          // alle Listen samt Lernstand (Speicher)
const LISTEN_FORMAT = "browserwerkzeuge-vokabelliste"; // eine Liste ohne Lernstand (Link, Datei)
const SAMMLUNG_FORMAT = "browserwerkzeuge-vokabellisten"; // mehrere Listen in einer Datei, Medien gemeinsam
const TAG = 24 * 60 * 60 * 1000;
const GRENZEN = { listen: 200, karten: 2000, text: 200 };
const RICHTUNGEN = ["fd", "df", "bf", "hf"];          // Fremd → Deutsch, Deutsch → Fremd, Bild → Fremd, Hören → Fremd
// Symbol: ein Emoji (auch zusammengesetzt), nie HTML-Zeichen oder Steuerzeichen
const SYMBOL = /^(?=.*(\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3))[^\s<>&"'\u0000-\u001f]{1,16}$/u;
const LOESCHKNOPF = '<button type="button" class="klein-knopf" data-loeschen aria-label="Vokabel löschen" title="Vokabel löschen">✕</button>';

const $ = id => document.getElementById(id);
const esc = t => String(t).replace(/[&<>"']/g, z => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[z]));
const neueId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const mischen = liste => {
  for (let i = liste.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [liste[i], liste[j]] = [liste[j], liste[i]]; }
  return liste;
};
const tagesbeginn = zeit => { const d = new Date(zeit); d.setHours(0, 0, 0, 0); return d.getTime(); };

/* ================================================================== Sprachen */
const SPRACHEN = {
  en: { name: "Englisch", kurz: "EN", stimme: "en", artikel: [], zeichen: "" },
  fr: { name: "Französisch", kurz: "FR", stimme: "fr", artikel: ["le", "la", "les", "l'", "un", "une", "des"], zeichen: "é è ê ë à â ç î ï ô û ù ü œ æ « »" },
  es: { name: "Spanisch", kurz: "ES", stimme: "es", artikel: ["el", "la", "los", "las", "un", "una", "unos", "unas"], zeichen: "á é í ó ú ü ñ ¿ ¡" },
  la: { name: "Latein", kurz: "LA", stimme: null, artikel: [], zeichen: "ā ē ī ō ū" },
  xx: { name: "andere Sprache", kurz: "…", stimme: null, artikel: [], zeichen: "" }
};
const DEUTSCHE_ARTIKEL = ["der", "die", "das", "ein", "eine"];
const TIPPS = {
  en: "Verben gern mit (to) eintragen, z. B. „(to) feed“ – dann zählt die Antwort mit und ohne „to“.",
  fr: "Nomen mit Artikel eintragen, z. B. „le chien“ – beim Abfragen gehört der Artikel dazu.",
  es: "Nomen mit Artikel eintragen, z. B. „el perro“ – beim Abfragen gehört der Artikel dazu.",
  la: "Im Feld „Zusatz“ Stammformen oder Genitiv eintragen, z. B. „amo, amavi, amatum“ oder „-is f.“. Längenzeichen (ā) sind beim Prüfen egal.",
  xx: "Mehrere Bedeutungen mit Komma oder Semikolon trennen; eine davon genügt beim Abfragen."
};

/* ================================================================== Antwort prüfen
 * Ergebnis: { status: "richtig" | "fast" | "falsch", hinweis }. „fast“ heißt: Die Lernenden entscheiden selbst.
 */
const Pruefung = {
  // Vergleichbare Form: Kleinbuchstaben, einheitliche Apostrophe, keine Satzzeichen am Rand, Latein ohne Längenzeichen
  normal(text, sprache) {
    let t = String(text).normalize("NFC").toLowerCase().replace(/[’‘`´]/g, "'").replace(/\s+/g, " ").trim();
    t = t.replace(/^[¿¡]+\s*/, "").replace(/\s*[.!?…]+$/, "").trim();
    if (sprache === "la") t = t.normalize("NFD").replace(/[̄̆]/g, "").normalize("NFC");
    return t;
  },
  ohneAkzente: t => t.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss"),

  // Alle Schreibweisen, die als richtig gelten: jede Bedeutung einzeln, Klammerteile mit und ohne,
  // im Deutschen auch ohne Artikel oder „sich“
  varianten(loesung, sprache, deutsch) {
    const teile = [loesung, ...String(loesung).split(/[;,/]/)];
    const aus = new Set();
    teile.forEach(teil => {
      [teil.replace(/\([^)]*\)/g, " "), teil.replace(/[()]/g, "")].forEach(form => {
        const n = this.normal(form, sprache);
        if (!n) return;
        aus.add(n);
        if (deutsch) {
          const ohne = n.replace(new RegExp(`^(${DEUTSCHE_ARTIKEL.join("|")}|sich) `), "");
          if (ohne) aus.add(ohne);
        }
      });
    });
    return [...aus];
  },
  ohneArtikel(text, sprache) {
    const artikel = (SPRACHEN[sprache] || SPRACHEN.xx).artikel;
    for (const a of artikel) {
      if (a.endsWith("'") && text.startsWith(a)) return text.slice(a.length).trim();
      if (text.startsWith(a + " ")) return text.slice(a.length + 1);
    }
    return null;
  },
  abstand(a, b) {                                     // Levenshtein-Abstand
    if (Math.abs(a.length - b.length) > 3) return 99;
    let vorher = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const jetzt = [i];
      for (let j = 1; j <= b.length; j++) {
        jetzt[j] = Math.min(vorher[j] + 1, jetzt[j - 1] + 1, vorher[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      vorher = jetzt;
    }
    return vorher[b.length];
  },
  erlaubteFehler: laenge => laenge >= 9 ? 2 : laenge >= 4 ? 1 : 0,

  pruefe(eingabe, loesung, sprache, deutsch) {
    const e = this.normal(eingabe, deutsch ? "de" : sprache);
    if (!e) return { status: "falsch", hinweis: "" };
    const varianten = this.varianten(loesung, deutsch ? "de" : sprache, deutsch);
    if (varianten.includes(e)) return { status: "richtig", hinweis: "" };
    if (varianten.some(v => this.ohneAkzente(v) === this.ohneAkzente(e))) {
      return { status: "fast", hinweis: deutsch ? "Fast – auf die Umlaute achten." : "Fast – auf die Akzente achten." };
    }
    // In der Fremdsprache gehört der Artikel dazu (Genus lernen): ohne Artikel falsch, aber mit Hinweis
    if (!deutsch && varianten.some(v => this.ohneArtikel(v, sprache) === e)) return { status: "falsch", hinweis: "Der Artikel fehlt." };
    if (varianten.some(v => this.abstand(v, e) <= this.erlaubteFehler(v.length))) return { status: "fast", hinweis: "Fast – ein Tippfehler?" };
    return { status: "falsch", hinweis: "" };
  }
};

/* ================================================================== Karteikasten
 * Stand je Karte und Richtung: { fach: 0–5, faellig: Zeitpunkt }. Fach 0 = neu. Gewusst: ein Fach weiter,
 * nicht gewusst: zurück in Fach 1. Fällig wird die Karte nach INTERVALLE[fach] Tagen (gerechnet ab Tagesbeginn).
 */
const Kasten = {
  INTERVALLE: [0, 1, 2, 4, 8, 16],
  leer: () => ({ fd: null, df: null, bf: null, hf: null }),
  faellig: (stand, jetzt = Date.now()) => !stand || !stand.faellig || stand.faellig <= jetzt,
  nachAntwort(stand, gewusst, jetzt = Date.now()) {
    const fach = gewusst ? Math.min(5, ((stand && stand.fach) || 0) + 1) : 1;
    return { fach, faellig: tagesbeginn(jetzt) + this.INTERVALLE[fach] * TAG };
  },
  // Anteil gelernter Karten (Fach 4 oder 5) über die beiden Hauptrichtungen; Bild und Hören sind Zugaben
  gelernt(karten) {
    if (!karten.length) return 0;
    let n = 0;
    karten.forEach(k => ["fd", "df"].forEach(r => { if (k.stand[r] && k.stand[r].fach >= 4) n++; }));
    return n / (2 * karten.length);
  },
  anzahlFaellig(karten, jetzt = Date.now()) {
    return karten.filter(k => k.fremd && k.deutsch && (this.faellig(k.stand.fd, jetzt) || this.faellig(k.stand.df, jetzt))).length;
  }
};

/* ================================================================== Daten von außen streng prüfen (Speicher, Dateien, Links) */
const Daten = {
  text: (t, max = GRENZEN.text) => typeof t === "string" ? t.replace(/[\u0000-\u001f]/g, " ").slice(0, max) : "",
  zahl: z => (typeof z === "number" && isFinite(z) ? z : 0),
  stand(s) {
    if (!s || typeof s !== "object") return null;
    const fach = Math.round(this.zahl(s.fach));
    return fach >= 0 && fach <= 5 ? { fach, faellig: this.zahl(s.faellig) } : null;
  },
  karte(k, mitStand) {
    k = k && typeof k === "object" ? k : {};
    const stand = mitStand && k.stand && typeof k.stand === "object" ? k.stand : {};
    const medium = m => typeof m === "string" && MEDIEN_ID.test(m) ? m : "";
    const s = {};
    RICHTUNGEN.forEach(r => { s[r] = this.stand(stand[r]); });
    return { id: typeof k.id === "string" && /^[\w-]{1,40}$/.test(k.id) ? k.id : neueId(),
      fremd: this.text(k.fremd), deutsch: this.text(k.deutsch), zusatz: this.text(k.zusatz),
      bild: medium(k.bild), ton: medium(k.ton), symbol: typeof k.symbol === "string" && SYMBOL.test(k.symbol) ? k.symbol : "",
      stand: s };
  },
  liste(l, mitStand) {
    l = l && typeof l === "object" ? l : {};
    const karten = (Array.isArray(l.karten) ? l.karten : []).slice(0, GRENZEN.karten).map(k => this.karte(k, mitStand));
    const ids = new Set();
    karten.forEach(k => { while (ids.has(k.id)) k.id = neueId(); ids.add(k.id); });
    return { id: typeof l.id === "string" && /^[\w-]{1,40}$/.test(l.id) ? l.id : neueId(),
      name: this.text(l.name, 80) || "Liste", sprache: SPRACHEN[l.sprache] ? l.sprache : "en", karten };
  },
  // Gewählte Abfragearten; aus Version 1.0 („richtung“: fd, df oder mix) übernommen
  richtungen(e) {
    const r = Array.isArray(e.richtungen) ? RICHTUNGEN.filter(x => e.richtungen.includes(x)) : [];
    if (r.length) return r;
    return e.richtung === "mix" ? ["fd", "df"] : RICHTUNGEN.includes(e.richtung) ? [e.richtung] : ["fd"];
  },
  alles(d) {
    d = d && typeof d === "object" && d.format === FORMAT ? d : {};
    const e = d.einstellungen && typeof d.einstellungen === "object" ? d.einstellungen : {};
    const wahl = (w, liste, vorgabe) => liste.includes(w) ? w : vorgabe;
    const listen = (Array.isArray(d.listen) ? d.listen : []).slice(0, GRENZEN.listen).map(l => this.liste(l, true));
    const ids = new Set();
    listen.forEach(l => { while (ids.has(l.id)) l.id = neueId(); ids.add(l.id); });
    return { format: FORMAT, version: 1, listen,
      einstellungen: { richtungen: this.richtungen(e), antwort: wahl(e.antwort, ["tippen", "karte"], "tippen"),
        auswahl: wahl(e.auswahl, ["faellig", "alle"], "faellig"), umfang: wahl(e.umfang, [10, 20, 40, 0], 20), vorlesen: !!e.vorlesen,
        bildZeigen: !!e.bildZeigen },
      gesichert: this.zahl(d.gesichert), angelegt: this.zahl(d.angelegt) || Date.now(),
      hinweisAppAus: this.zahl(d.hinweisAppAus), hinweisSicherungAus: this.zahl(d.hinweisSicherungAus) };
  }
};

/* ================================================================== Weitergeben: Liste ohne Lernstand als Link oder Datei */
const Weitergabe = {
  // Link: Text und Symbole. Datei (Version 2): dazu Fotos und Aufnahmen als data:-Adressen unter „medien“.
  paket: liste => ({ format: LISTEN_FORMAT, version: 1, name: liste.name, sprache: liste.sprache,
    karten: liste.karten.filter(k => k.fremd || k.deutsch).map(k => {
      const aus = { fremd: k.fremd, deutsch: k.deutsch, zusatz: k.zusatz };
      if (k.symbol) aus.symbol = k.symbol;
      return aus;
    }) }),
  // Pakete mehrerer Listen und ihre Fotos und Aufnahmen (jedes Medium nur einmal, auch wenn mehrere Vokabeln es nutzen)
  async mitMedien(listen) {
    const medien = {}, pakete = [];
    for (const liste of listen) {
      const p = this.paket(liste), karten = liste.karten.filter(k => k.fremd || k.deutsch);
      for (let i = 0; i < karten.length; i++) {
        for (const art of ["bild", "ton"]) {
          const id = karten[i][art];
          if (!id) continue;
          if (!(id in medien)) medien[id] = await Medien.alsDaten(id);
          if (medien[id]) p.karten[i][art] = id;
        }
      }
      pakete.push(p);
    }
    Object.keys(medien).forEach(id => { if (!medien[id]) delete medien[id]; });
    return { pakete, medien };
  },
  async paketMitMedien(liste) {
    const { pakete: [p], medien } = await this.mitMedien([liste]);
    if (Object.keys(medien).length) { p.version = 2; p.medien = medien; }
    return p;
  },
  async sammlung(listen) {
    const { pakete, medien } = await this.mitMedien(listen);
    return { format: SAMMLUNG_FORMAT, version: 1, listen: pakete, medien };
  },
  hatMedien: liste => liste.karten.some(k => (k.fremd || k.deutsch) && (k.bild || k.ton)),
  b64: bytes => { let s = ""; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s); },
  zuUrl: b => b.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""),
  vonUrl: t => { t = t.replace(/-/g, "+").replace(/_/g, "/"); return Uint8Array.from(atob(t + "===".slice((t.length + 3) % 4)), c => c.charCodeAt(0)); },
  async strom(bytes, art) {                          // gepackt mit „deflate-raw“, wo der Browser es kann
    const s = new Blob([bytes]).stream().pipeThrough(art === "pack" ? new CompressionStream("deflate-raw") : new DecompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(s).arrayBuffer());
  },
  async kodiere(paket) {
    const roh = new TextEncoder().encode(JSON.stringify(paket));
    if (typeof CompressionStream === "function") return "z" + this.zuUrl(this.b64(await this.strom(roh, "pack")));
    return "j" + this.zuUrl(this.b64(roh));
  },
  async dekodiere(text) {
    if (text.length > 400000) throw new Error("zu lang");
    let bytes = this.vonUrl(text.slice(1));
    if (text[0] === "z") bytes = await this.strom(bytes, "entpack");
    else if (text[0] !== "j") throw new Error("Format");
    return JSON.parse(new TextDecoder().decode(bytes));
  },
  // Aus einer Datei oder einem Link wird immer eine neue Liste (nie überschrieben), ohne Lernstand.
  // Fotos und Aufnahmen nur aus Dateien; Verweise auf Medien, die nicht mitkamen, fallen weg.
  async alsListe(d, mitMedien = false) {
    if (!d || d.format !== LISTEN_FORMAT) throw new Error("Format");
    return this.bereinige(d, mitMedien ? await Medien.uebernimm(d.medien) : new Set());
  },
  bereinige(d, da) {
    if (!d || d.format !== LISTEN_FORMAT) throw new Error("Format");
    const l = Daten.liste(d, false);
    l.id = neueId();
    if (!l.karten.length) throw new Error("leer");
    l.karten.forEach(k => { if (!da.has(k.bild)) k.bild = ""; if (!da.has(k.ton)) k.ton = ""; });
    return l;
  },
  // Eine Datei enthält eine Liste oder eine Sammlung; geliefert werden immer neue Listen
  async alsListen(d) {
    if (!d || d.format !== SAMMLUNG_FORMAT) return [await this.alsListe(d, true)];
    if (!Array.isArray(d.listen)) throw new Error("Format");
    const da = await Medien.uebernimm(d.medien), aus = [];
    d.listen.slice(0, GRENZEN.listen).forEach(p => { try { aus.push(this.bereinige(p, da)); } catch (e) { /* leere Liste */ } });
    if (!aus.length) throw new Error("leer");
    return aus;
  }
};

/* ================================================================== Vorlesen (Sprachausgabe des Geräts)
 * Nur Stimmen, die auf dem Gerät selbst laufen (localService). Manche Browser bieten zusätzlich Online-Stimmen an,
 * die den Text an einen fremden Server schicken – die werden bewusst nicht benutzt.
 */
const Stimme = {
  verfuegbar: typeof speechSynthesis !== "undefined",
  // Safari auf iPad und iPhone, besonders als installierte App, meldet die Stimmen oft erst spät oder gar nicht und
  // führt Spaß- und nicht geladene Stimmen mit auf, die stumm bleiben. Apple-Browser (WebKit) sprechen nur mit den
  // Stimmen des Geräts – dort wird deshalb nur die Sprache angegeben, und das Gerät nimmt seine Standardstimme.
  apple: /Apple/.test(typeof navigator !== "undefined" && navigator.vendor || ""),
  // Firefox bietet nur Stimmen des Systems an (Windows, macOS, unter Linux über speech-dispatcher), meldet die von
  // speech-dispatcher aber als nicht lokal. Online-Stimmen (Google, Microsoft) gibt es nur in Chrome und Edge.
  nurSystem: typeof navigator !== "undefined" && (/Apple/.test(navigator.vendor || "") || /\bFirefox\//.test(navigator.userAgent)),
  STANDARD: { en: "en-GB", fr: "fr-FR", es: "es-ES" },
  stimme(sprache) {
    const s = SPRACHEN[sprache];
    if (!this.verfuegbar || !s || !s.stimme) return null;
    return this.passende(s).find(v => v.localService || this.nurSystem) || null;
  },
  // „en-GB“, manche Systeme melden auch „en_GB“
  passende: s => speechSynthesis.getVoices().filter(v => String(v.lang).toLowerCase().replace("_", "-").startsWith(s.stimme)),
  ohneListe(sprache) {
    const s = SPRACHEN[sprache];
    return this.verfuegbar && this.apple && !!(s && s.stimme) && !speechSynthesis.getVoices().length;
  },
  kann(sprache) { return !!this.stimme(sprache) || this.ohneListe(sprache); },
  // Warum es keine Stimme gibt – damit niemand rätseln muss
  grund(sprache) {
    const s = SPRACHEN[sprache];
    if (!this.verfuegbar) return "Dieser Browser kann nicht vorlesen.";
    if (!s.stimme) return `Für ${s.name} gibt es keine Gerätestimme – dafür eigene Aufnahmen verwenden.`;
    if (!speechSynthesis.getVoices().length) return "Der Browser meldet keine Stimmen.";
    if (this.passende(s).length) return `Für ${s.name} bietet der Browser nur Online-Stimmen an. ` +
      "Die nutzt der Trainer nicht, damit keine Wörter an fremde Server gehen.";
    return `Für ${s.name} ist auf diesem Gerät keine Stimme installiert.`;
  },
  // Nur abbrechen, wenn wirklich etwas läuft: Safari verschluckt sonst das direkt folgende speak()
  stoppe() {
    if (this.verfuegbar && (speechSynthesis.speaking || speechSynthesis.pending)) speechSynthesis.cancel();
  },
  sprich(text, sprache, fertig = () => {}) {
    const v = this.stimme(sprache);
    if ((!v && !this.ohneListe(sprache)) || !text) { fertig(); return; }
    this.stoppe();
    const u = new SpeechSynthesisUtterance(String(text).replace(/\([^)]*\)/g, " "));
    if (v && !this.apple) { u.voice = v; u.lang = v.lang; }
    else u.lang = this.STANDARD[SPRACHEN[sprache].stimme] || SPRACHEN[sprache].stimme;
    u.rate = 0.9;
    u.onend = u.onerror = fertig;
    speechSynthesis.speak(u);
  }
};

/* ================================================================== Tabellen einlesen (CSV, TSV, Text)
 * Aus Excel, Numbers, LibreOffice oder anderen Vokabeltrainern: Trennzeichen Semikolon, Komma oder Tabulator
 * (in Anführungszeichen dürfen sie vorkommen), alternativ „fremd = deutsch“. Zeichensatz UTF-8, UTF-16
 * (Excel „Unicode-Text“) oder Windows-1252 (ältere Excel-CSV). Eine Überschriftenzeile wird erkannt und bestimmt,
 * welche Spalte Deutsch ist und welche Sprache die Liste hat.
 */
const Tabelle = {
  dekodiere(puffer) {
    const b = new Uint8Array(puffer);
    if (b[0] === 0xFF && b[1] === 0xFE) return new TextDecoder("utf-16le").decode(b.subarray(2));
    if (b[0] === 0xFE && b[1] === 0xFF) return new TextDecoder("utf-16be").decode(b.subarray(2));
    try { return new TextDecoder("utf-8", { fatal: true }).decode(b).replace(/^﻿/, ""); }
    catch (e) { return new TextDecoder("windows-1252").decode(b); }
  },
  // Trennzeichen, das in den ersten Zeilen außerhalb von Anführungszeichen am regelmäßigsten vorkommt
  trennzeichen(text) {
    const proben = text.split(/\r?\n/).filter(z => z.trim()).slice(0, 8).map(z => z.replace(/"[^"]*"/g, ""));
    const treffer = ["\t", "=", ";", ","].filter(t => proben.length && proben.every(z => z.includes(t)));
    return treffer[0] || ["\t", "=", ";", ","].find(t => proben.some(z => z.includes(t))) || ";";
  },
  // CSV nach RFC 4180: Felder in "…" dürfen Trennzeichen, Zeilenumbrüche und "" (für ") enthalten
  zeilen(text, trenner) {
    const zeilen = []; let zeile = [], feld = "", inAnf = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (inAnf) {
        if (c === '"' && text[i + 1] === '"') { feld += '"'; i++; }
        else if (c === '"') inAnf = false;
        else feld += c;
      } else if (c === '"' && !feld.trim()) { inAnf = true; feld = ""; }
      else if (c === trenner) { zeile.push(feld); feld = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        zeile.push(feld); zeilen.push(zeile); zeile = []; feld = "";
      } else feld += c;
    }
    zeile.push(feld); zeilen.push(zeile);
    return zeilen.map(z => z.map(f => f.trim())).filter(z => z.some(Boolean)).slice(0, GRENZEN.karten + 1);
  },
  SPALTEN: {
    deutsch: /^(deutsch|german|bedeutung|übersetzung|uebersetzung|antwort|rückseite|back|definition)\b/i,
    zusatz: /^(zusatz|beispiel|beispielsatz|notiz|hinweis|bemerkung|example|note)\b/i,
    sprache: { en: /^(englisch|english)/i, fr: /^(französisch|franzoesisch|french|français)/i, es: /^(spanisch|spanish|español)/i,
      la: /^(latein|latin|lateinisch)/i },
    fremd: /^(fremdsprache|vokabel|wort|frage|vorderseite|front|term)\b/i
  },
  // Liest die Tabelle; liefert Zeilen, ob die erste eine Überschrift ist, die Spaltenzuordnung und ggf. die Sprache
  lies(text) {
    const zeilen = this.zeilen(text, this.trennzeichen(text)), kopf = zeilen[0] || [], S = this.SPALTEN;
    const sprache = Object.keys(S.sprache).find(k => kopf.some(f => S.sprache[k].test(f))) || "";
    const istKopf = kopf.some(f => S.deutsch.test(f) || S.zusatz.test(f) || S.fremd.test(f)) || !!sprache;
    let deutsch = istKopf ? kopf.findIndex(f => S.deutsch.test(f)) : -1;
    if (deutsch < 0) deutsch = 1;
    const fremd = deutsch === 0 ? 1 : 0;
    let zusatz = istKopf ? kopf.findIndex(f => S.zusatz.test(f)) : -1;
    if (zusatz < 0) zusatz = [0, 1, 2].find(i => i !== fremd && i !== deutsch);
    return { zeilen, istKopf, spalten: { fremd, deutsch, zusatz }, sprache };
  },
  karten(lesung, ohneKopf, tauschen) {
    let { fremd, deutsch } = lesung.spalten;
    if (tauschen) [fremd, deutsch] = [deutsch, fremd];
    return lesung.zeilen.slice(ohneKopf ? 1 : 0).map(z => ({ fremd: z[fremd] || "", deutsch: z[deutsch] || "",
      zusatz: z[lesung.spalten.zusatz] || "" })).filter(k => k.fremd && k.deutsch);
  }
};

/* ================================================================== Beispiel */
const BEISPIEL = { format: LISTEN_FORMAT, version: 1, name: "Beispiel: At the zoo", sprache: "en", karten: [
  { fremd: "zoo", deutsch: "der Zoo", symbol: "🦁" }, { fremd: "animal", deutsch: "das Tier", symbol: "🐾" }, { fremd: "(to) feed", deutsch: "füttern" },
  { fremd: "zookeeper", deutsch: "der Tierpfleger, die Tierpflegerin" }, { fremd: "dangerous", deutsch: "gefährlich", symbol: "⚠️" },
  { fremd: "giraffe", deutsch: "die Giraffe", symbol: "🦒" },
  { fremd: "(to) look forward to", deutsch: "sich freuen auf", zusatz: "I'm looking forward to the trip." },
  { fremd: "cage", deutsch: "der Käfig" }, { fremd: "enclosure", deutsch: "das Gehege" },
  { fremd: "(to) be afraid of", deutsch: "Angst haben vor", symbol: "😨" }] };

/* ================================================================== Anwendung */
const App = {
  d: Daten.alles(null),
  gewaehlt: new Set(),        // Listen, die geübt werden sollen
  offen: null,                // Liste in Bearbeitung
  runde: null,                // laufende Abfrage

  init() {
    this.initDesign();
    let roh = null, gespeichert = null;
    try { roh = localStorage.getItem(SPEICHER); } catch (e) { this.ohneSpeicher = true; }
    if (roh) { try { gespeichert = JSON.parse(roh); } catch (e) { this.unlesbar = true; this.sichereUnlesbares(roh); } }
    this.d = Daten.alles(gespeichert);
    if (this.ohneSpeicher) this.meldung("Dieser Browser erlaubt kein Speichern (privates Fenster?) – die Listen gehen beim Schließen verloren.");
    this.fuelleSprachen();
    this.binde();
    this.zeigeListen();
    this.zeigeHinweise();
    this.ladeAusLink();
    window.addEventListener("hashchange", () => this.ladeAusLink());
    document.addEventListener("browserwerkzeuge-gesichert", () => { this.d.gesichert = Date.now(); this.speichere(); this.zeigeHinweise(); });
    if (Stimme.verfuegbar) speechSynthesis.addEventListener("voiceschanged", () => {
      this.zeigeVorlesenHinweis();
      if ($("medien-dialog").open) this.zeigeMedien();
    });
    this.meldeZusatzAn();
    // Nicht aufräumen, wenn die Listen nicht lesbar waren – sonst gingen die Fotos der beiseitegelegten Listen verloren
    if (!this.ohneSpeicher && !this.unlesbar) Medien.raeumeAuf(this.verweise());
  },
  // Alle Fotos und Aufnahmen, auf die eine Vokabel verweist
  verweise() {
    const v = new Set();
    this.d.listen.forEach(l => l.karten.forEach(k => { if (k.bild) v.add(k.bild); if (k.ton) v.add(k.ton); }));
    return v;
  },
  // Damit „Daten sichern / laden / löschen“ (pwa.js) auch Fotos und Aufnahmen erfassen
  meldeZusatzAn() {
    window.browserwerkzeugeZusatz = {
      beschreibung: async () => {
        const n = (await Medien.alleKennungen()).length;
        return n ? [n === 1 ? "1 Foto oder Aufnahme (IndexedDB)" : `${n} Fotos und Aufnahmen (IndexedDB)`] : [];
      },
      sichern: async () => {
        const medien = {};
        for (const id of await Medien.alleKennungen()) { const d = await Medien.alsDaten(id); if (d) medien[id] = d; }
        return { medien };
      },
      laden: async daten => { await Medien.uebernimm(daten && daten.medien); },
      loeschen: async () => Medien.loesche(await Medien.alleKennungen())
    };
  },
  // Kaputter Speicher: nicht überschreiben, sondern beiseitelegen (wie bei der Tafel)
  sichereUnlesbares(roh) {
    try { localStorage.setItem(`${SPEICHER}-unlesbar-${Date.now()}`, roh); } catch (e) { /* voll */ }
    this.meldung("Die gespeicherten Listen waren beschädigt und wurden beiseitegelegt.");
  },
  speichere() {
    if (this.ohneSpeicher) return;
    try { localStorage.setItem(SPEICHER, JSON.stringify(this.d)); this.speicherFehler = false; }
    catch (e) {
      if (!this.speicherFehler) this.meldung("Speichern war nicht möglich – ist der Speicher voll? Bitte „Daten sichern“.");
      this.speicherFehler = true;                       // nicht bei jedem Tastendruck erneut melden
    }
  },
  zeige(ansicht) {
    ["listen", "liste", "einstellungen", "abfrage", "ende"].forEach(a => { $("ansicht-" + a).hidden = a !== ansicht; });
    document.body.dataset.ansicht = ansicht;               // Hinweise nur in der Übersicht (vokabeln.css)
    if (ansicht !== "abfrage") this.verstumme();
    window.scrollTo(0, 0);
  },
  liste: id => App.d.listen.find(l => l.id === id),
  fuelleSprachen() {
    $("liste-sprache").innerHTML = Object.entries(SPRACHEN).map(([k, s]) => `<option value="${k}">${esc(s.name)}</option>`).join("");
  },

  /* ---------------------------------------------------------------- Meine Listen */
  zeigeListen() {
    this.zeige("listen");
    const jetzt = Date.now();
    this.gewaehlt.forEach(id => { if (!this.liste(id)) this.gewaehlt.delete(id); });
    const eintrag = l => {
      const sprache = SPRACHEN[l.sprache], voll = l.karten.filter(k => k.fremd && k.deutsch);
      const faellig = Kasten.anzahlFaellig(voll, jetzt), anteil = Kasten.gelernt(voll);
      const balken = Array.from({ length: 10 }, (_, i) => `<span class="${i < Math.round(anteil * 10) ? "voll" : ""}"></span>`).join("");
      return `<li class="${this.gewaehlt.has(l.id) ? "gewaehlt" : ""}" data-id="${esc(l.id)}">
        <input type="checkbox" aria-label="${esc(l.name)} zum Üben auswählen" ${this.gewaehlt.has(l.id) ? "checked" : ""}>
        <div><div class="name"><span class="sprache" title="${esc(sprache.name)}">${esc(sprache.kurz)}</span>${esc(l.name)}</div>
          <div class="info">${voll.length} ${voll.length === 1 ? "Vokabel" : "Vokabeln"} · ` +
          `${faellig ? `<span class="faellig">${faellig} fällig</span>` : "nichts fällig"} · ${Math.round(anteil * 100)} % gelernt</div>
          <div class="kasten" title="${Math.round(anteil * 100)} % gelernt">${balken}</div></div>
        <div class="zeile"><button type="button" data-ueben>Üben</button><button type="button" data-bearbeiten>Bearbeiten</button></div></li>`;
    };
    // nach Sprache gruppiert (Überschriften erst ab zwei Sprachen), darin nach Namen – „Unit 2“ vor „Unit 10“
    const sortiert = [...this.d.listen].sort((a, b) => a.name.localeCompare(b.name, "de", { numeric: true, sensitivity: "base" }));
    const gruppen = Object.keys(SPRACHEN).map(s => [s, sortiert.filter(l => l.sprache === s)]).filter(([, l]) => l.length);
    const titel = s => s === "xx" ? "Andere Sprachen" : SPRACHEN[s].name;
    $("listen").innerHTML = gruppen.map(([s, listen]) => (gruppen.length > 1 ? `<h3 class="gruppe">${esc(titel(s))}</h3>` : "") +
      `<ul class="listen">${listen.map(eintrag).join("")}</ul>`).join("");
    $("leer-hinweis").hidden = this.d.listen.length > 0;
    this.zeigeHinweise();
    this.zeigeAuswahl();
  },
  zeigeAuswahl() {
    const n = this.gewaehlt.size;
    $("ueben-leiste").hidden = n === 0;
    $("ueben-auswahl").textContent = n === 1 ? "1 Liste ausgewählt" : `${n} Listen ausgewählt`;
    document.querySelectorAll("#listen li").forEach(li => li.classList.toggle("gewaehlt", this.gewaehlt.has(li.dataset.id)));
  },
  neueListe(vorlage) {
    const l = vorlage || { id: neueId(), name: "", sprache: this.d.listen.length ? this.d.listen[this.d.listen.length - 1].sprache : "en", karten: [] };
    this.d.listen.push(l);
    this.speichere();
    this.oeffneListe(l.id, !vorlage);
  },

  /* ---------------------------------------------------------------- Liste bearbeiten */
  oeffneListe(id, nameFokus) {
    const l = this.liste(id); if (!l) return;
    this.offen = l;
    this.zeige("liste");
    $("liste-name").value = l.name;
    $("liste-sprache").value = l.sprache;
    this.zeigeSprache();
    this.zeigeZeilen();
    if (nameFokus) $("liste-name").focus();
  },
  zeigeSprache() {
    const s = SPRACHEN[this.offen.sprache];
    $("kopf-fremd").textContent = this.offen.sprache === "xx" ? "Fremdsprache" : s.name;
    $("liste-tipp").textContent = TIPPS[this.offen.sprache];
    this.zeichenLeiste($("zeichen-liste"), s.zeichen);
  },
  zeichenLeiste(ziel, zeichen) {
    ziel.innerHTML = zeichen ? zeichen.split(" ").map(z => `<button type="button" data-zeichen="${esc(z)}" tabindex="-1">${esc(z)}</button>`).join("") : "";
    ziel.hidden = !zeichen;
  },
  zeile(k, neu) {
    const tr = document.createElement("tr");
    tr.dataset.id = k ? k.id : "";
    if (neu) tr.className = "neu";
    const feld = (art, wert, platz) => `<td><input type="text" data-feld="${art}" value="${esc(wert || "")}" maxlength="${GRENZEN.text}" ` +
      `autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${platz}" aria-label="${platz}"></td>`;
    const punkte = k ? ["fd", "df"].map(r => (k.stand[r] && k.stand[r].fach) || 0) : [0, 0];
    const stand = Math.min(...punkte);
    tr.innerHTML = feld("fremd", k && k.fremd, neu ? "neue Vokabel" : "Fremdsprache") + feld("deutsch", k && k.deutsch, neu ? "Bedeutung" : "Deutsch") +
      feld("zusatz", k && k.zusatz, "Zusatz") +
      `<td class="aktion">${neu ? "" : this.medienKnopf(k) + `<span class="punkte" title="Fach ${stand} von 5 (schwächere Richtung)">` +
        Array.from({ length: 5 }, (_, i) => `<i class="${i < stand ? "voll" : ""}"></i>`).join("") + "</span>" + LOESCHKNOPF}</td>`;
    this.ladeVorschauen(tr);
    return tr;
  },
  // Knopf „Bild und Ton“: zeigt Foto oder Symbol und ob es eine Aufnahme gibt
  medienKnopf(k) {
    const bild = k.bild ? `<img data-medium="${esc(k.bild)}" alt="">` : k.symbol ? `<span class="symbol">${esc(k.symbol)}</span>` : "";
    const was = [k.bild ? "Foto" : k.symbol ? "Symbol" : "", k.ton ? "Aufnahme" : ""].filter(Boolean).join(" und ");
    const titel = was ? `Bild und Ton (${was})` : "Bild oder Ton hinzufügen";
    return `<button type="button" class="klein-knopf medien-knopf${was ? " mit" : ""}" data-medien title="${titel}" aria-label="${titel}">` +
      `${bild || '<span class="plus" aria-hidden="true">Bild/Ton</span>'}${k.ton ? '<span class="ton" aria-hidden="true">🔊</span>' : ""}</button>`;
  },
  ladeVorschauen(wurzel) {
    wurzel.querySelectorAll("img[data-medium]").forEach(async img => { const u = await Medien.url(img.dataset.medium); if (u) img.src = u; });
  },
  zeigeZeilen() {
    const tbody = $("zeilen");
    tbody.innerHTML = "";
    this.offen.karten.forEach(k => tbody.appendChild(this.zeile(k, false)));
    tbody.appendChild(this.zeile(null, true));
  },
  // Eingabe in einer Zeile: Karte ändern bzw. aus der leeren letzten Zeile eine neue Karte machen
  aendereZeile(input) {
    const tr = input.closest("tr");
    let k = this.offen.karten.find(x => x.id === tr.dataset.id);
    if (!k) {
      if (this.offen.karten.length >= GRENZEN.karten) { this.meldung(`Eine Liste fasst höchstens ${GRENZEN.karten} Vokabeln.`); return; }
      k = Daten.karte({}, false);
      this.offen.karten.push(k);
      tr.dataset.id = k.id; tr.classList.remove("neu");
      tr.querySelector('[data-feld="fremd"]').placeholder = "Fremdsprache";
      tr.querySelector('[data-feld="deutsch"]').placeholder = "Deutsch";
      tr.querySelector(".aktion").innerHTML = this.medienKnopf(k) + LOESCHKNOPF;
      $("zeilen").appendChild(this.zeile(null, true));
    }
    const alt = k[input.dataset.feld];
    k[input.dataset.feld] = input.value.slice(0, GRENZEN.text);
    // Wer die Vokabel selbst ändert, fängt mit ihr neu an
    if (input.dataset.feld !== "zusatz" && alt.trim() !== input.value.trim() && alt.trim()) k.stand = Kasten.leer();
    this.speichere();
  },
  loescheZeile(knopf) {
    const tr = knopf.closest("tr"), i = this.offen.karten.findIndex(k => k.id === tr.dataset.id);
    if (i < 0) return;
    const [weg] = this.offen.karten.splice(i, 1);
    this.zuletztGeloescht = { karte: weg, index: i, liste: this.offen };
    tr.remove();
    this.speichere();
    this.meldung(`„${weg.fremd || weg.deutsch}“ gelöscht.`, "Rückgängig", () => {
      const z = this.zuletztGeloescht; if (!z) return;
      z.liste.karten.splice(z.index, 0, z.karte); this.speichere();
      if (this.offen === z.liste) this.zeigeZeilen();
      this.zuletztGeloescht = null;
    });
  },
  // Tasten in der Tabelle: Eingabe springt weiter (Fremdsprache → Deutsch → nächste Zeile), Pfeile hoch/runter wechseln die Zeile
  tasteInTabelle(ev) {
    const input = ev.target.closest("input"); if (!input) return;
    const tr = input.closest("tr"), feld = input.dataset.feld;
    const springe = zeile => {
      const ziel = zeile && zeile.querySelector(`[data-feld="${ev.key === "Enter" ? "fremd" : feld}"]`);
      if (ziel) { ziel.focus(); ziel.select(); }
    };
    if (ev.key === "Enter") {
      ev.preventDefault();
      if (feld === "fremd") tr.querySelector('[data-feld="deutsch"]').focus();
      else springe(tr.nextElementSibling);
    } else if (ev.key === "ArrowDown") springe(tr.nextElementSibling);
    else if (ev.key === "ArrowUp") springe(tr.previousElementSibling);
  },
  // Text in Zeilen zerlegen: „fremd = deutsch“, Tabulator oder Semikolon; dritter Teil = Zusatz
  zerlege(text) {
    return String(text).split(/\r?\n/).map(z => z.trim()).filter(Boolean).map(z => {
      const teile = z.includes("\t") ? z.split("\t") : z.includes("=") ? z.split("=") : z.split(";");
      return { fremd: (teile[0] || "").trim(), deutsch: (teile[1] || "").trim(), zusatz: teile.slice(2).join("; ").trim() };
    }).filter(k => k.fremd && k.deutsch);
  },
  fuegeEin() {
    const neu = this.zerlege($("einfuegen-text").value);
    if (!neu.length) { this.meldung("Keine Zeile mit Fremdsprache und Deutsch erkannt – Trennzeichen „=“, Tabulator oder „;“."); return; }
    const platz = GRENZEN.karten - this.offen.karten.length;
    neu.slice(0, platz).forEach(k => this.offen.karten.push(Daten.karte(k, false)));
    this.speichere();
    $("einfuegen-text").value = ""; $("einfuegen-vorschau").textContent = "";
    this.zeigeZeilen();
    this.meldung(`${Math.min(neu.length, platz)} Vokabeln eingefügt.` + (neu.length > platz ? " Die Liste ist voll." : ""));
  },
  loescheListe() {
    const l = this.offen;
    this.dialog("Liste löschen", `<p>„${esc(l.name || "Ohne Namen")}“ mit ${l.karten.length} Vokabeln und dem Lernstand löschen?</p>`, [
      { text: "Abbrechen" },
      { text: "Löschen", gefahr: true, aktion: () => {
        this.d.listen = this.d.listen.filter(x => x !== l); this.gewaehlt.delete(l.id); this.speichere(); this.zeigeListen();
        this.meldung(`„${l.name || "Liste"}“ gelöscht.`, "Rückgängig", () => { this.d.listen.push(l); this.speichere(); this.zeigeListen(); });
      } }]);
  },
  setzeLernstandZurueck() {
    const l = this.offen;
    this.dialog("Lernstand zurücksetzen", "<p>Alle Vokabeln dieser Liste kommen wieder in Fach 0 und sind sofort fällig. Die Vokabeln selbst bleiben.</p>", [
      { text: "Abbrechen" },
      { text: "Zurücksetzen", gefahr: true, aktion: () => {
        l.karten.forEach(k => { k.stand = Kasten.leer(); });
        this.speichere(); this.zeigeZeilen();
      } }]);
  },

  /* ---------------------------------------------------------------- Bild und Ton zu einer Vokabel */
  oeffneMedien(knopf) {
    const k = this.offen.karten.find(x => x.id === knopf.closest("tr").dataset.id);
    if (!k) return;
    this.mk = k;
    $("md-vokabel").textContent = [k.fremd, k.deutsch].filter(Boolean).join(" – ") || "Neue Vokabel";
    $("md-suche").value = ""; $("md-treffer").innerHTML = "";
    $("md-ton-hinweis").textContent = "";
    this.verstumme();
    this.zeigeMedien();
    $("medien-dialog").showModal();
    $("md-foto").focus();
    $("md-symbole").innerHTML = '<span class="dezent klein">Symbole werden geladen …</span>';
    Symbole.lade().then(() => this.zeigeSymbole(), () => { $("md-symbole").textContent = "Die Symbole konnten nicht geladen werden."; });
  },
  zeigeMedien() {
    const k = this.mk, v = $("md-vorschau");
    if (k.bild) {
      const img = document.createElement("img");
      img.alt = "Foto zur Vokabel";
      v.replaceChildren(img);
      Medien.url(k.bild).then(u => { img.src = u; });
    } else if (k.symbol) v.innerHTML = `<span class="symbol">${esc(k.symbol)}</span>`;
    else v.innerHTML = '<span class="dezent klein">noch kein Bild</span>';
    $("md-bild-weg").hidden = !k.bild && !k.symbol;
    document.querySelectorAll("#md-symbole button, #md-treffer button")
      .forEach(b => b.setAttribute("aria-pressed", String(b.dataset.symbol === k.symbol && !k.bild)));
    const sprache = this.offen.sprache, stimme = Stimme.kann(sprache);
    $("md-ton-weg").hidden = !k.ton;
    $("md-abspielen").disabled = !k.ton && !stimme;
    $("md-abspielen").dataset.ruhe = k.ton ? "▶ Aufnahme anhören" : "▶ Gerätestimme anhören";
    if (!this.spielt) $("md-abspielen").textContent = $("md-abspielen").dataset.ruhe;
    $("md-aufnehmen").disabled = !Aufnahme.moeglich();
    if (!$("md-ton-hinweis").dataset.fest) {
      $("md-ton-hinweis").textContent = !Aufnahme.moeglich() ? "Aufnehmen ist hier nicht möglich (Browser oder Einstellung der Website)."
        : k.ton ? "Eine neue Aufnahme ersetzt die alte." : stimme ? "Ohne Aufnahme liest die Stimme des Geräts vor. Eine Aufnahme dauert höchstens 8 Sekunden."
        : `${Stimme.grund(sprache)} Eine Aufnahme dauert höchstens 8 Sekunden.`;
    }
  },
  symbolKnoepfe: liste => liste.map(s => `<button type="button" class="symbol-knopf" data-symbol="${esc(s.zeichen)}" title="${esc(s.name)}" ` +
    `aria-label="${esc(s.name)}" aria-pressed="false">${esc(s.zeichen)}</button>`).join(""),
  zeigeSymbole() {
    const treffer = Symbole.suche(Symbole.suchwoerter(this.mk, this.offen.sprache));
    $("md-symbole").innerHTML = treffer.length ? this.symbolKnoepfe(treffer) : '<span class="dezent klein">Keine passenden Symbole gefunden – unten suchen.</span>';
    this.zeigeMedien();
  },
  sucheSymbol(text) {
    if (!Symbole.liste) return;
    const woerter = Symbole.suchwoerter({ deutsch: text, fremd: text }, "en");
    const treffer = Symbole.suche(woerter, 16);
    $("md-treffer").innerHTML = !text.trim() ? "" : treffer.length ? this.symbolKnoepfe(treffer) : '<span class="dezent klein">Nichts gefunden.</span>';
    this.zeigeMedien();
  },
  setzeMedium(aenderung) {
    Object.assign(this.mk, aenderung);
    this.speichere();
    const tr = [...$("zeilen").rows].find(z => z.dataset.id === this.mk.id);
    if (tr) {
      const alt = tr.querySelector("[data-medien]");
      alt.insertAdjacentHTML("beforebegin", this.medienKnopf(this.mk));
      alt.remove();
      this.ladeVorschauen(tr);
    }
    this.zeigeMedien();
  },
  waehleFoto() {
    const eingabe = document.createElement("input");
    eingabe.type = "file"; eingabe.accept = "image/*";
    eingabe.addEventListener("change", async () => {
      const f = eingabe.files[0]; if (!f) return;
      $("md-vorschau").innerHTML = '<span class="dezent klein">Foto wird übernommen …</span>';
      try { this.setzeMedium({ bild: await Medien.lege(await Medien.bildAus(f)), symbol: "" }); }
      catch (e) { this.meldung(e.message || "Das Bild konnte nicht übernommen werden."); this.zeigeMedien(); }
    });
    eingabe.click();
  },
  async nimmAuf() {
    const knopf = $("md-aufnehmen"), hinweis = $("md-ton-hinweis");
    if (Aufnahme.laeuft) { Aufnahme.stoppe(); return; }
    const k = this.mk;
    knopf.disabled = true;                                 // bis das Mikrofon bereit ist (Rückfrage des Browsers)
    try {
      await Aufnahme.starte(async blob => {
        knopf.textContent = "● Aufnehmen"; knopf.classList.remove("aufnahme");
        delete hinweis.dataset.fest;
        try {
          if (blob.size < 500) throw new Error("leer");
          const id = await Medien.lege(Medien.tonAus(blob));
          if (this.mk === k) this.setzeMedium({ ton: id }); else { k.ton = id; this.speichere(); }
          hinweis.textContent = "Aufnahme gespeichert.";
        } catch (e) { hinweis.textContent = "Die Aufnahme war leer oder zu lang – bitte noch einmal."; }
      });
    } catch (e) {
      hinweis.textContent = e && e.name === "NotAllowedError"
        ? "Das Mikrofon ist nicht freigegeben. Die Freigabe lässt sich in den Einstellungen des Browsers erteilen."
        : "Das Mikrofon lässt sich nicht verwenden.";
      return;
    } finally {
      knopf.disabled = false;
    }
    knopf.textContent = "■ Stopp"; knopf.classList.add("aufnahme");
    hinweis.dataset.fest = "1";
    hinweis.textContent = "Aufnahme läuft – höchstens 8 Sekunden. Zum Beenden „Stopp“ drücken.";
  },
  schliesseMedien() {
    Aufnahme.stoppe();
    if ($("medien-dialog").open) $("medien-dialog").close();
  },
  // Fremdwort hörbar machen: eigene Aufnahme, sonst die Stimme des Geräts
  spreche(karte, sprache) {
    this.verstumme();
    const nr = this.wiedergabe, fertig = () => { if (nr === this.wiedergabe) this.zeigeWiedergabe(false); };
    this.zeigeWiedergabe(true);
    if (karte.ton) Medien.spiele(karte.ton, fertig).then(ok => { if (!ok) Stimme.sprich(karte.fremd, sprache, fertig); });
    else Stimme.sprich(karte.fremd, sprache, fertig);
  },
  // Ein Tippen auf den Lautsprecher während der Wiedergabe hält sie an
  spieleOderStoppe(karte, sprache) {
    if (this.spielt) this.verstumme(); else this.spreche(karte, sprache);
  },
  hoerbar: (karte, sprache) => !!karte.ton || Stimme.kann(sprache),
  verstumme() {
    this.wiedergabe = (this.wiedergabe || 0) + 1;       // Rückmeldungen früherer Wiedergaben zählen nicht mehr
    this.zeigeWiedergabe(false);
    Stimme.stoppe();
    if (Medien.spieler) Medien.spieler.pause();
  },
  // Sichtbar machen, dass gerade etwas abgespielt wird: Lautsprecher werden zu Stopp-Knöpfen und pulsieren
  zeigeWiedergabe(an) {
    this.spielt = an;
    document.body.classList.toggle("spielt", an);
    ["btn-frage-vorlesen", "btn-loesung-vorlesen", "btn-hoeren", "md-abspielen"].forEach(id => {
      const b = $(id);
      if (!b.dataset.ruhe) b.dataset.ruhe = b.textContent;
      b.textContent = an ? (b.classList.contains("vorlesen") ? "■" : "■ Stopp") : b.dataset.ruhe;
      b.setAttribute("aria-label", an ? "Wiedergabe anhalten" : b.dataset.ruheLabel || b.dataset.ruhe);
      if (b.classList.contains("vorlesen")) b.title = an ? "Wiedergabe anhalten" : "Vorlesen";
    });
  },

  /* ---------------------------------------------------------------- Weitergeben */
  async teileLink() {
    const l = this.offen, paket = Weitergabe.paket(l);
    if (!paket.karten.length) { this.meldung("Die Liste ist noch leer."); return; }
    const link = location.origin + location.pathname + "#liste=" + await Weitergabe.kodiere(paket);
    let kopiert = false;
    try { await navigator.clipboard.writeText(link); kopiert = true; } catch (e) { /* ohne Zwischenablage */ }
    this.dialog("Als Link weitergeben", `<p>${kopiert ? "Der Link ist kopiert." : "Diesen Link kopieren:"} Wer ihn öffnet, bekommt die Liste ` +
      `„${esc(l.name || "Ohne Namen")}“ mit ${paket.karten.length} Vokabeln – ohne den eigenen Lernstand.</p>` +
      `<textarea readonly rows="4">${esc(link)}</textarea>` +
      (Weitergabe.hatMedien(l) ? "<p><strong>Eigene Fotos und Aufnahmen sind nicht im Link</strong> (dafür wäre er viel zu lang). " +
        "Sie gehen mit „Als Datei speichern“ mit. Symbole sind im Link enthalten.</p>" : "") +
      `<p class="dezent klein">Die Liste steckt im Link selbst (hinter dem #) und wird nicht an den Server übertragen.</p>`,
      [{ text: "Schließen", primaer: true }]);
    const feld = $("dialog-inhalt").querySelector("textarea"); feld.focus(); feld.select();
  },
  async teileDatei() {
    const paket = await Weitergabe.paketMitMedien(this.offen);
    if (!paket.karten.length) { this.meldung("Die Liste ist noch leer."); return; }
    this.gibDatei(paket, this.offen.name || "vokabeln");
  },
  // Ausgewählte Listen in einer Datei, mit Fotos und Aufnahmen; eine einzelne Liste im gewohnten Format
  async teileAuswahl() {
    const listen = this.d.listen.filter(l => this.gewaehlt.has(l.id) && l.karten.some(k => k.fremd || k.deutsch));
    if (!listen.length) { this.meldung("Die ausgewählten Listen sind leer."); return; }
    if (listen.length === 1) { this.gibDatei(await Weitergabe.paketMitMedien(listen[0]), listen[0].name || "vokabeln"); return; }
    this.gibDatei(await Weitergabe.sammlung(listen), `${listen.length} Vokabellisten`);
  },
  // Mit vielen Fotos dauert das Zusammenstellen einen Moment: Knopf solange sperren und Bescheid geben
  async beschaeftigt(knopf, arbeit) {
    if (knopf.disabled) return;
    const text = knopf.textContent;
    knopf.disabled = true; knopf.textContent = "Wird vorbereitet …";
    try { await arbeit(); } finally { knopf.disabled = false; knopf.textContent = text; }
  },
  async gibDatei(paket, titel) {
    const name = titel.replace(/[^\wäöüÄÖÜß -]+/g, "").trim().replace(/\s+/g, "-").slice(0, 60) || "vokabeln";
    const datei = new File([JSON.stringify(paket, null, 1)], `${name}.vokabeln.json`, { type: "application/json" });
    if (/iPad|iPhone|iPod/.test(navigator.userAgent) && navigator.canShare && navigator.canShare({ files: [datei] })) {
      try { await navigator.share({ files: [datei], title: datei.name }); return; } catch (e) { if (e && e.name === "AbortError") return; }
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(datei); a.download = datei.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  },
  oeffneDatei() {
    const eingabe = document.createElement("input");
    eingabe.type = "file"; eingabe.accept = ".json,application/json,.csv,text/csv,.tsv,.txt,text/plain";
    eingabe.addEventListener("change", async () => {
      const f = eingabe.files[0]; if (!f) return;
      if (f.size > 60e6) { this.meldung("Die Datei ist zu groß für eine Vokabelliste."); return; }
      const text = Tabelle.dekodiere(await f.arrayBuffer());
      let d;
      try { d = JSON.parse(text); } catch (e) { d = null; }
      if (!d) { this.liesTabelle(text, f.name); return; }      // keine JSON-Datei: als Tabelle versuchen
      let listen;
      try { listen = await Weitergabe.alsListen(d); }
      catch (e) { this.meldung("Diese Datei ist keine Vokabelliste. (Eine Sicherung aller Listen lädt man unten mit „Daten laden“.)"); return; }
      this.uebernimm(...listen);
    });
    eingabe.click();
  },
  // Tabelle einlesen: Vorschau mit Name, Sprache, Überschrift ja/nein und Spaltentausch, dann als neue Liste übernehmen
  liesTabelle(text, dateiname) {
    const lesung = Tabelle.lies(text);
    if (!Tabelle.karten(lesung, false, false).length) {
      this.meldung("In der Datei wurde keine Zeile mit Fremdsprache und Deutsch gefunden (Spalten getrennt mit ; , oder Tabulator).");
      return;
    }
    const sprache = lesung.sprache || (this.d.listen.length ? this.d.listen[this.d.listen.length - 1].sprache : "en");
    const name = dateiname.replace(/\.(csv|tsv|txt)$/i, "").replace(/[_]+/g, " ").slice(0, 60);
    const optionen = Object.entries(SPRACHEN).map(([k, v]) => `<option value="${k}"${k === sprache ? " selected" : ""}>${esc(v.name)}</option>`).join("");
    this.dialog("Tabelle einlesen",
      `<label class="feld"><span>Name der Liste</span><input type="text" id="tab-name" maxlength="80" value="${esc(name)}"></label>
       <label class="feld"><span>Sprache</span><select id="tab-sprache">${optionen}</select></label>
       <label><input type="checkbox" id="tab-kopf"${lesung.istKopf ? " checked" : ""}> Erste Zeile ist eine Überschrift</label>
       <label><input type="checkbox" id="tab-tauschen"> Spalten tauschen (Deutsch steht vorne)</label>
       <p class="dezent klein" id="tab-anzahl"></p>
       <table class="tabelle tab-vorschau"><thead><tr><th>Fremdsprache</th><th>Deutsch</th><th>Zusatz</th></tr></thead>
         <tbody id="tab-vorschau"></tbody></table>`,
      [{ text: "Abbrechen" }, { text: "Als neue Liste übernehmen", primaer: true, aktion: () => {
        const l = Daten.liste({ name: $("tab-name").value.trim() || name || "Eingelesene Liste", sprache: $("tab-sprache").value,
          karten: Tabelle.karten(lesung, $("tab-kopf").checked, $("tab-tauschen").checked) }, false);
        l.id = neueId();
        this.uebernimm(l);
      } }]);
    const vorschau = () => {
      const karten = Tabelle.karten(lesung, $("tab-kopf").checked, $("tab-tauschen").checked);
      $("tab-anzahl").textContent = `${karten.length} ${karten.length === 1 ? "Vokabel" : "Vokabeln"} erkannt – Vorschau der ersten:`;
      $("tab-vorschau").innerHTML = karten.slice(0, 4).map(k =>
        `<tr><td>${esc(k.fremd)}</td><td>${esc(k.deutsch)}</td><td>${esc(k.zusatz)}</td></tr>`).join("");
    };
    ["tab-kopf", "tab-tauschen"].forEach(id => $(id).addEventListener("change", vorschau));
    vorschau();
  },
  async ladeAusLink() {
    const t = location.hash.match(/^#liste=([\w-]+)$/); if (!t) return;
    history.replaceState(null, "", location.pathname + location.search);
    let liste;
    try { liste = await Weitergabe.alsListe(await Weitergabe.dekodiere(t[1])); }
    catch (e) { this.meldung("Der Link enthält keine lesbare Vokabelliste."); return; }
    this.dialog("Liste übernehmen?", `<p>„${esc(liste.name)}“ (${esc(SPRACHEN[liste.sprache].name)}, ${liste.karten.length} Vokabeln) ` +
      "kommt als neue Liste dazu. Vorhandene Listen bleiben unverändert.</p>", [
      { text: "Abbrechen" }, { text: "Übernehmen", primaer: true, aktion: () => this.uebernimm(liste) }]);
  },
  // Neue Listen anhängen; gleiche Namen bekommen eine Nummer, vorhandene Listen bleiben unverändert
  uebernimm(...listen) {
    const platz = GRENZEN.listen - this.d.listen.length, neu = listen.slice(0, Math.max(0, platz));
    const namen = new Set(this.d.listen.map(l => l.name));
    neu.forEach(liste => {
      let name = liste.name, n = 2;
      while (namen.has(name)) name = `${liste.name} (${n++})`;
      liste.name = name;
      namen.add(name);
      this.d.listen.push(liste);
    });
    if (neu.length) { this.speichere(); this.zeigeListen(); }
    this.meldung(neu.length < listen.length ? `Es sind höchstens ${GRENZEN.listen} Listen möglich` +
      (neu.length ? ` – ${neu.length} von ${listen.length} übernommen.` : ".")
      : neu.length === 1 ? `„${neu[0].name}“ übernommen.` : `${neu.length} Listen übernommen.`);
  },

  /* ---------------------------------------------------------------- Einstellungen */
  zeigeEinstellungen(ids) {
    this.uebenIds = ids;
    const listen = ids.map(id => this.liste(id)).filter(Boolean);
    const sprachen = [...new Set(listen.map(l => l.sprache))];
    const name = sprachen.length === 1 && sprachen[0] !== "xx" ? SPRACHEN[sprachen[0]].name : "Fremdsprache";
    document.querySelectorAll("[data-sprache-name]").forEach(s => { s.textContent = name; });
    $("einstellungen-listen").textContent = (listen.length === 1 ? "Liste: " : "Listen: ") + listen.map(l => l.name || "Ohne Namen").join(", ");
    const e = this.d.einstellungen;
    document.querySelectorAll("[name=richtung]").forEach(c => { c.checked = e.richtungen.includes(c.value); });
    document.querySelector(`[name=antwort][value=${e.antwort}]`).checked = true;
    document.querySelector(`[name=auswahl][value=${e.auswahl}]`).checked = true;
    $("umfang").value = String(e.umfang);
    $("vorlesen").checked = e.vorlesen;
    $("bild-zeigen").checked = e.bildZeigen;
    this.zeigeVorlesenHinweis();
    this.zeigeRichtungHinweis();
    // Zuletzt nur „Bild →“ geübt, diese Listen haben aber keine Bilder: dann wenigstens die erste Richtung
    if (!document.querySelector("[name=richtung]:checked")) {
      document.querySelector("[name=richtung][value=fd]").checked = true;
      this.zeigeRichtungHinweis();
    }
    this.zeige("einstellungen");
    $("btn-start").focus();
  },
  uebenListen() { return (this.uebenIds || []).map(id => this.liste(id)).filter(Boolean); },
  // Wie viele Vokabeln haben ein Bild bzw. sind hörbar? Danach richten sich „Bild →“ und „Hören →“.
  zaehleMedien() {
    let bild = 0, ton = 0, eigen = 0;
    this.uebenListen().forEach(l => l.karten.forEach(k => {
      if (!k.fremd.trim() || !k.deutsch.trim()) return;
      if (k.bild || k.symbol) bild++;
      if (k.ton) eigen++;
      if (this.hoerbar(k, l.sprache)) ton++;
    }));
    return { bild, ton, eigen };
  },
  zeigeRichtungHinweis() {
    const n = this.zaehleMedien(), teile = [];
    const bf = document.querySelector("[name=richtung][value=bf]"), hf = document.querySelector("[name=richtung][value=hf]");
    bf.disabled = !n.bild; hf.disabled = !n.ton;
    if (bf.disabled) bf.checked = false;
    if (hf.disabled) hf.checked = false;
    teile.push(n.bild ? `${n.bild} ${n.bild === 1 ? "Vokabel hat" : "Vokabeln haben"} ein Bild oder Symbol.`
      : "Bilder und Symbole lassen sich beim Bearbeiten der Liste über „Bild/Ton“ hinzufügen.");
    if (!n.ton) teile.push("Für „Hören“ fehlt eine Stimme auf dem Gerät – eigene Aufnahmen gehen ebenfalls über „Bild/Ton“.");
    else if (n.eigen) teile.push(`${n.eigen} ${n.eigen === 1 ? "Vokabel hat" : "Vokabeln haben"} eine eigene Aufnahme.`);
    $("richtung-hinweis").textContent = teile.join(" ");
    const keine = ![...document.querySelectorAll("[name=richtung]")].some(c => c.checked);
    $("btn-start").disabled = keine;
    if (keine) $("richtung-hinweis").textContent = "Bitte mindestens eine Art auswählen. " + $("richtung-hinweis").textContent;
  },
  zeigeVorlesenHinweis() {
    if (!this.uebenIds) return;
    const sprachen = [...new Set(this.uebenListen().map(l => l.sprache))];
    const ohne = sprachen.filter(s => !Stimme.kann(s)).map(s => SPRACHEN[s].name);
    const eigen = this.zaehleMedien().eigen;
    $("vorlesen").disabled = ohne.length === sprachen.length && !eigen;
    const gruende = sprachen.filter(s => !Stimme.kann(s)).map(s => Stimme.grund(s)).join(" ");
    $("vorlesen-hinweis").textContent = ohne.length ? gruende + (eigen ? " Eigene Aufnahmen werden abgespielt." : "")
      : eigen ? "Abgespielt wird die eigene Aufnahme, sonst die Stimme des Geräts." : "Vorgelesen wird mit der Stimme des Geräts.";
    if (!$("ansicht-einstellungen").hidden) this.zeigeRichtungHinweis();
  },
  leseEinstellungen() {
    const wert = n => document.querySelector(`[name=${n}]:checked`).value;
    const richtungen = [...document.querySelectorAll("[name=richtung]:checked")].map(c => c.value);
    Object.assign(this.d.einstellungen, { richtungen: richtungen.length ? richtungen : ["fd"], antwort: wert("antwort"), auswahl: wert("auswahl"),
      umfang: Number($("umfang").value), vorlesen: $("vorlesen").checked, bildZeigen: $("bild-zeigen").checked });
    this.speichere();
  },

  /* ---------------------------------------------------------------- Abfrage */
  // Fragen zusammenstellen: je Karte eine der gewählten Richtungen, nur vollständige Karten, ggf. nur fällige.
  // „Bild →“ nur bei Karten mit Bild oder Symbol, „Hören →“ nur bei hörbaren Karten.
  stelleZusammen(ids, e, jetzt = Date.now()) {
    const fragen = [];
    ids.map(id => this.liste(id)).filter(Boolean).forEach(l => l.karten.forEach(k => {
      if (!k.fremd.trim() || !k.deutsch.trim()) return;
      let richtungen = e.richtungen.filter(r => r === "bf" ? k.bild || k.symbol : r === "hf" ? this.hoerbar(k, l.sprache) : true);
      if (e.auswahl === "faellig") richtungen = richtungen.filter(r => Kasten.faellig(k.stand[r], jetzt));
      if (!richtungen.length) return;
      fragen.push({ karte: k, liste: l, richtung: richtungen[Math.floor(Math.random() * richtungen.length)] });
    }));
    mischen(fragen);
    return e.umfang ? fragen.slice(0, e.umfang) : fragen;
  },
  starte(ids, ohneWertung = false, vorgabe = null) {
    const e = this.d.einstellungen;
    const fragen = vorgabe || this.stelleZusammen(ids, e);
    if (!fragen.length) {
      const leer = ids.every(id => !(this.liste(id) || { karten: [] }).karten.some(k => k.fremd.trim() && k.deutsch.trim()));
      const passend = !leer && this.stelleZusammen(ids, { ...e, auswahl: "alle" }).length > 0;
      this.dialog("Nichts zu üben", leer ? "<p>Die Liste enthält noch keine vollständige Vokabel.</p>"
        : !passend ? "<p>Für die gewählte Art der Abfrage passt keine Vokabel (z. B. fehlen Bilder oder Aufnahmen).</p>"
        : "<p>Heute ist nichts fällig – sehr gut! Trotzdem üben, z. B. vor einem Test?</p>",
        !passend ? [{ text: "OK", primaer: true }] : [{ text: "Nein" }, { text: "Alle üben", primaer: true, aktion: () => {
          this.d.einstellungen.auswahl = "alle"; this.speichere(); this.starte(ids); } }]);
      return;
    }
    this.runde = { ids, fragen, nr: 0, gesamt: fragen.length, richtig: 0, falsch: [], ohneWertung, wiederholt: new Set() };
    fragen.forEach(f => { if (f.karte.ton) Medien.url(f.karte.ton); if (f.karte.bild) Medien.url(f.karte.bild); });  // vorab bereitlegen
    this.zeige("abfrage");
    $("abfrage-tasten").textContent = e.antwort === "tippen"
      ? "Eingabetaste: prüfen bzw. weiter." : "Leertaste: Lösung zeigen · G: gewusst · N: nicht gewusst.";
    this.zeigeFrage();
  },
  frage() { return this.runde.fragen[this.runde.nr]; },
  zeigeFrage() {
    this.verstumme();                                      // was von der letzten Frage noch läuft, endet hier
    const r = this.runde, f = this.frage(), e = this.d.einstellungen, k = f.karte, richtung = f.richtung;
    const sprache = f.liste.sprache, sName = SPRACHEN[sprache].name, fremdName = sprache === "xx" ? "Fremdsprache" : sName;
    const zeigeFremd = richtung === "fd", fremdAntwort = !zeigeFremd;
    $("fortschritt-balken").style.width = `${Math.round(100 * r.nr / r.fragen.length)}%`;
    $("fortschritt-text").textContent = `${Math.min(r.nr + 1, r.fragen.length)} von ${r.fragen.length}`;
    $("frage-richtung").textContent = { fd: `${fremdName} → Deutsch`, df: `Deutsch → ${fremdName}`,
      bf: `Bild → ${fremdName}`, hf: `Hören → ${fremdName} (Diktat)` }[richtung];
    const text = { fd: k.fremd, df: k.deutsch }[richtung] || "";
    $("frage-text").textContent = text;
    $("frage-text").parentElement.hidden = !text;
    $("frage-text").lang = zeigeFremd ? this.sprachcode(sprache) : "de";
    $("btn-frage-vorlesen").hidden = !(zeigeFremd && this.hoerbar(k, sprache));
    $("btn-hoeren").hidden = richtung !== "hf";
    this.zeigeFrageBild(richtung === "bf" || e.bildZeigen ? k : null);
    $("ergebnis").hidden = true;
    const tippen = e.antwort === "tippen";
    $("tipp-bereich").hidden = !tippen;
    $("karte-bereich").hidden = tippen;
    const feld = $("antwort");
    feld.value = ""; feld.className = ""; feld.disabled = false; feld.lang = fremdAntwort ? this.sprachcode(sprache) : "de";
    feld.placeholder = fremdAntwort ? `auf ${sprache === "xx" ? "…" : sName}` : "auf Deutsch";
    this.zeichenLeiste($("zeichen-abfrage"), fremdAntwort ? SPRACHEN[sprache].zeichen : "");
    $("btn-pruefen").disabled = false; $("btn-weiss-nicht").disabled = false;
    if (tippen) feld.focus(); else $("btn-umdrehen").focus();
    if (richtung === "hf" || (zeigeFremd && e.vorlesen)) this.spreche(k, sprache);
  },
  // Foto oder Symbol über der Frage (bei „Bild →“ ist es die Frage selbst)
  async zeigeFrageBild(k) {
    const ziel = $("frage-bild");
    ziel.hidden = !k || (!k.bild && !k.symbol);
    ziel.innerHTML = "";
    if (ziel.hidden) return;
    if (!k.bild) { ziel.innerHTML = `<span class="symbol" role="img" aria-label="Symbol zur Vokabel">${esc(k.symbol)}</span>`; return; }
    const img = document.createElement("img");
    img.alt = "Bild zur Vokabel";
    ziel.appendChild(img);
    img.src = await Medien.url(k.bild);
  },
  sprachcode: s => ({ en: "en", fr: "fr", es: "es", la: "la" }[s] || ""),
  // Eingetippte Antwort prüfen
  pruefe(weissNicht = false) {
    const f = this.frage(), deutsch = f.richtung === "fd";
    const loesung = deutsch ? f.karte.deutsch : f.karte.fremd;
    const urteil = weissNicht ? { status: "falsch", hinweis: "" } : Pruefung.pruefe($("antwort").value, loesung, f.liste.sprache, deutsch);
    $("antwort").disabled = true; $("btn-pruefen").disabled = true; $("btn-weiss-nicht").disabled = true;
    $("antwort").className = urteil.status;
    const texte = { richtig: "Richtig!", fast: urteil.hinweis, falsch: weissNicht ? "Lösung:" : `${urteil.hinweis || "Leider falsch."} Richtig ist:` };
    this.zeigeLoesung(urteil.status, texte[urteil.status]);
    // Bei „fast“ entscheiden die Lernenden selbst; der Fokus liegt auf „falsch“, damit zweimal Eingabe nichts durchwinkt
    if (urteil.status === "fast") { $("knoepfe-fast").hidden = false; $("btn-fast-falsch").focus(); }
    else { this.werte(urteil.status === "richtig"); $("knoepfe-weiter").hidden = false; $("btn-weiter").focus(); }
  },
  zeigeLoesung(status, text) {
    const f = this.frage(), k = f.karte, deutsch = f.richtung === "fd";
    $("ergebnis").hidden = false;
    $("ergebnis").className = "ergebnis " + status;
    $("ergebnis-urteil").textContent = text;
    $("ergebnis-loesung").textContent = deutsch ? k.deutsch : k.fremd;
    $("ergebnis-loesung").lang = deutsch ? "de" : this.sprachcode(f.liste.sprache);
    $("ergebnis-deutsch").textContent = f.richtung === "bf" || f.richtung === "hf" ? k.deutsch : "";   // bei Bild und Hören auch die Bedeutung
    $("btn-loesung-vorlesen").hidden = deutsch || !this.hoerbar(k, f.liste.sprache);
    $("ergebnis-zusatz").textContent = k.zusatz;
    ["knoepfe-weiter", "knoepfe-fast", "knoepfe-selbst"].forEach(id => { $(id).hidden = true; });
    if (!deutsch && f.richtung !== "hf" && this.d.einstellungen.vorlesen) this.spreche(k, f.liste.sprache);
  },
  umdrehen() {
    $("karte-bereich").hidden = true;
    this.zeigeLoesung("offen", "Gewusst?");
    $("knoepfe-selbst").hidden = false;
    $("btn-gewusst").focus();
  },
  // Antwort werten: Lernstand nur bei der ersten Antwort ändern; falsche Karten kommen am Ende der Runde noch einmal
  werte(gewusst) {
    const r = this.runde, f = this.frage();
    if (!r.wiederholt.has(f)) {
      if (gewusst) r.richtig++; else r.falsch.push(f);
      if (!r.ohneWertung) { f.karte.stand[f.richtung] = Kasten.nachAntwort(f.karte.stand[f.richtung], gewusst); this.speichere(); }
    }
    if (!gewusst && !r.wiederholt.has(f)) { r.wiederholt.add(f); r.fragen.push(f); }
  },
  weiter() {
    const r = this.runde;
    r.nr++;
    if (r.nr >= r.fragen.length) this.zeigeEnde(); else this.zeigeFrage();
  },
  entscheide(gewusst) { this.werte(gewusst); this.weiter(); },

  /* ---------------------------------------------------------------- Ende der Runde */
  zeigeEnde() {
    const r = this.runde, n = r.gesamt;
    this.zeige("ende");
    $("ende-titel").textContent = r.richtig === n ? "Alles gewusst!" : `${r.richtig} von ${n} gewusst`;
    $("ende-text").textContent = r.falsch.length ? "Diese Vokabeln waren beim ersten Mal noch nicht sicher:" : "";
    $("ende-falsch").innerHTML = r.falsch.map(f => `<li><strong>${esc(f.karte.fremd)}</strong> – ${esc(f.karte.deutsch)}</li>`).join("");
    $("btn-falsche-ueben").hidden = !r.falsch.length;
    // fällig in den gewählten Abfragearten (bei „Bild →“ also nur Vokabeln mit Bild)
    const rest = this.stelleZusammen(r.ids, { ...this.d.einstellungen, auswahl: "faellig", umfang: 0 }).length;
    $("btn-weiter-ueben").hidden = this.d.einstellungen.auswahl === "faellig" && rest === 0;
    $("ende-kasten").textContent = r.ohneWertung ? "Diese Runde hat den Karteikasten nicht verändert."
      : rest ? `Noch ${rest} fällige Vokabeln in diesen Listen.` : "Für heute ist in diesen Listen nichts mehr fällig.";
    ($("btn-falsche-ueben").hidden ? $("btn-weiter-ueben") : $("btn-falsche-ueben")).focus();
  },
  uebeFalsche() {
    const r = this.runde;
    this.starte(r.ids, true, mischen(r.falsch.map(f => ({ karte: f.karte, liste: f.liste, richtung: f.richtung }))));
  },

  /* ---------------------------------------------------------------- Hinweise: installieren, sichern */
  zeigeHinweise() {
    const api = window.browserwerkzeuge, jetzt = Date.now();
    const daten = this.d.listen.some(l => l.karten.length);
    // gleich beim ersten Öffnen zeigen: Auf iPad und iPhone hat die installierte App einen eigenen Speicher
    $("hinweis-app").hidden = !api || api.istApp() || jetzt - this.d.hinweisAppAus < 7 * TAG;
    $("hinweis-app-umzug").textContent = daten
      ? "Auf iPad und iPhone hat die App einen eigenen Speicher. Vorhandene Listen samt Lernstand nimmt man mit: " +
        "hier unten „Daten sichern“, dann in der App „Daten laden“."
      : "Am besten gleich jetzt, vor den ersten Listen: Auf iPad und iPhone hat die App einen eigenen Speicher.";
    const seit = this.d.gesichert || this.d.angelegt, tage = Math.floor((jetzt - seit) / TAG);
    const faellig = daten && tage >= 14 && jetzt - this.d.hinweisSicherungAus > 3 * TAG;
    $("hinweis-sicherung").hidden = !api || !faellig;
    $("hinweis-sicherung-text").textContent = this.d.gesichert
      ? `Die letzte Sicherung der Listen ist ${tage} Tage alt. Eine Sicherungsdatei schützt vor Verlust, z. B. bei einem neuen Gerät.`
      : "Die Listen wurden noch nie gesichert. Eine Sicherungsdatei schützt vor Verlust, z. B. bei einem neuen Gerät.";
  },

  /* ---------------------------------------------------------------- Ereignisse */
  binde() {
    const klick = (id, f) => $(id).addEventListener("click", f);
    klick("btn-neue-liste", () => this.neueListe());
    klick("btn-erste-liste", () => this.neueListe());
    klick("btn-beispiel", async () => { const l = await Weitergabe.alsListe(BEISPIEL); this.uebernimm(l); this.oeffneListe(l.id); });
    klick("btn-datei-oeffnen", () => this.oeffneDatei());
    klick("btn-ueben", () => this.zeigeEinstellungen([...this.gewaehlt]));
    klick("btn-auswahl-datei", ev => this.beschaeftigt(ev.currentTarget, () => this.teileAuswahl()));
    $("listen").addEventListener("click", ev => {
      const li = ev.target.closest("li"); if (!li) return;
      if (ev.target.closest("[data-ueben]")) this.zeigeEinstellungen([li.dataset.id]);
      else if (ev.target.closest("[data-bearbeiten]")) this.oeffneListe(li.dataset.id);
      else if (ev.target.matches("input[type=checkbox]")) {
        if (ev.target.checked) this.gewaehlt.add(li.dataset.id); else this.gewaehlt.delete(li.dataset.id);
        this.zeigeAuswahl();
      }
    });
    document.querySelectorAll("[data-zurueck]").forEach(b => b.addEventListener("click", () => this.zeigeListen()));
    this.bindeListe();
    this.bindeAbfrage();
    this.bindeHinweise();
    klick("btn-design", () => {
      const neu = document.documentElement.dataset.design === "dunkel" ? "hell" : "dunkel";
      this.setzeDesign(neu);
      try { localStorage.setItem(DESIGN, neu === "dunkel" ? "dark" : "light"); } catch (e) { /* ohne Speicher */ }
    });
  },
  bindeListe() {
    $("liste-name").addEventListener("input", ev => { this.offen.name = ev.target.value.slice(0, 80); this.speichere(); });
    $("liste-sprache").addEventListener("change", ev => { this.offen.sprache = ev.target.value; this.speichere(); this.zeigeSprache(); });
    $("zeilen").addEventListener("input", ev => { if (ev.target.matches("input[data-feld]")) this.aendereZeile(ev.target); });
    $("zeilen").addEventListener("click", ev => { const b = ev.target.closest("[data-loeschen]"); if (b) this.loescheZeile(b); });
    $("zeilen").addEventListener("keydown", ev => this.tasteInTabelle(ev));
    $("zeilen").addEventListener("focusin", ev => { if (ev.target.matches("input")) this.letztesFeld = ev.target; });
    $("einfuegen-text").addEventListener("input", ev => {
      const n = this.zerlege(ev.target.value).length;
      $("einfuegen-vorschau").textContent = ev.target.value.trim() ? `${n} ${n === 1 ? "Vokabel" : "Vokabeln"} erkannt` : "";
    });
    $("btn-einfuegen").addEventListener("click", () => this.fuegeEin());
    $("btn-liste-ueben").addEventListener("click", () => this.zeigeEinstellungen([this.offen.id]));
    $("btn-teilen-link").addEventListener("click", () => this.teileLink());
    $("btn-teilen-datei").addEventListener("click", ev => this.beschaeftigt(ev.currentTarget, () => this.teileDatei()));
    $("btn-liste-loeschen").addEventListener("click", () => this.loescheListe());
    $("btn-lernstand-zurueck").addEventListener("click", () => this.setzeLernstandZurueck());
    this.bindeMedien();
    // Sonderzeichen: an der Schreibmarke des zuletzt benutzten Feldes einsetzen
    document.addEventListener("pointerdown", ev => { if (ev.target.closest("[data-zeichen]")) ev.preventDefault(); });
    document.addEventListener("click", ev => {
      const b = ev.target.closest("[data-zeichen]"); if (!b) return;
      const feld = b.closest("#ansicht-abfrage") ? $("antwort") : this.letztesFeld;
      if (!feld || feld.disabled) return;
      feld.setRangeText(b.dataset.zeichen, feld.selectionStart ?? feld.value.length, feld.selectionEnd ?? feld.value.length, "end");
      feld.focus();
      feld.dispatchEvent(new Event("input", { bubbles: true }));
    });
  },
  bindeMedien() {
    $("zeilen").addEventListener("click", ev => { const b = ev.target.closest("[data-medien]"); if (b) this.oeffneMedien(b); });
    $("md-foto").addEventListener("click", () => this.waehleFoto());
    $("md-bild-weg").addEventListener("click", () => this.setzeMedium({ bild: "", symbol: "" }));
    ["md-symbole", "md-treffer"].forEach(id => $(id).addEventListener("click", ev => {
      const b = ev.target.closest("[data-symbol]"); if (b) this.setzeMedium({ symbol: b.dataset.symbol, bild: "" });
    }));
    $("md-suche").addEventListener("input", ev => this.sucheSymbol(ev.target.value));
    $("md-aufnehmen").addEventListener("click", () => this.nimmAuf());
    $("md-abspielen").addEventListener("click", () => this.spieleOderStoppe(this.mk, this.offen.sprache));
    $("md-ton-weg").addEventListener("click", () => {
      delete $("md-ton-hinweis").dataset.fest;
      this.setzeMedium({ ton: "" });
    });
    $("md-fertig").addEventListener("click", () => this.schliesseMedien());
    $("medien-dialog").addEventListener("close", () => { Aufnahme.stoppe(); this.verstumme(); });
  },
  bindeAbfrage() {
    $("btn-start").addEventListener("click", () => { this.leseEinstellungen(); this.starte(this.uebenIds); });
    $("btn-pruefen").addEventListener("click", () => this.pruefe());
    $("btn-weiss-nicht").addEventListener("click", () => this.pruefe(true));
    $("antwort").addEventListener("keydown", ev => { if (ev.key === "Enter") { ev.preventDefault(); this.pruefe(); } });
    $("btn-weiter").addEventListener("click", () => this.weiter());
    $("btn-fast-richtig").addEventListener("click", () => this.entscheide(true));
    $("btn-fast-falsch").addEventListener("click", () => this.entscheide(false));
    $("btn-umdrehen").addEventListener("click", () => this.umdrehen());
    $("btn-gewusst").addEventListener("click", () => this.entscheide(true));
    $("btn-nicht-gewusst").addEventListener("click", () => this.entscheide(false));
    ["btn-frage-vorlesen", "btn-loesung-vorlesen", "btn-hoeren"].forEach(id =>
      $(id).addEventListener("click", () => { const f = this.frage(); this.spieleOderStoppe(f.karte, f.liste.sprache); }));
    document.querySelectorAll("[name=richtung]").forEach(c => c.addEventListener("change", () => this.zeigeRichtungHinweis()));
    $("btn-abbrechen").addEventListener("click", () => this.zeigeListen());
    $("btn-falsche-ueben").addEventListener("click", () => this.uebeFalsche());
    $("btn-weiter-ueben").addEventListener("click", () => this.starte(this.runde.ids));
    // Tasten in der Abfrage (nicht im Eingabefeld): Karte umdrehen, gewusst / nicht gewusst
    document.addEventListener("keydown", ev => {
      if ($("ansicht-abfrage").hidden || ev.target.matches("input,textarea,select") || $("dialog").open || ev.ctrlKey || ev.metaKey) return;
      const k = ev.key.toLowerCase();
      if (!$("karte-bereich").hidden && k === " ") { ev.preventDefault(); this.umdrehen(); }
      else if (!$("knoepfe-selbst").hidden && (k === "g" || k === "n")) this.entscheide(k === "g");
    });
  },
  bindeHinweise() {
    const api = () => window.browserwerkzeuge;
    $("btn-installieren").addEventListener("click", () => api() && api().installieren());
    $("btn-sichern").addEventListener("click", () => api() && api().sichern());
    $("btn-hinweis-app-zu").addEventListener("click", () => { this.d.hinweisAppAus = Date.now(); this.speichere(); this.zeigeHinweise(); });
    $("btn-hinweis-sicherung-zu").addEventListener("click", () => { this.d.hinweisSicherungAus = Date.now(); this.speichere(); this.zeigeHinweise(); });
  },

  /* ---------------------------------------------------------------- Allgemeines */
  initDesign() {
    let gespeichert = null;
    try { gespeichert = localStorage.getItem(DESIGN); } catch (e) { /* ohne Speicher */ }
    const dunkel = gespeichert ? gespeichert === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    this.setzeDesign(dunkel ? "dunkel" : "hell");
  },
  setzeDesign(design) {
    document.documentElement.dataset.design = design;
    $("btn-design").textContent = design === "dunkel" ? "Hell" : "Dunkel";
  },
  // Meldung unten rechts, optional mit einem Knopf (z. B. „Rückgängig“)
  meldung(text, knopfText, aktion) {
    const m = $("meldung");
    m.textContent = text;
    if (knopfText) {
      const b = document.createElement("button");
      b.type = "button"; b.textContent = knopfText; b.style.marginLeft = "10px";
      b.addEventListener("click", () => { m.hidden = true; aktion(); });
      m.appendChild(b);
    }
    m.hidden = false;
    clearTimeout(this.meldungTimer);
    this.meldungTimer = setTimeout(() => { m.hidden = true; }, knopfText ? 8000 : 4000);
  },
  dialog(titel, html, knoepfe) {
    const d = $("dialog");
    $("dialog-titel").textContent = titel;
    $("dialog-inhalt").innerHTML = html;
    const leiste = $("dialog-knoepfe");
    leiste.innerHTML = "";
    knoepfe.forEach(k => {
      const b = document.createElement("button");
      b.type = "button"; b.textContent = k.text;
      if (k.primaer) b.className = "primaer"; else if (k.gefahr) b.className = "gefahr";
      b.addEventListener("click", () => { d.close(); if (k.aktion) k.aktion(); });
      leiste.appendChild(b);
    });
    d.showModal();
    // Bei gefährlichen Aktionen steht der Fokus auf „Abbrechen“, sonst auf dem Hauptknopf
    const ziel = knoepfe.some(k => k.gefahr) ? leiste.firstElementChild : leiste.lastElementChild;
    if (ziel) ziel.focus();
  }
};

document.addEventListener("DOMContentLoaded", () => App.init());
