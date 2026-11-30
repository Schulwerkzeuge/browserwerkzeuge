/* Vokabeltrainer: Bilder, Aufnahmen und Symbole · SPDX-License-Identifier: Apache-2.0 · © 2026 St.-Antonius-Gymnasium Lüdinghausen
 *
 * Medien  – eigene Fotos und Sprachaufnahmen in IndexedDB („browserwerkzeuge-vokabeln“, Speicher „medien“).
 *           Kennung = Prüfsumme des Inhalts (m-…), gleiche Inhalte werden nur einmal gespeichert.
 *           Fotos werden immer neu berechnet (höchstens 800 Pixel); Aufnahmen höchstens 8 Sekunden.
 *           Klappt IndexedDB nicht (z. B. privates Fenster), bleiben Medien bis zum Schließen im Arbeitsspeicher.
 * Aufnahme – Sprachaufnahme mit dem Mikrofon des Geräts (MediaRecorder).
 * Symbole  – Vorschläge aus der mitgelieferten Datei symbole.js (wird erst bei Bedarf geladen).
 * Nichts davon verlässt das Gerät.
 */
"use strict";

const MEDIEN_ID = /^m-[0-9a-f]{24}$/;
const BILD_MAX = 800, BILD_DATEI_MAX = 30 * 1024 * 1024, BILD_PIXEL_MAX = 40e6, TON_MAX = 2 * 1024 * 1024, TON_SEKUNDEN = 8;
const BILD_DATEN = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const TON_DATEN = /^data:audio\/(webm|ogg|mp4|mpeg|aac|x-m4a|wav)(;codecs=[\w.]+)?;base64,[A-Za-z0-9+/=]+$/;

const Medien = {
  db: null,               // Promise der Datenbank
  urls: new Map(),        // Kennung → Objekt-URL
  fluechtig: new Map(),   // Kennung → Blob (nur im Arbeitsspeicher)

  oeffne() {
    if (this.db) return this.db;
    this.db = new Promise((ok, fehler) => {
      if (!window.indexedDB) { fehler(new Error("kein IndexedDB")); return; }
      let anfrage;
      try { anfrage = indexedDB.open("browserwerkzeuge-vokabeln", 1); } catch (e) { fehler(e); return; }
      anfrage.onupgradeneeded = () => anfrage.result.createObjectStore("medien");
      anfrage.onsuccess = () => ok(anfrage.result);
      anfrage.onerror = () => fehler(anfrage.error);
      anfrage.onblocked = () => fehler(new Error("blockiert"));
    });
    this.db.catch(() => { this.db = null; });
    return this.db;
  },
  async vorgang(modus, arbeit) {
    const db = await this.oeffne();
    return new Promise((ok, fehler) => {
      const t = db.transaction("medien", modus);
      const ergebnis = arbeit(t.objectStore("medien"));
      t.oncomplete = () => ok(ergebnis && "result" in ergebnis ? ergebnis.result : undefined);
      t.onerror = () => fehler(t.error);
      t.onabort = () => fehler(t.error || new Error("abgebrochen"));
    });
  },

  // Foto/Bilddatei → neu berechnetes Bild (JPG, bei Grafiken PNG)
  async bildAus(datei) {
    if (!datei || !/^image\//.test(datei.type || "image/")) throw new Error("Das ist keine Bilddatei.");
    if (datei.size > BILD_DATEI_MAX) throw new Error("Die Bilddatei ist zu groß.");
    const url = URL.createObjectURL(datei);
    try {
      const img = new Image();
      await new Promise((ok, fehler) => {
        img.onload = ok;
        img.onerror = () => fehler(new Error("Das Bild kann dieser Browser nicht öffnen – bitte als JPG oder PNG speichern."));
        img.src = url;
      });
      let w = img.naturalWidth || 800, h = img.naturalHeight || 600;
      if (w * h > BILD_PIXEL_MAX) throw new Error("Das Bild ist zu groß.");
      const faktor = Math.min(1, BILD_MAX / Math.max(w, h));
      w = Math.max(1, Math.round(w * faktor)); h = Math.max(1, Math.round(h * faktor));
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      const g = c.getContext("2d");
      g.fillStyle = "#fff"; g.fillRect(0, 0, w, h);
      g.drawImage(img, 0, 0, w, h);
      const alsBlob = (typ, q) => new Promise(ok => { try { c.toBlob(ok, typ, q); } catch (e) { ok(null); } });
      // Fotos als JPG; Grafiken (PNG, GIF) auch als PNG versuchen – das bleibt bei Zeichnungen scharf und oft kleiner
      const jpg = await alsBlob("image/jpeg", 0.82), png = /png|gif/.test(datei.type) ? await alsBlob("image/png") : null;
      const blob = png && (!jpg || png.size <= jpg.size * 1.25) ? png : jpg;
      if (!blob) throw new Error("Das Bild konnte nicht übernommen werden.");
      return { blob, art: "bild" };
    } finally {
      URL.revokeObjectURL(url);
    }
  },
  tonAus(blob) {
    if (!blob || !/^audio\//.test(blob.type) || blob.size > TON_MAX || !blob.size) throw new Error("Die Aufnahme ist nicht verwendbar.");
    return { blob, art: "ton" };
  },

  async kennung(blob) {
    let bytes;
    try { bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer())); }
    catch (e) { bytes = crypto.getRandomValues(new Uint8Array(12)); }       // ohne sicheren Kontext: zufällig
    return "m-" + [...bytes.slice(0, 12)].map(b => b.toString(16).padStart(2, "0")).join("");
  },
  // Speichert ein Medium und liefert seine Kennung. Eine vorhandene Kennung wird nie überschrieben.
  // Klappt IndexedDB nicht, bleibt das Medium für diese Sitzung im Arbeitsspeicher.
  async lege(medium, vorgabe) {
    const id = MEDIEN_ID.test(vorgabe || "") ? vorgabe : await this.kennung(medium.blob);
    if (await this.blob(id)) return id;
    try {
      const daten = await medium.blob.arrayBuffer();   // als ArrayBuffer: Blobs in IndexedDB machen in älterem Safari Ärger
      await this.vorgang("readwrite", s => s.put({ daten, typ: medium.blob.type, art: medium.art, erstellt: Date.now() }, id));
    } catch (e) {
      this.fluechtig.set(id, medium.blob);
      if (!this.gewarnt) { this.gewarnt = true; App.meldung("Bilder und Aufnahmen können nicht dauerhaft gespeichert werden (Speicher voll oder privates Fenster?) – " +
        "sie bleiben nur bis zum Schließen erhalten."); }
    }
    return id;
  },
  async blob(id) {
    if (!MEDIEN_ID.test(id || "")) return null;
    if (this.fluechtig.has(id)) return this.fluechtig.get(id);
    try {
      const e = await this.vorgang("readonly", s => s.get(id));
      return e && e.daten ? new Blob([e.daten], { type: e.typ }) : null;
    } catch (e) { return null; }
  },
  async url(id) {
    if (this.urls.has(id)) return this.urls.get(id);
    const b = await this.blob(id);
    if (!b) return "";
    const u = URL.createObjectURL(b);
    this.urls.set(id, u);
    return u;
  },
  async alleKennungen() {
    let ids = [];
    try { ids = (await this.vorgang("readonly", s => s.getAllKeys())) || []; } catch (e) { /* ohne Datenbank */ }
    return [...new Set([...ids, ...this.fluechtig.keys()])];
  },
  async loesche(ids) {
    if (!ids.length) return;
    ids.forEach(id => { const u = this.urls.get(id); if (u) URL.revokeObjectURL(u); this.urls.delete(id); this.fluechtig.delete(id); });
    try { await this.vorgang("readwrite", s => ids.forEach(id => s.delete(id))); } catch (e) { /* beim nächsten Mal */ }
  },
  // Beim Start: Medien entfernen, auf die keine Vokabel mehr verweist. Einträge der letzten zwei Minuten bleiben
  // vorerst stehen – ein anderer Tab könnte gerade eine Vokabel mit neuem Foto speichern.
  async raeumeAuf(verweise) {
    const eintraege = [];
    try {
      await this.vorgang("readonly", s => {
        const c = s.openCursor();
        c.onsuccess = () => {
          const z = c.result; if (!z) return;
          eintraege.push({ id: z.key, erstellt: (z.value && z.value.erstellt) || 0 });
          z.continue();
        };
      });
    } catch (e) { return; }
    const grenze = Date.now() - 120000;
    await this.loesche(eintraege.filter(e => !verweise.has(e.id) && e.erstellt < grenze).map(e => e.id));
  },

  // Für Sicherung und Datei-Weitergabe: data:-Adresse; beim Einlesen wird alles geprüft, Bilder neu berechnet
  async alsDaten(id) {
    const b = await this.blob(id);
    if (!b) return "";
    const bytes = new Uint8Array(await b.arrayBuffer());
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return `data:${b.type};base64,${btoa(bin)}`;
  },
  // Unter der bisherigen Kennung ablegen – Listen und Sicherungen verweisen darauf
  async ausDaten(text, id) {
    if (typeof text !== "string" || text.length > 40 * 1024 * 1024 || !MEDIEN_ID.test(id || "")) return null;
    if (await this.blob(id)) return id;
    const bild = BILD_DATEN.test(text), ton = TON_DATEN.test(text);
    if (!bild && !ton) return null;
    const typ = text.slice(5, text.indexOf(";")).trim();
    const bin = atob(text.slice(text.indexOf(",") + 1));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const blob = new Blob([bytes], { type: typ });
    return this.lege(bild ? await this.bildAus(blob) : this.tonAus(blob), id);
  },
  // Medien aus einer Datei oder Sicherung übernehmen; liefert die Kennungen, die danach vorhanden sind
  async uebernimm(medien) {
    const da = new Set();
    if (!medien || typeof medien !== "object" || Array.isArray(medien)) return da;
    for (const [id, daten] of Object.entries(medien).slice(0, 4000)) {
      try { if (await this.ausDaten(daten, id)) da.add(id); } catch (e) { /* einzelnes Medium unlesbar */ }
    }
    return da;
  },

  // Abspielen; ist die Adresse schon bekannt, ohne Umweg – Safari spielt Ton nur direkt nach einem Tippen ab.
  // „fertig“ wird gerufen, wenn die Wiedergabe endet oder angehalten wird; liefert false, wenn sie nicht startete.
  spiele(id, fertig = () => {}) {
    const los = u => {
      if (!u) return Promise.resolve(false);
      if (this.spieler) this.spieler.pause();
      const a = this.spieler = new Audio(u);
      a.addEventListener("ended", fertig); a.addEventListener("pause", fertig);
      return a.play().then(() => true, () => false);
    };
    return this.urls.has(id) ? los(this.urls.get(id)) : this.url(id).then(los);
  }
};

/* ------------------------------------------------------------------ Sprachaufnahme */
const Aufnahme = {
  laeuft: null,           // { recorder, timer } während einer Aufnahme
  moeglich() {
    if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder)) return false;
    const regel = document.permissionsPolicy || document.featurePolicy;   // Website erlaubt das Mikrofon nicht (Permissions-Policy)
    return !(regel && regel.allowsFeature && !regel.allowsFeature("microphone"));
  },
  format() {
    const kandidaten = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm", "audio/ogg;codecs=opus"];
    return kandidaten.find(t => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || "";
  },
  // Startet die Aufnahme; das Versprechen liefert nach „stoppe()“ (oder nach 8 Sekunden) den Blob
  async starte(beiStopp) {
    const strom = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    const format = this.format();
    let recorder;
    try { recorder = format ? new MediaRecorder(strom, { mimeType: format, audioBitsPerSecond: 48000 }) : new MediaRecorder(strom); }
    catch (e) { strom.getTracks().forEach(t => t.stop()); throw e; }    // Mikrofon nicht eingeschaltet lassen
    const teile = [];
    recorder.ondataavailable = e => { if (e.data && e.data.size) teile.push(e.data); };
    recorder.onstop = () => {
      strom.getTracks().forEach(t => t.stop());
      clearTimeout(this.laeuft && this.laeuft.timer);
      this.laeuft = null;
      const typ = (recorder.mimeType || format || "audio/webm").split(";")[0];
      beiStopp(new Blob(teile, { type: typ }));
    };
    recorder.start();
    this.laeuft = { recorder, timer: setTimeout(() => this.stoppe(), TON_SEKUNDEN * 1000) };
  },
  stoppe() { if (this.laeuft && this.laeuft.recorder.state !== "inactive") this.laeuft.recorder.stop(); }
};

/* ------------------------------------------------------------------ Symbol-Vorschläge */
const FUELLWOERTER = new Set(("der die das den dem des ein eine einen einer sich und oder mit von vor auf aus bei für nach über unter " +
  "haben sein werden etwas jemand jemanden jemandem the and for with from into have been something someone").split(" "));
const Symbole = {
  liste: null,
  // symbole.js erst laden, wenn es gebraucht wird (rund 150 KB)
  lade() {
    if (this.laden) return this.laden;
    this.laden = new Promise((ok, fehler) => {
      if (window.VOKABEL_SYMBOLE) { ok(); return; }
      const s = document.createElement("script");
      s.src = "symbole.js"; s.onload = ok; s.onerror = () => { this.laden = null; fehler(new Error("Symbole nicht ladbar")); };
      document.head.appendChild(s);
    }).then(() => {
      this.liste = String(window.VOKABEL_SYMBOLE || "").split("\n").map(z => {
        const [zeichen, name, de, en] = z.split("|");
        const n = name.toLowerCase();
        return { zeichen, name, woerter: [n, ...`${de} ${en}`.split(" ")].filter(Boolean), imNamen: new Set(n.split(/[\s,:.-]+/)) };
      });
    });
    return this.laden;
  },
  // Suchwörter aus einer Vokabel: deutsche Bedeutungen ohne Artikel, bei Englisch auch das Fremdwort
  suchwoerter(karte, sprache) {
    const teile = [karte.deutsch, sprache === "en" ? karte.fremd : ""].join(",").toLowerCase()
      .replace(/\([^)]*\)/g, " ").split(/[,;/]+/);
    const aus = new Set();
    teile.forEach(t => t.trim().split(/\s+/).forEach(w => {
      w = w.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "");
      if (w.length >= 3 && !FUELLWOERTER.has(w)) aus.add(w);
    }));
    return [...aus];
  },
  // Treffer nach Güte: Name ist das Wort, Wort steht im Namen, Stichwort ist das Wort, Wortanfang,
  // zusammengesetztes Wort (Hundehütte → hund)
  suche(woerter, anzahl = 8) {
    if (!this.liste || !woerter.length) return [];
    const wertung = s => {
      let beste = 0;
      woerter.forEach(w => s.woerter.forEach(x => {
        if (x === w) beste = Math.max(beste, x === s.woerter[0] ? 5 : s.imNamen.has(w) ? 4 : 3);
        else if (w.length >= 3 && x.startsWith(w)) beste = Math.max(beste, 2);
        else if (x.length >= 4 && (w.startsWith(x) || w.endsWith(x))) beste = Math.max(beste, 1);
      }));
      return beste;
    };
    return this.liste.map((s, i) => ({ s, w: wertung(s), i })).filter(t => t.w > 0)
      .sort((a, b) => b.w - a.w || a.s.name.length - b.s.name.length || a.i - b.i)   // bei Gleichstand das schlichtere Symbol
      .slice(0, anzahl).map(t => t.s);
  }
};
