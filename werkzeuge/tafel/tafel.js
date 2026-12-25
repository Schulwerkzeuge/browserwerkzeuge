"use strict";
// SPDX-License-Identifier: Apache-2.0 · © 2026 St.-Antonius-Gymnasium Lüdinghausen
// Tafel: Arbeitsphasen mit Uhr, Aufgabe, Bild, Sozialform, Material-QR,
// Lärmampel und Murmelglas. Benötigt qr-kodierung.js (stellt QR.erzeuge bereit).
// Techniken: Ablauf und Murmelgläser im localStorage, Bilder in IndexedDB; die Uhr rechnet mit dem Zeitpunkt des
// Endes (Date.now), damit sie auch in einem Hintergrund-Tab nicht nachgeht; der Gong entsteht mit der Web Audio API;
// die Lärmampel misst den Pegel des Mikrofons im Browser (getUserMedia + AnalyserNode), es wird nichts aufgenommen.
//
// Aufbau dieser Datei (die Abschnitte tragen dieselben Überschriften – danach suchen):
//   Festwerte      SOZIALFORMEN, LAUTSTAERKEN, SYMBOLE, ZEITANZEIGEN, neuePhase()
//   Bilder         Objekt „Bilder“: Bild neu berechnen, in IndexedDB speichern, aufräumen, in Dateien aus- und einpacken
//   App            ein Objekt mit allem Übrigen, in dieser Reihenfolge:
//     Speichern              lade(), bereinige(), speichere(), Verweise auf Bilder
//     Planung: Phasen        Phasenkarten, Bild wählen und entfernen
//     Planung: Murmelgläser
//     Vorlagen               speichern, laden, als Datei weitergeben
//     Ereignisse             binde…(): verdrahtet Knöpfe, Tastatur und Fenster
//     Tafel                  Anzeige einer Phase, Uhr (tick), Zeitanzeige, Bild groß
//     Murmelglas an der Tafel   klein im Kopf, groß mit G; „Nur das Glas zeigen“
//     Ton                    Gong
//     Lärmampel              Mikrofon, nur lokal ausgewertet
//     Allgemeines            Design, Meldungen, Start (init)

const SPEICHER = "browserwerkzeuge-tafel";
const DESIGN = "browserwerkzeuge-theme";   // gemeinsam mit allen Tools: "dark" / "light"
const MAX_PHASEN = 30;
const $ = id => document.getElementById(id);

const SOZIALFORMEN = {
  "": "keine Angabe",
  einzel: "Einzelarbeit",
  partner: "Partnerarbeit",
  gruppe: "Gruppenarbeit",
  plenum: "Plenum"
};

// grenze: erlaubter Pegel in dB über der gemessenen Grundruhe.
// Erfahrungswerte – über den Empfindlichkeitsregler an der Tafel anpassbar.
const LAUTSTAERKEN = {
  aus:       { name: "keine Lärmampel" },
  stille:    { name: "Stille", grenze: 6 },
  fluestern: { name: "Flüstern", grenze: 12 },
  zimmer:    { name: "Zimmerlautstärke", grenze: 20 }
};

const GLAS_STANDARD = { groesse: 50, minuten: 1, murmeln: 0, gruenMs: 0, belohnung: "" };
const GLAS_FARBEN = ["#e05d5d", "#4f8fd9", "#46b37b", "#f0b429", "#9b6fd6", "#e98a3c", "#3bb3c4"];

// Einfache Personensymbole (k = Verkleinerung)
const person = (x, k = 1) => {
  const w = 5.5 * k, h = 7 * k;
  return `<circle cx="${x}" cy="${21 - h - 4.2 * k}" r="${3.2 * k}"/>` +
         `<path d="M${x - w} 21c0-${4 * k} ${2.5 * k}-${h} ${w}-${h}s${w} ${3 * k} ${w} ${h}z"/>`;
};
const SYMBOLE = {
  einzel: person(12),
  partner: person(7.5, 0.9) + person(16.5, 0.9),
  gruppe: person(4.5, 0.7) + person(12, 0.7) + person(19.5, 0.7),
  plenum: '<rect x="3" y="3" width="18" height="11" rx="1.5" fill="none" stroke="currentColor" stroke-width="2"/>' +
          '<path d="M8 21l4-7 4 7" fill="none" stroke="currentColor" stroke-width="2"/>'
};
const sozialSvg = art => (SYMBOLE[art] ? `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${SYMBOLE[art]}</svg>` : "");

const ZEITANZEIGEN = { gross: "groß", klein: "klein (oben)", aus: "ausgeblendet" };

function neuePhase(teil = {}) {
  return { titel: "", minuten: 10, zeitanzeige: "gross", sozialform: "einzel", aufgabe: "", fertig: "", link: "", laut: "aus", bild: "", ...teil };
}

// ------------------------------------------------ Bilder
// Ein Bild je Phase. Beim Einfügen wird es neu berechnet (längste Seite höchstens 1920 px): Das hält den
// Speicher klein und entfernt alle Metadaten (z. B. den Aufnahmeort von Fotos); SVG-Dateien werden dabei
// zu Pixelbildern, sodass aus einer Bilddatei kein Code mitkommt.
// Gespeichert wird in IndexedDB (der localStorage mit seinen etwa 5 MB ist für Bilder zu klein und wird von
// allen Werkzeugen derselben Adresse geteilt). Kennungen: „b-…“ = gespeichert, „f-…“ = nur für diese Sitzung.
const BILD_MAX = 1920;
const BILD_DATEI_MAX = 40 * 1024 * 1024;     // größere Dateien gar nicht erst öffnen
const BILD_PIXEL_MAX = 60e6;                 // 60 Megapixel (aktuelle Handy-Kameras haben 48) – schützt vor „Bildbomben“
const BILD_ID = /^[bf]-[0-9a-z]{8,64}$/;
const BILD_DATEN = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/;

const Bilder = {
  db: null,               // Promise der Datenbank (oder null, wenn IndexedDB fehlt)
  urls: new Map(),        // Kennung → Objekt-URL zum Anzeigen
  fluechtig: new Map(),   // Kennung → Blob (nur im Arbeitsspeicher)
  eigene: new Set(),      // in diesem Tab neu angelegt (für das Aufräumen)

  oeffne() {
    if (this.db) return this.db;
    this.db = new Promise((ok, fehler) => {
      if (!window.indexedDB) { fehler(new Error("kein IndexedDB")); return; }
      let anfrage;
      try { anfrage = indexedDB.open("browserwerkzeuge-tafel", 1); } catch (e) { fehler(e); return; }
      anfrage.onupgradeneeded = () => anfrage.result.createObjectStore("bilder");
      anfrage.onsuccess = () => ok(anfrage.result);
      anfrage.onerror = () => fehler(anfrage.error);
      anfrage.onblocked = () => fehler(new Error("blockiert"));
    });
    this.db.catch(() => { this.db = null; });
    return this.db;
  },

  // Eine IndexedDB-Transaktion; arbeit(store) stellt die Anfragen, das Ergebnis kommt, wenn alles geschrieben ist
  async vorgang(modus, arbeit) {
    const db = await this.oeffne();
    return new Promise((ok, fehler) => {
      const t = db.transaction("bilder", modus);
      const ergebnis = arbeit(t.objectStore("bilder"));
      t.oncomplete = () => ok(ergebnis && "result" in ergebnis ? ergebnis.result : undefined);
      t.onerror = () => fehler(t.error);
      t.onabort = () => fehler(t.error || new Error("abgebrochen"));
    });
  },

  // Datei/Blob → neu berechnetes Bild { blob, typ, breite, hoehe }
  async verarbeite(datei) {
    if (!datei || !/^image\//.test(datei.type || "image/")) throw new Error("Das ist keine Bilddatei.");
    if (datei.size > BILD_DATEI_MAX) throw new Error("Die Bilddatei ist zu groß (höchstens 40 MB).");
    const url = URL.createObjectURL(datei);
    try {
      const img = new Image();
      // „load“ liefert die Maße, bevor das Bild vollständig entpackt wird – so lassen sich riesige Bilder vorher abweisen
      await new Promise((ok, fehler) => {
        img.onload = ok;
        img.onerror = () => fehler(new Error("Das Bild kann dieser Browser nicht öffnen – bitte als JPG oder PNG speichern."));
        img.src = url;
      });
      let w = img.naturalWidth || 1600, h = img.naturalHeight || 1200;
      if (w * h > BILD_PIXEL_MAX) throw new Error("Das Bild ist zu groß (mehr als 60 Megapixel).");
      const faktor = Math.min(1, BILD_MAX / Math.max(w, h));
      w = Math.max(1, Math.round(w * faktor)); h = Math.max(1, Math.round(h * faktor));
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      const g = c.getContext("2d");
      g.fillStyle = "#fff";                    // Transparenz wird weiß (sieht auf hellem und dunklem Hintergrund gleich aus)
      g.fillRect(0, 0, w, h);
      g.drawImage(img, 0, 0, w, h);
      const alsBlob = (typ, q) => new Promise(ok => { try { c.toBlob(ok, typ, q); } catch (e) { ok(null); } });
      const jpg = await alsBlob("image/jpeg", 0.86), png = await alsBlob("image/png");
      if (!jpg && !png) throw new Error("Das Bild konnte nicht übernommen werden.");
      // Grafiken und Bildschirmfotos bleiben als PNG gestochen scharf, Fotos werden als JPG viel kleiner
      const blob = png && (!jpg || png.size <= jpg.size * 1.25) ? png : jpg;
      return { blob, typ: blob.type, breite: w, hoehe: h };
    } finally {
      URL.revokeObjectURL(url);
    }
  },

  // Kennung aus dem Inhalt (SHA-256): Dasselbe Bild bekommt dieselbe Kennung und wird nur einmal gespeichert
  async kennung(blob, fluechtig) {
    let hex = "";
    try {
      const h = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
      hex = [...new Uint8Array(h)].slice(0, 12).map(b => b.toString(16).padStart(2, "0")).join("");
    } catch (e) {
      hex = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, "0")).join("");
    }
    return (fluechtig ? "f-" : "b-") + hex;
  },

  // Speichert ein verarbeitetes Bild; gelingt das nicht, bleibt es für diese Sitzung erhalten
  async lege(bild, fluechtig, id = null) {
    if (!fluechtig) {
      id = id && id.startsWith("b-") ? id : await this.kennung(bild.blob, false);
      try {
        const daten = await bild.blob.arrayBuffer();   // als ArrayBuffer: Blobs in IndexedDB machen in älterem Safari Ärger
        await this.vorgang("readwrite", s => s.put({ daten, typ: bild.typ, breite: bild.breite, hoehe: bild.hoehe, erstellt: Date.now() }, id));
        this.eigene.add(id);
        return { id, gespeichert: true };
      } catch (e) { /* weiter: nur für diese Sitzung */ }
    }
    const fid = await this.kennung(bild.blob, true);
    this.fluechtig.set(fid, bild.blob);
    return { id: fid, gespeichert: false };
  },

  async blob(id) {
    if (this.fluechtig.has(id)) return this.fluechtig.get(id);
    if (!id.startsWith("b-")) return null;
    try {
      const e = await this.vorgang("readonly", s => s.get(id));
      return e && e.daten ? new Blob([e.daten], { type: e.typ }) : null;
    } catch (e) { return null; }
  },

  async url(id) {
    if (!id || !BILD_ID.test(id)) return "";
    if (this.urls.has(id)) return this.urls.get(id);
    const b = await this.blob(id);
    if (!b) return "";
    const u = URL.createObjectURL(b);
    this.urls.set(id, u);
    return u;
  },

  async alleKennungen() {
    try { return (await this.vorgang("readonly", s => s.getAllKeys())) || []; } catch (e) { return []; }
  },

  async loesche(ids) {
    if (!ids.length) return;
    ids.forEach(id => { const u = this.urls.get(id); if (u) URL.revokeObjectURL(u); this.urls.delete(id); });
    try { await this.vorgang("readwrite", s => ids.forEach(id => s.delete(id))); } catch (e) { /* beim nächsten Mal */ }
  },

  // Bilder, auf die nichts mehr verweist, entfernen. Ein anderer Tab könnte gerade ein Bild anlegen und erst
  // gleich danach speichern – fremde Bilder der letzten zwei Minuten bleiben deshalb vorerst stehen.
  async raeumeAuf(verweise) {
    const eintraege = [];
    try {
      await this.vorgang("readonly", s => {
        const c = s.openCursor();
        c.onsuccess = () => {
          const z = c.result;
          if (!z) return;
          eintraege.push({ id: z.key, erstellt: (z.value && z.value.erstellt) || 0 });
          z.continue();
        };
      });
    } catch (e) { return; }
    const grenze = Date.now() - 120000;
    const weg = eintraege.filter(e => !verweise.has(e.id) && (this.eigene.has(e.id) || e.erstellt < grenze)).map(e => e.id);
    await this.loesche(weg);
    [...this.fluechtig.keys()].filter(id => !verweise.has(id)).forEach(id => {
      this.fluechtig.delete(id);
      const u = this.urls.get(id);
      if (u) URL.revokeObjectURL(u);
      this.urls.delete(id);
    });
  },

  // Bild als data:-Adresse (für Dateien zum Weitergeben); in Stücken, weil apply sonst bei großen Bildern scheitert
  async alsDaten(id) {
    const b = await this.blob(id);
    if (!b) return "";
    const bytes = new Uint8Array(await b.arrayBuffer());
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return `data:${b.type};base64,${btoa(bin)}`;
  },

  // data:-Adresse aus einer Datei → neu berechnet gespeichert (nie ungeprüft übernommen)
  async ausDaten(text, id) {
    if (typeof text !== "string" || text.length > 30 * 1024 * 1024 || !BILD_DATEN.test(text)) return null;
    const typ = text.slice(5, text.indexOf(";"));
    const bin = atob(text.slice(text.indexOf(",") + 1));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const gueltig = id && /^b-[0-9a-z]{8,64}$/.test(id);
    // Gleiche Kennung = dasselbe Bild: Ein vorhandenes wird nie durch den Inhalt einer Datei ersetzt
    if (gueltig && await this.blob(id)) return id;
    const bild = await this.verarbeite(new Blob([bytes], { type: typ }));
    return (await this.lege(bild, false, gueltig ? id : null)).id;
  }
};

const App = {
  // Vorlagen und Gläser ohne Prototyp: beliebige Namen (auch „__proto__“, „constructor“) sind gewöhnliche Einträge
  daten: { ablauf: [], vorlagen: Object.create(null), gong: true, empfindlichkeit: 0, glaeser: Object.create(null), glas: "" },
  aktuell: 0,
  laeuft: false,
  nurGlas: false,       // „Nur das Glas zeigen“: Tafel ohne Ablauf
  endeZeit: 0,          // Zeitpunkt (ms), an dem die laufende Phase endet
  restMs: 0,            // Restzeit, solange pausiert
  gesamtMs: 0,
  gongGespielt: false,
  takt: null,
  leisteTimer: null,
  hinweisTimer: null,
  wakeLock: null,
  meldungTimer: null,
  audioCtx: null,
  audio: null,          // { stream, quelle, analyser, puffer, zuletzt }
  mikroStartet: false,
  basisDb: null,        // gemessene Grundruhe
  pegelDb: null,        // geglätteter aktueller Pegel
  kalibrierung: null,   // { werte, bis }
  ampelRaf: null,

  init() {
    this.lade();
    window.addEventListener("storage", e => {         // zweiter Tab: nicht stillschweigend überschreiben
      if (e.key === SPEICHER) this.meldung("Die Tafel wurde in einem anderen Tab geändert. Zum Übernehmen die Seite neu laden.");
    });
    this.initDesign();
    $("opt-gong").checked = this.daten.gong;
    $("t-empfindlichkeit").value = this.daten.empfindlichkeit;
    this.renderPhasen();
    this.renderVorlagen();
    this.renderGlaeser();
    this.binde();
    this.raeumeBilderAuf();
    this.meldeZusatzAn();
  },

  // Damit „Daten sichern / laden / löschen“ (pwa.js) auch die Bilder erfassen
  meldeZusatzAn() {
    window.browserwerkzeugeZusatz = {
      beschreibung: async () => {
        const n = (await Bilder.alleKennungen()).length;
        return n ? [n === 1 ? "1 Bild (IndexedDB)" : `${n} Bilder (IndexedDB)`] : [];
      },
      sichern: async () => {
        const bilder = {};
        for (const id of await Bilder.alleKennungen()) { const d = await Bilder.alsDaten(id); if (d) bilder[id] = d; }
        return { bilder };
      },
      laden: async daten => {
        const bilder = daten && daten.bilder && typeof daten.bilder === "object" && !Array.isArray(daten.bilder) ? daten.bilder : {};
        for (const [id, d] of Object.entries(bilder)) {
          if (!/^b-[0-9a-z]{8,64}$/.test(id)) continue;
          try { await Bilder.ausDaten(d, id); } catch (e) { /* einzelnes Bild unlesbar */ }
        }
      },
      loeschen: async () => Bilder.loesche(await Bilder.alleKennungen())
    };
  },

  // ------------------------------------------------ Speichern

  lade() {
    this.speicherLesbar = true;
    let roh = null;
    try { roh = localStorage.getItem(SPEICHER); } catch (e) { this.speicherLesbar = false; }
    try {
      const d = JSON.parse(roh);
      if (roh !== null && !(d && Array.isArray(d.ablauf))) throw new Error("Format");
      if (d && Array.isArray(d.ablauf)) {
        this.daten.ablauf = d.ablauf.slice(0, MAX_PHASEN).map(p => this.bereinige(p));
        if (d.vorlagen && typeof d.vorlagen === "object") {
          for (const [name, ablauf] of Object.entries(d.vorlagen)) {
            if (Array.isArray(ablauf) && ablauf.length) this.daten.vorlagen[name] = ablauf.slice(0, MAX_PHASEN).map(p => this.bereinige(p));
          }
        }
        if (d.glaeser && typeof d.glaeser === "object") {
          for (const [name, glas] of Object.entries(d.glaeser)) this.daten.glaeser[name] = this.bereinigeGlas(glas);
        }
        if (typeof d.glas === "string" && Object.hasOwn(this.daten.glaeser, d.glas)) this.daten.glas = d.glas;
        if (typeof d.gong === "boolean") this.daten.gong = d.gong;
        if (typeof d.empfindlichkeit === "number") this.daten.empfindlichkeit = Math.max(-10, Math.min(10, d.empfindlichkeit));
      }
    } catch (e) {
      // Beschädigter Stand: nicht stillschweigend überschreiben, sondern daneben aufheben
      this.speicherLesbar = false;
      try { localStorage.setItem(`${SPEICHER}-unlesbar-${Date.now()}`, roh); } catch (e2) { /* Speicher voll */ }
      this.meldung("Der gespeicherte Stand der Tafel war beschädigt. Er liegt unverändert im Browser; die Tafel beginnt neu.");
    }
    if (!this.daten.ablauf.length) this.daten.ablauf = [neuePhase()];
    // Bilder „nur für diese Sitzung“ gibt es nach dem Neuladen nicht mehr
    const ohneFluechtige = p => { if (p.bild.startsWith("f-")) p.bild = ""; };
    this.daten.ablauf.forEach(ohneFluechtige);
    Object.values(this.daten.vorlagen).forEach(a => a.forEach(ohneFluechtige));
  },

  // Alle Bilder, auf die der Ablauf oder eine Vorlage verweist – auch im gespeicherten Stand (anderer Tab)
  bildVerweise() {
    const ids = new Set();
    const sammle = d => {
      if (!d || typeof d !== "object") return;
      (Array.isArray(d.ablauf) ? d.ablauf : []).forEach(p => p && typeof p.bild === "string" && ids.add(p.bild));
      if (d.vorlagen && typeof d.vorlagen === "object")
        Object.values(d.vorlagen).forEach(a => Array.isArray(a) && a.forEach(p => p && typeof p.bild === "string" && ids.add(p.bild)));
    };
    sammle(this.daten);
    try {
      sammle(JSON.parse(localStorage.getItem(SPEICHER)));
      // Aufgehobene beschädigte Stände: Kennungen herauslesen, damit ihre Bilder erhalten bleiben
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(SPEICHER + "-unlesbar-")) (localStorage.getItem(k) || "").replace(/[bf]-[0-9a-z]{8,64}/g, id => ids.add(id));
      }
    } catch (e) { return null; }
    return ids;
  },

  // Nur aufräumen, wenn der gespeicherte Stand sicher lesbar ist – sonst lieber ein Bild zu viel behalten
  raeumeBilderAuf() {
    if (!this.speicherLesbar) return;
    clearTimeout(this.aufraeumTimer);
    this.aufraeumTimer = setTimeout(() => {
      const verweise = this.bildVerweise();
      if (verweise) Bilder.raeumeAuf(verweise);
    }, 300);
  },

  speichere() {
    try {
      localStorage.setItem(SPEICHER, JSON.stringify(this.daten));
    } catch (e) {
      this.meldung("Speichern im Browser ist nicht möglich.");
    }
  },

  // Nur erwartete Felder und Werte übernehmen (auch beim Laden fremder Dateien)
  bereinige(p) {
    p = p && typeof p === "object" ? p : {};
    const text = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");
    const min = Math.round(Number(p.minuten));
    return {
      titel: text(p.titel, 80),
      minuten: Number.isFinite(min) ? Math.min(240, Math.max(0, min)) : 10,
      zeitanzeige: Object.hasOwn(ZEITANZEIGEN, p.zeitanzeige) ? p.zeitanzeige : "gross",
      sozialform: Object.prototype.hasOwnProperty.call(SOZIALFORMEN, p.sozialform) ? p.sozialform : "",
      aufgabe: text(p.aufgabe, 2000),
      fertig: text(p.fertig, 500),
      link: text(p.link, 500),
      laut: Object.prototype.hasOwnProperty.call(LAUTSTAERKEN, p.laut) ? p.laut : "aus",
      bild: typeof p.bild === "string" && BILD_ID.test(p.bild) ? p.bild : ""
    };
  },

  bereinigeGlas(g) {
    g = g && typeof g === "object" ? g : {};
    const zahl = (v, min, max, standard) => (Number.isFinite(Number(v)) ? Math.min(max, Math.max(min, Number(v))) : standard);
    const groesse = Math.round(zahl(g.groesse, 5, 200, GLAS_STANDARD.groesse));
    return {
      groesse,
      minuten: Math.round(zahl(g.minuten, 0.5, 10, GLAS_STANDARD.minuten) * 2) / 2,
      murmeln: Math.round(zahl(g.murmeln, 0, groesse, 0)),
      gruenMs: zahl(g.gruenMs, 0, 600000, 0),
      belohnung: typeof g.belohnung === "string" ? g.belohnung.slice(0, 120) : ""
    };
  },

  // ------------------------------------------------ Planung: Phasen

  // Eine Karte je Phase mit allen Feldern; jede Eingabe wird sofort bereinigt und gespeichert
  renderPhasen() {
    const ziel = $("phasen");
    ziel.innerHTML = "";
    const anzahl = this.daten.ablauf.length;
    this.daten.ablauf.forEach((p, i) => {
      const karte = document.createElement("div");
      karte.className = "phase";
      karte.innerHTML = `
        <div class="phase-kopf">
          <span class="phase-nr">${i + 1}.</span>
          <input type="text" class="phase-titel" data-feld="titel" maxlength="80" placeholder="Titel, z. B. Erarbeitung" aria-label="Titel der Phase">
          <label>Minuten <input type="number" class="phase-minuten" data-feld="minuten" min="0" max="240"></label>
          <label>Zeitanzeige <select data-feld="zeitanzeige"></select></label>
          <button type="button" data-aktion="hoch" title="nach oben">↑</button>
          <button type="button" data-aktion="runter" title="nach unten">↓</button>
          <button type="button" data-aktion="kopie" title="Phase kopieren">Kopie</button>
          <button type="button" data-aktion="weg" title="Phase löschen">✕</button>
        </div>
        <div class="phase-felder">
          <label class="feld"><span>Sozialform</span><select data-feld="sozialform"></select></label>
          <label class="feld"><span>Lärmampel</span><select data-feld="laut"></select></label>
          <label class="feld"><span>Link zum Material (erscheint als QR-Code)</span><input type="text" data-feld="link" placeholder="https://…"></label>
        </div>
        <label class="feld"><span>Aufgabe</span><textarea data-feld="aufgabe" rows="3"></textarea></label>
        <label class="feld"><span>Wenn ihr fertig seid … (optional)</span><textarea data-feld="fertig" rows="1"></textarea></label>
        <div class="feld phase-bild">
          <span>Bild (optional) – auswählen, hierher ziehen oder mit Strg+V einfügen</span>
          <div class="bild-zeile">
            <img class="bild-vorschau" alt="" hidden>
            <button type="button" data-aktion="bild">Bild wählen …</button>
            <button type="button" data-aktion="bild-weg" hidden>Bild entfernen</button>
            <label class="bild-fluechtig" hidden><input type="checkbox" data-aktion="bild-fluechtig">
              nicht dauerhaft speichern (nur bis die Seite geschlossen wird)</label>
          </div>
        </div>`;

      const sozial = karte.querySelector('[data-feld="sozialform"]');
      Object.entries(SOZIALFORMEN).forEach(([wert, name]) => sozial.add(new Option(name, wert)));
      const laut = karte.querySelector('[data-feld="laut"]');
      Object.entries(LAUTSTAERKEN).forEach(([wert, stufe]) => laut.add(new Option(stufe.name, wert)));
      const anzeige = karte.querySelector('[data-feld="zeitanzeige"]');
      Object.entries(ZEITANZEIGEN).forEach(([wert, name]) => anzeige.add(new Option(name, wert)));
      karte.dataset.index = i;
      karte.tabIndex = -1;                 // anklickbar fokussieren: dann landet Strg+V in dieser Phase
      this.zeigeBildInKarte(karte, p);

      karte.querySelectorAll("[data-feld]").forEach(el => {
        const feld = el.dataset.feld;
        el.value = p[feld];
        el.addEventListener(el.tagName === "SELECT" ? "change" : "input", () => {
          this.daten.ablauf[i] = this.bereinige({ ...this.daten.ablauf[i], [feld]: el.value });
          this.speichere();
        });
      });
      karte.querySelector('[data-aktion="hoch"]').disabled = i === 0;
      karte.querySelector('[data-aktion="runter"]').disabled = i === anzahl - 1;
      karte.querySelectorAll("button[data-aktion]").forEach(b =>
        b.addEventListener("click", () => this.phaseAktion(i, b.dataset.aktion)));
      karte.querySelector('[data-aktion="bild-fluechtig"]').addEventListener("change", e => this.bildFluechtig(i, e.target.checked));
      // Ziehen und Ablegen auf die Karte
      karte.addEventListener("dragover", e => {
        if ([...(e.dataTransfer && e.dataTransfer.types || [])].includes("Files")) { e.preventDefault(); karte.classList.add("ziel"); }
      });
      karte.addEventListener("dragleave", e => { if (!karte.contains(e.relatedTarget)) karte.classList.remove("ziel"); });
      karte.addEventListener("drop", e => {
        karte.classList.remove("ziel");
        const datei = [...(e.dataTransfer && e.dataTransfer.files || [])].find(f => /^image\//.test(f.type));
        if (!datei) return;
        e.preventDefault();
        this.setzeBild(i, datei);
      });
      ziel.appendChild(karte);
    });
  },

  async zeigeBildInKarte(karte, p) {
    const vorschau = karte.querySelector(".bild-vorschau");
    const url = p.bild ? await Bilder.url(p.bild) : "";
    vorschau.hidden = !url;
    if (url) { vorschau.src = url; vorschau.alt = "Bild der Phase"; } else vorschau.removeAttribute("src");
    karte.querySelector('[data-aktion="bild"]').textContent = url ? "Anderes Bild …" : "Bild wählen …";
    karte.querySelector('[data-aktion="bild-weg"]').hidden = !p.bild;
    karte.querySelector(".bild-fluechtig").hidden = !p.bild;
    karte.querySelector('[data-aktion="bild-fluechtig"]').checked = p.bild.startsWith("f-");
    if (p.bild && !url) karte.querySelector('[data-aktion="bild"]').textContent = "Bild fehlt – neu wählen …";
  },

  waehleBild(i) {
    const eingabe = $("bild-datei");
    eingabe.onchange = () => {
      const datei = eingabe.files && eingabe.files[0];
      eingabe.value = "";
      if (datei) this.setzeBild(i, datei);
    };
    eingabe.click();
  },

  // Bild prüfen, neu berechnen, speichern und der Phase i zuordnen (die Phase kann inzwischen verschoben sein)
  async setzeBild(i, datei) {
    const p = this.daten.ablauf[i];
    if (!p) return;
    try {
      const bild = await Bilder.verarbeite(datei);
      const { id, gespeichert } = await Bilder.lege(bild, p.bild.startsWith("f-"));
      if (!gespeichert && !p.bild.startsWith("f-"))
        this.meldung("Das Bild ließ sich im Browser nicht dauerhaft speichern – es bleibt nur bis zum Schließen der Seite.");
      // Phase kann sich inzwischen verschoben haben: über das Objekt suchen
      let ziel = this.daten.ablauf.indexOf(p);
      if (ziel < 0) ziel = i < this.daten.ablauf.length ? i : -1;   // inzwischen weitergetippt: gleiche Stelle
      if (ziel < 0) return;
      this.daten.ablauf[ziel] = { ...this.daten.ablauf[ziel], bild: id };
      this.speichere();
      this.renderPhasen();
      this.raeumeBilderAuf();
      // Die Tafel wurde gestartet, während das Bild noch berechnet wurde
      if (!$("tafel").hidden && !this.nurGlas && ziel === this.aktuell) this.zeigeBild(this.daten.ablauf[ziel]);
    } catch (e) {
      this.meldung(e && e.message ? e.message : "Das Bild konnte nicht übernommen werden.");
    }
  },

  // Bild zwischen „dauerhaft“ (IndexedDB) und „nur diese Sitzung“ umziehen
  async bildFluechtig(i, fluechtig) {
    const p = this.daten.ablauf[i];
    if (!p || !p.bild || p.bild.startsWith("f-") === fluechtig) return;
    const blob = await Bilder.blob(p.bild);
    if (!blob) { this.renderPhasen(); return; }
    const { id, gespeichert } = await Bilder.lege({ blob, typ: blob.type }, fluechtig);
    if (!fluechtig && !gespeichert) this.meldung("Das Bild ließ sich im Browser nicht dauerhaft speichern.");
    const alt = p.bild;
    this.daten.ablauf.forEach((q, j) => { if (q.bild === alt) this.daten.ablauf[j] = { ...q, bild: id }; });
    this.speichere();
    this.renderPhasen();
    this.raeumeBilderAuf();
  },

  // Knöpfe einer Phasenkarte: Bild wählen/entfernen, nach oben/unten, kopieren, löschen
  phaseAktion(i, aktion) {
    const a = this.daten.ablauf;
    if (aktion === "bild") { this.waehleBild(i); return; }
    if (aktion === "bild-weg") {
      a[i] = { ...a[i], bild: "" };
      this.speichere();
      this.renderPhasen();
      this.raeumeBilderAuf();
      return;
    }
    if (aktion === "hoch" && i > 0) [a[i - 1], a[i]] = [a[i], a[i - 1]];
    else if (aktion === "runter" && i < a.length - 1) [a[i + 1], a[i]] = [a[i], a[i + 1]];
    else if (aktion === "kopie") {
      if (a.length >= MAX_PHASEN) { this.meldung(`Höchstens ${MAX_PHASEN} Phasen.`); return; }
      a.splice(i + 1, 0, { ...a[i] });
    } else if (aktion === "weg") {
      if ((a[i].aufgabe || a[i].titel) && !confirm(`Phase ${i + 1} löschen?`)) return;
      if (a.length === 1) a[0] = neuePhase(); else a.splice(i, 1);
      this.raeumeBilderAuf();
    }
    this.speichere();
    this.renderPhasen();
  },

  // ------------------------------------------------ Planung: Murmelgläser

  aktivesGlas() {
    return this.daten.glaeser[this.daten.glas] || null;
  },

  // Auswahl der Murmelgläser und Einstellungen des gewählten Glases anzeigen
  renderGlaeser() {
    const wahl = $("glas-wahl");
    wahl.innerHTML = "";
    wahl.add(new Option("kein Glas", ""));
    Object.keys(this.daten.glaeser).sort((x, y) => x.localeCompare(y, "de", { numeric: true }))
      .forEach(n => wahl.add(new Option(n, n)));
    wahl.value = this.daten.glas;
    const glas = this.aktivesGlas();
    $("glas-einstellungen").hidden = !glas;
    $("btn-glas-loeschen").disabled = !glas;
    if (!glas) return;
    $("glas-groesse").value = glas.groesse;
    $("glas-minuten").value = glas.minuten;
    $("glas-belohnung").value = glas.belohnung;
    $("glas-stand").textContent = `Füllstand: ${glas.murmeln} von ${glas.groesse} Murmeln` +
      (glas.murmeln >= glas.groesse ? " – das Glas ist voll." : "");
  },

  glasNeu() {
    const name = (prompt("Name der Lerngruppe, z. B. „6a“:") || "").trim().slice(0, 40);
    if (!name) return;
    if (Object.hasOwn(this.daten.glaeser, name)) {
      this.meldung(`Ein Glas „${name}“ gibt es schon.`);
    } else {
      this.daten.glaeser[name] = { ...GLAS_STANDARD };
    }
    this.daten.glas = name;
    this.speichere();
    this.renderGlaeser();
  },

  glasLoeschen() {
    const name = this.daten.glas;
    if (!name || !confirm(`Das Glas „${name}“ mit allen Murmeln löschen?`)) return;
    delete this.daten.glaeser[name];
    this.daten.glas = "";
    this.speichere();
    this.renderGlaeser();
  },

  glasLeeren() {
    const glas = this.aktivesGlas();
    if (!glas || !confirm(`Das Glas „${this.daten.glas}“ leeren? Alle Murmeln werden entfernt.`)) return;
    glas.murmeln = 0;
    glas.gruenMs = 0;
    this.speichere();
    this.renderGlaeser();
  },

  glasEinstellung() {
    const glas = this.aktivesGlas();
    if (!glas) return;
    const neu = this.bereinigeGlas({
      ...glas,
      groesse: $("glas-groesse").value,
      minuten: $("glas-minuten").value,
      belohnung: $("glas-belohnung").value
    });
    this.daten.glaeser[this.daten.glas] = neu;
    this.speichere();
    this.renderGlaeser();
  },

  // ------------------------------------------------ Vorlagen

  renderVorlagen() {
    const wahl = $("vorlage-wahl");
    wahl.innerHTML = "";
    const namen = Object.keys(this.daten.vorlagen).sort((x, y) => x.localeCompare(y, "de", { numeric: true }));
    if (!namen.length) wahl.add(new Option("– noch keine Vorlagen –", ""));
    namen.forEach(n => {
      const zahl = this.daten.vorlagen[n].length;
      wahl.add(new Option(`${n} (${zahl} Phase${zahl === 1 ? "" : "n"})`, n));
    });
  },

  vorlageSpeichern() {
    const name = (prompt("Name der Vorlage, z. B. „Stationenlernen Geschichte 8“:") || "").trim().slice(0, 60);
    if (!name) return;
    if (Object.hasOwn(this.daten.vorlagen, name) && !confirm(`Die Vorlage „${name}“ gibt es schon. Überschreiben?`)) return;
    const fluechtig = this.daten.ablauf.filter(p => p.bild.startsWith("f-")).length;
    this.daten.vorlagen[name] = this.daten.ablauf.map(p => ({ ...p, bild: p.bild.startsWith("f-") ? "" : p.bild }));
    this.speichere();
    this.renderVorlagen();
    $("vorlage-wahl").value = name;
    this.meldung(`Vorlage „${name}“ gespeichert.` + (fluechtig ? " Bilder „nur für diese Sitzung“ sind nicht darin enthalten." : ""));
  },

  vorlageLaden() {
    const name = $("vorlage-wahl").value;
    if (!name || !this.daten.vorlagen[name]) return;
    if (!confirm(`Den aktuellen Ablauf durch „${name}“ ersetzen?`)) return;
    this.daten.ablauf = this.daten.vorlagen[name].map(p => ({ ...p }));
    this.speichere();
    this.renderPhasen();
    this.raeumeBilderAuf();
  },

  vorlageLoeschen() {
    const name = $("vorlage-wahl").value;
    if (!name || !confirm(`Vorlage „${name}“ löschen?`)) return;
    delete this.daten.vorlagen[name];
    this.speichere();
    this.renderVorlagen();
    this.raeumeBilderAuf();
  },

  // Alle Vorlagen samt ihrer Bilder als JSON-Datei herunterladen
  async exportiere() {
    if (!Object.keys(this.daten.vorlagen).length) { this.meldung("Es gibt noch keine Vorlagen."); return; }
    // Bilder der Vorlagen kommen mit in die Datei (als data:-Adressen)
    const bilder = {};
    try {
      for (const ablauf of Object.values(this.daten.vorlagen))
        for (const p of ablauf)
          if (p.bild.startsWith("b-") && !Object.hasOwn(bilder, p.bild)) {
            const d = await Bilder.alsDaten(p.bild);
            if (d) bilder[p.bild] = d;
          }
    } catch (e) {
      this.meldung("Die Bilder ließen sich nicht lesen – die Datei enthält die Vorlagen ohne Bilder.");
    }
    const paket = { art: "browserwerkzeuge-tafel-vorlagen", version: 2, vorlagen: this.daten.vorlagen };
    if (Object.keys(bilder).length) paket.bilder = bilder;
    const inhalt = JSON.stringify(paket, null, 2);
    const url = URL.createObjectURL(new Blob([inhalt], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "Tafel-Vorlagen.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);   // großzügig: Safari/iPad beginnt den Download teils verzögert
  },

  // Vorlagen-Datei einlesen: jede Phase bereinigen, jedes Bild prüfen und neu berechnen; gleiche Namen nach Rückfrage
  async importiere(datei) {
    try {
      const d = JSON.parse(await datei.text());
      if (!d || !d.vorlagen || typeof d.vorlagen !== "object" || Array.isArray(d.vorlagen)) throw new Error("Format");
      // Bilder: jedes wird geprüft und neu berechnet; was nicht passt, fällt weg
      const bilder = d.bilder && typeof d.bilder === "object" && !Array.isArray(d.bilder) ? d.bilder : {};
      const neueIds = new Map();
      const bildFuer = async alt => {
        if (!alt.startsWith("b-")) return "";
        if (neueIds.has(alt)) return neueIds.get(alt);
        let neu = "";
        try { if (Object.hasOwn(bilder, alt)) neu = await Bilder.ausDaten(bilder[alt], alt) || ""; } catch (e) { neu = ""; }
        neueIds.set(alt, neu);
        return neu;
      };
      let anzahl = 0, fehlend = 0;
      for (const [roh, ablauf] of Object.entries(d.vorlagen)) {
        if (!Array.isArray(ablauf) || !ablauf.length) continue;
        const name = String(roh).trim().slice(0, 60) || "Vorlage";
        if (Object.hasOwn(this.daten.vorlagen, name) && !confirm(`„${name}“ gibt es schon. Überschreiben?`)) continue;
        const phasen = ablauf.slice(0, MAX_PHASEN).map(p => this.bereinige(p));
        for (const p of phasen) if (p.bild) { const alt = p.bild; p.bild = await bildFuer(alt); if (!p.bild) fehlend++; }
        this.daten.vorlagen[name] = phasen;
        anzahl++;
      }

      this.speichere();
      this.renderVorlagen();
      this.meldung(`${anzahl} Vorlage${anzahl === 1 ? "" : "n"} geladen.` + (fehlend
        ? ` ${fehlend} Bild${fehlend === 1 ? " fehlte" : "er fehlten"} in der Datei oder ${fehlend === 1 ? "war" : "waren"} unlesbar.` : ""));
    } catch (e) {
      this.meldung("Die Datei ist keine gültige Vorlagen-Sicherung.");
    }
  },

  // ------------------------------------------------ Ereignisse

  // Klick auf einen Knopf; danach den Fokus lösen, damit die Leertaste nicht denselben Knopf erneut auslöst
  beiKlick(id, fn) {
    $(id).addEventListener("click", e => { fn(); e.currentTarget.blur(); });
  },

  binde() {
    this.bindePlanung();
    this.bindeBildEingabe();
    this.bindeGlaeser();
    this.bindeVorlagenUndEinstellungen();
    this.bindeTafelKnoepfe();
    this.bindeTastatur();
    this.bindeFenster();
  },

  // Planung: Phasen anlegen, Ablauf leeren, Tafel starten
  bindePlanung() {
    const knopf = (id, fn) => this.beiKlick(id, fn);

    knopf("btn-phase-neu", () => {
      if (this.daten.ablauf.length >= MAX_PHASEN) { this.meldung(`Höchstens ${MAX_PHASEN} Phasen.`); return; }
      this.daten.ablauf.push(neuePhase());
      this.speichere();
      this.renderPhasen();
    });
    knopf("btn-leeren", () => {
      if (!confirm("Alle Phasen des aktuellen Ablaufs entfernen?")) return;
      this.daten.ablauf = [neuePhase()];
      this.speichere();
      this.renderPhasen();
    });
    knopf("btn-start", () => this.starteTafel());
  },

  // Bilder per Ziehen und Ablegen oder aus der Zwischenablage
  bindeBildEingabe() {
    // Eine Datei, die neben einer Phase losgelassen wird, öffnet sonst der Browser – und die Tafel ist weg
    ["dragover", "drop"].forEach(art => document.addEventListener(art, e => {
      if ([...(e.dataTransfer && e.dataTransfer.types || [])].includes("Files")) e.preventDefault();
    }));

    // Bild aus der Zwischenablage in die Phase, in der gerade gearbeitet wird
    document.addEventListener("paste", e => {
      if (!$("tafel").hidden) return;
      const ziel = document.activeElement;
      const karte = ziel && ziel.closest && ziel.closest(".phase");
      if (!karte || !e.clipboardData) return;
      const datei = [...(e.clipboardData.files || [])].find(f => /^image\//.test(f.type));
      if (!datei) return;
      // Text aus Word & Co. bringt oft zusätzlich ein Bild mit – in Textfeldern hat der Text Vorrang
      const textfeld = ziel.matches("textarea, input[type=text], input:not([type])");
      if (textfeld && e.clipboardData.getData("text/plain")) return;
      e.preventDefault();
      this.setzeBild(Number(karte.dataset.index), datei);
    });
  },

  bindeGlaeser() {
    const knopf = (id, fn) => this.beiKlick(id, fn);

    $("glas-wahl").addEventListener("change", e => { this.daten.glas = e.target.value; this.speichere(); this.renderGlaeser(); });
    knopf("btn-glas-neu", () => this.glasNeu());
    knopf("btn-glas-loeschen", () => this.glasLoeschen());
    knopf("btn-glas-leeren", () => this.glasLeeren());
    knopf("btn-glas-zeigen", () => this.starteTafel(true));
    ["glas-groesse", "glas-minuten", "glas-belohnung"].forEach(id => $(id).addEventListener("change", () => this.glasEinstellung()));
  },

  // Vorlagen, Ex- und Import, Gong, Design
  bindeVorlagenUndEinstellungen() {
    const knopf = (id, fn) => this.beiKlick(id, fn);

    knopf("btn-vorlage-laden", () => this.vorlageLaden());
    knopf("btn-vorlage-speichern", () => this.vorlageSpeichern());
    knopf("btn-vorlage-loeschen", () => this.vorlageLoeschen());
    knopf("btn-export", () => this.exportiere());
    knopf("btn-import", () => $("datei").click());
    $("datei").addEventListener("change", e => {
      const datei = e.target.files[0];
      e.target.value = "";
      if (datei) this.importiere(datei);
    });
    $("opt-gong").addEventListener("change", e => { this.daten.gong = e.target.checked; this.speichere(); });
    knopf("btn-design", () => {
      const neu = document.documentElement.dataset.design === "dunkel" ? "hell" : "dunkel";
      this.setzeDesign(neu);
      try { localStorage.setItem(DESIGN, neu === "dunkel" ? "dark" : "light"); } catch (e) { /* ohne Folgen */ }
    });
  },

  // Bedienleiste der Tafel
  bindeTafelKnoepfe() {
    const knopf = (id, fn) => this.beiKlick(id, fn);

    knopf("t-zurueck", () => this.wechslePhase(-1));
    knopf("t-pause", () => this.pausieren());
    knopf("t-minus", () => this.aendereZeit(-1));
    knopf("t-plus", () => this.aendereZeit(1));
    knopf("t-weiter", () => this.wechslePhase(1));
    knopf("t-vollbild", () => this.toggleVollbild());
    knopf("t-zeit", () => this.wechsleZeitanzeige());
    knopf("t-bild-gross", () => this.bildGross());
    $("t-bild").addEventListener("click", () => this.bildGross());
    knopf("t-bearbeiten", () => this.beendeTafel());
    knopf("t-kalibrieren", () => this.kalibriere());
    knopf("t-glas-plus", () => this.aendereMurmeln(1));
    knopf("t-glas-minus", () => this.aendereMurmeln(-1));
    knopf("t-glas-gross-knopf", () => this.glasGross(true));
    knopf("t-gg-plus", () => this.aendereMurmeln(1));
    knopf("t-gg-minus", () => this.aendereMurmeln(-1));
    knopf("t-gg-zu", () => this.glasGross(false));
    $("t-gg-bild").addEventListener("click", () => this.glasGross(false));
    $("t-glas").addEventListener("click", () => this.glasGross(true));
    $("t-glas").addEventListener("keydown", e => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); this.glasGross(true); }
    });
    $("t-empfindlichkeit").addEventListener("input", e => {
      this.daten.empfindlichkeit = Number(e.target.value);
      this.speichere();
    });

    ["pointermove", "pointerdown"].forEach(art => $("tafel").addEventListener(art, () => this.zeigeLeiste()));
  },

  // Tastatur und Presenter (nur solange die Tafel gezeigt wird)
  bindeTastatur() {
    document.addEventListener("keydown", e => {
      if ($("tafel").hidden) return;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)) return;
      const k = e.key;
      if (k === " " && e.target.tagName === "BUTTON") return;   // Leertaste drückt den Knopf, der den Fokus hat
      if (k === "g" || k === "G") this.glasGross();
      else if (k === "Escape" && $("tafel").classList.contains("glas-gross")) this.glasGross(false);
      else if (this.nurGlas) return;                   // nur das Glas: kein Ablauf, den man steuern könnte
      else if (k === " ") { e.preventDefault(); this.pausieren(); }
      else if (k === "ArrowRight" || k === "PageDown") { e.preventDefault(); this.wechslePhase(1); }
      else if (k === "ArrowLeft" || k === "PageUp") { e.preventDefault(); this.wechslePhase(-1); }
      else if (k === "+" || k === "=") this.aendereZeit(1);
      else if (k === "-") this.aendereZeit(-1);
      else if (k === "u" || k === "U") this.wechsleZeitanzeige();
      else if (k === "b" || k === "B") this.bildGross();
      else if (k === "Escape" && $("tafel").classList.contains("bild-gross")) this.bildGross(false);
      else return;
      this.zeigeLeiste();
    });
  },

  // Vollbild und Tab-Wechsel
  bindeFenster() {
    document.addEventListener("fullscreenchange", () => {
      $("t-vollbild").textContent = document.fullscreenElement ? "Vollbild beenden" : "Vollbild";
    });
    window.addEventListener("resize", () => { if (!$("tafel").hidden) this.passeTextAn(); });
    // Bildschirmsperre wird beim Tab-Wechsel aufgehoben – danach neu anfordern
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && !$("tafel").hidden) this.halteWach();
    });
  },

  // ------------------------------------------------ Tafel

  // nurGlas: nur das Murmelglas groß – ohne Ablauf, Zeit, Gong und Lärmampel; Schließen führt zurück zur Planung
  starteTafel(nurGlas = false) {
    if (nurGlas && !this.aktivesGlas()) return;
    this.nurGlas = nurGlas;
    this.audioKontext();   // jetzt anlegen: Browser erlauben Ton nur nach einer Bedienhandlung
    $("planung").hidden = true;
    $("tafel").hidden = false;
    $("tafel").classList.toggle("nur-glas", nurGlas);
    document.body.classList.add("tafel-modus");
    this.renderGlasTafel(false);
    this.zeigePhase(0);
    if (nurGlas) this.glasGross(true);
    this.halteWach();
    this.zeigeLeiste();
    clearInterval(this.takt);
    this.takt = setInterval(() => this.tick(), 200);
  },

  // Zurück zur Planung: Uhr, Mikrofon, Bildschirmsperre und Vollbild beenden
  beendeTafel() {
    clearInterval(this.takt);
    this.takt = null;
    this.laeuft = false;
    this.stoppeMikro();
    this.gibWachFrei();
    clearTimeout(this.leisteTimer);
    clearTimeout(this.hinweisTimer);
    $("t-hinweis").hidden = true;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    document.body.classList.remove("tafel-modus", "ohne-zeiger");
    $("tafel").classList.remove("bild-gross", "glas-gross", "nur-glas");
    this.nurGlas = false;
    this.speichere();
    this.renderGlaeser();
    $("tafel").hidden = true;
    $("planung").hidden = false;
  },

  // Phase index an der Tafel zeigen: Uhr neu starten, Sozialform, Texte, QR-Code, Bild und Lärmampel setzen
  zeigePhase(index) {
    const anzahl = this.daten.ablauf.length;
    this.aktuell = Math.max(0, Math.min(anzahl - 1, index));
    const p = this.daten.ablauf[this.aktuell];

    this.gesamtMs = p.minuten * 60000;
    this.restMs = this.gesamtMs;
    this.gongGespielt = false;
    this.laeuft = p.minuten > 0 && !this.nurGlas;
    this.endeZeit = Date.now() + this.restMs;
    this.anzeige = p.zeitanzeige;          // mit U für diese Phase umschaltbar
    $("tafel").classList.remove("bild-gross");
    if (!this.nurGlas) $("tafel").classList.remove("glas-gross");

    const sozial = $("t-sozial");
    sozial.innerHTML = sozialSvg(p.sozialform);
    if (p.sozialform) sozial.append(SOZIALFORMEN[p.sozialform]);
    sozial.hidden = !p.sozialform;
    $("t-phase").textContent = [p.titel, anzahl > 1 ? `Phase ${this.aktuell + 1} von ${anzahl}` : ""].filter(Boolean).join(" · ");

    $("t-aufgabe").textContent = p.aufgabe;
    $("t-fertig").textContent = p.fertig ? `Fertig? ${p.fertig}` : "";
    const link = this.normalisiereLink(p.link);
    const qr = link ? this.qrSvg(link) : "";
    $("t-qr").innerHTML = qr;
    this.hatText = !!(p.aufgabe || p.fertig);
    this.hatQr = !!qr;
    this.zeigeBild(p);

    $("t-zurueck").disabled = this.aktuell === 0;
    $("t-weiter").disabled = this.aktuell === anzahl - 1;
    this.ampelFuerPhase(p);
    this.tick();
  },

  // Bild der Phase an die Tafel holen (es liegt in IndexedDB und kommt deshalb einen Moment später)
  zeigeBild(p) {
    this.hatBild = false;
    const img = $("t-bild"), phase = this.aktuell;
    img.removeAttribute("src");
    img.alt = "";
    if (p.bild) Bilder.url(p.bild).then(url => {
      if (!url || this.aktuell !== phase || $("tafel").hidden) return;
      img.src = url;
      img.alt = p.titel ? `Bild zur Phase „${p.titel}“` : "Bild zur Phase";
      this.hatBild = true;
      this.ordneTafel();
    });
    this.ordneTafel();
  },

  // Aufteilung der Tafel: Uhr groß/klein/aus, Text, QR-Code und Bild
  ordneTafel() {
    const t = $("tafel"), gross = t.classList.contains("bild-gross") && this.hatBild;
    if (!this.hatBild) t.classList.remove("bild-gross");
    const inhalt = this.hatText || this.hatQr || this.hatBild;
    const uhrGross = this.anzeige === "gross" && !gross;
    $("t-mitte").classList.toggle("nur-uhr", uhrGross && !inhalt);
    $("t-mitte").classList.toggle("ohne-uhr", !uhrGross);
    $("t-mitte").classList.toggle("mit-bild", this.hatBild);
    $("t-mitte").classList.toggle("leer", !uhrGross && !inhalt);
    $("t-inhalt").classList.toggle("ohne-qr", !this.hatQr);
    $("t-inhalt").classList.toggle("ohne-text", !this.hatText);
    $("t-inhalt").classList.toggle("mit-bild", this.hatBild);
    $("t-bild-rahmen").hidden = !this.hatBild;
    $("t-uhr-klein").hidden = !(this.anzeige === "klein" || (this.anzeige === "gross" && gross));
    $("t-bild-gross").hidden = !this.hatBild;
    $("t-bild-gross").textContent = gross ? "Bild verkleinern" : "Bild groß";
    $("t-zeit").textContent = { gross: "Zeit: groß", klein: "Zeit: klein", aus: "Zeit: aus" }[this.anzeige];
    const p = this.daten.ablauf[this.aktuell];
    $("t-titel-gross").textContent = p ? p.titel : "";
    this.passeTextAn();
  },

  // Passt der Text nicht auf die Tafel, wird die Schrift schrittweise kleiner (bis 60 %). Was dann noch übersteht,
  // lässt sich scrollen (tafel.css) – abgeschnitten wird nichts.
  passeTextAn() {
    const text = document.querySelector(".t-text"), inhalt = $("t-inhalt");
    const zuHoch = () => text.scrollHeight > text.clientHeight + 1 || text.offsetHeight > inhalt.clientHeight + 1;
    let prozent = 100;
    text.style.fontSize = "";
    while (zuHoch() && prozent > 60) {
      prozent -= 4;
      text.style.fontSize = `${prozent}%`;
    }
  },

  wechsleZeitanzeige() {
    const folge = { gross: "klein", klein: "aus", aus: "gross" };
    this.anzeige = folge[this.anzeige] || "gross";
    this.ordneTafel();
    this.zeigeHinweis({ gross: "Zeit groß", klein: "Zeit klein oben", aus: "Zeit ausgeblendet (läuft weiter)" }[this.anzeige], 1500);
  },

  bildGross(an) {
    if (!this.hatBild || this.nurGlas) return;
    $("tafel").classList.toggle("bild-gross", an);
    if ($("tafel").classList.contains("bild-gross")) $("tafel").classList.remove("glas-gross");
    this.ordneTafel();
  },

  wechslePhase(richtung) {
    const ziel = this.aktuell + richtung;
    if (ziel < 0 || ziel >= this.daten.ablauf.length) return;
    this.zeigePhase(ziel);
  },

  // Fünfmal pro Sekunde: Restzeit = Ende − jetzt (pausiert: gemerkte Restzeit); bei 0 einmal gongen.
  // Phasen ohne Zeitvorgabe zeigen die Uhrzeit.
  tick() {
    const p = this.daten.ablauf[this.aktuell];
    if (!p) return;
    const uhr = $("t-uhr");
    const ohneZeit = p.minuten === 0;
    $("t-balken-rahmen").hidden = ohneZeit;
    $("t-pause").disabled = $("t-minus").disabled = $("t-plus").disabled = ohneZeit;

    const klein = $("t-uhr-klein");
    if (ohneZeit) {
      uhr.textContent = klein.textContent = new Date().toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
      uhr.className = "t-uhr";
      klein.className = "t-uhr-klein";
      klein.title = "Uhrzeit";
      $("t-rest").textContent = "ohne Zeitvorgabe";
      return;
    }

    const rest = this.laeuft ? this.endeZeit - Date.now() : this.restMs;
    const sek = Math.max(0, Math.ceil(rest / 1000));
    uhr.textContent = `${String(Math.floor(sek / 60)).padStart(2, "0")}:${String(sek % 60).padStart(2, "0")}`;
    const farbe = sek === 0 ? "rot" : sek <= 60 ? "gelb" : "";
    uhr.className = "t-uhr" + (farbe ? " " + farbe : "");
    klein.textContent = uhr.textContent;
    klein.className = "t-uhr-klein" + (farbe ? " " + farbe : "");
    klein.title = "Restzeit";
    const balken = $("t-balken");
    balken.style.width = (this.gesamtMs ? Math.max(0, Math.min(1, rest / this.gesamtMs)) * 100 : 0) + "%";
    balken.className = farbe;

    let text;
    if (sek === 0) text = "Zeit ist um";
    else if (!this.laeuft) text = "pausiert";
    else if (sek <= 60) text = "noch knapp eine Minute";
    else text = `noch ${Math.ceil(sek / 60)} von ${Math.round(this.gesamtMs / 60000)} Minuten`;
    $("t-rest").textContent = text;
    if (!this.laeuft && sek > 0) klein.textContent += " ⏸";
    $("t-pause").textContent = this.laeuft || sek === 0 ? "Pause" : "Fortsetzen";

    if (sek === 0 && this.laeuft && !this.gongGespielt) {
      this.gongGespielt = true;
      this.laeuft = false;
      this.restMs = 0;
      if (this.daten.gong) this.gong();
    }
  },

  pausieren() {
    const p = this.daten.ablauf[this.aktuell];
    if (!p || p.minuten === 0) return;
    if (this.laeuft) {
      this.restMs = Math.max(0, this.endeZeit - Date.now());
      this.laeuft = false;
    } else if (this.restMs > 0) {
      this.endeZeit = Date.now() + this.restMs;
      this.laeuft = true;
    }
    this.tick();
  },

  // ±1 Minute; ist die Zeit schon abgelaufen, startet +1 die Uhr wieder
  aendereZeit(minuten) {
    const p = this.daten.ablauf[this.aktuell];
    if (!p || p.minuten === 0) return;
    const rest = this.laeuft ? this.endeZeit - Date.now() : this.restMs;
    const neu = Math.max(0, rest + minuten * 60000);
    this.gesamtMs = Math.max(this.gesamtMs, neu);
    if (neu > 0) this.gongGespielt = false;
    if (this.laeuft || (rest <= 0 && neu > 0)) {
      // läuft weiter – oder nach Ablauf per +1 min direkt wieder starten
      this.laeuft = true;
      this.endeZeit = Date.now() + neu;
    } else {
      this.restMs = neu;
    }
    this.tick();
  },

  // Links ohne http(s):// bekommen https:// – so öffnen Handys sie direkt
  normalisiereLink(link) {
    const l = (link || "").trim();
    if (!l) return "";
    return /^https?:\/\//i.test(l) ? l : "https://" + l;
  },

  qrSvg(text) {
    try {
      const qr = QR.erzeuge(new TextEncoder().encode(text), "M");
      const n = qr.groesse, rand = 4, b = n + 2 * rand;
      let pfad = "";
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++)
          if (qr.modul[y][x]) pfad += `M${x + rand} ${y + rand}h1v1h-1z`;
      return `<svg viewBox="0 0 ${b} ${b}" role="img" aria-label="QR-Code zum Material">` +
             `<rect width="${b}" height="${b}" fill="#fff"/><path d="${pfad}" fill="#000" shape-rendering="crispEdges"/></svg>`;
    } catch (e) {
      return "";
    }
  },

  zeigeLeiste() {
    const leiste = $("t-leiste");
    leiste.classList.remove("leise");
    document.body.classList.remove("ohne-zeiger");
    clearTimeout(this.leisteTimer);
    this.leisteTimer = setTimeout(() => {
      if (leiste.matches(":hover")) return;
      leiste.classList.add("leise");
      document.body.classList.add("ohne-zeiger");
    }, 4000);
  },

  zeigeHinweis(text, dauerMs) {
    const hinweis = $("t-hinweis");
    hinweis.textContent = text;
    hinweis.hidden = false;
    clearTimeout(this.hinweisTimer);
    if (dauerMs) this.hinweisTimer = setTimeout(() => { hinweis.hidden = true; }, dauerMs);
  },

  toggleVollbild() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else document.documentElement.requestFullscreen().catch(() => this.meldung("Vollbild ist auf diesem Gerät nicht möglich."));
  },

  async halteWach() {
    try {
      if ("wakeLock" in navigator && !this.wakeLock) {
        this.wakeLock = await navigator.wakeLock.request("screen");
        this.wakeLock.addEventListener("release", () => { this.wakeLock = null; });
      }
    } catch (e) { /* nicht unterstützt – ohne Folgen */ }
  },

  gibWachFrei() {
    if (this.wakeLock) this.wakeLock.release().catch(() => {});
    this.wakeLock = null;
  },

  // ------------------------------------------------ Murmelglas an der Tafel

  renderGlasTafel(neu) {
    const glas = this.aktivesGlas();
    $("t-glas").hidden = !glas;
    $("t-glas-knoepfe").hidden = !glas;
    if (!glas) return;
    $("t-glas-bild").innerHTML = this.glasSvg(glas, neu);
    $("t-glas-zahl").textContent = `${glas.murmeln} von ${glas.groesse}`;
    $("t-glas").classList.toggle("voll", glas.murmeln >= glas.groesse);
    $("t-glas").title = `Murmelglas ${this.daten.glas}` + (glas.belohnung ? ` – Belohnung: ${glas.belohnung}` : "");
    $("t-glas-plus").disabled = glas.murmeln >= glas.groesse;
    $("t-glas-minus").disabled = glas.murmeln <= 0;
    // Großansicht
    $("t-gg-name").textContent = this.daten.glas;
    $("t-gg-bild").innerHTML = this.glasSvg(glas, neu);
    $("t-gg-zahl").textContent = `${glas.murmeln} von ${glas.groesse}`;
    $("t-gg-belohnung").textContent = glas.belohnung ? `Belohnung: ${glas.belohnung}` : "";
    $("t-gg-plus").disabled = glas.murmeln >= glas.groesse;
    $("t-gg-minus").disabled = glas.murmeln <= 0;
    $("tafel").classList.toggle("glas-voll", glas.murmeln >= glas.groesse);
  },

  // Glas bildschirmfüllend (G, Antippen); ohne Angabe umschalten. Bei „Nur das Glas“ führt Schließen zur Planung.
  glasGross(an) {
    const tafel = $("tafel");
    if (!this.aktivesGlas()) return;
    const gross = an === undefined ? !tafel.classList.contains("glas-gross") : an;
    if (!gross && this.nurGlas) { this.beendeTafel(); return; }
    tafel.classList.toggle("glas-gross", gross);
    if (gross) tafel.classList.remove("bild-gross");
    this.ordneTafel();
  },

  // Glas mit Murmeln als SVG; die Murmeln füllen es Reihe für Reihe von unten
  glasSvg(glas, neu) {
    const breite = 44, hoehe = 54;
    let spalten = 3;
    while (Math.ceil(glas.groesse / spalten) * (breite / spalten) > hoehe) spalten++;
    const d = breite / spalten, r = d * 0.42;
    let kreise = "";
    for (let i = 0; i < glas.murmeln; i++) {
      const cx = 8 + d * ((i % spalten) + 0.5);
      const cy = 79 - d * (Math.floor(i / spalten) + 0.5);
      const farbe = GLAS_FARBEN[(i * 3 + (i >> 2)) % GLAS_FARBEN.length];
      const klasse = neu && i === glas.murmeln - 1 ? ' class="neu"' : "";
      kreise += `<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${r.toFixed(2)}" fill="${farbe}"${klasse}/>`;
    }
    return '<svg viewBox="0 0 60 84" aria-hidden="true">' +
           '<rect x="12" y="4" width="36" height="7" rx="2" class="deckel"/>' +
           '<path d="M14 11h32v5c4 2 6 5 6 9v48c0 5-3 8-8 8H16c-5 0-8-3-8-8V25c0-4 2-7 6-9z" class="glas"/>' +
           kreise + "</svg>";
  },

  aendereMurmeln(anzahl) {
    const glas = this.aktivesGlas();
    if (!glas) return;
    const vorher = glas.murmeln;
    glas.murmeln = Math.max(0, Math.min(glas.groesse, glas.murmeln + anzahl));
    if (glas.murmeln === vorher) return;
    this.speichere();
    this.renderGlasTafel(anzahl > 0);
    if (anzahl > 0 && glas.murmeln >= glas.groesse) this.feiere(glas);
  },

  // Nur bei grüner Ampel, laufender Zeit (oder Phase ohne Zeitvorgabe) und nicht vollem Glas
  sammle(dt) {
    const glas = this.aktivesGlas();
    const p = this.daten.ablauf[this.aktuell];
    if (!glas || !p || glas.murmeln >= glas.groesse) return;
    if (p.minuten > 0 && !this.laeuft) return;
    glas.gruenMs += dt * 1000;
    const proMurmel = glas.minuten * 60000;
    if (glas.gruenMs >= proMurmel) {
      glas.gruenMs -= proMurmel;
      this.aendereMurmeln(1);
    }
  },

  feiere(glas) {
    this.zeigeHinweis("Das Murmelglas ist voll – geschafft!" + (glas.belohnung ? `\nBelohnung: ${glas.belohnung}` : ""), 8000);
    if (this.daten.gong) this.gong([523.25, 659.25, 783.99]);
  },

  // ------------------------------------------------ Ton

  async holeMikro() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      const f = new Error("keine mediaDevices"); f.name = "KeineSchnittstelle"; throw f;
    }
    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, video: false });
    } catch (e) {
      // manche Geräte lehnen die Sonderwünsche ab – dann mit Standardeinstellungen versuchen
      if (e && (e.name === "OverconstrainedError" || e.name === "TypeError"))
        return await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      throw e;
    }
  },
  // Verständliche Meldung, warum das Mikrofon fehlt; ein Antippen der Ampel versucht es erneut
  mikroFehler(e) {
    const name = (e && e.name) || "Fehler";
    const texte = {
      NotAllowedError:    "Mikrofon nicht erlaubt – im Browser freigeben",
      SecurityError:      "Mikrofon vom Server/Browser gesperrt",
      NotFoundError:      "Kein Mikrofon gefunden",
      OverconstrainedError: "Mikrofon passt nicht",
      NotReadableError:   "Mikrofon wird von anderer App benutzt",
      AbortError:         "Mikrofon wird von anderer App benutzt",
      KeineSchnittstelle: window.isSecureContext ? "Mikrofon hier nicht möglich – in Safari/Chrome öffnen"
                                                 : "Mikrofon nur über https möglich"
    };
    $("t-ampel-text").textContent = (Object.hasOwn(texte, name) ? texte[name] : "Mikrofon nicht verfügbar") + " · antippen = erneut";
    $("t-ampel").title = name + (e && e.message ? ": " + e.message : "");
    $("t-ampel").style.cursor = "pointer";
    console.warn("Tafel – Mikrofon:", name, e);
    this.mikroFehlt = true;
    if (!this.mikroKlickBereit) {
      this.mikroKlickBereit = true;
      $("t-ampel").addEventListener("click", () => {
        if (!this.mikroFehlt || this.audio) return;
        $("t-ampel-text").textContent = "Mikrofon wird gestartet …";
        this.audioKontext();          // direkt aus dem Antippen heraus – wichtig für iPad/iPhone
        this.starteMikro();
      });
    }
  },
  audioKontext() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!this.audioCtx && Ctx) this.audioCtx = new Ctx();
    if (this.audioCtx && this.audioCtx.state === "suspended") this.audioCtx.resume().catch(() => {});
    return this.audioCtx;
  },

  // Leiser Gong aus mehreren Tönen, im Browser erzeugt (keine Tondatei nötig)
  gong(toene = [523.25, 659.25]) {
    const ctx = this.audioKontext();
    if (!ctx) return;
    const t = ctx.currentTime;
    toene.forEach((frequenz, i) => {
      const versatz = i * 0.2;
      const osc = ctx.createOscillator();
      const lautstaerke = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = frequenz;
      lautstaerke.gain.setValueAtTime(0.0001, t + versatz);
      lautstaerke.gain.exponentialRampToValueAtTime(0.25, t + versatz + 0.02);
      lautstaerke.gain.exponentialRampToValueAtTime(0.0001, t + versatz + 2.2);
      osc.connect(lautstaerke).connect(ctx.destination);
      osc.start(t + versatz);
      osc.stop(t + versatz + 2.3);
    });
  },

  // ------------------------------------------------ Lärmampel

  ampelFuerPhase(p) {
    const aktiv = p.laut !== "aus" && !this.nurGlas;
    $("t-ampel").hidden = !aktiv;
    $("t-ampel-regler").hidden = !aktiv;
    if (!aktiv) { this.stoppeMikro(); return; }
    this.beschrifteAmpel(p);
    this.starteMikro();
  },

  // Neben der Ampel steht die erlaubte Lautstärke; räumt auch die Fehlermeldung eines früheren Versuchs weg
  beschrifteAmpel(p) {
    $("t-ampel-text").textContent = LAUTSTAERKEN[p.laut].name;
    $("t-ampel").title = "";
    $("t-ampel").style.cursor = "";
  },

  // Mikrofon öffnen und an einen Analyser hängen; beim ersten Mal die Grundruhe messen
  async starteMikro() {
    if (this.audio || this.mikroStartet) return;
    this.mikroStartet = true;
    try {
      const stream = await this.holeMikro();
      // Inzwischen nicht mehr gebraucht (Tafel beendet oder Phase ohne Ampel)?
      const p = this.daten.ablauf[this.aktuell];
      if ($("tafel").hidden || !p || p.laut === "aus") {
        stream.getTracks().forEach(t => t.stop());
        return;
      }
      const ctx = this.audioKontext();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      const quelle = ctx.createMediaStreamSource(stream);
      quelle.connect(analyser);
      this.audio = { stream, quelle, analyser, puffer: new Float32Array(analyser.fftSize), zuletzt: performance.now() };
      this.pegelDb = null; this.mikroFehlt = false;
      this.beschrifteAmpel(p);
      if (this.basisDb === null) this.kalibriere();
      this.ampelSchleife();
    } catch (e) {
      this.mikroFehler(e);
      this.setzeAmpel(null);
    } finally {
      this.mikroStartet = false;
    }
  },

  stoppeMikro() {
    if (!this.audio) return;
    cancelAnimationFrame(this.ampelRaf);
    this.audio.quelle.disconnect();
    this.audio.stream.getTracks().forEach(t => t.stop());
    this.audio = null;
    if (this.kalibrierung) $("t-hinweis").hidden = true;
    this.kalibrierung = null;
  },

  // Aktueller Schallpegel in dB (relativ, nicht geeicht)
  messeDb() {
    const { analyser, puffer } = this.audio;
    analyser.getFloatTimeDomainData(puffer);
    let summe = 0;
    for (let i = 0; i < puffer.length; i++) summe += puffer[i] * puffer[i];
    return 20 * Math.log10(Math.max(Math.sqrt(summe / puffer.length), 1e-8));
  },

  // Bei jedem Bild (requestAnimationFrame): Pegel messen, glätten, mit Grundruhe + erlaubtem Abstand vergleichen,
  // Ampel setzen; bei Grün füllt sich das Murmelglas
  ampelSchleife() {
    if (!this.audio) return;
    const jetzt = performance.now();
    const dt = Math.min(0.5, (jetzt - this.audio.zuletzt) / 1000);
    this.audio.zuletzt = jetzt;
    const db = this.messeDb();
    // Träge Anzeige: gleitender Mittelwert mit etwa 2,5 s Zeitkonstante
    const anteil = 1 - Math.exp(-dt / 2.5);
    this.pegelDb = this.pegelDb === null ? db : this.pegelDb + (db - this.pegelDb) * anteil;

    if (this.kalibrierung) {
      this.kalibrierung.werte.push(db);
      if (jetzt >= this.kalibrierung.bis) this.beendeKalibrierung();
    } else if (this.basisDb !== null) {
      const stufe = LAUTSTAERKEN[this.daten.ablauf[this.aktuell].laut];
      if (stufe && stufe.grenze !== undefined) {
        const ueber = this.pegelDb - (this.basisDb + stufe.grenze - this.daten.empfindlichkeit);
        const farbe = ueber <= 0 ? "gruen" : ueber <= 6 ? "gelb" : "rot";
        this.setzeAmpel(farbe);
        if (farbe === "gruen") this.sammle(dt);
      }
    }
    this.ampelRaf = requestAnimationFrame(() => this.ampelSchleife());
  },

  kalibriere() {
    if (!this.audio) {
      this.basisDb = null;   // Mikrofon startet und misst dann automatisch
      this.starteMikro();
      return;
    }
    this.kalibrierung = { werte: [], bis: performance.now() + 3000 };
    this.setzeAmpel(null);
    this.zeigeHinweis("Einen Moment Ruhe bitte – die Lärmampel misst die Grundlautstärke …", 0);
  },

  beendeKalibrierung() {
    const werte = this.kalibrierung.werte.sort((x, y) => x - y);
    this.basisDb = werte.length ? werte[Math.floor(werte.length / 2)] : -60;   // Median
    this.pegelDb = this.basisDb;
    this.kalibrierung = null;
    $("t-hinweis").hidden = true;
  },

  setzeAmpel(stufe) {
    document.querySelectorAll("#t-ampel .licht").forEach(l => l.classList.toggle("an", l.dataset.stufe === stufe));
  },

  // ------------------------------------------------ Allgemeines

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

  meldung(text) {
    const m = $("meldung");
    m.textContent = text;
    m.hidden = false;
    clearTimeout(this.meldungTimer);
    this.meldungTimer = setTimeout(() => { m.hidden = true; }, 4000);
  }
};

document.addEventListener("DOMContentLoaded", () => App.init());
